// DoseRow — one dose due today: time, medicine, and Taken / Skip buttons.
// Once marked it shows the result with an Undo option.

import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '../../components/AppText';
import { colors, radius, space } from '../../design/tokens';
import { DueDose, formatTime, medTitle } from './schedule';
import { DoseStatus } from './types';

type Props = {
  dose: DueDose;
  late: boolean;
  onMark: (status: DoseStatus | null) => void;
  onOpen?: () => void;
};

export function DoseRow({ dose, late, onMark, onOpen }: Props) {
  const { med, time, log } = dose;
  const title = medTitle(med);
  const loggedAt = log ? new Date(log.logged_at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : '';

  return (
    <View style={styles.row}>
      <Pressable onPress={onOpen} disabled={!onOpen} style={styles.info} accessibilityRole="button" accessibilityLabel={`${title} at ${formatTime(time)}`}>
        <AppText variant="caption" color={late ? colors.critical : colors.inkMuted}>
          {formatTime(time)}
          {late ? ' · Not marked yet' : ''}
        </AppText>
        <AppText variant="bodyStrong">{title}</AppText>
        {med.dose || med.instructions ? (
          <AppText variant="small" color={colors.inkMuted}>
            {[med.dose, med.instructions].filter(Boolean).join(' · ')}
          </AppText>
        ) : null}
      </Pressable>

      {log ? (
        <View style={styles.done}>
          <View style={styles.status}>
            <Ionicons
              name={log.status === 'taken' ? 'checkmark-circle' : 'remove-circle-outline'}
              size={18}
              color={log.status === 'taken' ? colors.success : colors.inkMuted}
            />
            <AppText variant="caption" color={log.status === 'taken' ? colors.success : colors.inkMuted}>
              {log.status === 'taken' ? `Taken ${loggedAt}` : 'Skipped'}
            </AppText>
          </View>
          <Pressable onPress={() => onMark(null)} hitSlop={10} accessibilityRole="button" accessibilityLabel={`Undo ${title}`}>
            <AppText variant="caption" color={colors.accent}>Undo</AppText>
          </Pressable>
        </View>
      ) : (
        <View style={styles.actions}>
          <Pressable
            onPress={() => onMark('taken')}
            style={({ pressed }) => [styles.btn, styles.taken, pressed && { opacity: 0.85 }]}
            accessibilityRole="button"
            accessibilityLabel={`Mark ${title} as taken`}
          >
            <Ionicons name="checkmark" size={18} color={colors.white} />
            <AppText variant="caption" color={colors.white}>Taken</AppText>
          </Pressable>
          <Pressable
            onPress={() => onMark('skipped')}
            style={({ pressed }) => [styles.btn, styles.skip, pressed && { opacity: 0.85 }]}
            accessibilityRole="button"
            accessibilityLabel={`Skip ${title}`}
          >
            <AppText variant="caption" color={colors.inkMuted}>Skip</AppText>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md, paddingHorizontal: space.lg },
  info: { flex: 1, gap: 2 },
  actions: { gap: space.sm, alignItems: 'stretch' },
  btn: {
    minHeight: 40,
    minWidth: 84,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  taken: { backgroundColor: colors.accent },
  skip: { borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.surface },
  done: { alignItems: 'flex-end', gap: space.xs },
  status: { flexDirection: 'row', alignItems: 'center', gap: 4 },
});
