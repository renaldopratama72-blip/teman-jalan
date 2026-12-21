import { createClient } from '@supabase/supabase-js'

// Kunci "publishable" memang untuk dipasang di aplikasi; data dilindungi aturan keamanan (RLS) di database.
export const SUPABASE_URL = 'https://huuwhkqhhacsrpymwgnf.supabase.co'
const SUPABASE_KEY = 'sb_publishable_tZC7jHa_6LfTErCKzdscWQ_U7YXSKvD'

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, storageKey: 'teman-jalan-auth' },
})

/** Akun server memakai email buatan dari username (tidak pernah dikirimi email). */
export const emailOf = (username: string) => `${username}@teman-jalan.example.com`
