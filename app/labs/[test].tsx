// One lab test — every result you checked (with a chart when the numbers
// can be compared) and an AI explanation in six parts, each labelled as
// your checked data, an AI explanation, or general information.

import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '../../src/components/AppText';
import { Button } from '../../src/components/Button';
import { Card } from '../../src/components/Card';
import { Screen } from '../../src/components/Screen';
import { ScreenHeader } from '../../src/components/ScreenHeader';
import { colors, space } from '../../src/design/tokens';
import { explainLab, LabExplanation, labResultsFor, savedExplanation } from '../../src/features/insights/api';
import { AttentionCard, SourceTag } from '../../src/features/insights/Labels';
import { LabResultRow } from '../../src/features/scanner/types';
import { Chart } from '../../src/features/track/Chart';
import { Series } from '../../src/features/track/series';

const fmtDate = (iso: string | null) => {
  if (!iso) return 'Date not recorded';
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
};

const isOut = (r: LabResultRow) =>
  ['high', 'low', 'abnormal'].includes(String(r.flag)) ||
  (r.value_num !== null && r.ref_high !== null && r.value_num > r.ref_high) ||
  (r.value_num !== null && r.ref_low !== null && r.value_num < r.ref_low);

export default function LabTest() {
  const { test } = useLocalSearchParams<{ test: string }>();
  const name = decodeURIComponent(test ?? '');
  const [rows, setRows] = useState<LabResultRow[] | null>(null);
  const [explanation, setExplanation] = useState<LabExplanation | null>(null);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const r = await labResultsFor(name);
    setRows(r);
    const latest = r[r.length - 1];
    if (latest) {
      const saved = await savedExplanation(name, latest.id);
      if (saved) {
        setExplanation(saved.content);
        setSavedAt(saved.created_at);
      } else {
        setExplanation(null);
        setSavedAt(null);
      }
    }
  }, [name]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  async function explain() {
    setBusy(true);
    setError(null);
    const r = await explainLab(name);
    setBusy(false);
    if (r.error !== null) setError(r.error);
    else {
      setExplanation(r.data);
      setSavedAt(new Date().toISOString());
    }
  }

  if (!rows) {
    return (
      <Screen>
        <ScreenHeader title={name} />
        <ActivityIndicator color={colors.accent} />
      </Screen>
    );
  }

  const latest = rows[rows.length - 1];
  const newestFirst = [...rows].reverse();
  // Chart only when every result has a number, a date and the same unit.
  const chartable =
    rows.length >= 2 &&
    rows.every((r) => r.value_num !== null && r.result_date && (r.unit ?? '') === (latest?.unit ?? ''));
  let series: Series | null = null;
  if (chartable) {
    const dayIdx = (iso: string) => {
      const [y, m, d] = iso.split('-').map(Number);
      return Math.round(new Date(y, m - 1, d).getTime() / 86400000);
    };
    const pts = rows.map((r) => ({
      x: dayIdx(r.result_date as string),
      y: r.value_num as number,
      label: new Date(r.result_date as string).toLocaleDateString(undefined, { month: 'short', year: '2-digit' }),
    }));
    series = { points: pts, xMin: pts[0].x, xMax: Math.max(pts[pts.length - 1].x, pts[0].x + 1), unit: latest.unit ?? '', bars: false };
  }

  return (
    <Screen>
      <ScreenHeader title={name} subtitle={latest ? `Latest: ${latest.value_text}${latest.unit ? ' ' + latest.unit : ''} · ${fmtDate(latest.result_date)}` : undefined} />

      {!rows.length ? (
        <AppText variant="body">No checked results were found for this test.</AppText>
      ) : (
        <>
          {/* Verified results */}
          <Card style={{ gap: space.md }}>
            <View style={styles.rowBetween}>
              <AppText variant="heading">Your results</AppText>
              <SourceTag kind="verified" />
            </View>
            {series ? <Chart series={series} decimals={2} /> : null}
            {series && latest.ref_low !== null && latest.ref_high !== null ? (
              <AppText variant="caption" color={colors.inkMuted}>
                Lab range on the latest report: {latest.ref_text ?? `${latest.ref_low}–${latest.ref_high}`}
              </AppText>
            ) : null}
            {newestFirst.map((r, i) => (
              <Pressable
                key={r.id}
                onPress={() => router.push(`/records/${r.document_id}`)}
                style={[styles.resultRow, i > 0 && styles.divider]}
                accessibilityRole="button"
                accessibilityHint="Opens the report"
              >
                <View style={{ flex: 1, gap: 2 }}>
                  <AppText variant="small">{fmtDate(r.result_date)}</AppText>
                  {r.ref_text ? <AppText variant="caption" color={colors.inkMuted}>Lab range {r.ref_text}</AppText> : null}
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <AppText variant="bodyStrong" color={isOut(r) ? colors.warning : colors.ink}>
                    {r.value_text}
                    {r.unit ? ` ${r.unit}` : ''}
                  </AppText>
                  {isOut(r) ? (
                    <AppText variant="caption" color={colors.warning}>
                      {r.flag === 'high' ? 'High' : r.flag === 'low' ? 'Low' : 'Outside range'}
                    </AppText>
                  ) : null}
                </View>
                <Ionicons name="document-text-outline" size={18} color={colors.inkMuted} />
              </Pressable>
            ))}
            {!chartable && rows.length >= 2 ? (
              <AppText variant="caption" color={colors.inkMuted}>
                No chart because some results are missing a date or a number, or use a different unit.
              </AppText>
            ) : null}
          </Card>

          {/* AI explanation */}
          {explanation ? (
            <>
              <AttentionCard attention={explanation.attention} reason={explanation.attention_reason} />
              <Section title="1. What this test measures" kind="general" text={explanation.what_it_measures} />
              <Section title="2. What your result says" kind="ai" text={explanation.your_result} />
              <Section title="3. What the lab's range means" kind="ai" text={explanation.reference_range} />
              <Section
                title="4. Compared with your earlier results"
                kind="ai"
                text={explanation.comparison ?? 'This is your only result for this test so far, so there is nothing to compare yet.'}
              />
              <Section title="5. In simple words" kind="ai" text={explanation.plain_summary} />
              {explanation.questions_for_doctor.length ? (
                <Card style={{ gap: space.sm }}>
                  <View style={styles.rowBetween}>
                    <AppText variant="bodyStrong">6. Questions you could ask your doctor</AppText>
                  </View>
                  <SourceTag kind="ai" />
                  {explanation.questions_for_doctor.map((q, i) => (
                    <AppText key={i} variant="body">• {q}</AppText>
                  ))}
                </Card>
              ) : null}
              <AppText variant="caption" color={colors.inkMuted}>
                {savedAt ? `Explanation created ${new Date(savedAt).toLocaleDateString()}. ` : ''}A new one is made automatically
                when you add a newer result. AI can make mistakes — your doctor knows your full situation.
              </AppText>
            </>
          ) : (
            <Card style={{ gap: space.md }}>
              <View style={styles.rowBetween}>
                <AppText variant="heading">Understand this test</AppText>
                <SourceTag kind="ai" />
              </View>
              <AppText variant="small" color={colors.inkMuted}>
                Get a plain-language explanation: what it measures, what your result says, what the range means, how it
                compares with earlier results, and questions for your doctor. Only the results above are sent to the AI.
              </AppText>
              <Button title="Explain with AI" icon="sparkles-outline" onPress={explain} loading={busy} />
            </Card>
          )}
          {error ? <AppText variant="small" color={colors.critical}>{error}</AppText> : null}
          <AppText variant="caption" color={colors.inkMuted} align="center">
            UHP does not diagnose. Always discuss your results with a qualified doctor.
          </AppText>
        </>
      )}
    </Screen>
  );
}

function Section({ title, kind, text }: { title: string; kind: 'ai' | 'general'; text: string }) {
  if (!text) return null;
  return (
    <Card style={{ gap: space.sm }}>
      <AppText variant="bodyStrong">{title}</AppText>
      <SourceTag kind={kind} />
      <AppText variant="body">{text}</AppText>
    </Card>
  );
}

const styles = StyleSheet.create({
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  resultRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.sm },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
});
