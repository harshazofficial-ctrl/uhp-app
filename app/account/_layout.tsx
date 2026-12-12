// Layout for account screens (personal info, medical history,
// emergency card, privacy). Only reachable when signed in + consented.

import { Stack } from 'expo-router';
import { colors } from '../../src/design/tokens';

export default function AccountLayout() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }} />;
}
