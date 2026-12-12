// Medical history — conditions, allergies, surgeries, family history and
// hospital stays. Pick a type with the chips, see the list, add or remove.
// Everything here is entered by the user (never guessed by AI).

import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '../../src/components/AppText';
import { Button } from '../../src/components/Button';
import { Card } from '../../src/components/Card';
import { ChipGroup } from '../../src/components/ChipGroup';
import { EmptyState } from '../../src/components/EmptyState';
import { Screen } from '../../src/components/Screen';
import { ScreenHeader } from '../../src/components/ScreenHeader';
import { TextField } from '../../src/components/TextField';
import { colors, radius, space } from '../../src/design/tokens';
import { checkPastDate, formatDate } from '../../src/lib/dates';
import { useProfile } from '../../src/lib/profile';
import { ConditionKind, KIND_LABELS, MedicalCondition } from '../../src/lib/types';

const KINDS: ConditionKind[] = ['condition', 'allergy', 'surgery', 'family_history', 'hospitalisation'];

type Severity = 'mild' | 'moderate' | 'severe';
type Status = 'active' | 'resolved';

export default function MedicalHistory() {
  const params = useLocalSearchParams<{ kind?: string }>();
  const initialKind = KINDS.includes(params.kind as ConditionKind) ? (params.kind as ConditionKind) : 'condition';
  const { conditions, addCondition, deleteCondition } = useProfile();

  const [kind, setKind] = useState<ConditionKind>(initialKind);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [details, setDetails] = useState('');
  const [date, setDate] = useState('');
  const [severity, setSeverity] = useState<Severity | null>(null);
  const [status, setStatus] = useState<Status | null>('active');
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [saving, setSaving] = useState(false);

  const items = conditions.filter((c) => c.kind === kind);
  const label = KIND_LABELS[kind];

  const resetForm = () => {
    setName('');
    setDetails('');
    setDate('');
    setSeverity(null);
    setStatus('active');
    setErrors({});
  };

  const onAdd = async () => {
    const next = {
      name: name.trim() ? null : `Please enter the ${label.singular}.`,
      date: checkPastDate(date, 'Date'),
      form: null as string | null,
    };
    setErrors(next);
    if (next.name || next.date) return;
    setSaving(true);
    const err = await addCondition({
      kind,
      name: name.trim(),
      details: details.trim() || null,
      occurred_on: date.trim() || null,
      severity: kind === 'allergy' ? severity : null,
      status: kind === 'condition' ? status : null,
    });
    setSaving(false);
    if (err) {
      setErrors({ ...next, form: err });
      return;
    }
    resetForm();
    setAdding(false);
  };

  const onDelete = (item: MedicalCondition) =>
    Alert.alert(`Remove "${item.name}"?`, 'This removes it from your medical history.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          const err = await deleteCondition(item.id);
          if (err) Alert.alert('Could not remove', err);
        },
      },
    ]);

  return (
    <Screen>
      <ScreenHeader title="Medical history" subtitle="Conditions, allergies, surgeries and family history." />

      <ChipGroup
        options={KINDS.map((k) => ({
          value: k,
          label: `${KIND_LABELS[k].title} (${conditions.filter((c) => c.kind === k).length})`,
        }))}
        value={kind}
        onChange={(v) => {
          if (v) {
            setKind(v);
            setAdding(false);
            resetForm();
          }
        }}
        allowClear={false}
      />

      {items.length === 0 && !adding ? (
        <EmptyState
          icon={label.icon as keyof typeof Ionicons.glyphMap}
          title={`No ${label.title.toLowerCase()} added`}
          body={kind === 'allergy' ? 'Allergies appear on your Emergency Card, so doctors can see them quickly.' : 'Add anything you want to keep a record of.'}
        />
      ) : null}

      {items.map((item) => (
        <Card key={item.id} style={styles.item}>
          <View style={{ flex: 1, gap: 2 }}>
            <AppText variant="bodyStrong">{item.name}</AppText>
            {item.details ? <AppText variant="small" color={colors.inkMuted}>{item.details}</AppText> : null}
            <View style={styles.meta}>
              {item.severity ? <Tag text={item.severity} tone={item.severity === 'severe' ? 'critical' : 'muted'} /> : null}
              {item.status ? <Tag text={item.status} tone={item.status === 'active' ? 'accent' : 'muted'} /> : null}
              {item.occurred_on ? <AppText variant="caption" color={colors.inkMuted}>{formatDate(item.occurred_on)}</AppText> : null}
            </View>
          </View>
          <Pressable onPress={() => onDelete(item)} accessibilityRole="button" accessibilityLabel={`Remove ${item.name}`} hitSlop={10} style={styles.delete}>
            <Ionicons name="trash-outline" size={20} color={colors.inkMuted} />
          </Pressable>
        </Card>
      ))}

      {adding ? (
        <Card style={{ gap: space.lg }}>
          <AppText variant="heading">Add {label.singular}</AppText>
          <TextField
            label={kind === 'allergy' ? 'Allergic to' : kind === 'family_history' ? 'Condition and relative' : 'Name'}
            value={name}
            onChangeText={setName}
            error={errors.name}
            placeholder={PLACEHOLDERS[kind]}
          />
          {kind === 'allergy' ? (
            <ChipGroup
              label="Severity (optional)"
              options={[
                { value: 'mild', label: 'Mild' },
                { value: 'moderate', label: 'Moderate' },
                { value: 'severe', label: 'Severe' },
              ]}
              value={severity}
              onChange={setSeverity}
            />
          ) : null}
          {kind === 'condition' ? (
            <ChipGroup
              label="Status"
              options={[
                { value: 'active', label: 'Ongoing' },
                { value: 'resolved', label: 'Resolved' },
              ]}
              value={status}
              onChange={setStatus}
            />
          ) : null}
          {kind !== 'family_history' ? (
            <TextField
              label="Date (optional, YYYY-MM-DD)"
              value={date}
              onChangeText={setDate}
              error={errors.date}
              placeholder="2021-08-15"
              keyboardType="numbers-and-punctuation"
              maxLength={10}
            />
          ) : null}
          <TextField
            label="Notes (optional)"
            value={details}
            onChangeText={setDetails}
            placeholder={kind === 'allergy' ? 'e.g. causes rash and swelling' : 'Anything worth remembering'}
            multiline
            style={{ minHeight: 80, paddingTop: 14, textAlignVertical: 'top' }}
          />
          {errors.form ? <AppText variant="small" color={colors.critical}>{errors.form}</AppText> : null}
          <Button title="Save" onPress={onAdd} loading={saving} />
          <Button
            title="Cancel"
            variant="ghost"
            onPress={() => {
              resetForm();
              setAdding(false);
            }}
          />
        </Card>
      ) : (
        <Button title={`Add ${label.singular}`} icon="add" variant="secondary" onPress={() => setAdding(true)} />
      )}

      <AppText variant="caption" color={colors.inkMuted} align="center">
        This is your own record. Always confirm medical details with your doctor.
      </AppText>
    </Screen>
  );
}

const PLACEHOLDERS: Record<ConditionKind, string> = {
  condition: 'e.g. Type 2 diabetes',
  allergy: 'e.g. Penicillin, peanuts',
  surgery: 'e.g. Appendix removal',
  family_history: 'e.g. Heart disease (father)',
  hospitalisation: 'e.g. Dengue fever, 4 days',
};

function Tag({ text, tone }: { text: string; tone: 'accent' | 'critical' | 'muted' }) {
  const color = tone === 'critical' ? colors.critical : tone === 'accent' ? colors.accent : colors.inkMuted;
  const bg = tone === 'critical' ? '#FBEAE8' : tone === 'accent' ? colors.accentSoft : colors.background;
  return (
    <View style={{ paddingHorizontal: space.sm, paddingVertical: 2, borderRadius: radius.pill, backgroundColor: bg }}>
      <AppText variant="caption" color={color} style={{ textTransform: 'capitalize' }}>
        {text}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  item: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm, marginTop: space.xs },
  delete: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
});
