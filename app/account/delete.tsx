// Delete account — permanent. Explains what is removed, suggests exporting
// first, and asks for the password and the word DELETE before going ahead.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, View } from 'react-native';
import { AppText } from '../../src/components/AppText';
import { Button } from '../../src/components/Button';
import { Card } from '../../src/components/Card';
import { Screen } from '../../src/components/Screen';
import { ScreenHeader } from '../../src/components/ScreenHeader';
import { TextField } from '../../src/components/TextField';
import { colors, space } from '../../src/design/tokens';
import { cancelAllReminders } from '../../src/features/meds/reminders';
import { useAppLock } from '../../src/lib/appLock';
import { useAuth } from '../../src/lib/auth';
import { supabase } from '../../src/lib/supabase';

export default function DeleteAccount() {
  const { user, signOut } = useAuth();
  const lock = useAppLock();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const ready = password.length > 0 && confirm.trim() === 'DELETE';

  async function deleteNow() {
    if (!user?.email) return;
    setError(null);
    setBusy(true);

    // 1. Check the password, so nobody can delete the account from an unlocked phone.
    const { error: authError } = await supabase.auth.signInWithPassword({ email: user.email, password });
    if (authError) {
      setBusy(false);
      setError('That password is not correct.');
      return;
    }

    // 2. Ask the server to delete everything.
    const { error: fnError } = await supabase.functions.invoke('delete-account', { body: { confirm: 'DELETE' } });
    if (fnError) {
      let message = 'Your account could not be deleted. Please try again.';
      try {
        const ctx = (fnError as { context?: Response }).context;
        if (ctx && typeof ctx.json === 'function') {
          const body = await ctx.json();
          if (body?.message) message = body.message;
        }
      } catch {
        // keep the default message
      }
      setBusy(false);
      setError(message);
      return;
    }

    // 3. Clean up this phone: reminders, app lock and UHP settings.
    await cancelAllReminders().catch(() => {});
    await lock.clear().catch(() => {});
    const keys = await AsyncStorage.getAllKeys().catch(() => [] as readonly string[]);
    await AsyncStorage.multiRemove(keys.filter((k) => k.startsWith('uhp.'))).catch(() => {});
    setBusy(false);
    Alert.alert('Account deleted', 'Your UHP account and all of its information have been permanently deleted.');
    await signOut();
  }

  function confirmDelete() {
    Alert.alert('Delete your account permanently?', 'This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete everything', style: 'destructive', onPress: deleteNow },
    ]);
  }

  return (
    <Screen>
      <ScreenHeader title="Delete account" subtitle="Permanently remove your account and everything in it." />

      <Card style={{ gap: space.sm }}>
        <AppText variant="bodyStrong">This will permanently delete:</AppText>
        <AppText variant="small">• Your profile, emergency card and medical history</AppText>
        <AppText variant="small">• All uploaded documents, photos and PDFs</AppText>
        <AppText variant="small">• AI readings, prescriptions and lab results</AppText>
        <AppText variant="small">• Medicines, dose history and reminders</AppText>
        <AppText variant="small">• Measurements, water, sleep and your timeline</AppText>
        <AppText variant="small" color={colors.critical}>This cannot be undone, and UHP cannot recover it for you.</AppText>
      </Card>

      <Button title="Export my data first" variant="secondary" icon="download-outline" onPress={() => router.push('/account/export')} />

      <View style={{ gap: space.lg }}>
        <TextField
          label="Your password"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoCapitalize="none"
          autoComplete="current-password"
          textContentType="password"
        />
        <TextField
          label='Type DELETE to confirm'
          value={confirm}
          onChangeText={setConfirm}
          autoCapitalize="characters"
          autoCorrect={false}
          placeholder="DELETE"
        />
        {error ? <AppText variant="small" color={colors.critical}>{error}</AppText> : null}
        <Button title="Delete my account" icon="trash-outline" onPress={confirmDelete} loading={busy} disabled={!ready || busy} />
      </View>
    </Screen>
  );
}
