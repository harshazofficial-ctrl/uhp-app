// ToggleRow — a switch with a title and explanation (used for consents).

import { StyleSheet, Switch, View } from 'react-native';
import { colors, space } from '../design/tokens';
import { AppText } from './AppText';

type Props = {
  title: string;
  description: string;
  value: boolean;
  onChange: (value: boolean) => void;
  required?: boolean;
  disabled?: boolean;
};

export function ToggleRow({ title, description, value, onChange, required, disabled }: Props) {
  return (
    <View style={styles.row}>
      <View style={styles.text}>
        <AppText variant="bodyStrong">
          {title}
          {required ? <AppText variant="caption" color={colors.critical}>  Required</AppText> : null}
        </AppText>
        <AppText variant="small" color={colors.inkMuted}>
          {description}
        </AppText>
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        disabled={disabled}
        accessibilityLabel={title}
        trackColor={{ false: colors.border, true: colors.accent }}
        thumbColor={colors.white}
        ios_backgroundColor={colors.border}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md, paddingHorizontal: space.lg },
  text: { flex: 1, gap: 2 },
});
