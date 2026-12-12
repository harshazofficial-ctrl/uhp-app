// Root layout — wraps the app in the Auth and Profile providers and decides
// what the user may see:
//   signed out                     → sign-in screens only
//   signed in, consent not given   → consent screen only
//   signed in and consented        → the main app
// This guard is the first layer of security; Row-Level Security in the
// database is the second (and the one that really protects the data).

import Ionicons from '@expo/vector-icons/Ionicons';
import { useFonts } from 'expo-font';
import { ErrorBoundaryProps, router, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ReactNode, useEffect } from 'react';
import { ActivityIndicator, Platform, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppText } from '../src/components/AppText';
import { Button } from '../src/components/Button';
import { colors, space } from '../src/design/tokens';
import { AppLockProvider } from '../src/lib/appLock';
import { AuthProvider, useAuth } from '../src/lib/auth';
import { ProfileProvider, useProfile } from '../src/lib/profile';
import { IS_DEMO } from '../src/lib/supabase';
import { cancelAllReminders, onReminderTapped } from '../src/features/meds/reminders';
import { refreshReminders } from '../src/features/meds/useMeds';

function Centered({ children }: { children: ReactNode }) {
  return (
    <View
      style={{
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.background,
        padding: space.xl,
        gap: space.lg,
      }}
    >
      {children}
    </View>
  );
}

function RootNavigator() {
  const { session, loading: authLoading, signOut } = useAuth();
  const { termsAccepted, loading: profileLoading, error, refresh } = useProfile();
  const signedIn = !!session;
  const ready = signedIn && termsAccepted;

  // Medicine reminders: set them up when the app opens (this also tops up
  // short courses), open Medicines when one is tapped, and remove them all
  // on sign-out so the next person on this phone never sees them.
  useEffect(() => {
    if (ready) {
      refreshReminders().catch(() => {});
      return onReminderTapped((kind) => router.push(kind === 'water' ? '/track/water' : '/meds'));
    }
    if (!signedIn && !authLoading) cancelAllReminders().catch(() => {});
  }, [ready, signedIn, authLoading]);

  if (authLoading || (signedIn && profileLoading)) {
    return (
      <Centered>
        <ActivityIndicator size="large" color={colors.accent} />
      </Centered>
    );
  }

  if (signedIn && error) {
    return (
      <Centered>
        <AppText variant="heading" align="center">
          We couldn't load your health profile
        </AppText>
        <AppText variant="body" color={colors.inkMuted} align="center">
          {error}
        </AppText>
        <View style={{ alignSelf: 'stretch', gap: space.sm }}>
          <Button title="Try again" onPress={refresh} />
          <Button title="Sign out" variant="ghost" onPress={signOut} />
        </View>
      </Centered>
    );
  }

  return (
    <AppLockProvider active={ready}>
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
      <Stack.Protected guard={ready}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="upload" options={{ presentation: 'modal' }} />
        <Stack.Screen name="account" />
        <Stack.Screen name="records" />
        <Stack.Screen name="import" />
        <Stack.Screen name="meds" />
        <Stack.Screen name="track" />
        <Stack.Screen name="timeline" />
        <Stack.Screen name="labs" />
        <Stack.Screen name="nearby" />
      </Stack.Protected>
      <Stack.Protected guard={signedIn && !termsAccepted}>
        <Stack.Screen name="consent" />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
    </Stack>
    </AppLockProvider>
  );
}

// If a screen crashes, show a calm message instead of a blank or red screen.
export function ErrorBoundary({ retry }: ErrorBoundaryProps) {
  return (
    <Centered>
      <AppText variant="heading" align="center">
        Something went wrong on this screen
      </AppText>
      <AppText variant="body" color={colors.inkMuted} align="center">
        Your information is safe. Please try again.
      </AppText>
      <View style={{ alignSelf: 'stretch' }}>
        <Button title="Try again" onPress={retry} />
      </View>
    </Centered>
  );
}

// Web demo only: a slim notice so visitors know the data is made up.
function DemoBanner() {
  if (!IS_DEMO) return null;
  return (
    <View style={{ backgroundColor: '#0f172a', paddingVertical: 6, paddingHorizontal: space.md }}>
      <AppText variant="caption" color="#f3d78f" align="center">
        Demo — sample data only. Nothing you enter is saved. UHP is launching soon.
      </AppText>
    </View>
  );
}

export default function RootLayout() {
  // Load the icon font up front (needed in web browsers; instant on phones).
  const [fontsLoaded] = useFonts(Ionicons.font);
  void fontsLoaded; // icons appear as soon as the font arrives; never block the app on it
  const app = (
    <SafeAreaProvider>
      <AuthProvider>
        <ProfileProvider>
          <StatusBar style="dark" />
          <DemoBanner />
          <RootNavigator />
        </ProfileProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
  if (Platform.OS !== 'web') return app;
  // In a desktop browser, show the app at phone width in the middle of the page.
  return (
    <View style={{ flex: 1, backgroundColor: '#0b0b0f', alignItems: 'center' }}>
      <View style={{ flex: 1, width: '100%', maxWidth: 440, overflow: 'hidden', backgroundColor: colors.background }}>
        {app}
      </View>
    </View>
  );
}
