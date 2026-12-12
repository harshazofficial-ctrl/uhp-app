// Labels that tell the user where each piece of information comes from:
// their own checked data, an AI explanation, or general information.
// Plus the "how much attention" card used under AI explanations.

import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, View } from 'react-native';
import { AppText } from '../../components/AppText';
import { colors, radius, space } from '../../design/tokens';
import { Attention } from './api';

type Kind = 'verified' | 'ai' | 'general';

const LABEL: Record<Kind, { text: string; icon: keyof typeof Ionicons.glyphMap; color: string; bg: string }> = {
  verified: { text: 'Checked by you', icon: 'checkmark-circle', color: colors.success, bg: colors.successSoft },
  ai: { text: 'AI explanation', icon: 'sparkles', color: colors.accent, bg: colors.accentSoft },
  general: { text: 'General information', icon: 'book-outline', color: colors.inkMuted, bg: colors.border },
};

export function SourceTag({ kind }: { kind: Kind }) {
  const l = LABEL[kind];
  return (
    <View style={[styles.tag, { backgroundColor: l.bg }]} accessibilityLabel={l.text}>
      <Ionicons name={l.icon} size={14} color={l.color} />
      <AppText variant="caption" color={l.color}>{l.text}</AppText>
    </View>
  );
}

export function AttentionCard({ attention, reason }: { attention: Attention; reason: string }) {
  const map = {
    routine: {
      icon: 'calendar-outline' as const,
      title: 'Share at your usual check-up',
      color: colors.ink,
      bg: colors.surface,
    },
    discuss_with_doctor: {
      icon: 'chatbubbles-outline' as const,
      title: 'Worth discussing with your doctor',
      color: colors.warning,
      bg: colors.warningSoft,
    },
    contact_doctor_soon: {
      icon: 'alert-circle' as const,
      title: 'Contact your doctor soon',
      color: colors.critical,
      bg: colors.criticalSoft,
    },
  }[attention];
  return (
    <View style={[styles.attention, { backgroundColor: map.bg, borderColor: map.color === colors.ink ? colors.border : map.color }]}>
      <Ionicons name={map.icon} size={22} color={map.color} />
      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="bodyStrong" color={map.color}>{map.title}</AppText>
        {reason ? <AppText variant="small">{reason}</AppText> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    paddingHorizontal: space.sm,
    paddingVertical: 2,
    borderRadius: radius.pill,
  },
  attention: {
    flexDirection: 'row',
    gap: space.md,
    padding: space.lg,
    borderRadius: radius.card,
    borderWidth: 1,
  },
});
