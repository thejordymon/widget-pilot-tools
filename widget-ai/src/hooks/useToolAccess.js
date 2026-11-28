import { useCallback, useEffect, useRef, useState } from 'react';
import { clearAdminToken, getAccessSession, lockTools } from '../seniority/services/adminAuth';

export default function useToolAccess() {
    const [session, setSession] = useState(null);
    const [checking, setChecking] = useState(true);
    const [error, setError] = useState('');
    const broadcast = useRef(null);
    const epoch = useRef(0);
    const unlock = useCallback(value => {
        epoch.current++;
        setSession(value); setChecking(false); setError('');
    }, []);
    const refresh = useCallback(async () => {
        const attempt = ++epoch.current;
        try {
            const value = await getAccessSession();
            if (attempt === epoch.current) {
                setSession(value.authenticated ? value : null);
                setError('');
            }
        } catch (failure) {
            if (attempt === epoch.current) {
                setSession(null); setError(failure.message);
            }
        } finally { if (attempt === epoch.current) setChecking(false); }
    }, []);
    useEffect(() => {
        const clear = () => {
            epoch.current++;
            clearAdminToken(); setSession(null); setChecking(false); setError('');
        };
        const locked = () => { clear(); broadcast.current?.postMessage('locked'); };
        const visible = () => { if (document.visibilityState === 'visible') refresh(); };
        if (typeof BroadcastChannel !== 'undefined') {
            broadcast.current = new BroadcastChannel('wpt-tool-access');
            broadcast.current.onmessage = event => { if (event.data === 'locked') clear(); };
        }
        window.addEventListener('tools-locked', locked);
        window.addEventListener('pageshow', refresh);
        document.addEventListener('visibilitychange', visible);
        refresh();
        return () => {
            // This ref is a request-generation counter, not a DOM node.
            // eslint-disable-next-line react-hooks/exhaustive-deps
            epoch.current++;
            window.removeEventListener('tools-locked', locked);
            window.removeEventListener('pageshow', refresh);
            document.removeEventListener('visibilitychange', visible);
            broadcast.current?.close(); broadcast.current = null;
        };
    }, [refresh]);
    useEffect(() => {
        if (!session) return;
        const timer = setTimeout(() => {
            clearAdminToken();
            window.dispatchEvent(new Event('tools-locked'));
        }, Math.max(0, session.expiresAt - Date.now()));
        return () => clearTimeout(timer);
    }, [session]);
    const lock = useCallback(async () => {
        try { await lockTools(); }
        catch (failure) { setError(failure.message); }
    }, []);
    return { unlocked: Boolean(session), checking, error, unlock, lock, refresh };
}
