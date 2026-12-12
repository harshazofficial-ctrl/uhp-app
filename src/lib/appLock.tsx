// App lock — Face ID / Touch ID, or the iPhone passcode, to open UHP.
// * Off by default; turned on in Profile → App lock (needs a successful unlock).
// * Locks when the app opens, and when coming back after the chosen delay.
// * While UHP is in the background, its screen is covered so health
//   information does not show in the app switcher.
// The setting lives on this phone only.

import AsyncStorage from '@react-native-async-storage/async-storage';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as LocalAuthentication from 'expo-local-authentication';
import { createContext, ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState, AppStateStatus, StyleSheet, View } from 'react-native';
import { AppText } from '../components/AppText';
import { Button } from '../components/Button';
import { colors, space } from '../design/tokens';

const ENABLED_KEY = 'uhp.lock.enabled';
const AFTER_KEY = 'uhp.lock.after';

export type LockAfter = 0 | 60 | 300;

type LockCtx = {
  enabled: boolean;
  after: LockAfter;
  method: string; // "Face ID", "Touch ID" or "passcode"
  setEnabled: (on: boolean) => Promise<string | null>;
  setAfter: (s: LockAfter) => Promise<void>;
  clear: () => Promise<void>;
};

const Ctx = createContext<LockCtx | null>(null);

async function describeMethod(): Promise<string> {
  const types = await LocalAuthentication.supportedAuthenticationTypesAsync();
  const enrolled = await LocalAuthentication.isEnrolledAsync();
  if (enrolled && types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION)) return 'Face ID';
  if (enrolled && types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT)) return 'Touch ID';
  return 'passcode';
}

async function unlock(): Promise<boolean> {
  const r = await LocalAuthentication.authenticateAsync({
    promptMessage: 'Unlock UHP',
    cancelLabel: 'Cancel',
    disableDeviceFallback: false, // allow the iPhone passcode
  });
  return r.success;
}

export function AppLockProvider({ active, children }: { active: boolean; children: ReactNode }) {
  const [enabled, setEnabledState] = useState(false);
  const [after, setAfterState] = useState<LockAfter>(0);
  const [loaded, setLoaded] = useState(false);
  const [locked, setLocked] = useState(false);
  const [covered, setCovered] = useState(false);
  const [method, setMethod] = useState('Face ID');
  const backgroundAt = useRef<number | null>(null);
  const prompting = useRef(false);

  useEffect(() => {
    (async () => {
      const [e, a] = await Promise.all([AsyncStorage.getItem(ENABLED_KEY), AsyncStorage.getItem(AFTER_KEY)]);
      const on = e === '1';
      setEnabledState(on);
      setAfterState((Number(a) as LockAfter) || 0);
      setLocked(on);
      setLoaded(true);
      setMethod(await describeMethod().catch(() => 'passcode'));
    })();
  }, []);

  const tryUnlock = useCallback(async () => {
    if (prompting.current) return;
    prompting.current = true;
    try {
      if (await unlock()) setLocked(false);
    } finally {
      prompting.current = false;
    }
  }, []);

  // Ask straight away when the lock screen appears.
  useEffect(() => {
    if (active && enabled && locked && !covered) tryUnlock();
  }, [active, enabled, locked, covered, tryUnlock]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state: AppStateStatus) => {
      if (!enabled) return;
      if (state === 'active') {
        setCovered(false);
        const since = backgroundAt.current;
        backgroundAt.current = null;
        // The Face ID prompt itself makes the app "inactive" briefly — ignore that.
        if (since !== null && !prompting.current && Date.now() - since >= after * 1000) setLocked(true);
      } else {
        if (!prompting.current) setCovered(true);
        if (state === 'background' && backgroundAt.current === null) backgroundAt.current = Date.now();
      }
    });
    return () => sub.remove();
  }, [enabled, after]);

  const setEnabled = useCallback(async (on: boolean): Promise<string | null> => {
    if (on) {
      const level = await LocalAuthentication.getEnrolledLevelAsync();
      if (level === LocalAuthentication.SecurityLevel.NONE) {
        return 'Set up a passcode (and Face ID if you like) in iPhone Settings first, then turn on the app lock.';
      }
      prompting.current = true;
      const ok = await unlock().finally(() => {
        prompting.current = false;
      });
      if (!ok) return 'The app lock was not turned on because the check did not succeed.';
      setMethod(await describeMethod().catch(() => 'passcode'));
    }
    await AsyncStorage.setItem(ENABLED_KEY, on ? '1' : '0');
    setEnabledState(on);
    setLocked(false);
    return null;
  }, []);

  const setAfter = useCallback(async (s: LockAfter) => {
    await AsyncStorage.setItem(AFTER_KEY, String(s));
    setAfterState(s);
  }, []);

  const clear = useCallback(async () => {
    await AsyncStorage.multiRemove([ENABLED_KEY, AFTER_KEY]);
    setEnabledState(false);
    setLocked(false);
  }, []);

  const showLock = active && enabled && loaded && locked;
  const showCover = active && enabled && covered && !showLock;

  return (
    <Ctx.Provider value={{ enabled, after, method, setEnabled, setAfter, clear }}>
      <View style={{ flex: 1 }}>
        {children}
        {showLock ? (
          <View style={[StyleSheet.absoluteFill, styles.lock]}>
            <Ionicons name="lock-closed" size={44} color={colors.accent} />
            <AppText variant="title" align="center">UHP is locked</AppText>
            <AppText variant="body" color={colors.inkMuted} align="center">
              Use {method} to open your health records.
            </AppText>
            <View style={{ alignSelf: 'stretch' }}>
              <Button title="Unlock" icon="lock-open-outline" onPress={tryUnlock} />
            </View>
          </View>
        ) : null}
        {showCover ? (
          <View style={[StyleSheet.absoluteFill, styles.lock]}>
            <Ionicons name="shield-checkmark" size={44} color={colors.accent} />
            <AppText variant="heading">UHP</AppText>
          </View>
        ) : null}
      </View>
    </Ctx.Provider>
  );
}

export function useAppLock() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useAppLock must be used inside <AppLockProvider>');
  return ctx;
}

const styles = StyleSheet.create({
  lock: {
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.lg,
    padding: space.xxl,
  },
});
