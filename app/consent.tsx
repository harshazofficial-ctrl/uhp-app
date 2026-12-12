// Consent screen — shown once after sign-up (and again if the wording
// changes). The terms consent is required; AI processing and reminders
// are optional and can be changed any time in Profile → Privacy.

import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText } from '../src/components/AppText';
import { Button } from '../src/components/Button';
import { Card } from '../src/components/Card';
import { Screen } from '../src/components/Screen';
import { Section } from '../src/components/Section';
import { ToggleRow } from '../src/components/ToggleRow';
import { colors, radius, space } from '../src/design/tokens';
import { useAuth } from '../src/lib/auth';
import { useProfile } from '../src/lib/profile';

export default function Consent() {
  const { saveConsents } = useProfile();
  const { signOut } = useAuth();
  const [terms, setTerms] = useState(false);
  const [ai, setAi] = useState(false);
  const [reminders, setReminders] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onContinue = async () => {
    if (!terms) {
      setError('Please agree to the terms to continue.');
      return;
    }
    setSaving(true);
    setError(null);
    const err = await saveConsents({ terms_privacy: true, ai_processing: ai, reminders });
    setSaving(false);
    if (err) setError(err);
    // On success the app opens automatically.
  };

  return (
    <Screen>
      <View style={styles.hero}>
        <View style={styles.icon}>
          <Ionicons name="shield-checkmark-outline" size={32} color={colors.accent} />
        </View>
        <AppText variant="title" align="center" accessibilityRole="header">
          Your data, your choice
        </AppText>
        <AppText variant="body" color={colors.inkMuted} align="center">
          Before you start, here is how UHP handles your health information.
        </AppText>
      </View>

      <Card tone="info" style={{ gap: space.sm }}>
        <AppText variant="small">• Your records are private and only visible to you.</AppText>
        <AppText variant="small">• Stored securely on servers in India (Mumbai).</AppText>
        <AppText variant="small">• Never sold, and never shared without your permission.</AppText>
        <AppText variant="small">• You can export or delete everything at any time.</AppText>
        <AppText variant="small">• UHP explains information; it does not diagnose or replace your doctor.</AppText>
      </Card>

      <Section grouped>
        <ToggleRow
          title="Terms and privacy"
          description="I agree to UHP's terms and privacy notice. (UHP is in testing; the full policy will be published before public launch.)"
          value={terms}
          onChange={(v) => {
            setTerms(v);
            if (v) setError(null);
          }}
          required
        />
        <ToggleRow
          title="AI document reading"
          description="Allow UHP to send a document you upload to a secure AI service so it can read it for you. Optional — you can still store documents without this."
          value={ai}
          onChange={setAi}
        />
        <ToggleRow
          title="Reminders"
          description="Allow medication and health reminders on this phone."
          value={reminders}
          onChange={setReminders}
        />
      </Section>

      {error ? (
        <AppText variant="small" color={colors.critical} accessibilityLiveRegion="polite">
          {error}
        </AppText>
      ) : null}

      <View style={{ gap: space.sm }}>
        <Button title="Continue" onPress={onContinue} loading={saving} disabled={!terms} />
        <Button title="Sign out" variant="ghost" onPress={signOut} />
      </View>

      <AppText variant="caption" color={colors.inkMuted} align="center">
        You can change the optional choices any time in Profile → Privacy and consent.
      </AppText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', gap: space.sm, marginTop: space.xl },
  icon: {
    width: 72,
    height: 72,
    borderRadius: radius.pill,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space.xs,
  },
});
