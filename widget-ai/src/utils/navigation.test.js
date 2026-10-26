import assert from "node:assert/strict";
import test from "node:test";
import { applyPageMetadata, pageForPath, pageRoutes, pathForPage } from "./navigation.js";

test("each tool has a unique URL that resolves back to the same tool", () => {
    const paths = new Set();
    for (const [page, route] of Object.entries(pageRoutes)) {
        assert.equal(pathForPage(page), route.path);
        assert.equal(pageForPath(route.path), page);
        assert.equal(pageForPath(route.path + "/"), page);
        paths.add(route.path);
    }
    assert.equal(paths.size, 8);
});
test("unknown paths and page identifiers return home", () => {
    assert.equal(pageForPath("/not-a-tool"), "Home");
    assert.equal(pathForPage("NotATool"), "/");
});
test("page navigation updates page and sharing metadata without advertising an active reroute calculator", () => {
    const values = new Map();
    const doc = {
        querySelector: (selector) => ({ setAttribute: (name, value) => values.set(selector + name, value) }),
    };
    applyPageMetadata("RerouteCalculator", doc);
    assert.match(doc.title, /Archived/);
    assert.match(values.get('meta[name="description"]content'), /deactivated/);
    assert.equal(values.get('meta[property="og:title"]content'), doc.title);
    applyPageMetadata("Home", doc);
    assert.equal(doc.title, "Widget Pilot Tools");
    assert.doesNotMatch(values.get('meta[name="description"]content'), /reroute pay/);
});
