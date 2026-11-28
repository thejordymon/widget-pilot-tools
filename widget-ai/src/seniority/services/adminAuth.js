const TOKEN_KEY = 'wpt_admin_token';
let authGeneration = 0;

export function getAdminToken() {
    try { return sessionStorage.getItem(TOKEN_KEY); } catch { return null; }
}

export function setAdminToken(token) {
    authGeneration++;
    try { sessionStorage.setItem(TOKEN_KEY, token); } catch { /* Cookie session remains available. */ }
}

export function clearAdminToken() {
    authGeneration++;
    try { sessionStorage.removeItem(TOKEN_KEY); } catch { /* Storage may be disabled. */ }
}

export function hasAdminToken() {
    return !!getAdminToken();
}

export function authHeaders() {
    const token = getAdminToken();
    return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function toolFetch(url, options = {}) {
    const generation = authGeneration;
    const response = await fetch(url, {
        ...options, credentials: 'same-origin',
        headers: { ...options.headers, ...authHeaders() },
    });
    if (generation === authGeneration && response.headers.get('X-WPT-Locked') === '1') {
        clearAdminToken();
        window.dispatchEvent(new Event('tools-locked'));
    }
    return response;
}

export async function getAccessSession() {
    const generation = authGeneration;
    const response = await toolFetch('/api/admin/session', { cache: 'no-store' });
    if (!response.ok) throw new Error('Could not verify access. Please retry.');
    const result = await response.json();
    if (!result.authenticated && generation === authGeneration) clearAdminToken();
    return result;
}

export async function lockTools() {
    const response = await toolFetch('/api/admin/logout', { method: 'POST' });
    if (!response.ok) throw new Error('Could not lock the server session. Please retry.');
    clearAdminToken();
    window.dispatchEvent(new Event('tools-locked'));
}

export async function verifyPasscodeWithServer(passcode) {
    const res = await fetch('/api/admin/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ passcode }),
    });
    const data = await res.json();
    if (!res.ok) {
        throw new Error(data.error || 'Authentication failed.');
    }
    setAdminToken(data.token);
    return data;
}

export async function adminUpload(endpoint, csvText) {
    const res = await toolFetch(endpoint, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({ csvText }),
    });
    const data = await res.json();
    if (!res.ok) {
        if (res.status === 401) {
            clearAdminToken();
            throw new Error('Admin session expired. Please re-enter your passcode.');
        }
        throw new Error(data.error || `Upload failed (${res.status})`);
    }
    return data;
}
