// One measurement — chart (Week / Month / Year), simple facts about the
// period (average, lowest, highest), BMI for weight, and every entry.

import AsyncStorage from '@react-native-async-storage/async-storage';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '../../src/components/AppText';
import { Button } from '../../src/components/Button';
import { Card } from '../../src/components/Card';
import { ChipGroup } from '../../src/components/ChipGroup';
import { Screen } from '../../src/components/Screen';
import { ScreenHeader } from '../../src/components/ScreenHeader';
import { colors, space } from '../../src/design/tokens';
import { deleteMeasurement, listMeasurements } from '../../src/features/track/api';
import { Chart, ChartLegend } from '../../src/features/track/Chart';
import {
  bmi,
  contextLabel,
  formatMinutes,
  formatValue,
  isMetricKey,
  Measurement,
  METRICS,
  MetricKey,
  Unit,
  unitLabel,
} from '../../src/features/track/metrics';
import { cautionFor, NOT_A_DIAGNOSIS } from '../../src/features/track/safety';
import { buildSeries, Range, RANGES, rangeStart, stats } from '../../src/features/track/series';
import { formatWhen } from '../../src/features/track/useOverview';
import { useProfile } from '../../src/lib/profile';

export default function MetricScreen() {
  const { metric } = useLocalSearchParams<{ metric: string }>();
  if (!isMetricKey(metric)) {
    return (
      <Screen>
        <ScreenHeader title="Not found" />
        <AppText variant="body">This measurement type does not exist.</AppText>
      </Screen>
    );
  }
  return <MetricDetails metric={metric} />;
}

