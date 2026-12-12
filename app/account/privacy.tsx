// Privacy and consent — view and change the optional choices made on the
// consent screen. Changes save immediately.

import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Linking, View } from 'react-native';
import { AppText } from '../../src/components/AppText';
import { Card } from '../../src/components/Card';
import { ListRow } from '../../src/components/ListRow';
import { Screen } from '../../src/components/Screen';
import { ScreenHeader } from '../../src/components/ScreenHeader';
import { Section } from '../../src/components/Section';
import { ToggleRow } from '../../src/components/ToggleRow';
import { colors, space } from '../../src/design/tokens';
import { useProfile } from '../../src/lib/profile';
import { ConsentType } from '../../src/lib/types';

export default function Privacy() {
  const { consents, saveConsents } = useProfile();
  const [busy, setBusy] = useState<ConsentType | null>(null);

  const toggle = async (type: ConsentType, value: boolean) => {
    setBusy(type);
    const err = await saveConsents({ [type]: value } as Partial<Record<ConsentType, boolean>>);
    setBusy(null);
    if (err) Alert.alert('Could not save', err);
  };

  return (
    <Screen>
      <ScreenHeader title="Privacy and consent" subtitle="You decide how UHP uses your information." />

      <Section grouped>
        <ToggleRow
          title="AI document reading"
          description="Let UHP send a document you upload to a secure AI service to read it. Turn off to store documents without AI."
          value={consents.ai_processing}
          onChange={(v) => toggle('ai_processing', v)}
          disabled={busy !== null}
        />
        <ToggleRow
          title="Find documents in my photos"
          description="Let UHP send small previews of the photos you choose to scan to a secure AI service, to spot medical documents. Previews are never stored."
          value={consents.gallery_scan}
          onChange={(v) => toggle('gallery_scan', v)}
          disabled={busy !== null}
        />
        <ToggleRow
          title="Reminders"
          description="Medication and health reminders on this phone."
          value={consents.reminders}
          onChange={(v) => toggle('reminders', v)}
          disabled={busy !== null}
        />
      </Section>

      <Card tone="info" style={{ gap: space.sm }}>
        <AppText variant="bodyStrong">What UHP promises</AppText>
        <AppText variant="small">• Only you can see your records — enforced by the database itself.</AppText>
        <AppText variant="small">• Data is stored in India (Mumbai) and encrypted in transit and at rest.</AppText>
        <AppText variant="small">• Your information is never sold or used for advertising.</AppText>
        <AppText variant="small">• Nothing is shared with doctors or anyone else unless you choose to.</AppText>
      </Card>

      <View style={{ gap: space.xs }}>
        <AppText variant="small" color={colors.inkMuted}>
          You agreed to the terms and privacy notice when you set up UHP.
        </AppText>
      </View>

      <Card style={{ gap: space.sm }}>
        <AppText variant="bodyStrong">How your information is handled</AppText>
        <AppText variant="small">
          <AppText variant="small" style={{ fontWeight: '600' }}>Storage. </AppText>
          Your records, readings and files are kept in a private database and file store run by Supabase in Mumbai,
          India. The database itself checks every request so that only your signed-in account can read your rows.
        </AppText>
        <AppText variant="small">
          <AppText variant="small" style={{ fontWeight: '600' }}>AI. </AppText>
          Only when you tap "Read with AI", scan your photos, "Explain with AI" or "Summarise with AI" (and the switches
          above are on), that document, small photo previews, the results of that one lab test, or your calculated
          insight numbers are sent to Anthropic's Claude AI service. Under its commercial terms this data is not used to
          train AI models. AI readings are shown to you to check before they are saved, and AI explanations are always
          labelled as AI.
        </AppText>
        <AppText variant="small">
          <AppText variant="small" style={{ fontWeight: '600' }}>Nearby care. </AppText>
          When you search for nearby care, your location (rounded to about 100 m) and what you searched for are sent to
          Google Maps Platform to find places. UHP does not save your location or the results. Google's handling of this
          data is covered by the{' '}
          <AppText variant="small" color={colors.accent} onPress={() => Linking.openURL('https://policies.google.com/privacy')}>
            Google Privacy Policy
          </AppText>
          .
        </AppText>
        <AppText variant="small">
          <AppText variant="small" style={{ fontWeight: '600' }}>On this phone. </AppText>
          Reminders, the app lock and a few display settings stay on this phone only.
        </AppText>
        <AppText variant="small">
          <AppText variant="small" style={{ fontWeight: '600' }}>Your control. </AppText>
          You can export everything or delete your account at any time.
        </AppText>
      </Card>

      <Section grouped>
        <ListRow icon="finger-print-outline" title="App lock" subtitle="Face ID or passcode to open UHP" onPress={() => router.push('/account/security')} />
        <ListRow icon="download-outline" title="Export my data" subtitle="PDF summary or complete data file" onPress={() => router.push('/account/export')} />
        <ListRow icon="trash-outline" title="Delete account" tone="critical" onPress={() => router.push('/account/delete')} />
      </Section>
    </Screen>
  );
}
