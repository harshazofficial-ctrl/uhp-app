// Log a measurement. With ?metric=<key> it opens straight on that metric;
// with ?id=<entry> it edits an existing entry. After saving, clearly
// out-of-range readings show a safety note.

import AsyncStorage from '@react-native-async-storage/async-storage';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '../../src/components/AppText';
import { Button } from '../../src/components/Button';
import { Card } from '../../src/components/Card';
import { ChipGroup } from '../../src/components/ChipGroup';
import { Screen } from '../../src/components/Screen';
import { ScreenHeader } from '../../src/components/ScreenHeader';
import { Section } from '../../src/components/Section';
import { TextField } from '../../src/components/TextField';
import { colors, radius, space } from '../../src/design/tokens';
import { isValidTime, localISO } from '../../src/features/meds/schedule';
import { addMeasurement, getMeasurement, updateMeasurement } from '../../src/features/track/api';
import { isMetricKey, Measurement, METRIC_ORDER, METRICS, MetricKey, Unit } from '../../src/features/track/metrics';
import { cautionFor, NOT_A_DIAGNOSIS } from '../../src/features/track/safety';
import { isValidISODate } from '../../src/lib/dates';
import { useProfile } from '../../src/lib/profile';

const UNIT_KEY = (m: MetricKey) => `uhp.unit.${m}`;
const pad = (n: number) => String(n).padStart(2, '0');
const nowTime = () => {
  const d = new Date();
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const parseNum = (s: string) => Number(s.trim().replace(',', '.'));

export default function LogMeasurement() {
  const params = useLocalSearchParams<{ metric?: string; id?: string }>();
  const [metric, setMetric] = useState<MetricKey | null>(isMetricKey(params.metric) ? params.metric : null);
  const [editing, setEditing] = useState<Measurement | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (!params.id) return;
    getMeasurement(params.id).then((r) => {
      if (r.error !== null) setLoadError(r.error);
      else {
        setEditing(r.data);
        setMetric(r.data.metric);
      }
    });
  }, [params.id]);

  if (params.id) {
    return (
      <Screen>
        <ScreenHeader title={editing ? `Edit ${METRICS[editing.metric].label.toLowerCase()}` : 'Edit entry'} />
        {loadError ? (
          <AppText variant="body">{loadError}</AppText>
        ) : editing ? (
          <LogForm metric={editing.metric} initial={editing} />
        ) : (
          <ActivityIndicator color={colors.accent} />
        )}
      </Screen>
    );
  }

  return (
    <Screen>
      <ScreenHeader
        title={metric ? `Log ${METRICS[metric].label.toLowerCase()}` : 'Log a measurement'}
        subtitle={metric ? undefined : 'What would you like to record?'}
      />
      {metric ? (
        <LogForm metric={metric} onChangeMetric={params.metric ? undefined : () => setMetric(null)} />
      ) : (
        <View style={styles.grid}>
          {METRIC_ORDER.map((key) => (
            <Pressable
              key={key}
              onPress={() => setMetric(key)}
              style={({ pressed }) => [styles.tile, pressed && { opacity: 0.85 }]}
              accessibilityRole="button"
              accessibilityLabel={METRICS[key].label}
            >
              <Ionicons name={METRICS[key].icon} size={26} color={colors.accent} />
              <AppText variant="bodyStrong" align="center">{METRICS[key].label}</AppText>
            </Pressable>
          ))}
        </View>
      )}
    </Screen>
  );
}

