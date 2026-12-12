// Profile — account details, health profile, settings and sign-out.
// Rows not built yet are labelled with the milestone that builds them.

import { router } from 'expo-router';
import { Alert, View } from 'react-native';
import { AppText } from '../../src/components/AppText';
import { Avatar } from '../../src/components/Avatar';
import { Card } from '../../src/components/Card';
import { ListRow } from '../../src/components/ListRow';
import { Screen } from '../../src/components/Screen';
import { Section } from '../../src/components/Section';
import { colors, space } from '../../src/design/tokens';
import { useAuth } from '../../src/lib/auth';
import { comingSoon } from '../../src/lib/comingSoon';
import { initialsFor, nameFor, useProfile } from '../../src/lib/profile';

export default function Profile() {
  const { user, signOut } = useAuth();
  const { profile, conditions } = useProfile();
  const historyCount = conditions.length;

  const confirmSignOut = () =>
    Alert.alert('Sign out?', 'You can sign back in any time.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: () => signOut() },
    ]);

  return (
    <Screen bottomInset={120}>
      <Card style={{ alignItems: 'center', gap: space.sm, paddingVertical: space.xl }}>
        <Avatar initials={initialsFor(profile, user)} size={72} />
        <AppText variant="heading">{nameFor(profile, user)}</AppText>
        <AppText variant="small" color={colors.inkMuted}>
          {user?.email}
        </AppText>
      </Card>

      <Section title="Health profile" grouped>
        <ListRow icon="medical-outline" title="Emergency card" subtitle="Blood group, allergies, contact" onPress={() => router.push('/account/emergency')} />
        <ListRow icon="person-outline" title="Personal information" subtitle="Date of birth, blood group, height" onPress={() => router.push('/account/personal')} />
        <ListRow icon="clipboard-outline" title="Medical history" subtitle={historyCount ? `${historyCount} item${historyCount === 1 ? '' : 's'}` : 'Conditions, allergies, surgeries'} onPress={() => router.push('/account/history')} />
      </Section>

      <Section title="Settings" grouped>
        <ListRow icon="notifications-outline" title="Notifications and reminders" subtitle="Medicine reminders and lock-screen privacy" onPress={() => router.push('/meds')} />
        <ListRow icon="finger-print-outline" title="App lock" subtitle="Face ID or passcode to open UHP" onPress={() => router.push('/account/security')} />
        <ListRow icon="lock-closed-outline" title="Privacy and consent" onPress={() => router.push('/account/privacy')} />
        <ListRow icon="language-outline" title="Language and units" milestone={9} onPress={() => comingSoon('Language and units', 9)} />
        <ListRow icon="download-outline" title="Export my data" subtitle="PDF summary or complete data file" onPress={() => router.push('/account/export')} />
      </Section>

      <Section grouped>
        <ListRow icon="log-out-outline" title="Sign out" onPress={confirmSignOut} />
        <ListRow icon="trash-outline" title="Delete account" tone="critical" onPress={() => router.push('/account/delete')} />
      </Section>

      <View style={{ alignItems: 'center' }}>
        <AppText variant="caption" color={colors.inkMuted}>
          UHP · Universal Health Partner · v0.7 (Milestone 7)
        </AppText>
      </View>
    </Screen>
  );
}
