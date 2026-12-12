// Record detail — preview the file (photo inline, PDF opens in a viewer),
// see its details, edit them, or delete the record.

import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Image, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '../../src/components/AppText';
import { Button } from '../../src/components/Button';
import { Card } from '../../src/components/Card';
import { Screen } from '../../src/components/Screen';
import { ScreenHeader } from '../../src/components/ScreenHeader';
import { colors, radius, space } from '../../src/design/tokens';
import { deleteDocument, getDocument, getViewUrl, updateDocument } from '../../src/features/records/api';
import { DetailsForm } from '../../src/features/records/DetailsForm';
import { categoryIcon, categoryLabel, HealthDocument } from '../../src/features/records/types';
import { formatDate } from '../../src/lib/dates';
import { useProfile } from '../../src/lib/profile';
import { getConfirmedValues, getPendingExtraction, runScan } from '../../src/features/scanner/api';
import { Extraction, LabResultRow, PrescriptionItem } from '../../src/features/scanner/types';

export default function RecordDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [doc, setDoc] = useState<HealthDocument | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const { consents } = useProfile();
  const [pending, setPending] = useState<Extraction | null>(null);
  const [medicines, setMedicines] = useState<PrescriptionItem[]>([]);
  const [labResults, setLabResults] = useState<LabResultRow[]>([]);
  const [scanning, setScanning] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    const result = await getDocument(id);
    if (result.error !== null) {
      setError(result.error);
      return;
    }
    setDoc(result.data);
    setPending(await getPendingExtraction(result.data.id));
    const confirmed = await getConfirmedValues(result.data.id);
    setMedicines(confirmed.medicines);
    setLabResults(confirmed.labResults);
    if (result.data.mime_type !== 'application/pdf') {
      const link = await getViewUrl(result.data.storage_path);
      if (link.error === null) setUrl(link.data);
    }
  }, [id]);

  // Reload when coming back from the review screen
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const scan = async () => {
    if (!doc) return;
    if (!consents.ai_processing) {
      Alert.alert(
        'AI reading is switched off',
        'To let UHP read this document, turn on "AI document reading" in Profile → Privacy and consent.',
        [
          { text: 'Not now', style: 'cancel' },
          { text: 'Open settings', onPress: () => router.push('/account/privacy') },
        ],
      );
      return;
    }
    setScanning(true);
    const result = await runScan(doc.id);
    setScanning(false);
    if (result.error !== null) {
      Alert.alert('Could not read document', result.error);
      return;
    }
    router.push(`/records/review/${result.data.extractionId}`);
  };

  const openFile = async () => {
    if (!doc) return;
    const link = await getViewUrl(doc.storage_path); // fresh 5-minute link
    if (link.error !== null) {
      Alert.alert('Could not open', link.error);
      return;
    }
    await WebBrowser.openBrowserAsync(link.data, { presentationStyle: WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET });
  };

  const confirmDelete = () => {
    if (!doc) return;
    Alert.alert('Delete this record?', `"${doc.title}" and its file will be permanently deleted. This cannot be undone.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          setDeleting(true);
          const err = await deleteDocument(doc);
          setDeleting(false);
          if (err) Alert.alert('Could not delete', err);
          else router.back();
        },
      },
    ]);
  };

  if (error) {
    return (
      <Screen>
        <ScreenHeader title="Record" />
        <AppText variant="body">{error}</AppText>
      </Screen>
    );
  }

  if (!doc) {
    return (
      <Screen>
        <ScreenHeader title="Record" />
        <ActivityIndicator color={colors.accent} />
      </Screen>
    );
  }

  if (editing) {
    return (
      <Screen>
        <ScreenHeader title="Edit details" />
        <DetailsForm
          initial={doc}
          submitLabel="Save changes"
          onCancel={() => setEditing(false)}
          onSubmit={async (details) => {
            const result = await updateDocument(doc.id, details);
            if (result.error !== null) return result.error;
            setDoc(result.data);
            setEditing(false);
            return null;
          }}
        />
      </Screen>
    );
  }

  const isPdf = doc.mime_type === 'application/pdf';

  return (
    <Screen>
      <ScreenHeader title={doc.title} subtitle={`${categoryLabel(doc.category)}${doc.doc_date ? ' · ' + formatDate(doc.doc_date) : ''}`} />

      <Card style={{ gap: space.md }}>
        {isPdf ? (
          <Pressable onPress={openFile} accessibilityRole="button" accessibilityLabel="Open PDF" style={styles.pdf}>
            <Ionicons name="document-text" size={44} color={colors.accent} />
            <View style={{ flex: 1 }}>
              <AppText variant="bodyStrong">PDF document</AppText>
              <AppText variant="small" color={colors.inkMuted}>Tap to open</AppText>
            </View>
            <Ionicons name="open-outline" size={22} color={colors.accent} />
          </Pressable>
        ) : url ? (
          <Pressable onPress={openFile} accessibilityRole="button" accessibilityLabel="Open full-size photo">
            <Image source={{ uri: url }} style={styles.image} resizeMode="contain" accessibilityLabel={doc.title} />
          </Pressable>
        ) : (
          <View style={[styles.image, styles.center]}>
            <ActivityIndicator color={colors.accent} />
          </View>
        )}
        {!isPdf ? <Button title="View full size" variant="ghost" icon="expand-outline" onPress={openFile} /> : null}
      </Card>

      <Card style={{ gap: space.md }}>
        <Row icon={categoryIcon(doc.category)} label="Type" value={categoryLabel(doc.category)} />
        <Row icon="calendar-outline" label="Date" value={doc.doc_date ? formatDate(doc.doc_date) : 'Not added'} />
        <Row icon="business-outline" label="Hospital / clinic / lab" value={doc.provider_name || 'Not added'} />
        <Row icon="person-outline" label="Doctor" value={doc.doctor_name || 'Not added'} />
        <Row icon="git-branch-outline" label="Department" value={doc.department || 'Not added'} />
        {doc.notes ? <Row icon="create-outline" label="Notes" value={doc.notes} /> : null}
        <Row icon="cloud-done-outline" label="Stored" value={`Privately · added ${formatDate(doc.created_at.slice(0, 10))}`} />
      </Card>

      {/* AI scanner */}
      {pending ? (
        <Card tone="info" style={{ gap: space.sm }}>
          <AppText variant="bodyStrong">A scan is waiting for your check</AppText>
          <AppText variant="small">Review what UHP read, then confirm or discard it.</AppText>
          <Button title="Review scan" icon="eye-outline" onPress={() => router.push(`/records/review/${pending.id}`)} />
        </Card>
      ) : doc.status !== 'confirmed' && doc.mime_type !== 'image/heic' ? (
        <Card tone="info" style={{ gap: space.sm }}>
          <AppText variant="bodyStrong">Let UHP read this document</AppText>
          <AppText variant="small">
            UHP can fill in the details, medicines and test results for you. You check everything before it is saved.
          </AppText>
          {scanning ? (
            <View style={{ alignItems: 'center', gap: space.sm, paddingVertical: space.sm }}>
              <ActivityIndicator color={colors.accent} />
              <AppText variant="small" color={colors.inkMuted}>Reading your document… this takes 10–40 seconds.</AppText>
            </View>
          ) : (
            <Button title="Read with AI" icon="sparkles-outline" onPress={scan} />
          )}
        </Card>
      ) : null}

      {/* Confirmed values */}
      {medicines.length ? (
        <Card style={{ gap: space.md }}>
          <VerifiedHeader title={`Medicines (${medicines.length})`} />
          {medicines.map((m) => (
            <View key={m.id} style={styles.valueRow}>
              <AppText variant="bodyStrong">{m.name}{m.strength ? ` ${m.strength}` : ''}</AppText>
              <AppText variant="small" color={colors.inkMuted}>
                {[m.dosage, m.frequency, m.duration].filter(Boolean).join(' · ') || 'No dose details'}
              </AppText>
              {m.instructions ? <AppText variant="small" color={colors.inkMuted}>{m.instructions}</AppText> : null}
            </View>
          ))}
          <Button
            title="Add to my medicines"
            variant="secondary"
            icon="alarm-outline"
            onPress={() => router.push('/meds/from-prescription')}
          />
        </Card>
      ) : null}

      {labResults.length ? (
        <Card style={{ gap: space.md }}>
          <VerifiedHeader title={`Test results (${labResults.length})`} />
          {labResults.map((t) => {
            const out = t.flag === 'high' || t.flag === 'low' || t.flag === 'abnormal';
            return (
              <Pressable
                key={t.id}
                onPress={() => router.push(`/labs/${encodeURIComponent(t.test_name)}`)}
                style={[styles.valueRow, styles.labRow]}
                accessibilityRole="button"
                accessibilityHint="Shows all your results for this test and an explanation"
              >
                <View style={{ flex: 1 }}>
                  <AppText variant="body">{t.test_name}</AppText>
                  {t.ref_text ? <AppText variant="caption" color={colors.inkMuted}>Range {t.ref_text}</AppText> : null}
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <AppText variant="bodyStrong" color={out ? colors.warning : colors.ink}>
                    {t.value_text}{t.unit ? ` ${t.unit}` : ''}
                  </AppText>
                  {out ? (
                    <AppText variant="caption" color={colors.warning}>
                      {t.flag === 'high' ? 'High' : t.flag === 'low' ? 'Low' : 'Outside range'}
                    </AppText>
                  ) : null}
                </View>
                <Ionicons name="chevron-forward" size={16} color={colors.inkMuted} />
              </Pressable>
            );
          })}
          <AppText variant="caption" color={colors.inkMuted}>
            Tap a test to see all your results for it and a plain-language explanation. Results outside the lab's range
            are worth discussing with your doctor. UHP does not diagnose.
          </AppText>
        </Card>
      ) : null}

      <View style={{ gap: space.sm }}>
        <Button title="Edit details" variant="secondary" icon="create-outline" onPress={() => setEditing(true)} />
        <Button title={deleting ? 'Deleting…' : 'Delete record'} variant="ghost" icon="trash-outline" onPress={confirmDelete} disabled={deleting} />
      </View>
    </Screen>
  );
}

function VerifiedHeader({ title }: { title: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
      <AppText variant="heading" style={{ flex: 1 }}>{title}</AppText>
      <Ionicons name="checkmark-circle" size={16} color={colors.success} />
      <AppText variant="caption" color={colors.success}>Checked by you</AppText>
    </View>
  );
}

function Row({ icon, label, value }: { icon: string; label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Ionicons name={icon as keyof typeof Ionicons.glyphMap} size={20} color={colors.accent} style={{ marginTop: 2 }} />
      <View style={{ flex: 1 }}>
        <AppText variant="caption" color={colors.inkMuted}>{label}</AppText>
        <AppText variant="body">{value}</AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  image: { width: '100%', height: 320, borderRadius: radius.button, backgroundColor: colors.background },
  center: { alignItems: 'center', justifyContent: 'center' },
  pdf: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.sm },
  row: { flexDirection: 'row', gap: space.md },
  valueRow: { gap: 2, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: space.sm },
  labRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
});