function MetricDetails({ metric }: { metric: MetricKey }) {
  const def = METRICS[metric];
  const { profile } = useProfile();
  const [range, setRange] = useState<Range>('week');
  const [displayUnit, setDisplayUnit] = useState<Unit>(def.units[0].unit);
  const [entries, setEntries] = useState<Measurement[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (def.units.length < 2) return;
    AsyncStorage.getItem(`uhp.unit.${metric}`).then((u) => {
      if (u && def.units.some((x) => x.unit === u)) setDisplayUnit(u as Unit);
    });
  }, [metric, def.units]);

  const load = useCallback(async () => {
    const r = await listMeasurements(metric, rangeStart('year'));
    if (r.error !== null) setError(r.error);
    else {
      setError(null);
      setEntries(r.data);
    }
  }, [metric]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  function openEntry(m: Measurement) {
    Alert.alert(formatValue(m), formatWhen(m.measured_at), [
      { text: 'Edit', onPress: () => router.push(`/track/log?id=${m.id}`) },
      { text: 'Delete', style: 'destructive', onPress: () => confirmDelete(m) },
      { text: 'Cancel', style: 'cancel' },
    ]);
  }

  function confirmDelete(m: Measurement) {
    Alert.alert('Delete this entry?', `${formatValue(m)} · ${formatWhen(m.measured_at)}\n\nThis cannot be undone.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          const err = await deleteMeasurement(m.id);
          if (err) Alert.alert('Not deleted', err);
          else setEntries((prev) => (prev ?? []).filter((x) => x.id !== m.id));
        },
      },
    ]);
  }

  const u = def.units.find((x) => x.unit === displayUnit) ?? def.units[0];
  const series = entries ? buildSeries(metric, entries, range, displayUnit) : null;
  const s = series ? stats(series) : null;
  const latest = entries?.[0];
  const latestBmi = metric === 'weight' && latest ? bmi(latest.value, profile?.height_cm) : null;
  const start = rangeStart(range);
  const listed = (entries ?? []).filter((e) => e.local_date >= start).slice(0, 60);

  const fmt = (v: number) => {
    if (metric === 'sleep' || metric === 'exercise') return formatMinutes(v);
    if (metric === 'water') return v >= 1000 ? `${(v / 1000).toLocaleString(undefined, { maximumFractionDigits: 2 })} L` : `${Math.round(v)} ml`;
    return `${v.toLocaleString(undefined, { maximumFractionDigits: u.decimals })} ${unitLabel(displayUnit)}`;
  };
  const periodWord = def.kind === 'daily' ? (range === 'year' ? 'Average day (by month)' : 'Average day') : 'Average';

  return (
    <Screen>
      <ScreenHeader
        title={def.label}
        subtitle={latest ? `Latest: ${formatValue(latest)} · ${formatWhen(latest.measured_at)}` : 'Nothing logged yet'}
      />

      {error ? (
        <Card style={{ gap: space.md }}>
          <AppText variant="body">{error}</AppText>
          <Button title="Try again" variant="secondary" onPress={load} />
        </Card>
      ) : !entries ? (
        <ActivityIndicator color={colors.accent} />
      ) : (
        <>
          <Button title="Add entry" icon="add-circle-outline" onPress={() => router.push(`/track/log?metric=${metric}`)} />

          {latestBmi ? (
            <Card style={{ gap: space.xs }}>
              <AppText variant="caption" color={colors.inkMuted}>BMI (from your latest weight and height)</AppText>
              <AppText variant="heading">{latestBmi.value}</AppText>
              <AppText variant="small">{latestBmi.label} (WHO adult ranges)</AppText>
              <AppText variant="caption" color={colors.inkMuted}>
                BMI is a rough guide and does not measure body fat. For people of South Asian heritage, doctors often use
                lower cut-offs. Ask your doctor what is right for you.
              </AppText>
            </Card>
          ) : metric === 'weight' && latest && !profile?.height_cm ? (
            <Card tone="info">
              <AppText variant="small">Add your height in Profile → Personal information to see your BMI.</AppText>
            </Card>
          ) : null}

          <Card style={{ gap: space.md }}>
            <ChipGroup<Range> allowClear={false} options={RANGES} value={range} onChange={(r) => r && setRange(r)} />
            {def.units.length > 1 ? (
              <ChipGroup<Unit>
                label="Show in"
                allowClear={false}
                options={def.units.map((x) => ({ value: x.unit, label: x.label }))}
                value={displayUnit}
                onChange={(x) => x && setDisplayUnit(x)}
              />
            ) : null}
            {series ? <Chart series={series} decimals={u.decimals} /> : null}
            {metric === 'blood_pressure' && series?.points.length ? <ChartLegend /> : null}
            {s ? (
              <View style={styles.stats}>
                <Stat
                  label={periodWord}
                  value={metric === 'blood_pressure' && s.avg2 !== undefined ? `${Math.round(s.avg)}/${Math.round(s.avg2)}` : fmt(s.avg)}
                />
                <Stat label="Lowest" value={metric === 'blood_pressure' ? `${Math.round(s.min)}` : fmt(s.min)} />
                <Stat label="Highest" value={metric === 'blood_pressure' ? `${Math.round(s.max)}` : fmt(s.max)} />
              </View>
            ) : null}
            {metric === 'blood_pressure' && s ? (
              <AppText variant="caption" color={colors.inkMuted}>Lowest and highest are the top (systolic) number.</AppText>
            ) : null}
            {range === 'year' && series?.points.length ? (
              <AppText variant="caption" color={colors.inkMuted}>Each point is a monthly average of your entries.</AppText>
            ) : null}
          </Card>

          <View style={{ gap: space.sm }}>
            <AppText variant="heading">Entries</AppText>
            <AppText variant="caption" color={colors.inkMuted}>Tap an entry to edit or delete it.</AppText>
            {listed.length ? (
              <Card style={{ gap: 0, paddingVertical: space.xs }}>
                {listed.map((m, i) => {
                  const caution = cautionFor(m.metric, m.value, m.value2, m.unit);
                  const ctx = contextLabel(m.metric, m.context);
                  return (
                    <Pressable
                      key={m.id}
                      onPress={() => openEntry(m)}
                      style={[styles.entry, i > 0 && styles.divider]}
                      accessibilityRole="button"
                      accessibilityHint="Opens edit and delete options"
                    >
                      <View style={{ flex: 1, gap: 2 }}>
                        <AppText variant="bodyStrong">{formatValue(m)}</AppText>
                        <AppText variant="small" color={colors.inkMuted}>
                          {[formatWhen(m.measured_at), ctx, 'Entered by you'].filter(Boolean).join(' · ')}
                        </AppText>
                        {m.note ? <AppText variant="small">{m.note}</AppText> : null}
                        {caution ? (
                          <View style={styles.caution}>
                            <Ionicons name="alert-circle" size={16} color={colors.critical} />
                            <AppText variant="caption" color={colors.critical}>{caution.title}</AppText>
                          </View>
                        ) : null}
                      </View>
                      <Ionicons name="ellipsis-horizontal" size={18} color={colors.inkMuted} />
                    </Pressable>
                  );
                })}
              </Card>
            ) : (
              <AppText variant="small" color={colors.inkMuted}>No entries in this period.</AppText>
            )}
          </View>

          <AppText variant="caption" color={colors.inkMuted} align="center">
            {NOT_A_DIAGNOSIS}
          </AppText>
        </>
      )}
    </Screen>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flex: 1, gap: 2 }}>
      <AppText variant="caption" color={colors.inkMuted}>{label}</AppText>
      <AppText variant="bodyStrong">{value}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  stats: { flexDirection: 'row', gap: space.md },
  entry: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  caution: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
});
