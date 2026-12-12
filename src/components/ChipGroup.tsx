// ChipGroup — pick one option from a row of rounded chips
// (blood group, gender, severity...). Tap the selected chip again to clear it.

import { Pressable, StyleSheet, View } from 'react-native';
import { colors, radius, space } from '../design/tokens';
import { AppText } from './AppText';

type Option<T extends string> = { value: T; label: string };

type Props<T extends string> = {
  label?: string;
  options: Option<T>[];
  value: T | null;
  onChange: (value: T | null) => void;
  allowClear?: boolean;
};

export function ChipGroup<T extends string>({ label, options, value, onChange, allowClear = true }: Props<T>) {
  return (
    <View style={styles.wrap}>
      {label ? (
        <AppText variant="caption" color={colors.inkMuted}>
          {label}
        </AppText>
      ) : null}
      <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel={label}>
        {options.map((opt) => {
          const selected = opt.value === value;
          return (
            <Pressable
              key={opt.value}
              onPress={() => onChange(selected && allowClear ? null : opt.value)}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              accessibilityLabel={opt.label}
              style={[styles.chip, selected && styles.chipSelected]}
            >
              <AppText variant="small" color={selected ? colors.accent : colors.ink} style={selected ? styles.bold : undefined}>
                {opt.label}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.xs },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: {
    minHeight: 44,
    paddingHorizontal: space.lg,
    justifyContent: 'center',
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipSelected: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  bold: { fontWeight: '600' },
});
