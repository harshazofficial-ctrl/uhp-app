// Layout for the health timeline screens.

import { Stack } from 'expo-router';
import { colors } from '../../src/design/tokens';

export default function TimelineLayout() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }} />;
}
