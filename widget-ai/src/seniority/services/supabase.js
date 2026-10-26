import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env?.VITE_SUPABASE_URL || '';
const supabaseKey = import.meta.env?.VITE_SUPABASE_ANON_KEY || '';

export const supabase = createClient(
    supabaseUrl || 'https://placeholder.supabase.co',
    supabaseKey || 'placeholder'
);

export const isSupabaseConfigured = () => {
    return supabaseUrl.length > 0 && supabaseKey.length > 0;
};

export const checkDatabaseConnection = async () => {
    try {
        if (!isSupabaseConfigured()) {
            return { success: false, message: 'Missing API Credentials' };
        }
        const { error } = await supabase.from('pilots').select('id').limit(1);
        if (error) {
            if (error.code === '42P01') {
                return { success: true, message: 'Connected (Tables Missing)' };
            }
            throw error;
        }
        return { success: true, message: 'Connected Successfully' };
    } catch (error) {
        console.error("DB Connection Error:", error);
        return { success: false, message: `Connection Failed: ${error.message || 'Unknown Error'}` };
    }
};
