// Supabase client — the app's only connection to the backend.
// The URL and public key come from the .env file (never hard-coded).
// The public ("anon" / "publishable") key is safe inside the app because
// Row-Level Security in the database decides what each user can read.
// Secret keys (service role, AI provider) must NEVER be placed here.

import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { AppState } from 'react-native';

import { demoSupabase } from './demo';

// Public website demo: EXPO_PUBLIC_DEMO=1 swaps the real backend for an
// in-memory one with sample data (see demo.ts). Never set it for the real app.
export const IS_DEMO = process.env.EXPO_PUBLIC_DEMO === '1';

function createRealClient() {
  const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseKey) {
    throw new Error(
      'Supabase settings are missing. Copy .env.example to a file named .env, ' +
        'fill in your project URL and key, then restart with: npx expo start -c',
    );
  }

  return createClient(supabaseUrl, supabaseKey, {
    auth: {
      storage: AsyncStorage, // keeps the user signed in between app launches
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false, // required for React Native
    },
  });
}

export const supabase: ReturnType<typeof createRealClient> = IS_DEMO ? demoSupabase : createRealClient();

// Refresh the sign-in token only while the app is open on screen.
AppState.addEventListener('change', (state) => {
  if (state === 'active') {
    supabase.auth.startAutoRefresh();
  } else {
    supabase.auth.stopAutoRefresh();
  }
});
