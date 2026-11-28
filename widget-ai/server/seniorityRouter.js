import express from 'express';
import rateLimit from 'express-rate-limit';
import crypto from 'node:crypto';
import { maskEmployeeId } from '../src/seniority/utils/employeeIdPrivacy.js';
import { issueSenioritySession, readSenioritySession } from './senioritySession.js';

const COOKIE = 'wpt_seniority_session';
const TTL = 30 * 60 * 1000;
const allowedKinds = new Set(['overview', 'retirement', 'upgrade', 'ae']);
const stringOptions = new Set(['targetBase', 'targetFleet', 'targetSeat', 'selectedBidPeriod',
  'filterBase', 'filterFleet', 'filterSeat', 'selectedImpactCategory']);
const limiter = (max, windowMs) => rateLimit({
  max, windowMs, standardHeaders: true, legacyHeaders: false,
  message: { error: 'Too many requests. Please wait a few minutes and retry.' },
});

function cookieToken(req) {
  return (req.headers.cookie || '').split(';').map(part => part.trim())
    .find(part => part.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1) || '';
}
const hash = token => crypto.createHash('sha256').update(token).digest('hex');
const optionsFor = pilots => ({
  bases: [...new Set(pilots.map(p => p.base))].filter(b =>
    ['ATL', 'BOS', 'DTW', 'LAX', 'MSP', 'NYC', 'SEA', 'SLC'].includes(b)).sort(),
  fleets: [...new Set(pilots.map(p => p.fleet))].filter(f => /^\d/.test(f)).sort(),
});

function analysisOptions(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const clean = {};
  for (const [key, input] of Object.entries(value)) {
    if (stringOptions.has(key) && (input === null || typeof input === 'string') &&
        (input?.length || 0) <= 50) clean[key] = input;
    else if (key === 'showSupIns' && typeof input === 'boolean') clean[key] = input;
    else if (key === 'sortConfig' && (input === null ||
      (typeof input === 'object' && ['mostJunior', 'projectedSeniority'].includes(input.key) &&
       ['asc', 'desc'].includes(input.direction)))) {
      clean[key] = input && { key: input.key, direction: input.direction };
    } else return null;
  }
  return clean;
}

