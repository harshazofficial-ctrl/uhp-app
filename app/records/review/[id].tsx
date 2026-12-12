// Review & confirm — the AI's reading of a document, fully editable.
// NOTHING is saved to the health record until the user taps "Confirm".
// Clearly labelled as AI-read, with warnings and a link to the original.

import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { AppText } from '../../../src/components/AppText';
import { Button } from '../../../src/components/Button';
import { Card } from '../../../src/components/Card';
import { ChipGroup } from '../../../src/components/ChipGroup';
import { Screen } from '../../../src/components/Screen';
import { ScreenHeader } from '../../../src/components/ScreenHeader';
import { Section } from '../../../src/components/Section';
import { TextField } from '../../../src/components/TextField';
import { colors, radius, space, type } from '../../../src/design/tokens';
import { getDocument, getViewUrl } from '../../../src/features/records/api';
import { CATEGORIES, DocCategory, HealthDocument } from '../../../src/features/records/types';
import { confirmExtraction, discardExtraction, getExtraction } from '../../../src/features/scanner/api';
import { Extraction, LabFlag, ScanLabResult, ScanMedicine } from '../../../src/features/scanner/types';
import { useAuth } from '../../../src/lib/auth';
import { checkPastDate } from '../../../src/lib/dates';
import { nameFor, useProfile } from '../../../src/lib/profile';

const TYPE_TO_CATEGORY: Record<string, DocCategory> = {
  prescription: 'prescription',
  lab_report: 'lab_report',
  imaging: 'imaging',
  consultation: 'consultation',
};

