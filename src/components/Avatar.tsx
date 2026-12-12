// Avatar — circle with the user's initials (photo upload comes later).

import { StyleSheet, View } from 'react-native';
import { colors, radius } from '../design/tokens';
import { AppText } from './AppText';

export function Avatar({ initials, size = 48 }: { initials: string; size?: number }) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.circle, { width: size, height: size }]}
    >
      <AppText variant={size > 56 ? 'title' : 'bodyStrong'} color={colors.accent}>
        {initials}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  circle: {
    borderRadius: radius.pill,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
