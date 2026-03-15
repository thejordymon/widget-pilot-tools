
import { createClient } from '@supabase/supabase-js';

// 1. Enter your Supabase credentials here if not using .env files
const HARDCODED_URL = 'https://sdbacnoggaxoiuubatgb.supabase.co'; 
const HARDCODED_KEY = 'sb_publishable_xdNcO_9BA1HBgn2Q5TeGBQ_S1hcU2Ah';

const envUrl = process.env.REACT_APP_SUPABASE_URL;
const envKey = process.env.REACT_APP_SUPABASE_ANON_KEY;

// Prioritize environment variables, fallback to hardcoded, then placeholder
const supabaseUrl = envUrl || HARDCODED_URL || 'https://placeholder.supabase.co';
const supabaseKey = envKey || HARDCODED_KEY || 'placeholder';

export const supabase = createClient(supabaseUrl, supabaseKey);

// Helper to check if we have valid credentials to attempt DB calls
export const isSupabaseConfigured = () => {
    return supabaseUrl !== 'https://placeholder.supabase.co' && 
           supabaseKey !== 'placeholder' &&
           supabaseUrl.length > 0 && 
           supabaseKey.length > 0;
};

// New helper to actually ping the DB to verify connection
export const checkDatabaseConnection = async () => {
    try {
        if (!isSupabaseConfigured()) {
            return { success: false, message: 'Missing API Credentials' };
        }
        // Attempt to select from pilots, limit 1. Even if table is empty, this verifies auth.
        // If table doesn't exist, it will throw a specific error, which still means we connected.
        const { error } = await supabase.from('pilots').select('id').limit(1);
        
        if (error) {
            // If error is code 42P01 (relation does not exist), we are connected but tables are missing
            if (error.code === '42P01') {
                return { success: true, message: 'Connected (Tables Missing - Run SQL Script)' };
            }
            throw error;
        }
        
        return { success: true, message: 'Connected Successfully' };
    } catch (error) {
        console.error("DB Connection Error:", error);
        return { success: false, message: `Connection Failed: ${error.message || 'Unknown Error'}` };
    }
};
