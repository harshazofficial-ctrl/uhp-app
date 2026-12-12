// StatCard — a small dashboard tile (Steps, Sleep, Water...).
// When there is no real data it says "No data yet" — UHP never shows
// made-up health numbers.

import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, View } from 'react-native';
import { colors, radius, space } from '../design/tokens';
import { AppText } from './AppText';
import { Card } from './Card';

type Props = {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value?: string | null;
  hint?: string;
  onPress?: () => void;
};

export function StatCard({ icon, label, value, hint, onPress }: Props) {
  const hasData = value !== null && value !== undefined && value !== '';
  return (
    <Card
      onPress={onPress}
      accessibilityLabel={`${label}: ${hasData ? value : 'no data yet'}`}
      style={styles.card}
    >
      <View style={styles.iconWrap}>
        <Ionicons name={icon} size={20} color={colors.accent} />
      </View>
      <AppText variant="caption" color={colors.inkMuted}>
        {label}
      </AppText>
      <AppText variant={hasData ? 'heading' : 'small'} color={hasData ? colors.ink : colors.inkMuted}>
        {hasData ? value : 'No data yet'}
      </AppText>
      {hint ? (
        <AppText variant="caption" color={colors.inkMuted}>
          {hint}
        </AppText>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { flex: 1, minWidth: 150, gap: space.xs },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space.xs,
  },
});
