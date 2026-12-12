// Home — the daily health overview. Tiles show
// "No data yet": UHP never invents health numbers. Tiles fill in as
// later milestones add tracking, medications and records.

import { router } from 'expo-router';
import { Alert, StyleSheet, View } from 'react-native';
import { AppText } from '../../src/components/AppText';
import { Avatar } from '../../src/components/Avatar';
import { Button } from '../../src/components/Button';
import { Card } from '../../src/components/Card';
import { EmptyState } from '../../src/components/EmptyState';
import { ListRow } from '../../src/components/ListRow';
import { Screen } from '../../src/components/Screen';
import { Section } from '../../src/components/Section';
import { StatCard } from '../../src/components/StatCard';
import { colors, space } from '../../src/design/tokens';
import { useAuth } from '../../src/lib/auth';
import { initialsFor, nameFor, useProfile } from '../../src/lib/profile';
import { DocumentRow } from '../../src/features/records/DocumentRow';
import { useDocuments } from '../../src/features/records/useDocuments';
import { DoseRow } from '../../src/features/meds/DoseRow';
import { isLate } from '../../src/features/meds/schedule';
import { useMeds } from '../../src/features/meds/useMeds';
import { formatMinutes } from '../../src/features/track/metrics';
import { formatWhen, useOverview } from '../../src/features/track/useOverview';

function greeting(date = new Date()) {
  const h = date.getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

export default function Home() {
  const { user } = useAuth();
  const { profile } = useProfile();
  const { documents } = useDocuments();
  const { meds, doses, today: todayISO, markDose } = useMeds();
  const track = useOverview();
  const hr = track.latest.heart_rate;
  const waterMl = track.today.water ?? 0;
  const takenCount = doses.filter((d) => d.log?.status === 'taken').length;
  const upcoming = doses.filter((d) => !d.log).slice(0, 3);
  const recent = [...documents].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 3);
  const firstName = nameFor(profile, user).split(' ')[0];
  const emergencyIncomplete =
    !profile?.blood_group || !profile?.emergency_contact_name || !profile?.emergency_contact_phone;
  const today = new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <Screen bottomInset={120}>
      {/* Greeting */}
      <View style={styles.header}>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="small" color={colors.inkMuted}>
            {today}
          </AppText>
          <AppText variant="title">
            {greeting()}, {firstName}
          </AppText>
        </View>
        <Avatar initials={initialsFor(profile, user)} />
      </View>

      {/* Prompt to finish the Emergency Card */}
      {emergencyIncomplete ? (
        <Card tone="info" style={{ gap: space.md }}>
          <AppText variant="bodyStrong">Set up your Emergency Card</AppText>
          <AppText variant="small">
            Add your blood group, allergies and an emergency contact so they are ready when it matters.
          </AppText>
          <Button title="Set up now" icon="medical-outline" onPress={() => router.push('/account/emergency')} />
        </Card>
      ) : null}

      {/* Health overview */}
      <Section title="Today">
        <View style={styles.grid}>
          <StatCard
            icon="footsteps-outline"
            label="Steps"
            value={track.today.steps ? Math.round(track.today.steps).toLocaleString() : null}
            hint={track.today.steps ? 'Entered by you' : 'Tap to log'}
            onPress={() => router.push(track.today.steps ? '/track/steps' : '/track/log?metric=steps')}
          />
          <StatCard
            icon="moon-outline"
            label="Sleep"
            value={track.today.sleep ? formatMinutes(track.today.sleep) : null}
            hint={track.today.sleep ? 'Entered by you' : 'Tap to log'}
            onPress={() => router.push(track.today.sleep ? '/track/sleep' : '/track/log?metric=sleep')}
          />
        </View>
        <View style={styles.grid}>
          <StatCard
            icon="water-outline"
            label="Water"
            value={waterMl ? `${(waterMl / 1000).toLocaleString(undefined, { maximumFractionDigits: 2 })} L` : null}
            hint={`Goal ${((profile?.water_goal_ml ?? 2000) / 1000).toLocaleString()} L · tap to add`}
            onPress={() => router.push('/track/water')}
          />
          <StatCard
            icon="heart-outline"
            label="Heart rate"
            value={hr ? `${Math.round(hr.value)} bpm` : null}
            hint={hr ? formatWhen(hr.measured_at) : 'Tap to log'}
            onPress={() => router.push(hr ? '/track/heart_rate' : '/track/log?metric=heart_rate')}
          />
        </View>
        <StatCard
          icon="medkit-outline"
          label="Medications today"
          value={doses.length ? `${takenCount} of ${doses.length} taken` : null}
          hint={doses.length ? 'Tap to see doses' : meds.length ? 'Nothing due today' : 'Tap to add a medicine'}
          onPress={() => router.push('/meds')}
        />
      </Section>

      {/* Quick actions */}
      <Section title="Quick actions" grouped>
        <ListRow icon="cloud-upload-outline" title="Upload report" onPress={() => router.push('/upload')} />
        <ListRow icon="document-text-outline" title="Add prescription" onPress={() => router.push('/upload')} />
        <ListRow icon="flask-outline" title="Add test result" onPress={() => router.push('/upload')} />
        <ListRow icon="speedometer-outline" title="Log vitals" onPress={() => router.push('/track/log')} />
        <ListRow icon="medical-outline" title="Add medication" onPress={() => router.push('/meds/new')} />
        <ListRow icon="location-outline" title="Find care nearby" subtitle="Hospitals, specialists, pharmacies, labs" onPress={() => router.push('/nearby')} />
      </Section>

      {/* Upcoming */}
      {upcoming.length ? (
        <Section title="Medicines still to take today" grouped>
          {upcoming.map((d) => (
            <DoseRow
              key={`${d.med.id}-${d.time}`}
              dose={d}
              late={isLate(d, todayISO)}
              onMark={async (s) => {
                const err = await markDose(d.med.id, d.time, s);
                if (err) Alert.alert('Not saved', err);
              }}
              onOpen={() => router.push('/meds')}
            />
          ))}
        </Section>
      ) : (
        <Section title="Upcoming">
          <EmptyState
            icon="alarm-outline"
            title={doses.length ? 'All done for today' : 'Nothing scheduled'}
            body={doses.length ? "You've marked every medicine due today." : 'Medication reminders, appointments and tests will appear here.'}
          />
        </Section>
      )}

      {/* Recent activity */}
      {recent.length ? (
        <Section title="Recently added" grouped>
          {recent.map((d) => (
            <DocumentRow key={d.id} doc={d} />
          ))}
        </Section>
      ) : (
        <Section title="Recent activity">
          <EmptyState
            icon="time-outline"
            title="No activity yet"
            body="Uploaded reports, doctor visits and measurements will show up here."
          />
        </Section>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  grid: { flexDirection: 'row', gap: space.md },
});
