// Layout for record screens (add details, view / edit a record).

import { Stack } from 'expo-router';
import { colors } from '../../src/design/tokens';

export default function RecordsLayout() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }} />;
}
