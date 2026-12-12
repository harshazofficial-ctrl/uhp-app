// Forgot-password screen. Sends a reset email through Supabase.
// Note: in Milestone 1 the reset link opens in the browser. Opening it
// straight inside the app is added before launch (Milestone 7).

import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { AppText } from '../../src/components/AppText';
import { Button } from '../../src/components/Button';
import { Card } from '../../src/components/Card';
import { Screen } from '../../src/components/Screen';
import { TextField } from '../../src/components/TextField';
import { colors, space } from '../../src/design/tokens';
import { useAuth } from '../../src/lib/auth';
import { validateEmail } from '../../src/lib/validation';

export default function ForgotPassword() {
  const { resetPassword } = useAuth();
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);

  const onSubmit = async () => {
    const eErr = validateEmail(email);
    setError(eErr);
    if (eErr) return;
    setLoading(true);
    const err = await resetPassword(email);
    setLoading(false);
    if (err) setError(err);
    else setSent(true);
  };

  return (
    <Screen>
      <Pressable
        onPress={() => router.back()}
        accessibilityRole="button"
        accessibilityLabel="Go back"
        hitSlop={12}
        style={{ width: 44, height: 44, justifyContent: 'center' }}
      >
        <Ionicons name="chevron-back" size={26} color={colors.ink} />
      </Pressable>

      <View style={{ gap: space.xs }}>
        <AppText variant="title">Reset your password</AppText>
        <AppText variant="body" color={colors.inkMuted}>
          Enter your email and we will send you a reset link.
        </AppText>
      </View>

      {sent ? (
        <Card tone="info" style={{ gap: space.sm }}>
          <AppText variant="bodyStrong">Email sent</AppText>
          <AppText variant="body">If an account exists for {email.trim()}, a reset link is on its way.</AppText>
        </Card>
      ) : (
        <View style={{ gap: space.lg }}>
          <TextField
            label="Email"
            value={email}
            onChangeText={setEmail}
            error={error}
            autoCapitalize="none"
            keyboardType="email-address"
            textContentType="emailAddress"
            placeholder="you@example.com"
            onSubmitEditing={onSubmit}
          />
          <Button title="Send reset link" onPress={onSubmit} loading={loading} />
        </View>
      )}
    </Screen>
  );
}
