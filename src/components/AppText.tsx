// AppText — every piece of text in UHP uses this, so fonts and sizes stay
// consistent with the type scale. It also respects the phone's text-size
// accessibility setting.

import { Text, TextProps } from 'react-native';
import { colors, type, TypeVariant } from '../design/tokens';

type Props = TextProps & {
  variant?: TypeVariant;
  color?: string;
  align?: 'left' | 'center' | 'right';
};

export function AppText({ variant = 'body', color = colors.ink, align, style, ...rest }: Props) {
  return (
    <Text
      maxFontSizeMultiplier={1.6}
      style={[type[variant], { color, textAlign: align }, style]}
      {...rest}
    />
  );
}
