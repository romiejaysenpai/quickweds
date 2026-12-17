import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY');
}

// The callback page owns single-use code exchanges. Keep automatic detection for hash callbacks.
const manualCodeExchange = typeof window !== 'undefined'
    && window.location.pathname === '/auth/callback'
    && Boolean(new URLSearchParams(window.location.search).get('code'));

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    auth: { detectSessionInUrl: !manualCodeExchange },
});
