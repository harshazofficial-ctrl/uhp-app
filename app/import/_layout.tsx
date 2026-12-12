// Layout for bulk import screens (gallery scan, many files).

import { Stack } from 'expo-router';
import { colors } from '../../src/design/tokens';

export default function ImportLayout() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }} />;
}
