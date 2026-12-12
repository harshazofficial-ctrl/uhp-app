// One record in a list: type icon, name, date and place.

import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '../../components/AppText';
import { colors, radius, space } from '../../design/tokens';
import { formatDate } from '../../lib/dates';
import { categoryIcon, categoryLabel, HealthDocument } from './types';

export function DocumentRow({ doc }: { doc: HealthDocument }) {
  const meta = [doc.doc_date ? formatDate(doc.doc_date) : null, doc.provider_name || doc.doctor_name].filter(Boolean).join(' · ');
  return (
    <Pressable
      onPress={() => router.push(`/records/${doc.id}`)}
      accessibilityRole="button"
      accessibilityLabel={`${doc.title}, ${categoryLabel(doc.category)}${meta ? ', ' + meta : ''}`}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.background }]}
    >
      <View style={styles.icon}>
        <Ionicons name={categoryIcon(doc.category) as keyof typeof Ionicons.glyphMap} size={20} color={colors.accent} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="bodyStrong" numberOfLines={1}>{doc.title}</AppText>
        <AppText variant="small" color={colors.inkMuted} numberOfLines={1}>
          {categoryLabel(doc.category)}{meta ? ` · ${meta}` : ''}
        </AppText>
      </View>
      {doc.mime_type === 'application/pdf' ? (
        <AppText variant="caption" color={colors.inkMuted}>PDF</AppText>
      ) : null}
      <Ionicons name="chevron-forward" size={18} color={colors.inkMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md, paddingHorizontal: space.lg, minHeight: 64 },
  icon: { width: 40, height: 40, borderRadius: radius.pill, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
});
