// Layout for lab test screens (results over time + AI explanation).

import { Stack } from 'expo-router';
import { colors } from '../../src/design/tokens';

export default function LabsLayout() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }} />;
}