export default function ReviewScan() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const { profile } = useProfile();
  const [extraction, setExtraction] = useState<Extraction | null>(null);
  const [doc, setDoc] = useState<HealthDocument | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  // editable copies
  const [category, setCategory] = useState<DocCategory>('other');
  const [title, setTitle] = useState('');
  const [date, setDate] = useState('');
  const [provider, setProvider] = useState('');
  const [doctor, setDoctor] = useState('');
  const [department, setDepartment] = useState('');
  const [medicines, setMedicines] = useState<ScanMedicine[]>([]);
  const [results, setResults] = useState<ScanLabResult[]>([]);
  const [checked, setChecked] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      if (!id) return;
      const ex = await getExtraction(id);
      if (ex.error !== null) {
        setLoadError(ex.error);
        return;
      }
      const d = await getDocument(ex.data.document_id);
      if (d.error !== null) {
        setLoadError(d.error);
        return;
      }
      const r = ex.data.result;
      setExtraction(ex.data);
      setDoc(d.data);
      setCategory(TYPE_TO_CATEGORY[r.document_type] ?? d.data.category);
      setTitle(r.title || d.data.title);
      setDate(r.document_date ?? d.data.doc_date ?? '');
      setProvider(r.provider_name ?? d.data.provider_name ?? '');
      setDoctor(r.doctor_name ?? d.data.doctor_name ?? '');
      setDepartment(r.department ?? d.data.department ?? '');
      setMedicines(r.medicines ?? []);
      setResults(r.lab_results ?? []);
    })();
  }, [id]);

  const openOriginal = async () => {
    if (!doc) return;
    const link = await getViewUrl(doc.storage_path);
    if (link.error === null) await WebBrowser.openBrowserAsync(link.data);
  };

  const updateMed = (i: number, field: keyof ScanMedicine, value: string) =>
    setMedicines((prev) => prev.map((m, idx) => (idx === i ? { ...m, [field]: value || null, name: field === 'name' ? value : m.name } : m)));
  const updateResult = (i: number, field: 'test_name' | 'value' | 'unit' | 'reference_range', value: string) =>
    setResults((prev) =>
      prev.map((r, idx) =>
        idx === i ? { ...r, [field]: field === 'test_name' || field === 'value' ? value : value || null } : r,
      ),
    );

  const onConfirm = async () => {
    if (!extraction) return;
    setFormError(null);
    if (!title.trim()) return setFormError('Please give this record a name.');
    const dateErr = checkPastDate(date, 'Date');
    if (dateErr) return setFormError(dateErr);
    if (medicines.some((m) => !m.name.trim())) return setFormError('Every medicine needs a name, or remove the empty one.');
    if (results.some((r) => !r.test_name.trim() || !r.value.trim())) return setFormError('Every test needs a name and a result, or remove it.');
    if (!checked) return setFormError('Please confirm you have checked the values against the document.');

    setSaving(true);
    const err = await confirmExtraction(
      extraction.id,
      {
        category,
        title: title.trim(),
        doc_date: date.trim() || null,
        provider_name: provider.trim() || null,
        doctor_name: doctor.trim() || null,
        department: department.trim() || null,
        notes: doc?.notes ?? null,
      },
      medicines.map((m) => ({ ...m, name: m.name.trim() })),
      results.map((r) => ({ ...r, test_name: r.test_name.trim(), value: r.value.trim() })),
    );
    setSaving(false);
    if (err) return setFormError(err);
    router.replace(`/records/${extraction.document_id}`);
  };

  const onDiscard = () => {
    if (!extraction) return;
    Alert.alert('Discard this scan?', 'Nothing from it will be saved. Your document stays in your records.', [
      { text: 'Keep reviewing', style: 'cancel' },
      {
        text: 'Discard',
        style: 'destructive',
        onPress: async () => {
          const err = await discardExtraction(extraction);
          if (err) Alert.alert('Could not discard', err);
          else router.back();
        },
      },
    ]);
  };

  if (loadError) {
    return (
      <Screen>
        <ScreenHeader title="Review scan" />
        <AppText variant="body">{loadError}</AppText>
      </Screen>
    );
  }
  if (!extraction || !doc) {
    return (
      <Screen>
        <ScreenHeader title="Review scan" />
        <ActivityIndicator color={colors.accent} />
      </Screen>
    );
  }

  const r = extraction.result;
  if (extraction.status !== 'needs_review') {
    return (
      <Screen>
        <ScreenHeader title="Review scan" />
        <AppText variant="body">This scan was already {extraction.status}.</AppText>
        <Button title="Back to record" onPress={() => router.replace(`/records/${extraction.document_id}`)} />
      </Screen>
    );
  }

  const myName = nameFor(profile, user).toLowerCase();
  const docName = (r.patient_name ?? '').toLowerCase();
  const nameMismatch = !!docName && myName !== 'there' && !docName.split(/\s+/).some((part) => part.length > 2 && myName.includes(part));

  return (
    <Screen>
      <ScreenHeader title="Check what UHP read" subtitle="Compare every value with your document. Edit anything that is wrong." />

      {/* AI banner */}
      <Card tone="info" style={{ gap: space.sm }}>
        <View style={styles.row}>
          <Ionicons name="sparkles-outline" size={20} color={colors.accent} />
          <AppText variant="bodyStrong">Read by AI — needs your check</AppText>
        </View>
        <AppText variant="small">
          AI can misread handwriting, numbers and units. Nothing is saved until you confirm.
        </AppText>
        <AppText variant="small" color={colors.inkMuted}>
          Reading quality: {r.confidence === 'high' ? 'clear' : r.confidence === 'medium' ? 'partly clear' : 'unclear — check carefully'}
        </AppText>
        <Button title="View original document" variant="ghost" icon="document-outline" onPress={openOriginal} />
      </Card>

      {r.document_type === 'unreadable' ? (
        <Card style={styles.warnCard}>
          <AppText variant="bodyStrong" color={colors.warning}>UHP could not read this document</AppText>
          <AppText variant="small">Try a clearer photo: flat page, good light, whole page in the frame.</AppText>
        </Card>
      ) : null}

      {nameMismatch ? (
        <Card style={styles.warnCard}>
          <AppText variant="bodyStrong" color={colors.warning}>Name on document: {r.patient_name}</AppText>
          <AppText variant="small">This may not match your profile. Make sure this document is yours before confirming.</AppText>
        </Card>
      ) : null}

      {r.warnings.length ? (
        <Card style={styles.warnCard}>
          <AppText variant="bodyStrong" color={colors.warning}>Please double-check</AppText>
          {r.warnings.map((w, i) => (
            <AppText key={i} variant="small">• {w}</AppText>
          ))}
        </Card>
      ) : null}

      {/* Details */}
      <Section title="Details">
        <View style={{ gap: space.lg }}>
          <ChipGroup
            label="Type of record"
            options={CATEGORIES.map((c) => ({ value: c.value, label: c.label }))}
            value={category}
            onChange={(v) => v && setCategory(v)}
            allowClear={false}
          />
          <TextField label="Name" value={title} onChangeText={setTitle} />
          <TextField label="Date (YYYY-MM-DD)" value={date} onChangeText={setDate} keyboardType="numbers-and-punctuation" maxLength={10} />
          <TextField label="Hospital, clinic or lab" value={provider} onChangeText={setProvider} />
          <TextField label="Doctor" value={doctor} onChangeText={setDoctor} />
          <TextField label="Department" value={department} onChangeText={setDepartment} />
        </View>
      </Section>

      {/* Medicines */}
      {medicines.length || category === 'prescription' ? (
        <Section title={`Medicines (${medicines.length})`}>
          {medicines.map((m, i) => (
            <Card key={i} style={{ gap: space.sm }}>
              <View style={styles.row}>
                <AppText variant="caption" color={colors.inkMuted} style={{ flex: 1 }}>MEDICINE {i + 1}</AppText>
                <RemoveButton label={`Remove ${m.name || 'medicine'}`} onPress={() => setMedicines((p) => p.filter((_, idx) => idx !== i))} />
              </View>
              <SmallField label="Name" value={m.name} onChange={(v) => updateMed(i, 'name', v)} strong />
              <View style={styles.pair}>
                <SmallField label="Strength" value={m.strength ?? ''} onChange={(v) => updateMed(i, 'strength', v)} />
                <SmallField label="Dose" value={m.dosage ?? ''} onChange={(v) => updateMed(i, 'dosage', v)} />
              </View>
              <View style={styles.pair}>
                <SmallField label="How often" value={m.frequency ?? ''} onChange={(v) => updateMed(i, 'frequency', v)} />
                <SmallField label="For how long" value={m.duration ?? ''} onChange={(v) => updateMed(i, 'duration', v)} />
              </View>
              <SmallField label="Instructions" value={m.instructions ?? ''} onChange={(v) => updateMed(i, 'instructions', v)} />
            </Card>
          ))}
          <Button
            title="Add a medicine"
            variant="ghost"
            icon="add"
            onPress={() => setMedicines((p) => [...p, { name: '', strength: null, dosage: null, frequency: null, duration: null, instructions: null }])}
          />
        </Section>
      ) : null}

      {/* Lab results */}
      {results.length || category === 'lab_report' ? (
        <Section title={`Test results (${results.length})`}>
          {results.map((t, i) => (
            <Card key={i} style={{ gap: space.sm }}>
              <View style={styles.row}>
                <View style={{ flex: 1 }}>
                  <SmallField label="Test" value={t.test_name} onChange={(v) => updateResult(i, 'test_name', v)} strong />
                </View>
                <RemoveButton label={`Remove ${t.test_name || 'test'}`} onPress={() => setResults((p) => p.filter((_, idx) => idx !== i))} />
              </View>
              <View style={styles.pair}>
                <SmallField label="Result" value={t.value} onChange={(v) => updateResult(i, 'value', v)} />
                <SmallField label="Unit" value={t.unit ?? ''} onChange={(v) => updateResult(i, 'unit', v)} />
              </View>
              <View style={styles.row}>
                <View style={{ flex: 1 }}>
                  <SmallField label="Reference range (as printed)" value={t.reference_range ?? ''} onChange={(v) => updateResult(i, 'reference_range', v)} />
                </View>
                <FlagTag flag={t.flag} />
              </View>
            </Card>
          ))}
          <Button
            title="Add a test"
            variant="ghost"
            icon="add"
            onPress={() => setResults((p) => [...p, { test_name: '', value: '', unit: null, reference_range: null, ref_low: null, ref_high: null, flag: 'unknown' }])}
          />
        </Section>
      ) : null}

      {/* Confirmation */}
      <Pressable
        onPress={() => setChecked((c) => !c)}
        accessibilityRole="checkbox"
        accessibilityState={{ checked }}
        style={styles.check}
      >
        <Ionicons name={checked ? 'checkbox' : 'square-outline'} size={26} color={checked ? colors.accent : colors.inkMuted} />
        <AppText variant="body" style={{ flex: 1 }}>
          I have checked these values against my document.
        </AppText>
      </Pressable>

      {formError ? (
        <AppText variant="small" color={colors.critical} accessibilityLiveRegion="polite">{formError}</AppText>
      ) : null}

      <View style={{ gap: space.sm }}>
        <Button title="Confirm and save" icon="checkmark" onPress={onConfirm} loading={saving} disabled={!checked} />
        <Button title="Discard scan" variant="ghost" onPress={onDiscard} />
      </View>

      <AppText variant="caption" color={colors.inkMuted} align="center">
        UHP copies information from your document. It does not diagnose or give medical advice.
      </AppText>
    </Screen>
  );
}

