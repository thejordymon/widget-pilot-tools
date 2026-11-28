import { useEffect, useState } from 'react';
import { adminUpload, getAdminToken } from './adminAuth.js';

const models = new Map();
const pending = new Map();
let generation = 0;
export function clearSeniorityModels() {
  generation++;
  models.clear();
  pending.clear();
}

export async function seniorityRequest(path, body, { signal } = {}) {
  const started = generation;
  const response = await fetch(`/api/seniority${path}`, {
    method: 'POST', credentials: 'same-origin', signal,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body || {}),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || 'Live seniority data is unavailable. Please retry.');
    error.status = response.status;
    if (response.status === 401 && started === generation) {
      clearSeniorityModels();
      window.dispatchEvent(new Event('seniority-session-expired'));
    }
    throw error;
  }
  // Restore only full ISO timestamps; category and bid-period strings stay strings.
  return JSON.parse(JSON.stringify(data), (_key, value) =>
    typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)
      ? new Date(value) : value);
}

// Bounded per-tab result cache; never contains raw pilot datasets. A successful
// ID check clears it, so results cannot bleed between selected pilots.
export function useSeniorityAnalysis(kind, options = {}) {
  const key = JSON.stringify({ kind, options });
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState({ key: null });
  useEffect(() => {
    let active = true;
    const started = generation;
    const hit = models.get(key);
    if (hit && Date.now() - hit.at < 60000) {
      // Synchronize the displayed model with the external request cache.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setResult({ key, model: hit.model });
      return;
    }
    setResult({ key });
    const timer = setTimeout(() => {
      if (!pending.has(key)) {
        const request = seniorityRequest('/analysis', JSON.parse(key))
          .then(model => {
            if (started === generation) {
              if (models.size >= 40) models.delete(models.keys().next().value);
              models.set(key, { model, at: Date.now() });
            }
            return model;
          }).finally(() => { if (pending.get(key) === request) pending.delete(key); });
        pending.set(key, request);
      }
      pending.get(key).then(model => {
        if (active && started === generation) setResult({ key, model });
      }, error => {
        if (active && started === generation) setResult({ key, error: error.message });
      });
    }, 100);
    return () => { active = false; clearTimeout(timer); };
  }, [key, attempt]);
  return {
    ...(result.key === key ? result : {}),
    retry: () => { models.delete(key); setAttempt(value => value + 1); },
  };
}

export const uploadSeniorityDataset = async (dataset, csvText) => {
  const result = await adminUpload(`/api/admin/upload/${dataset}`, csvText);
  clearSeniorityModels();
  return result;
};

export async function checkDatabaseConnection() {
  try {
    const response = await fetch('/api/admin/seniority-status', {
      headers: { Authorization: `Bearer ${getAdminToken()}` },
    });
    if (!response.ok) return { success: false, message: 'Database check failed. Check your admin session.' };
    return await response.json();
  } catch {
    return { success: false, message: 'Database unavailable' };
  }
}
