// Create-account screen.

import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '../../src/components/AppText';
import { Button } from '../../src/components/Button';
import { Card } from '../../src/components/Card';
import { Screen } from '../../src/components/Screen';
import { TextField } from '../../src/components/TextField';
import { colors, space } from '../../src/design/tokens';
import { useAuth } from '../../src/lib/auth';
import { validateEmail, validatePassword } from '../../src/lib/validation';

type Errors = { name?: string | null; email?: string | null; password?: string | null; confirm?: string | null };

export default function SignUp() {
  const { signUp } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [checkEmail, setCheckEmail] = useState(false);

  const onSubmit = async () => {
    setFormError(null);
    const next: Errors = {
      name: name.trim() ? null : 'Please enter your name.',
      email: validateEmail(email),
      password: validatePassword(password),
      confirm: confirm === password ? null : 'Passwords do not match.',
    };
    setErrors(next);
    if (Object.values(next).some(Boolean)) return;

    setLoading(true);
    const result = await signUp(name, email, password);
    setLoading(false);
    if (result.error) {
      setFormError(result.error);
    } else if (result.needsConfirmation) {
      setCheckEmail(true);
    }
    // If no confirmation is needed, the user is signed in and sent to Home.
  };

  if (checkEmail) {
    return (
      <Screen>
        <Card tone="info" style={{ marginTop: space.xxxl, gap: space.md }}>
          <Ionicons name="mail-unread-outline" size={32} color={colors.accent} />
          <AppText variant="title">Check your email</AppText>
          <AppText variant="body">
            We sent a confirmation link to {email.trim()}. Open it, then come back and sign in.
          </AppText>
        </Card>
        <Button title="Back to sign in" onPress={() => router.replace('/sign-in')} />
      </Screen>
    );
  }

  return (
    <Screen>
      <Pressable
        onPress={() => router.back()}
        accessibilityRole="button"
        accessibilityLabel="Go back"
        hitSlop={12}
        style={styles.back}
      >
        <Ionicons name="chevron-back" size={26} color={colors.ink} />
      </Pressable>

      <View style={{ gap: space.xs }}>
        <AppText variant="title">Create your account</AppText>
        <AppText variant="body" color={colors.inkMuted}>
          Keep all your health records in one secure place.
        </AppText>
      </View>

      <View style={styles.form}>
        <TextField
          label="Full name"
          value={name}
          onChangeText={setName}
          error={errors.name}
          autoComplete="name"
          textContentType="name"
          placeholder="Your name"
        />
        <TextField
          label="Email"
          value={email}
          onChangeText={setEmail}
          error={errors.email}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          textContentType="emailAddress"
          placeholder="you@example.com"
        />
        <TextField
          label="Password"
          value={password}
          onChangeText={setPassword}
          error={errors.password}
          secureTextEntry
          autoComplete="new-password"
          textContentType="newPassword"
          placeholder="At least 8 characters"
        />
        <TextField
          label="Confirm password"
          value={confirm}
          onChangeText={setConfirm}
          error={errors.confirm}
          secureTextEntry
          textContentType="newPassword"
          placeholder="Type it again"
          onSubmitEditing={onSubmit}
        />
        {formError ? (
          <AppText variant="small" color={colors.critical} accessibilityLiveRegion="polite">
            {formError}
          </AppText>
        ) : null}
        <Button title="Create account" onPress={onSubmit} loading={loading} />
      </View>

      <AppText variant="caption" color={colors.inkMuted} align="center">
        Your data is private to you. UHP does not diagnose or replace your doctor.
      </AppText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  back: { width: 44, height: 44, justifyContent: 'center' },
  form: { gap: space.lg },
});
