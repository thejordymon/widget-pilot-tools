// Read-only audit: one record maximum per relation; prints no records or keys.
import { Buffer } from 'node:buffer';
import { createClient } from '@supabase/supabase-js';

const url = process.env.VITE_SUPABASE_URL;
const key = process.env.VITE_SUPABASE_ANON_KEY;
if (!url || !key) {
    console.log(JSON.stringify({ verified: false, reason: 'Public Supabase configuration unavailable; direct-read exposure not verified.' }));
} else {
    let publicKey = key.startsWith('sb_publishable_');
    try { publicKey ||= JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString()).role === 'anon'; } catch { /* Not a public JWT. */ }
    if (!publicKey) throw new Error('Audit requires an anonymous/public key; no privileged audit is allowed.');
    const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    const result = [];
    for (const table of ['pilots', 'projections', 'bid_data', 'ae_awards', 'v_latest_pilots', 'v_projected_pilot_assignments']) {
        try {
            const { data, error, status } = await client.from(table).select('*').limit(1);
            result.push({ table, status, rowReadable: Boolean(data?.length),
                conclusion: error ? 'request_rejected' : data?.length ? 'anonymous_record_read_confirmed' : 'no_record_returned_not_proof_of_denial' });
        } catch { result.push({ table, conclusion: 'not_verified' }); }
    }
    console.log(JSON.stringify({ verified: true, result }, null, 2));
}
