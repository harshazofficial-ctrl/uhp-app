// Personal information — name, date of birth, gender, blood group,
// height, weight, phone. Everything except the name is optional.

import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, View } from 'react-native';
import { AppText } from '../../src/components/AppText';
import { Button } from '../../src/components/Button';
import { ChipGroup } from '../../src/components/ChipGroup';
import { Screen } from '../../src/components/Screen';
import { ScreenHeader } from '../../src/components/ScreenHeader';
import { TextField } from '../../src/components/TextField';
import { colors, space } from '../../src/design/tokens';
import { checkPastDate } from '../../src/lib/dates';
import { useProfile } from '../../src/lib/profile';
import { BloodGroup, Gender } from '../../src/lib/types';

const GENDERS: { value: Gender; label: string }[] = [
  { value: 'female', label: 'Female' },
  { value: 'male', label: 'Male' },
  { value: 'other', label: 'Other' },
  { value: 'prefer_not', label: 'Prefer not to say' },
];

const BLOOD_GROUPS: { value: BloodGroup; label: string }[] = [
  'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-',
].map((g) => ({ value: g as BloodGroup, label: g })).concat([{ value: 'unknown', label: "Don't know" }]);

function toNumberOrNull(text: string): number | null {
  const t = text.trim().replace(',', '.');
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : NaN;
}

export default function PersonalInfo() {
  const { profile, saveProfile } = useProfile();
  const [name, setName] = useState(profile?.full_name ?? '');
  const [dob, setDob] = useState(profile?.date_of_birth ?? '');
  const [gender, setGender] = useState<Gender | null>(profile?.gender ?? null);
  const [blood, setBlood] = useState<BloodGroup | null>(profile?.blood_group ?? null);
  const [height, setHeight] = useState(profile?.height_cm != null ? String(profile.height_cm) : '');
  const [weight, setWeight] = useState(profile?.weight_kg != null ? String(profile.weight_kg) : '');
  const [phone, setPhone] = useState(profile?.phone ?? '');
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const onSave = async () => {
    setFormError(null);
    const h = toNumberOrNull(height);
    const w = toNumberOrNull(weight);
    const next: Record<string, string | null> = {
      name: name.trim() ? null : 'Please enter your name.',
      dob: checkPastDate(dob, 'Date of birth'),
      height: h === null || (h >= 30 && h <= 260) ? null : 'Enter height in cm, between 30 and 260.',
      weight: w === null || (w >= 1 && w <= 400) ? null : 'Enter weight in kg, between 1 and 400.',
      phone: phone.trim().length <= 30 ? null : 'Phone number is too long.',
    };
    setErrors(next);
    if (Object.values(next).some(Boolean)) return;

    setSaving(true);
    const err = await saveProfile({
      full_name: name.trim(),
      date_of_birth: dob.trim() || null,
      gender,
      blood_group: blood,
      height_cm: h,
      weight_kg: w,
      phone: phone.trim() || null,
    });
    setSaving(false);
    if (err) {
      setFormError(err);
      return;
    }
    Alert.alert('Saved', 'Your personal information is up to date.');
    router.back();
  };

  return (
    <Screen>
      <ScreenHeader title="Personal information" subtitle="Only your name is required. Add the rest when you're ready." />

      <View style={{ gap: space.lg }}>
        <TextField label="Full name" value={name} onChangeText={setName} error={errors.name} autoComplete="name" />
        <TextField
          label="Date of birth (YYYY-MM-DD)"
          value={dob}
          onChangeText={setDob}
          error={errors.dob}
          placeholder="1990-05-21"
          keyboardType="numbers-and-punctuation"
          maxLength={10}
        />
        <ChipGroup label="Gender (optional)" options={GENDERS} value={gender} onChange={setGender} />
        <ChipGroup label="Blood group" options={BLOOD_GROUPS} value={blood} onChange={setBlood} />
        <View style={{ flexDirection: 'row', gap: space.md }}>
          <View style={{ flex: 1 }}>
            <TextField label="Height (cm)" value={height} onChangeText={setHeight} error={errors.height} keyboardType="decimal-pad" placeholder="170" />
          </View>
          <View style={{ flex: 1 }}>
            <TextField label="Weight (kg)" value={weight} onChangeText={setWeight} error={errors.weight} keyboardType="decimal-pad" placeholder="68" />
          </View>
        </View>
        <TextField label="Phone (optional)" value={phone} onChangeText={setPhone} error={errors.phone} keyboardType="phone-pad" autoComplete="tel" placeholder="+91 98765 43210" />
      </View>

      {formError ? (
        <AppText variant="small" color={colors.critical} accessibilityLiveRegion="polite">
          {formError}
        </AppText>
      ) : null}

      <Button title="Save" onPress={onSave} loading={saving} />
    </Screen>
  );
}
