// MedForm — add / edit a medicine. Used by "Add medicine", "Add from a
// prescription" (pre-filled, marked as suggestions) and "Edit".

import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '../../components/AppText';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { ChipGroup } from '../../components/ChipGroup';
import { Section } from '../../components/Section';
import { TextField } from '../../components/TextField';
import { ToggleRow } from '../../components/ToggleRow';
import { colors, radius, space } from '../../design/tokens';
import { isValidISODate } from '../../lib/dates';
import { addDays, formatTime, isValidTime, localISO, PRESET_TIMES, sortTimes } from './schedule';
import { DAY_LABELS, FORM_OPTIONS, MedForm as MedFormType, MedInput } from './types';

type Often = 'daily' | 'days' | 'as_needed';

type Props = {
  initial?: Partial<MedInput>;
  suggestedNote?: string | null; // shown when values came from a prescription
  submitLabel: string;
  saving: boolean;
  onSubmit: (input: MedInput) => void;
};

const DURATIONS = [
  { value: '5', label: '5 days' },
  { value: '7', label: '1 week' },
  { value: '14', label: '2 weeks' },
  { value: '30', label: '1 month' },
];

export function MedForm({ initial, suggestedNote, submitLabel, saving, onSubmit }: Props) {
  const [name, setName] = useState(initial?.name ?? '');
  const [strength, setStrength] = useState(initial?.strength ?? '');
  const [form, setForm] = useState<MedFormType | null>(initial?.form ?? null);
  const [dose, setDose] = useState(initial?.dose ?? '');
  const [instructions, setInstructions] = useState(initial?.instructions ?? '');
  const [often, setOften] = useState<Often>(
    initial?.as_needed ? 'as_needed' : initial?.days && initial.days.length < 7 ? 'days' : 'daily',
  );
  const [days, setDays] = useState<number[]>(initial?.days ?? [2, 3, 4, 5, 6]);
  const [times, setTimes] = useState<string[]>(sortTimes(initial?.times?.length ? initial.times : ['08:00']));
  const [customTime, setCustomTime] = useState('');
  const [startDate, setStartDate] = useState(initial?.start_date ?? localISO());
  const [endDate, setEndDate] = useState(initial?.end_date ?? '');
  const [reminders, setReminders] = useState(initial?.reminders ?? true);
  const [errors, setErrors] = useState<Record<string, string>>({});

  function toggleTime(t: string) {
    setTimes((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : sortTimes([...prev, t])));
  }

  function addCustomTime() {
    const t = customTime.trim().replace('.', ':');
    const normal = /^\d:\d\d$/.test(t) ? `0${t}` : t;
    if (!isValidTime(normal)) {
      setErrors((e) => ({ ...e, time: 'Use 24-hour time, e.g. 07:30 or 22:00.' }));
      return;
    }
    if (times.length >= 8) {
      setErrors((e) => ({ ...e, time: 'Up to 8 times a day.' }));
      return;
    }
    setErrors(({ time: _t, ...rest }) => rest);
    setTimes((prev) => sortTimes([...prev, normal]));
    setCustomTime('');
  }

  function toggleDay(d: number) {
    setDays((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d].sort()));
  }

  function setDuration(daysCount: string | null) {
    if (!daysCount) {
      setEndDate('');
      return;
    }
    const start = isValidISODate(startDate) ? startDate : localISO();
    setEndDate(addDays(start, Number(daysCount) - 1));
  }

  function submit() {
    const e: Record<string, string> = {};
    if (!name.trim()) e.name = 'Enter the medicine name.';
    if (often !== 'as_needed' && times.length === 0) e.time = 'Choose at least one time.';
    if (often === 'days' && days.length === 0) e.days = 'Choose at least one day.';
    if (!isValidISODate(startDate)) e.start = 'Use the format YYYY-MM-DD.';
    if (endDate.trim() && !isValidISODate(endDate.trim())) e.end = 'Use the format YYYY-MM-DD, or leave empty.';
    else if (endDate.trim() && endDate.trim() < startDate) e.end = 'The end date is before the start date.';
    setErrors(e);
    if (Object.keys(e).length) return;

    onSubmit({
      name: name.trim(),
      strength: strength.trim() || null,
      form,
      dose: dose.trim() || null,
      instructions: instructions.trim() || null,
      as_needed: often === 'as_needed',
      times: often === 'as_needed' ? [] : times,
      days: often === 'days' && days.length < 7 ? days : null,
      start_date: startDate,
      end_date: endDate.trim() || null,
      reminders: often === 'as_needed' ? false : reminders,
      source_item_id: initial?.source_item_id ?? null,
      document_id: initial?.document_id ?? null,
    });
  }

  const durationValue =
    endDate && isValidISODate(startDate)
      ? DURATIONS.find((d) => addDays(startDate, Number(d.value) - 1) === endDate)?.value ?? null
      : null;
  const hasErrors = Object.keys(errors).length > 0;

  return (
    <View style={{ gap: space.xl }}>
      {suggestedNote ? (
        <Card tone="info" style={{ gap: space.xs }}>
          <AppText variant="bodyStrong">Please check these details</AppText>
          <AppText variant="small">{suggestedNote}</AppText>
        </Card>
      ) : null}

      <Section title="Medicine">
        <TextField label="Name *" value={name} onChangeText={setName} placeholder="e.g. Metformin" error={errors.name} maxLength={200} autoCapitalize="words" />
        <TextField label="Strength" value={strength} onChangeText={setStrength} placeholder="e.g. 500 mg" maxLength={100} />
        <ChipGroup label="Type" options={FORM_OPTIONS} value={form} onChange={setForm} />
        <TextField label="Dose each time" value={dose} onChangeText={setDose} placeholder="e.g. 1 tablet, 5 ml" maxLength={100} />
        <TextField
          label="Instructions"
          value={instructions}
          onChangeText={setInstructions}
          placeholder="e.g. after food"
          maxLength={500}
          multiline
          style={{ minHeight: 72, paddingTop: space.md }}
        />
      </Section>

      <Section title="When">
        <ChipGroup<Often>
          label="How often"
          allowClear={false}
          options={[
            { value: 'daily', label: 'Every day' },
            { value: 'days', label: 'Some days' },
            { value: 'as_needed', label: 'Only when needed' },
          ]}
          value={often}
          onChange={(v) => v && setOften(v)}
        />

        {often === 'days' ? (
          <View style={{ gap: space.xs }}>
            <AppText variant="caption" color={colors.inkMuted}>Days</AppText>
            <View style={styles.chips}>
              {DAY_LABELS.map((label, i) => {
                const d = i + 1;
                const on = days.includes(d);
                return (
                  <Pressable
                    key={label}
                    onPress={() => toggleDay(d)}
                    style={[styles.chip, on && styles.chipOn]}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: on }}
                    accessibilityLabel={label}
                  >
                    <AppText variant="small" color={on ? colors.accent : colors.ink}>{label}</AppText>
                  </Pressable>
                );
              })}
            </View>
            {errors.days ? <AppText variant="caption" color={colors.critical}>{errors.days}</AppText> : null}
          </View>
        ) : null}

        {often !== 'as_needed' ? (
          <View style={{ gap: space.sm }}>
            <AppText variant="caption" color={colors.inkMuted}>Times</AppText>
            <View style={styles.chips}>
              {PRESET_TIMES.map((p) => {
                const on = times.includes(p.time);
                return (
                  <Pressable
                    key={p.time}
                    onPress={() => toggleTime(p.time)}
                    style={[styles.chip, on && styles.chipOn]}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: on }}
                    accessibilityLabel={`${p.label} ${formatTime(p.time)}`}
                  >
                    <AppText variant="small" color={on ? colors.accent : colors.ink}>
                      {p.label} · {formatTime(p.time)}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>

            {times.filter((t) => !PRESET_TIMES.some((p) => p.time === t)).length ? (
              <View style={styles.chips}>
                {times
                  .filter((t) => !PRESET_TIMES.some((p) => p.time === t))
                  .map((t) => (
                    <Pressable
                      key={t}
                      onPress={() => toggleTime(t)}
                      style={[styles.chip, styles.chipOn, styles.removable]}
                      accessibilityRole="button"
                      accessibilityLabel={`Remove ${formatTime(t)}`}
                    >
                      <AppText variant="small" color={colors.accent}>{formatTime(t)}</AppText>
                      <Ionicons name="close" size={16} color={colors.accent} />
                    </Pressable>
                  ))}
              </View>
            ) : null}

            <View style={styles.customRow}>
              <View style={{ flex: 1 }}>
                <TextField
                  label="Another time (24-hour)"
                  value={customTime}
                  onChangeText={setCustomTime}
                  placeholder="e.g. 07:30"
                  keyboardType="numbers-and-punctuation"
                  maxLength={5}
                  onSubmitEditing={addCustomTime}
                />
              </View>
              <View style={{ paddingTop: 22 }}>
                <Button title="Add" variant="secondary" onPress={addCustomTime} />
              </View>
            </View>
            {errors.time ? <AppText variant="caption" color={colors.critical}>{errors.time}</AppText> : null}
          </View>
        ) : (
          <AppText variant="small" color={colors.inkMuted}>
            No reminders for "only when needed" medicines. You can note each dose you take from the Medicines screen.
          </AppText>
        )}
      </Section>

      <Section title="For how long">
        <TextField label="Start date" value={startDate} onChangeText={setStartDate} placeholder="YYYY-MM-DD" error={errors.start} maxLength={10} keyboardType="numbers-and-punctuation" />
        <ChipGroup label="Duration (sets the end date)" options={DURATIONS} value={durationValue} onChange={setDuration} />
        <TextField
          label="End date (leave empty if ongoing)"
          value={endDate}
          onChangeText={setEndDate}
          placeholder="YYYY-MM-DD"
          error={errors.end}
          maxLength={10}
          keyboardType="numbers-and-punctuation"
        />
      </Section>

      {often !== 'as_needed' ? (
        <View style={styles.group}>
          <ToggleRow
            title="Remind me"
            description="A notification on this phone at each time. Works without internet."
            value={reminders}
            onChange={setReminders}
          />
        </View>
      ) : null}

      {hasErrors ? (
        <AppText variant="small" color={colors.critical}>Please fix the highlighted fields.</AppText>
      ) : null}

      <Button title={submitLabel} icon="checkmark" onPress={submit} loading={saving} />
      <AppText variant="caption" color={colors.inkMuted} align="center">
        Always follow your doctor's or pharmacist's instructions. UHP reminds you; it does not give medical advice.
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: {
    minHeight: 44,
    paddingHorizontal: space.lg,
    justifyContent: 'center',
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipOn: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  removable: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  customRow: { flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' },
  group: {
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
});
