// Layout for tracking screens (log, metric details, water).

import { Stack } from 'expo-router';
import { colors } from '../../src/design/tokens';

export default function TrackLayout() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }} />;
}