function SmallField({ label, value, onChange, strong }: { label: string; value: string; onChange: (v: string) => void; strong?: boolean }) {
  return (
    <View style={{ flex: 1, gap: 2 }}>
      <AppText variant="caption" color={colors.inkMuted}>{label}</AppText>
      <TextInput
        value={value}
        onChangeText={onChange}
        accessibilityLabel={label}
        style={[styles.small, strong && { fontWeight: '600' }]}
        placeholder="—"
        placeholderTextColor={colors.inkMuted}
      />
    </View>
  );
}

function RemoveButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={10} style={styles.remove}>
      <Ionicons name="close-circle-outline" size={22} color={colors.inkMuted} />
    </Pressable>
  );
}

function FlagTag({ flag }: { flag: LabFlag }) {
  if (flag === 'unknown') return null;
  const out = flag !== 'normal';
  const label = flag === 'high' ? 'High' : flag === 'low' ? 'Low' : flag === 'abnormal' ? 'Outside range' : 'In range';
  return (
    <View style={[styles.flag, { backgroundColor: out ? '#FBF1E1' : colors.accentSoft }]}>
      <Ionicons name={out ? 'alert-circle-outline' : 'checkmark-circle-outline'} size={14} color={out ? colors.warning : colors.success} />
      <AppText variant="caption" color={out ? colors.warning : colors.success}>{label}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  pair: { flexDirection: 'row', gap: space.md },
  small: {
    ...type.small,
    color: colors.ink,
    minHeight: 44,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.button,
    paddingHorizontal: space.md,
    backgroundColor: colors.surface,
  },
  remove: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  warnCard: { gap: space.xs, borderColor: colors.warning, borderWidth: 1.5 },
  check: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.sm, minHeight: 48 },
  flag: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: space.sm, paddingVertical: 4, borderRadius: radius.pill, marginTop: 16 },
});
