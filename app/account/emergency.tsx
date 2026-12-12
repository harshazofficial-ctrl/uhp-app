// Emergency Card — the essentials a doctor or first responder needs:
// name, age, blood group, allergies, ongoing conditions, notes (e.g.
// current medicines) and an emergency contact with a Call button.
// Shown big and high-contrast so it can be handed to someone quickly.

import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { ReactNode, useState } from 'react';
import { Alert, Linking, StyleSheet, View } from 'react-native';
import { AppText } from '../../src/components/AppText';
import { Button } from '../../src/components/Button';
import { Card } from '../../src/components/Card';
import { Screen } from '../../src/components/Screen';
import { ScreenHeader } from '../../src/components/ScreenHeader';
import { TextField } from '../../src/components/TextField';
import { colors, radius, space } from '../../src/design/tokens';
import { useAuth } from '../../src/lib/auth';
import { ageFrom } from '../../src/lib/dates';
import { nameFor, useProfile } from '../../src/lib/profile';

export default function EmergencyCard() {
  const { user } = useAuth();
  const { profile, conditions, saveProfile } = useProfile();
  const [editing, setEditing] = useState(false);

  const allergies = conditions.filter((c) => c.kind === 'allergy');
  const ongoing = conditions.filter((c) => c.kind === 'condition' && c.status !== 'resolved');
  const age = ageFrom(profile?.date_of_birth ?? null);
  const blood = profile?.blood_group && profile.blood_group !== 'unknown' ? profile.blood_group : null;
  const contactPhone = profile?.emergency_contact_phone?.trim();

  const call = async () => {
    if (!contactPhone) return;
    const url = `tel:${contactPhone.replace(/[^\d+]/g, '')}`;
    const ok = await Linking.canOpenURL(url);
    if (ok) Linking.openURL(url);
    else Alert.alert('Cannot place call', 'Calling is not available on this device.');
  };

  if (editing) return <EditEmergency onDone={() => setEditing(false)} save={saveProfile} />;

  const missing: string[] = [];
  if (!blood) missing.push('blood group');
  if (!profile?.emergency_contact_name || !contactPhone) missing.push('emergency contact');
  if (!profile?.date_of_birth) missing.push('date of birth');

  return (
    <Screen>
      <ScreenHeader title="Emergency card" />

      <View style={styles.card} accessible accessibilityLabel="Emergency medical information">
        <View style={styles.cardHeader}>
          <Ionicons name="medical" size={22} color={colors.white} />
          <AppText variant="bodyStrong" color={colors.white}>
            EMERGENCY MEDICAL INFO
          </AppText>
        </View>

        <View style={styles.cardBody}>
          <AppText variant="title">{nameFor(profile, user)}</AppText>
          <AppText variant="body" color={colors.inkMuted}>
            {age !== null ? `${age} years` : 'Age not added'}
            {profile?.gender && profile.gender !== 'prefer_not' ? ` · ${cap(profile.gender)}` : ''}
          </AppText>

          <View style={styles.bloodRow}>
            <AppText variant="caption" color={colors.inkMuted}>BLOOD GROUP</AppText>
            <AppText variant="display" color={blood ? colors.critical : colors.inkMuted}>
              {blood ?? '—'}
            </AppText>
          </View>

          <Field label="ALLERGIES">
            {allergies.length ? (
              allergies.map((a) => (
                <AppText key={a.id} variant="bodyStrong" color={a.severity === 'severe' ? colors.critical : colors.ink}>
                  {a.name}
                  {a.severity ? ` (${a.severity})` : ''}
                </AppText>
              ))
            ) : (
              <AppText variant="body" color={colors.inkMuted}>None recorded</AppText>
            )}
          </Field>

          <Field label="ONGOING CONDITIONS">
            {ongoing.length ? (
              ongoing.map((c) => <AppText key={c.id} variant="body">{c.name}</AppText>)
            ) : (
              <AppText variant="body" color={colors.inkMuted}>None recorded</AppText>
            )}
          </Field>

          <Field label="NOTES & CURRENT MEDICINES">
            <AppText variant="body" color={profile?.emergency_notes ? colors.ink : colors.inkMuted}>
              {profile?.emergency_notes || 'None added'}
            </AppText>
          </Field>

          <Field label="EMERGENCY CONTACT">
            {profile?.emergency_contact_name ? (
              <>
                <AppText variant="bodyStrong">
                  {profile.emergency_contact_name}
                  {profile.emergency_contact_relation ? ` (${profile.emergency_contact_relation})` : ''}
                </AppText>
                {contactPhone ? <AppText variant="body">{contactPhone}</AppText> : null}
              </>
            ) : (
              <AppText variant="body" color={colors.inkMuted}>Not added</AppText>
            )}
          </Field>
        </View>
      </View>

      {contactPhone ? (
        <Button title={`Call ${profile?.emergency_contact_name ?? 'contact'}`} icon="call" onPress={call} />
      ) : null}

      {missing.length ? (
        <Card tone="info" style={{ gap: space.xs }}>
          <AppText variant="bodyStrong">Complete your card</AppText>
          <AppText variant="small">Still missing: {missing.join(', ')}.</AppText>
        </Card>
      ) : null}

      <View style={{ gap: space.sm }}>
        <Button title="Edit contact and notes" variant="secondary" icon="create-outline" onPress={() => setEditing(true)} />
        <Button title="Edit blood group and date of birth" variant="ghost" onPress={() => router.push('/account/personal')} />
        <Button title="Edit allergies and conditions" variant="ghost" onPress={() => router.push('/account/history?kind=allergy')} />
      </View>
    </Screen>
  );
}

