// Layout for medicine screens (today's doses, add, edit, details).

import { Stack } from 'expo-router';
import { colors } from '../../src/design/tokens';

export default function MedsLayout() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }} />;
}
