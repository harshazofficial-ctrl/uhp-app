// Insights — what your own entries show, worked out on the phone (no AI),
// lab tests over time, and an optional AI summary that is clearly labelled.
// Nothing here diagnoses; everything says what it is based on.

import AsyncStorage from '@react-native-async-storage/async-storage';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '../../src/components/AppText';
import { Button } from '../../src/components/Button';
import { Card } from '../../src/components/Card';
import { EmptyState } from '../../src/components/EmptyState';
import { Screen } from '../../src/components/Screen';
import { colors, space } from '../../src/design/tokens';
import { AiSummary, InsightData, loadInsightData, summarise } from '../../src/features/insights/api';
import { computeInsights, Insight, labTrends } from '../../src/features/insights/compute';
import { AttentionCard, SourceTag } from '../../src/features/insights/Labels';
import { Unit } from '../../src/features/track/metrics';
import { useProfile } from '../../src/lib/profile';

export default function Insights() {
  const { profile } = useProfile();
  const [data, setData] = useState<InsightData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [glucoseUnit, setGlucoseUnit] = useState<Unit>('mg/dL');
  const [summary, setSummary] = useState<AiSummary | null>(null);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [summarising, setSummarising] = useState(false);

  const load = useCallback(async () => {
    const [r, u] = await Promise.all([loadInsightData(), AsyncStorage.getItem('uhp.unit.glucose')]);
    if (u === 'mmol/L' || u === 'mg/dL') setGlucoseUnit(u);
    if (r.error !== null) setError(r.error);
    else {
      setError(null);
      setData(r.data);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const insights: Insight[] = data
    ? computeInsights({
        meds: data.meds,
        logs: data.logs,
        measurements: data.measurements,
        waterGoal: profile?.water_goal_ml ?? 2000,
        glucoseUnit,
      })
    : [];
  const labs = data ? labTrends(data.labs) : [];
  const hasAnything = insights.length > 0 || labs.length > 0;

  async function runSummary() {
    setSummarising(true);
    setSummaryError(null);
    const facts = [
      ...insights.map((i) => i.fact),
      ...labs.slice(0, 15).map(
        (l) =>
          `Lab test ${l.name}: latest ${l.latest.value_text}${l.latest.unit ? ' ' + l.latest.unit : ''}` +
          `${l.latest.result_date ? ` on ${l.latest.result_date}` : ''}` +
          `${l.latest.ref_text ? `, lab range ${l.latest.ref_text}` : ''}` +
          `${l.outOfRange ? ', outside the lab range' : ''}${l.change ? `, ${l.change}` : ''}.`,
      ),
    ];
    const r = await summarise(facts);
    setSummarising(false);
    if (r.error !== null) setSummaryError(r.error);
    else setSummary(r.data);
  }

  return (
    <Screen bottomInset={120}>
      <View style={{ gap: space.xs }}>
        <AppText variant="title" accessibilityRole="header">
          Insights
        </AppText>
        <AppText variant="body" color={colors.inkMuted}>
          What your own records and readings show, in simple language.
        </AppText>
      </View>

      {error ? (
        <Card style={{ gap: space.md }}>
          <AppText variant="body">{error}</AppText>
          <Button title="Try again" variant="secondary" onPress={load} />
        </Card>
      ) : !data ? (
        <ActivityIndicator color={colors.accent} />
      ) : !hasAnything ? (
        <EmptyState
          icon="sparkles-outline"
          title="Insights appear as you add information"
          body="Log a few readings, mark your medicine doses, or confirm a lab report with AI. Insights need at least two entries to compare."
        />
      ) : (
        <>
          {/* AI summary */}
          <Card style={{ gap: space.md }}>
            <View style={styles.rowBetween}>
              <AppText variant="heading">Your summary</AppText>
              <SourceTag kind="ai" />
            </View>
            {summary ? (
              <>
                {summary.points.map((p, i) => (
                  <View key={i} style={styles.bullet}>
                    <AppText variant="body">•</AppText>
                    <AppText variant="body" style={{ flex: 1 }}>{p}</AppText>
                  </View>
                ))}
                {summary.encouragement ? <AppText variant="small" color={colors.inkMuted}>{summary.encouragement}</AppText> : null}
                <AttentionCard attention={summary.attention} reason={summary.attention_reason} />
                {summary.questions_for_doctor.length ? (
                  <View style={{ gap: space.xs }}>
                    <AppText variant="bodyStrong">You could ask your doctor</AppText>
                    {summary.questions_for_doctor.map((q, i) => (
                      <AppText key={i} variant="small">• {q}</AppText>
                    ))}
                  </View>
                ) : null}
                <Button title="Refresh summary" variant="ghost" icon="refresh" onPress={runSummary} loading={summarising} />
              </>
            ) : (
              <>
                <AppText variant="small" color={colors.inkMuted}>
                  Turn the numbers below into a short summary in plain words. Only these calculated facts are sent to the
                  AI — not your documents.
                </AppText>
                <Button title="Summarise with AI" icon="sparkles-outline" onPress={runSummary} loading={summarising} />
              </>
            )}
            {summaryError ? <AppText variant="small" color={colors.critical}>{summaryError}</AppText> : null}
          </Card>

          {/* Calculated insights */}
          {insights.length ? (
            <View style={{ gap: space.sm }}>
              <View style={styles.rowBetween}>
                <AppText variant="heading">From your entries</AppText>
                <AppText variant="caption" color={colors.inkMuted}>Calculated, not AI</AppText>
              </View>
              {insights.map((i) => (
                <Pressable
                  key={i.key}
                  onPress={() => i.route && router.push(i.route as never)}
                  accessibilityRole="button"
                  style={({ pressed }) => [pressed && { opacity: 0.85 }]}
                >
                  <Card style={{ gap: space.xs }}>
                    <View style={styles.rowBetween}>
                      <View style={styles.titleRow}>
                        <Ionicons name={i.icon} size={18} color={colors.accent} />
                        <AppText variant="caption" color={colors.inkMuted}>{i.title}</AppText>
                      </View>
                      <Ionicons name="chevron-forward" size={16} color={colors.inkMuted} />
                    </View>
                    <AppText variant="heading">{i.headline}</AppText>
                    <AppText variant="small">{i.detail}</AppText>
                    <AppText variant="caption" color={colors.inkMuted}>{i.basis}</AppText>
                  </Card>
                </Pressable>
              ))}
            </View>
          ) : null}

          {/* Lab tests */}
          {labs.length ? (
            <View style={{ gap: space.sm }}>
              <View style={styles.rowBetween}>
                <AppText variant="heading">Lab tests</AppText>
                <SourceTag kind="verified" />
              </View>
              <Card style={{ gap: 0, paddingVertical: space.xs }}>
                {labs.map((l, idx) => (
                  <Pressable
                    key={l.key}
                    onPress={() => router.push(`/labs/${encodeURIComponent(l.name)}`)}
                    style={[styles.labRow, idx > 0 && styles.divider]}
                    accessibilityRole="button"
                  >
                    <View style={{ flex: 1, gap: 2 }}>
                      <AppText variant="bodyStrong">{l.name}</AppText>
                      <AppText variant="small" color={colors.inkMuted}>
                        {l.count} result{l.count === 1 ? '' : 's'}
                        {l.change ? ` · ${l.change}` : ''}
                      </AppText>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <AppText variant="bodyStrong" color={l.outOfRange ? colors.warning : colors.ink}>
                        {l.latest.value_text}
                        {l.latest.unit ? ` ${l.latest.unit}` : ''}
                      </AppText>
                      {l.outOfRange ? <AppText variant="caption" color={colors.warning}>Outside lab range</AppText> : null}
                    </View>
                    <Ionicons name="chevron-forward" size={16} color={colors.inkMuted} />
                  </Pressable>
                ))}
              </Card>
              <AppText variant="caption" color={colors.inkMuted}>Tap a test to see every result and an AI explanation.</AppText>
            </View>
          ) : null}
        </>
      )}

      <Card tone="info" style={{ gap: space.sm }}>
        <View style={styles.titleRow}>
          <Ionicons name="shield-checkmark-outline" size={20} color={colors.accent} />
          <AppText variant="bodyStrong">How UHP insights work</AppText>
        </View>
        <AppText variant="small">• Only uses information you have entered or checked and confirmed.</AppText>
        <AppText variant="small">• Explains results; it does not diagnose or change treatment.</AppText>
        <AppText variant="small">• AI explanations are always labelled as AI.</AppText>
        <AppText variant="small">• Always discuss results with a qualified doctor.</AppText>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  bullet: { flexDirection: 'row', gap: space.sm },
  labRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
});
