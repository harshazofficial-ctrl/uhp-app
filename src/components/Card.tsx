// Card — rounded white surface with a soft shadow. Tones:
// "default" (white), "info" (soft blue), "accent" (soft teal).
// Pass onPress to make the whole card tappable.

import { ReactNode } from 'react';
import { Pressable, StyleSheet, View, ViewStyle } from 'react-native';
import { colors, radius, shadow, space } from '../design/tokens';

type Props = {
  children: ReactNode;
  tone?: 'default' | 'info' | 'accent';
  onPress?: () => void;
  accessibilityLabel?: string;
  style?: ViewStyle;
};

const toneColor = {
  default: colors.surface,
  info: colors.infoSoft,
  accent: colors.accentSoft,
};

export function Card({ children, tone = 'default', onPress, accessibilityLabel, style }: Props) {
  const cardStyle = [styles.card, { backgroundColor: toneColor[tone] }, tone !== 'default' && styles.flat, style];

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        style={({ pressed }) => [...cardStyle, pressed && { opacity: 0.9 }]}
      >
        {children}
      </Pressable>
    );
  }
  return <View style={cardStyle}>{children}</View>;
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.card,
    padding: space.lg,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadow,
  },
  flat: { borderColor: 'transparent', shadowOpacity: 0, elevation: 0 },
});
