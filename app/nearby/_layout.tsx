// Layout for the Nearby care screen.

import { Stack } from 'expo-router';
import { colors } from '../../src/design/tokens';

export default function NearbyLayout() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }} />;
}
