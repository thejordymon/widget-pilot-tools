import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import express from "express";
import { createAdminUploadRouter } from "./adminUploadRouter.js";
import { configureProxyTrust } from "./proxyTrust.js";

const paths = ["pilots", "projections", "bid-data", "ae-awards"];

async function fixture(t, options = {}) {
    const app = express();
    configureProxyTrust(app);
    let handlerCalls = 0;
    const router = createAdminUploadRouter({
        authenticate(req, res, next) {
            if (req.headers.authorization !== "Bearer test-only-token") {
                return res.status(401).json({ error: "Unauthorized." });
            }
            next();
        },
        ...options,
    });
    app.use("/api/admin/upload", router);
    for (const path of paths) {
        router.post(`/${path}`, (req, res) => {
            handlerCalls += 1;
            res.json({ success: true, csvText: req.body.csvText });
        });
    }
    const server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    t.after(() => new Promise((resolve) => {
        server.close(resolve);
        server.closeAllConnections();
    }));
    const root = `http://127.0.0.1:${server.address().port}/api/admin/upload`;
    return {
        calls: () => handlerCalls,
        request(path, body, { authorized = true, raw = false, forwardedFor } = {}) {
            return fetch(`${root}/${path}`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    ...(authorized ? { Authorization: "Bearer test-only-token" } : {}),
                    ...(forwardedFor ? { "X-Forwarded-For": forwardedFor } : {}),
                },
                body: raw ? body : JSON.stringify(body),
            });
        },
    };
}

test("every upload rejects unauthenticated malformed JSON before parsing it", async (t) => {
    const api = await fixture(t);
    for (const path of paths) {
        const response = await api.request(path, "{bad json", { authorized: false, raw: true });
        assert.equal(response.status, 401);
        await response.json();
    }
    assert.equal(api.calls(), 0);
});

test("authenticated requests reach each original handler with unchanged CSV text", async (t) => {
    const api = await fixture(t);
    const csvText = "Employee ID,Name\n000001,Example\n";
    for (const path of paths) {
        const response = await api.request(path, { csvText });
        assert.equal(response.status, 200);
        assert.deepEqual(await response.json(), { success: true, csvText });
    }
    assert.equal(api.calls(), paths.length);
});

test("large authorized uploads still exceed the ordinary 64KB API limit", async (t) => {
    const api = await fixture(t);
    const csvText = "x".repeat(70 * 1024);
    const response = await api.request("pilots", { csvText });
    assert.equal(response.status, 200);
    assert.equal((await response.json()).csvText, csvText);
});

test("missing, empty, and wrong-type CSV payloads never reach a handler", async (t) => {
    const api = await fixture(t);
    for (const payload of [{}, { csvText: "" }, { csvText: " \n" }, { csvText: 123 }, { csvText: {} }, { csvText: [] }]) {
        const response = await api.request("pilots", payload);
        assert.equal(response.status, 400);
        assert.match((await response.json()).error, /csvText/);
    }
    assert.equal(api.calls(), 0);
});

test("malformed JSON and oversized authorized uploads return explicit errors", async (t) => {
    const api = await fixture(t, { bodyLimit: "128b" });
    const malformed = await api.request("pilots", "{bad json", { raw: true });
    assert.equal(malformed.status, 400);
    assert.match((await malformed.json()).error, /valid JSON/);
    const oversized = await api.request("pilots", { csvText: "x".repeat(256) });
    assert.equal(oversized.status, 413);
    assert.match((await oversized.json()).error, /file size/);
    assert.equal(api.calls(), 0);
});

test("upload attempt limit is shared across endpoints and includes unauthorized attempts", async (t) => {
    const api = await fixture(t, { maxRequests: 2 });
    for (const path of ["pilots", "projections"]) {
        const response = await api.request(path, "{invalid", { authorized: false, raw: true });
        assert.equal(response.status, 401);
        await response.json();
    }
    const blocked = await api.request("ae-awards", { csvText: "valid" });
    assert.equal(blocked.status, 429);
    assert.ok(blocked.headers.has("retry-after"));
    assert.match((await blocked.json()).error, /upload attempts/);
    assert.equal(api.calls(), 0);
});

test("different public visitors have separate limits through internal proxies", async (t) => {
    const api = await fixture(t, { maxRequests: 1 });
    const first = await api.request("pilots", {}, {
        authorized: false, forwardedFor: "203.0.113.10, 172.16.0.2",
    });
    assert.equal(first.status, 401);
    await first.json();
    const second = await api.request("pilots", {}, {
        authorized: false, forwardedFor: "203.0.113.11, 172.16.0.2",
    });
    assert.equal(second.status, 401);
    await second.json();
});

test("forged addresses before the public client cannot bypass the upload limit", async (t) => {
    const api = await fixture(t, { maxRequests: 1 });
    for (const [index, spoof] of ["198.51.100.1", "198.51.100.2"].entries()) {
        const response = await api.request("pilots", {}, {
            authorized: false,
            forwardedFor: `${spoof}, 203.0.113.10, 172.16.0.2`,
        });
        assert.equal(response.status, index === 0 ? 401 : 429);
        await response.json();
    }
    assert.equal(api.calls(), 0);
});

test("proxy trust excludes public internet addresses", () => {
    const app = express();
    configureProxyTrust(app);
    const trust = app.get("trust proxy fn");
    for (const address of ["127.0.0.1", "::1", "172.16.0.2", "10.0.0.2", "192.168.1.2"]) {
        assert.equal(trust(address, 0), true, address);
    }
    for (const address of ["203.0.113.10", "198.51.100.1", "8.8.8.8"]) {
        assert.equal(trust(address, 0), false, address);
    }
});
