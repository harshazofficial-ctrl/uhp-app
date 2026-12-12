// Sign-in screen.

import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText } from '../../src/components/AppText';
import { Button } from '../../src/components/Button';
import { Screen } from '../../src/components/Screen';
import { TextField } from '../../src/components/TextField';
import { colors, radius, space } from '../../src/design/tokens';
import { useAuth } from '../../src/lib/auth';
import { validateEmail } from '../../src/lib/validation';

export default function SignIn() {
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const onSubmit = async () => {
    setFormError(null);
    const eErr = validateEmail(email);
    setEmailError(eErr);
    if (eErr) return;
    if (!password) {
      setFormError('Please enter your password.');
      return;
    }
    setLoading(true);
    const error = await signIn(email, password);
    setLoading(false);
    if (error) setFormError(error);
    // On success the root layout switches to the tabs automatically.
  };

  return (
    <Screen>
      <View style={styles.brand}>
        <View style={styles.logo}>
          <Ionicons name="heart-circle" size={40} color={colors.accent} />
        </View>
        <AppText variant="display">UHP</AppText>
        <AppText variant="body" color={colors.inkMuted}>
          Your Universal Health Partner
        </AppText>
      </View>

      <View style={styles.form}>
        <AppText variant="title">Welcome back</AppText>
        <TextField
          label="Email"
          value={email}
          onChangeText={setEmail}
          error={emailError}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          textContentType="emailAddress"
          placeholder="you@example.com"
          returnKeyType="next"
        />
        <TextField
          label="Password"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete="password"
          textContentType="password"
          placeholder="Your password"
          returnKeyType="go"
          onSubmitEditing={onSubmit}
        />
        {formError ? (
          <AppText variant="small" color={colors.critical} accessibilityLiveRegion="polite">
            {formError}
          </AppText>
        ) : null}
        <Button title="Sign in" onPress={onSubmit} loading={loading} />
        <Button title="Forgot password?" variant="ghost" onPress={() => router.push('/forgot-password')} />
      </View>

      <View style={styles.footer}>
        <AppText variant="body" color={colors.inkMuted} align="center">
          New to UHP?
        </AppText>
        <Button title="Create an account" variant="secondary" onPress={() => router.push('/sign-up')} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  brand: { alignItems: 'center', gap: space.xs, marginTop: space.xxl },
  logo: {
    width: 72,
    height: 72,
    borderRadius: radius.pill,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space.sm,
  },
  form: { gap: space.lg },
  footer: { gap: space.md, marginTop: space.lg },
});
