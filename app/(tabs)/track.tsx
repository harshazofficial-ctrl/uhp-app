// Track — water (one tap), the latest value of every measurement, and links
// to charts, medicines and the health timeline. Everything here is entered
// by the user; device data (Apple Health) comes later and will always be
// labelled separately.

import { router } from 'expo-router';
import { View } from 'react-native';
import { AppText } from '../../src/components/AppText';
import { Button } from '../../src/components/Button';
import { ListRow } from '../../src/components/ListRow';
import { Screen } from '../../src/components/Screen';
import { Section } from '../../src/components/Section';
import { colors, space } from '../../src/design/tokens';
import { formatMinutes, formatValue, METRICS, MetricKey } from '../../src/features/track/metrics';
import { formatWhen, useOverview } from '../../src/features/track/useOverview';
import { WaterCard } from '../../src/features/track/WaterCard';
import { comingSoon } from '../../src/lib/comingSoon';
import { useProfile } from '../../src/lib/profile';

export default function Track() {
  const { latest, today, addWater, error } = useOverview();
  const { profile } = useProfile();

  function subtitleFor(key: MetricKey): string {
    const def = METRICS[key];
    if (def.kind === 'daily') {
      const t = today[key];
      if (t) {
        if (key === 'steps') return `Today: ${Math.round(t).toLocaleString()} steps`;
        if (key === 'water') return `Today: ${formatValue({ metric: key, value: t, value2: null, unit: 'ml' })}`;
        return `Today: ${formatMinutes(t)}`;
      }
      const last = latest[key];
      return last ? `Last: ${formatValue(last)} · ${formatWhen(last.measured_at)}` : 'Nothing logged yet';
    }
    const last = latest[key];
    return last ? `${formatValue(last)} · ${formatWhen(last.measured_at)}` : 'Nothing logged yet';
  }

  const row = (key: MetricKey, title?: string) => (
    <ListRow
      key={key}
      icon={METRICS[key].icon}
      title={title ?? METRICS[key].label}
      subtitle={subtitleFor(key)}
      onPress={() => router.push(`/track/${key}`)}
    />
  );

  return (
    <Screen bottomInset={120}>
      <View style={{ gap: space.xs }}>
        <AppText variant="title" accessibilityRole="header">
          Track
        </AppText>
        <AppText variant="body" color={colors.inkMuted}>
          Log your measurements and see how they change over time.
        </AppText>
      </View>

      {error ? <AppText variant="small" color={colors.critical}>{error}</AppText> : null}

      <WaterCard totalMl={today.water ?? 0} goalMl={profile?.water_goal_ml ?? 2000} onAdd={addWater} />

      <Button title="Log a measurement" icon="add-circle-outline" onPress={() => router.push('/track/log')} />

      <Section title="Vitals" grouped>
        {row('blood_pressure')}
        {row('heart_rate')}
        {row('glucose')}
        {row('spo2')}
        {row('temperature')}
      </Section>

      <Section title="Body" grouped>
        {row('weight', 'Weight and BMI')}
      </Section>

      <Section title="Daily habits" grouped>
        {row('steps')}
        {row('sleep')}
        {row('exercise')}
        <ListRow icon="restaurant-outline" title="Food" milestone={9} onPress={() => comingSoon('Food', 9)} />
      </Section>

      <Section title="More" grouped>
        <ListRow icon="medkit-outline" title="Medicines and reminders" subtitle="Today's doses, reminders and history" onPress={() => router.push('/meds')} />
        <ListRow icon="git-commit-outline" title="Health timeline" subtitle="Your history, from first record to today" onPress={() => router.push('/timeline')} />
      </Section>

      <AppText variant="caption" color={colors.inkMuted} align="center">
        All values here were entered by you. Automatic import from Apple Health comes in a later version.
      </AppText>
    </Screen>
  );
}
