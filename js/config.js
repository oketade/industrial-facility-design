// ---------------------------------------------------------------------------
// js/config.js — the ONLY file you need to edit before deploying.
// ---------------------------------------------------------------------------
// 1. Create a Supabase project (https://supabase.com) and run supabase/schema.sql
//    in its SQL editor.
// 2. In Supabase: Project Settings → API. Copy "Project URL" and the "anon public"
//    key below. The anon key is designed to be public; Row Level Security in
//    schema.sql is what protects the data.
// 3. Leave both empty to run in OFFLINE DEMO MODE (leaderboard on this device only).

export const SUPABASE_URL = 'https://pxjocxqahhjyslylydgw.supabase.co';
export const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InB4am9jeHFhaGhqeXNseWx5ZGd3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY4NDkzNTEsImV4cCI6MjExMjQyNTM1MX0.zxRLBJ67Jc2XzXvKnC96jSkxEzX5s-E053_tc76EVW4';

export const APP = {
  title: 'Industrial Facility Design Challenge',
  // How often the leaderboard re-fetches if realtime websockets are blocked (ms).
  pollInterval: 6000,
};

export const isOnline = () => Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
