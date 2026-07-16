const TOKEN_KEY = 'wpt_admin_token';

export function getAdminToken() {
    return sessionStorage.getItem(TOKEN_KEY);
}

export function setAdminToken(token) {
    sessionStorage.setItem(TOKEN_KEY, token);
}

export function clearAdminToken() {
    sessionStorage.removeItem(TOKEN_KEY);
}

export function hasAdminToken() {
    return !!getAdminToken();
}

export async function verifyPasscodeWithServer(passcode) {
    const res = await fetch('/api/admin/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode }),
    });
    const data = await res.json();
    if (!res.ok) {
        throw new Error(data.error || 'Authentication failed.');
    }
    setAdminToken(data.token);
    return data.token;
}

export async function adminUpload(endpoint, csvText) {
    const token = getAdminToken();
    const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`,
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