function EditEmergency({ onDone, save }: { onDone: () => void; save: ReturnType<typeof useProfile>['saveProfile'] }) {
  const { profile } = useProfile();
  const [name, setName] = useState(profile?.emergency_contact_name ?? '');
  const [relation, setRelation] = useState(profile?.emergency_contact_relation ?? '');
  const [phone, setPhone] = useState(profile?.emergency_contact_phone ?? '');
  const [notes, setNotes] = useState(profile?.emergency_notes ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const onSave = async () => {
    if (phone.trim() && !/^[+\d][\d\s-]{5,29}$/.test(phone.trim())) {
      setError('Please enter a valid phone number, e.g. +91 98765 43210.');
      return;
    }
    if (notes.length > 1000) {
      setError('Notes are too long (max 1000 characters).');
      return;
    }
    setSaving(true);
    const err = await save({
      emergency_contact_name: name.trim() || null,
      emergency_contact_relation: relation.trim() || null,
      emergency_contact_phone: phone.trim() || null,
      emergency_notes: notes.trim() || null,
    });
    setSaving(false);
    if (err) setError(err);
    else onDone();
  };

  return (
    <Screen>
      <ScreenHeader title="Edit emergency card" />
      <View style={{ gap: space.lg }}>
        <TextField label="Contact name" value={name} onChangeText={setName} placeholder="e.g. Priya Royal" />
        <TextField label="Relationship" value={relation} onChangeText={setRelation} placeholder="e.g. Wife, Brother" />
        <TextField label="Contact phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="+91 98765 43210" />
        <TextField
          label="Notes and current medicines"
          value={notes}
          onChangeText={setNotes}
          multiline
          placeholder="e.g. Takes metformin 500 mg twice daily. Has a pacemaker."
          style={{ minHeight: 110, paddingTop: 14, textAlignVertical: 'top' }}
        />
        <AppText variant="caption" color={colors.inkMuted}>
          From Milestone 5, your current medicines will be added here automatically.
        </AppText>
      </View>
      {error ? <AppText variant="small" color={colors.critical}>{error}</AppText> : null}
      <Button title="Save" onPress={onSave} loading={saving} />
      <Button title="Cancel" variant="ghost" onPress={onDone} />
    </Screen>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={styles.field}>
      <AppText variant="caption" color={colors.inkMuted}>{label}</AppText>
      {children}
    </View>
  );
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.card,
    borderWidth: 2,
    borderColor: colors.critical,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    backgroundColor: colors.critical,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
  },
  cardBody: { padding: space.lg, gap: space.md },
  bloodRow: { gap: 2 },
  field: { gap: 2, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: space.md },
});
