// ListRow — a tappable row with an icon, title, optional subtitle and an
// optional "Milestone N" badge marking features that are not built yet.

import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, View } from 'react-native';
import { colors, radius, space, touchTarget } from '../design/tokens';
import { AppText } from './AppText';

type Props = {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle?: string;
  milestone?: number; // shows "Soon · M3" when the feature is a placeholder
  onPress: () => void;
  tone?: 'default' | 'critical';
};

export function ListRow({ icon, title, subtitle, milestone, onPress, tone = 'default' }: Props) {
  const iconColor = tone === 'critical' ? colors.critical : colors.accent;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={milestone ? `${title}, coming in milestone ${milestone}` : title}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.background }]}
    >
      <View style={[styles.iconWrap, tone === 'critical' && { backgroundColor: '#FBEAE8' }]}>
        <Ionicons name={icon} size={20} color={iconColor} />
      </View>
      <View style={styles.text}>
        <AppText variant="bodyStrong" color={tone === 'critical' ? colors.critical : colors.ink}>
          {title}
        </AppText>
        {subtitle ? (
          <AppText variant="small" color={colors.inkMuted}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {milestone ? (
        <View style={styles.badge}>
          <AppText variant="caption" color={colors.inkMuted}>
            Soon · M{milestone}
          </AppText>
        </View>
      ) : (
        <Ionicons name="chevron-forward" size={18} color={colors.inkMuted} />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: touchTarget + 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.md,
    paddingHorizontal: space.lg,
  },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { flex: 1, gap: 2 },
  badge: {
    paddingHorizontal: space.sm,
    paddingVertical: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
  },
});
