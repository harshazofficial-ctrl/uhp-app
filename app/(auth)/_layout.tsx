// Layout for the signed-out screens. Sign-in is listed first, so it is
// the screen a signed-out user lands on.

import { Stack } from 'expo-router';
import { colors } from '../../src/design/tokens';

export default function AuthLayout() {
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
      <Stack.Screen name="sign-in" />
      <Stack.Screen name="sign-up" />
      <Stack.Screen name="forgot-password" />
    </Stack>
  );
}