// The ID gate verifies knowledge of a current ID, NOT the user's identity.
// There is deliberately no endpoint returning raw roster/assignment datasets.
export function createSeniorityRouter({ repository, calculate, now = Date.now,
  gateLimit = 15, requestLimit = 180, getSessionSecret = () => null, logger = console } = {}) {
  const router = express.Router();
  const revoked = new Map();
  const sessionResults = new Map();
  const expire = () => {
    for (const [key, expires] of revoked) if (expires <= now()) {
      revoked.delete(key); sessionResults.delete(key);
    }
  };
  const clearCookie = (req, res) => res.clearCookie(COOKIE, {
    path: '/api/seniority', httpOnly: true, sameSite: 'strict', secure: req.secure,
  });
  router.use((req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    res.set('Pragma', 'no-cache');
    res.set('X-Content-Type-Options', 'nosniff');
    if (req.get('sec-fetch-site') === 'cross-site') {
      return res.status(403).json({ error: 'Cross-site seniority requests are not allowed.' });
    }
    expire();
    next();
  });
  router.post('/access', limiter(gateLimit, 15 * 60 * 1000), async (req, res) => {
    const previous = hash(cookieToken(req));
    if (revoked.size >= 10000) revoked.delete(revoked.keys().next().value);
    revoked.set(previous, now() + TTL);
    sessionResults.delete(previous); clearCookie(req, res);
    if (typeof req.body?.employeeId !== 'string' || !/^\d{6}$/.test(req.body.employeeId)) {
      return res.status(400).json({ error: 'Enter a valid 6-digit employee ID.' });
    }
    try {
      const data = await repository.get();
      const pilot = data.pilots.find(p => p.employeeId === req.body.employeeId);
      if (!pilot) return res.status(403).json({ error: 'Unable to verify access. Check the employee ID and try again.' });
      const token = issueSenioritySession(pilot.employeeId, now() + TTL, getSessionSecret());
      res.cookie(COOKIE, token, {
        path: '/api/seniority', httpOnly: true, sameSite: 'strict',
        secure: req.secure, maxAge: TTL,
      });
      // Only the pilot whose ID was entered, plus non-identifying filter options.
      return res.json({ pilot, options: optionsFor(data.pilots), expiresAt: now() + TTL });
    } catch {
      logger.error?.('Seniority access failed: live data unavailable');
      return res.status(503).json({ error: 'Live seniority data is unavailable. Please retry. No backup data is used.' });
    }
  });
  router.use(limiter(requestLimit, 5 * 60 * 1000));
  router.use((req, res, next) => {
    const token = cookieToken(req);
    const key = hash(token);
    const session = readSenioritySession(token, getSessionSecret(), now());
    if (!session || revoked.has(key)) {
      clearCookie(req, res);
      return res.status(401).json({ error: 'Your access session has expired. Please enter your employee ID again.' });
    }
    req.seniority = { ...session, key };
    next();
  });
  router.post('/logout', (req, res) => {
    if (revoked.size >= 10000) revoked.delete(revoked.keys().next().value);
    revoked.set(req.seniority.key, req.seniority.expires);
    sessionResults.delete(req.seniority.key);
    clearCookie(req, res); res.json({ success: true });
  });
  router.post('/analysis', async (req, res) => {
    const { kind, options = {} } = req.body || {};
    const clean = analysisOptions(options);
    if (!allowedKinds.has(kind) || !clean) return res.status(400).json({ error: 'Invalid analysis request.' });
    try {
      const data = await repository.get();
      const pilot = data.pilots.find(p => p.employeeId === req.seniority.employeeId);
      if (!pilot) return res.status(401).json({ error: 'Please verify access again.' });
      const key = JSON.stringify([kind, clean]);
      let cached = sessionResults.get(req.seniority.key);
      if (!cached || cached.data.deref() !== data) {
        if (sessionResults.size >= 100) sessionResults.delete(sessionResults.keys().next().value);
        cached = { data: new globalThis.WeakRef(data), values: new Map() }; sessionResults.set(req.seniority.key, cached);
      }
      if (!cached.values.has(key)) {
        if (cached.values.size >= 12) cached.values.delete(cached.values.keys().next().value);
        // Options cannot supply pilot/allPilots/datasets; they are allowlisted.
        const model = calculate[kind]({
          pilot, allPilots: data.pilots, projectedAssignments: data.projectedAssignments,
          bidData: data.bidData, aeData: data.aeData, ...clean,
        });
        cached.values.set(key, model);
      }
      return res.json(cached.values.get(key));
    } catch {
      logger.error?.('Seniority analysis failed: live data unavailable');
      return res.status(503).json({ error: 'Live analysis is unavailable. Please retry. No backup data is used.' });
    }
  });
  router.post('/award-dates', async (_req, res) => {
    try { return res.json({ dates: await repository.awardDates() }); }
    catch { return res.status(503).json({ error: 'Live AE dates are unavailable. Please retry.' }); }
  });
  router.post('/awards', async (req, res) => {
    const { date, query = '', page = 1 } = req.body || {};
    if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
        typeof query !== 'string' || query.length > 80 ||
        !Number.isSafeInteger(page) || page < 1 || page > 2000) {
      return res.status(400).json({ error: 'Invalid award search.' });
    }
    try {
      const rows = await repository.awards(date);
      const term = query.trim().toLowerCase();
      const numeric = /^\d+$/.test(term);
      const filtered = rows.filter(row => !term || (numeric
        ? term.length === 6 && row.employeeId === term
        : term.length >= 2 && [row.name, row.category, row.previousCategory]
          .some(value => value?.toLowerCase().includes(term))));
      const pageSize = 25;
      const result = filtered.slice((page - 1) * pageSize, page * pageSize).map((row, index) => ({
        rowKey: `${page}-${index}`, name: row.name, employeeId: maskEmployeeId(row.employeeId),
        seniorityNumber: row.seniorityNumber, category: row.category, bypassAward: row.bypassAward,
        trainingMonth: row.trainingMonth, conversionDate: row.conversionDate,
        previousCategory: row.previousCategory,
      }));
      return res.json({ rows: result, page, pageSize, total: filtered.length });
    } catch { return res.status(503).json({ error: 'Live AE awards are unavailable. Please retry.' }); }
  });
  return router;
}
