// Screen — the standard page wrapper: safe area (notch), off-white
// background, side padding, scrolling and keyboard handling.

import { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, space } from '../design/tokens';

type Props = {
  children: ReactNode;
  scroll?: boolean;
  // extra space at the bottom so content never hides behind the + button
  bottomInset?: number;
};

export function Screen({ children, scroll = true, bottomInset = space.xxxl }: Props) {
  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {scroll ? (
          <ScrollView
            contentContainerStyle={[styles.content, { paddingBottom: bottomInset }]}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {children}
          </ScrollView>
        ) : (
          <View style={[styles.content, styles.flex]}>{children}</View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  content: {
    paddingHorizontal: space.screen,
    paddingTop: space.lg,
    gap: space.xl,
  },
});
