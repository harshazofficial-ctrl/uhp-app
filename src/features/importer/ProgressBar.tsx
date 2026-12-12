// Simple progress bar.

import { View } from 'react-native';
import { colors, radius } from '../../design/tokens';

export function ProgressBar({ done, total }: { done: number; total: number }) {
  const pct = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0;
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: pct }}
      style={{ height: 10, borderRadius: radius.pill, backgroundColor: colors.border, overflow: 'hidden' }}
    >
      <View style={{ width: `${pct}%`, height: '100%', backgroundColor: colors.accent }} />
    </View>
  );
}
