// Section — a heading with its content underneath. "grouped" wraps the
// children in one white card with dividers (used for lists of rows).

import { Children, Fragment, ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { colors, radius, shadow, space } from '../design/tokens';
import { AppText } from './AppText';

type Props = {
  title?: string;
  children: ReactNode;
  grouped?: boolean;
};

export function Section({ title, children, grouped }: Props) {
  const items = Children.toArray(children);
  return (
    <View style={styles.section}>
      {title ? (
        <AppText variant="heading" accessibilityRole="header">
          {title}
        </AppText>
      ) : null}
      {grouped ? (
        <View style={styles.group}>
          {items.map((child, i) => (
            <Fragment key={i}>
              {i > 0 ? <View style={styles.divider} /> : null}
              {child}
            </Fragment>
          ))}
        </View>
      ) : (
        children
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: space.md },
  group: {
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    ...shadow,
  },
  divider: { height: 1, backgroundColor: colors.border, marginLeft: 68 },
});
