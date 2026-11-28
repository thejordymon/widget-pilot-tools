import crypto from 'node:crypto';
import { Buffer } from 'node:buffer';
import express from 'express';
import rateLimit from 'express-rate-limit';

const COOKIE = 'wpt_tool_access';
const TTL = 24 * 60 * 60 * 1000;

// The same server-only passcode authorizes tools AND database uploads.
export function createToolAccess({ getPasscode, now = Date.now, attempts = 5 } = {}) {
    const revoked = new Map();
    const secret = () => {
        const value = getPasscode();
        return value ? crypto.createHash('sha256').update(`wpt-admin-token-v2:${value}`).digest() : null;
    };
    const hash = token => crypto.createHash('sha256').update(token).digest('hex');
    const tokenFor = req => {
        const auth = req.get('authorization');
        if (auth) return auth.startsWith('Bearer ') ? auth.slice(7) : '';
        return (req.headers.cookie || '').split(';').map(part => part.trim())
            .find(part => part.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1) || '';
    };
    const read = token => {
        try {
            const key = secret();
            if (!key || typeof token !== 'string' || token.length > 400 || revoked.has(hash(token))) return null;
            const [payload, signature, extra] = token.split('.');
            if (extra || !/^[a-f0-9]{64}$/.test(signature || '')) return null;
            const expected = crypto.createHmac('sha256', key).update(payload).digest();
            if (!crypto.timingSafeEqual(Buffer.from(signature, 'hex'), expected)) return null;
            const value = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
            if (!/^[a-f0-9]{32}$/.test(value.nonce) || !Number.isSafeInteger(value.expiresAt) ||
                value.expiresAt <= now() || value.expiresAt > now() + TTL) return null;
            return value;
        } catch { return null; }
    };
    const clean = () => {
        for (const [id, expires] of revoked) if (expires <= now()) revoked.delete(id);
    };
    const revoke = req => {
        clean();
        const token = tokenFor(req), session = read(token);
        if (session) revoked.set(hash(token), session.expiresAt);
    };
    const cookieOptions = req => ({
        httpOnly: true, secure: req.secure, sameSite: 'strict', path: '/',
    });
    const noStore = (_req, res, next) => {
        res.set('Cache-Control', 'private, no-store');
        res.set('Vary', 'Cookie, Authorization');
        next();
    };
    const sameSite = (req, res, next) => {
        if (req.get('sec-fetch-site') === 'cross-site') return res.status(403).json({ error: 'Cross-site requests are not allowed.' });
        next();
    };
    const requireAccess = (req, res, next) => {
        noStore(req, res, () => {});
        if (!read(tokenFor(req))) {
            res.set('X-WPT-Locked', '1');
            return res.status(401).json({ error: 'Tools are locked. Enter the admin passcode from the homepage settings.', code: 'TOOLS_LOCKED' });
        }
        return sameSite(req, res, next);
    };
    const router = express.Router();
    router.use(noStore, sameSite);
    router.get('/session', (req, res) => {
        clean();
        const session = read(tokenFor(req));
        return res.json(session ? { authenticated: true, expiresAt: session.expiresAt } : { authenticated: false });
    });
    router.post('/auth', rateLimit({
        windowMs: 15 * 60 * 1000, limit: attempts, standardHeaders: true, legacyHeaders: false,
        message: { error: 'Too many login attempts. Please wait 15 minutes before trying again.' },
    }), (req, res) => {
        const expected = getPasscode(), passcode = req.body?.passcode;
        if (!expected) return res.status(503).json({ error: 'Admin access is not configured.' });
        if (typeof passcode !== 'string' || !passcode || passcode.length > 1024) {
            return res.status(400).json({ error: 'Enter your admin passcode.' });
        }
        // Compare fixed-length digests, including when input lengths differ.
        const digest = value => crypto.createHash('sha256').update(value).digest();
        if (!crypto.timingSafeEqual(digest(passcode), digest(expected))) {
            return res.status(401).json({ error: 'Incorrect passcode.' });
        }
        revoke(req);
        const expiresAt = now() + TTL;
        const payload = Buffer.from(JSON.stringify({
            expiresAt, nonce: crypto.randomBytes(16).toString('hex'),
        })).toString('base64url');
        const token = `${payload}.${crypto.createHmac('sha256', secret()).update(payload).digest('hex')}`;
        res.cookie(COOKIE, token, { ...cookieOptions(req), maxAge: TTL });
        // Retains the existing per-tab bearer flow, including embedded previews
        // where third-party cookies may be blocked. This is a token, not the code.
        return res.json({ token, expiresAt });
    });
    router.post('/logout', (req, res) => {
        revoke(req);
        res.clearCookie(COOKIE, cookieOptions(req));
        res.clearCookie('wpt_seniority_session', { ...cookieOptions(req), path: '/api/seniority' });
        return res.json({ success: true });
    });
    return { router, requireAccess, read, tokenFor };
}

export function protectToolApis(requireAccess) {
    return (req, res, next) => {
        // Everything else under /api is protected by default, including uploads.
        if (req.path === '/health' || req.path === '/feedback') return next();
        return requireAccess(req, res, next);
    };
}
