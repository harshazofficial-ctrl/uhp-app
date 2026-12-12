// WaterCard — today's water with a progress bar and one-tap buttons.

import { router } from 'expo-router';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '../../components/AppText';
import { Card } from '../../components/Card';
import { colors, radius, space } from '../../design/tokens';

type Props = {
  totalMl: number;
  goalMl: number;
  onAdd: (ml: number) => Promise<string | null>;
  showDetails?: boolean;
};

const litres = (ml: number) => `${(ml / 1000).toLocaleString(undefined, { maximumFractionDigits: 2 })} L`;

export function WaterCard({ totalMl, goalMl, onAdd, showDetails = true }: Props) {
  const pct = Math.min(1, goalMl ? totalMl / goalMl : 0);

  async function add(ml: number) {
    const err = await onAdd(ml);
    if (err) Alert.alert('Not saved', err);
  }

  return (
    <Card style={{ gap: space.md }}>
      <View style={styles.head}>
        <View style={{ flex: 1 }}>
          <AppText variant="caption" color={colors.inkMuted}>Water today</AppText>
          <AppText variant="heading">
            {litres(totalMl)} <AppText variant="body" color={colors.inkMuted}>of {litres(goalMl)}</AppText>
          </AppText>
        </View>
        {showDetails ? (
          <Pressable onPress={() => router.push('/track/water')} hitSlop={10} accessibilityRole="button">
            <AppText variant="caption" color={colors.accent}>Details</AppText>
          </Pressable>
        ) : null}
      </View>

      <View
        style={styles.track}
        accessibilityRole="progressbar"
        accessibilityValue={{ min: 0, max: goalMl, now: Math.min(totalMl, goalMl) }}
      >
        <View style={[styles.fill, { width: `${pct * 100}%` }]} />
      </View>
      {totalMl >= goalMl && goalMl > 0 ? (
        <AppText variant="small" color={colors.success}>Daily goal reached.</AppText>
      ) : null}

      <View style={styles.buttons}>
        {[150, 250, 500].map((ml) => (
          <Pressable
            key={ml}
            onPress={() => add(ml)}
            style={({ pressed }) => [styles.btn, pressed && { opacity: 0.8 }]}
            accessibilityRole="button"
            accessibilityLabel={`Add ${ml} millilitres of water`}
          >
            <AppText variant="bodyStrong" color={colors.accent}>+{ml} ml</AppText>
          </Pressable>
        ))}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'flex-start' },
  track: { height: 12, borderRadius: radius.pill, backgroundColor: colors.border, overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: colors.accent, borderRadius: radius.pill },
  buttons: { flexDirection: 'row', gap: space.sm },
  btn: {
    flex: 1,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: colors.accent,
    backgroundColor: colors.accentSoft,
  },
});