function LogForm({ metric, onChangeMetric, initial }: { metric: MetricKey; onChangeMetric?: () => void; initial?: Measurement }) {
  const def = METRICS[metric];
  const { profile, saveProfile } = useProfile();
  const at = initial ? new Date(initial.measured_at) : null;
  const [unit, setUnit] = useState<Unit>(initial?.unit ?? def.units[0].unit);
  const [value, setValue] = useState(initial && metric !== 'sleep' ? String(initial.value) : '');
  const [value2, setValue2] = useState(initial?.value2 != null ? String(initial.value2) : '');
  const [hours, setHours] = useState(initial && metric === 'sleep' ? String(Math.floor(initial.value / 60)) : '');
  const [minutes, setMinutes] = useState(initial && metric === 'sleep' ? String(Math.round(initial.value % 60)) : '');
  const [context, setContext] = useState<string | null>(initial?.context ?? null);
  const [date, setDate] = useState(initial?.local_date ?? localISO());
  const [time, setTime] = useState(at ? `${pad(at.getHours())}:${pad(at.getMinutes())}` : nowTime());
  const [note, setNote] = useState(initial?.note ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  // Remember the unit last used for glucose / temperature (UK vs India meters).
  useEffect(() => {
    if (def.units.length < 2 || initial) return;
    AsyncStorage.getItem(UNIT_KEY(metric)).then((u) => {
      if (u && def.units.some((x) => x.unit === u)) setUnit(u as Unit);
    });
  }, [metric, def.units, initial]);

  const u = def.units.find((x) => x.unit === unit) ?? def.units[0];

  async function save() {
    const e: Record<string, string> = {};
    let v = 0;
    let v2: number | null = null;

    if (metric === 'sleep') {
      const h = hours.trim() ? parseNum(hours) : 0;
      const m = minutes.trim() ? parseNum(minutes) : 0;
      v = Math.round(h * 60 + m);
      if (!isFinite(v) || v < 10 || v > 1440 || h < 0 || m < 0 || m >= 60) e.value = 'Enter hours and minutes, e.g. 7 h 30 min.';
    } else {
      v = parseNum(value);
      if (!value.trim() || !isFinite(v) || v < u.min || v > u.max) {
        e.value = `Enter a number between ${u.min} and ${u.max.toLocaleString()}.`;
      }
      if (metric === 'blood_pressure') {
        v2 = parseNum(value2);
        if (!value2.trim() || !isFinite(v2) || v2 < 20 || v2 > 200) e.value2 = 'Enter a number between 20 and 200.';
        else if (!e.value && v2 >= v) e.value2 = 'The bottom number is usually lower than the top number.';
      }
    }

    if (!isValidISODate(date)) e.date = 'Use the format YYYY-MM-DD.';
    if (!isValidTime(time)) e.time = 'Use 24-hour time, e.g. 08:30.';
    let when = new Date();
    if (!e.date && !e.time) {
      const [y, mo, d] = date.split('-').map(Number);
      const [h, mi] = time.split(':').map(Number);
      when = new Date(y, mo - 1, d, h, mi);
      if (when.getTime() > Date.now() + 5 * 60000) e.time = 'This is in the future.';
    }
    setErrors(e);
    if (Object.keys(e).length) return;

    setSaving(true);
    const fields = {
      value: u.decimals === 0 ? Math.round(v) : Math.round(v * 10) / 10,
      value2: v2 === null ? null : Math.round(v2),
      unit,
      context,
      note: note.trim() || null,
      when,
    };
    const err = initial ? await updateMeasurement(initial.id, fields) : (await addMeasurement({ metric, ...fields })).error;
    if (err) {
      setSaving(false);
      Alert.alert('Not saved', err);
      return;
    }
    if (def.units.length > 1) AsyncStorage.setItem(UNIT_KEY(metric), unit);
    // Keep the profile's weight up to date with the newest entry.
    if (metric === 'weight' && Math.abs(Date.now() - when.getTime()) < 86400000) {
      await saveProfile({ weight_kg: Math.round(v * 10) / 10 });
    }
    setSaving(false);

    const caution = cautionFor(metric, v, v2, unit);
    if (caution) {
      Alert.alert(caution.title, `${caution.text}\n\n${NOT_A_DIAGNOSIS}`, [{ text: 'OK', onPress: () => router.back() }]);
    } else {
      router.back();
    }
  }

  const hasErrors = Object.keys(errors).length > 0;

  return (
    <View style={{ gap: space.xl }}>
      {onChangeMetric ? (
        <Pressable onPress={onChangeMetric} style={styles.change} accessibilityRole="button">
          <Ionicons name={def.icon} size={20} color={colors.accent} />
          <AppText variant="bodyStrong" style={{ flex: 1 }}>{def.label}</AppText>
          <AppText variant="caption" color={colors.accent}>Change</AppText>
        </Pressable>
      ) : null}

      {def.help ? (
        <AppText variant="small" color={colors.inkMuted}>{def.help}</AppText>
      ) : null}

      <Section title="Reading">
        {def.units.length > 1 ? (
          <ChipGroup<Unit>
            label="Unit"
            allowClear={false}
            options={def.units.map((x) => ({ value: x.unit, label: x.label }))}
            value={unit}
            onChange={(x) => x && setUnit(x)}
          />
        ) : null}

        {metric === 'blood_pressure' ? (
          <View style={styles.two}>
            <View style={{ flex: 1 }}>
              <TextField label="Top (systolic)" value={value} onChangeText={setValue} placeholder="e.g. 120" keyboardType="number-pad" maxLength={3} error={errors.value} />
            </View>
            <View style={{ flex: 1 }}>
              <TextField label="Bottom (diastolic)" value={value2} onChangeText={setValue2} placeholder="e.g. 80" keyboardType="number-pad" maxLength={3} error={errors.value2} />
            </View>
          </View>
        ) : metric === 'sleep' ? (
          <View style={{ gap: space.xs }}>
            <View style={styles.two}>
              <View style={{ flex: 1 }}>
                <TextField label="Hours" value={hours} onChangeText={setHours} placeholder="7" keyboardType="number-pad" maxLength={2} />
              </View>
              <View style={{ flex: 1 }}>
                <TextField label="Minutes" value={minutes} onChangeText={setMinutes} placeholder="30" keyboardType="number-pad" maxLength={2} />
              </View>
            </View>
            {errors.value ? <AppText variant="caption" color={colors.critical}>{errors.value}</AppText> : null}
          </View>
        ) : (
          <TextField
            label={`${def.label} (${u.label})`}
            value={value}
            onChangeText={setValue}
            placeholder={metric === 'water' ? 'e.g. 250' : metric === 'steps' ? 'e.g. 8000' : ''}
            keyboardType={u.decimals ? 'decimal-pad' : 'number-pad'}
            maxLength={8}
            error={errors.value}
          />
        )}

        {def.contexts ? (
          <ChipGroup label={metric === 'exercise' ? 'Type' : 'When was it taken?'} options={def.contexts} value={context} onChange={setContext} />
        ) : null}
      </Section>

      <Section title="Date and time">
        <View style={styles.two}>
          <View style={{ flex: 1.3 }}>
            <TextField label="Date" value={date} onChangeText={setDate} placeholder="YYYY-MM-DD" maxLength={10} keyboardType="numbers-and-punctuation" error={errors.date} />
          </View>
          <View style={{ flex: 1 }}>
            <TextField label="Time (24-hour)" value={time} onChangeText={setTime} placeholder="08:30" maxLength={5} keyboardType="numbers-and-punctuation" error={errors.time} />
          </View>
        </View>
        <Button
          title="Use now"
          variant="ghost"
          icon="time-outline"
          onPress={() => {
            setDate(localISO());
            setTime(nowTime());
          }}
        />
      </Section>

      <TextField
        label="Note (optional)"
        value={note}
        onChangeText={setNote}
        placeholder={metric === 'blood_pressure' ? 'e.g. left arm, after coffee' : 'Anything worth remembering'}
        maxLength={500}
        multiline
        style={{ minHeight: 72, paddingTop: space.md }}
      />

      {metric === 'weight' && !profile?.height_cm ? (
        <Card tone="info">
          <AppText variant="small">Add your height in Profile → Personal information to see your BMI.</AppText>
        </Card>
      ) : null}

      {hasErrors ? <AppText variant="small" color={colors.critical}>Please fix the highlighted fields.</AppText> : null}
      <Button title={initial ? 'Save changes' : 'Save'} icon="checkmark" onPress={save} loading={saving} />
      <AppText variant="caption" color={colors.inkMuted} align="center">
        {NOT_A_DIAGNOSIS}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  tile: {
    width: '48%',
    flexGrow: 1,
    minHeight: 96,
    gap: space.xs,
    alignItems: 'center',
    justifyContent: 'center',
    padding: space.md,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  two: { flexDirection: 'row', gap: space.sm },
  change: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    padding: space.md,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
});
