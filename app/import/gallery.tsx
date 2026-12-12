// Find medical documents in my photos.
// Steps: choose scope → (consent) → scan with progress → review matches in a
// grid (select some or all) → import → optional "Read all with AI".

import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Image, Linking, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { AppText } from '../../src/components/AppText';
import { Button } from '../../src/components/Button';
import { Card } from '../../src/components/Card';
import { ChipGroup } from '../../src/components/ChipGroup';
import { Screen } from '../../src/components/Screen';
import { ScreenHeader } from '../../src/components/ScreenHeader';
import { ToggleRow } from '../../src/components/ToggleRow';
import { colors, radius, space } from '../../src/design/tokens';
import {
  askPhotoPermission,
  CATEGORY_LABEL,
  GalleryMatch,
  MedicalCategory,
  scanGallery,
  ScanProgress,
  ScanScope,
} from '../../src/features/importer/gallery';
import { ImportDone } from '../../src/features/importer/ImportDone';
import { importGalleryMatches, ImportSummary } from '../../src/features/importer/importQueue';
import { ProgressBar } from '../../src/features/importer/ProgressBar';
import { importedSourceRefs } from '../../src/features/records/api';
import { useAuth } from '../../src/lib/auth';
import { useProfile } from '../../src/lib/profile';

type Step = 'setup' | 'scanning' | 'results' | 'importing' | 'done';

const PERIODS: { value: string; label: string; months: number | null }[] = [
  { value: '3', label: 'Last 3 months', months: 3 },
  { value: '12', label: 'Last year', months: 12 },
  { value: '24', label: 'Last 2 years', months: 24 },
  { value: 'all', label: 'All time', months: null },
];

export default function GalleryScan() {
  const { user } = useAuth();
  const { consents, saveConsents } = useProfile();
  const { width } = useWindowDimensions();

  const [step, setStep] = useState<Step>('setup');
  const [period, setPeriod] = useState('12');
  const [kinds, setKinds] = useState<ScanScope['kinds']>('both');
  const [progress, setProgress] = useState<ScanProgress>({ checked: 0, total: 0, found: 0 });
  const [matches, setMatches] = useState<GalleryMatch[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [filter, setFilter] = useState<MedicalCategory | null>(null);
  const [importProgress, setImportProgress] = useState({ done: 0, total: 0 });
  const [summary, setSummary] = useState<ImportSummary | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const cancelled = useRef(false);

  useEffect(() => () => {
    cancelled.current = true; // stop scanning if the screen is closed
  }, []);

  const tile = Math.floor((width - 40 - 16) / 3);

  const startScan = async () => {
    if (!consents.gallery_scan) {
      Alert.alert('Please allow gallery scanning', 'Switch on "Allow UHP to check photo previews" above to continue.');
      return;
    }
    const permission = await askPhotoPermission();
    if (permission === 'denied') {
      Alert.alert('Photo access is off', 'Allow UHP (Expo Go while testing) to access your photos in iPhone Settings.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Open Settings', onPress: () => Linking.openSettings() },
      ]);
      return;
    }
    if (permission === 'limited') {
      Alert.alert(
        'Only some photos are shared',
        'UHP can only scan the photos you selected for it. To scan everything, choose "Full Access" in iPhone Settings → Photos.',
      );
    }

    cancelled.current = false;
    setScanError(null);
    setMatches([]);
    setSelected(new Set());
    setStep('scanning');

    const refs = await importedSourceRefs();
    const skip = new Set([...refs].filter((r) => r.startsWith('gallery:')).map((r) => r.slice(8)));
    const months = PERIODS.find((p) => p.value === period)?.months ?? null;

    try {
      await scanGallery(
        { sinceMonths: months, kinds, maxPhotos: 3000 },
        skip,
        setProgress,
        (found) => {
          setMatches((prev) => [...prev, ...found]);
          setSelected((prev) => {
            const next = new Set(prev);
            found.filter((f) => f.confidence !== 'low').forEach((f) => next.add(f.assetId));
            return next;
          });
        },
        () => cancelled.current,
      );
    } catch (e) {
      setScanError(e instanceof Error ? e.message : 'The scan stopped. Please try again.');
    }
    setStep('results');
  };

  const visible = useMemo(() => (filter ? matches.filter((m) => m.category === filter) : matches), [matches, filter]);
  const counts = useMemo(() => {
    const c: Partial<Record<MedicalCategory, number>> = {};
    matches.forEach((m) => (c[m.category] = (c[m.category] ?? 0) + 1));
    return c;
  }, [matches]);

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const doImport = async (list: GalleryMatch[]) => {
    if (!user || !list.length) return;
    setStep('importing');
    setImportProgress({ done: 0, total: list.length });
    const s = await importGalleryMatches(user.id, list, (done, total) => setImportProgress({ done, total }));
    setSummary(s);
    setStep('done');
  };

  // ---------- SETUP ----------
  if (step === 'setup') {
    return (
      <Screen>
        <ScreenHeader title="Find documents in my photos" subtitle="UHP looks through your photos and screenshots for prescriptions, reports and bills." />

        <Card tone="info" style={{ gap: space.sm }}>
          <AppText variant="bodyStrong">How it works</AppText>
          <AppText variant="small">1. UHP makes a tiny preview of each photo on your phone.</AppText>
          <AppText variant="small">2. Previews are checked by a secure AI service and never stored.</AppText>
          <AppText variant="small">3. You see what was found and choose what to import.</AppText>
          <AppText variant="small" color={colors.inkMuted}>Full-size photos stay on your phone until you import them.</AppText>
        </Card>

        <ChipGroup
          label="Which photos?"
          options={PERIODS.map((p) => ({ value: p.value, label: p.label }))}
          value={period}
          onChange={(v) => v && setPeriod(v)}
          allowClear={false}
        />
        <ChipGroup
          label="Include"
          options={[
            { value: 'both', label: 'Photos and screenshots' },
            { value: 'screenshots', label: 'Screenshots only' },
            { value: 'photos', label: 'Camera photos only' },
          ]}
          value={kinds}
          onChange={(v) => v && setKinds(v as ScanScope['kinds'])}
          allowClear={false}
        />

        <Card style={{ padding: 0 }}>
          <ToggleRow
            title="Allow UHP to check photo previews"
            description="Small previews of the photos in the range above are sent to a secure AI service to spot medical documents. This includes personal photos in that range. Previews are not saved."
            value={consents.gallery_scan}
            onChange={async (v) => {
              const err = await saveConsents({ gallery_scan: v });
              if (err) Alert.alert('Could not save', err);
            }}
          />
        </Card>

        <AppText variant="caption" color={colors.inkMuted}>
          Up to 3,000 photos per scan. Photos stored only in iCloud (not on this phone) are skipped. WhatsApp chats can't be read by any app — save the files to Photos or Files first.
        </AppText>

        <Button title="Start scanning" icon="scan-outline" onPress={startScan} disabled={!consents.gallery_scan} />
      </Screen>
    );
  }

  // ---------- SCANNING ----------
  if (step === 'scanning') {
    return (
      <Screen>
        <ScreenHeader title="Scanning your photos" />
        <Card style={{ gap: space.md }}>
          <ProgressBar done={progress.checked} total={progress.total} />
          <AppText variant="body">
            Checked {progress.checked.toLocaleString()} of {progress.total.toLocaleString()} photos
          </AppText>
          <AppText variant="heading" color={colors.accent}>
            {progress.found} medical document{progress.found === 1 ? '' : 's'} found
          </AppText>
          <AppText variant="small" color={colors.inkMuted}>Keep UHP open. This can take a few minutes.</AppText>
        </Card>
        <Button title="Stop and see results" variant="secondary" onPress={() => (cancelled.current = true)} />
      </Screen>
    );
  }

  // ---------- IMPORTING ----------
  if (step === 'importing') {
    return (
      <Screen>
        <ScreenHeader title="Importing" />
        <Card style={{ gap: space.md }}>
          <ProgressBar done={importProgress.done} total={importProgress.total} />
          <AppText variant="body">
            Adding {importProgress.done} of {importProgress.total} to your private records…
          </AppText>
        </Card>
      </Screen>
    );
  }

  // ---------- DONE ----------
  if (step === 'done' && summary) {
    return (
      <Screen>
        <ScreenHeader title="Import complete" />
        <ImportDone summary={summary} />
      </Screen>
    );
  }

  // ---------- RESULTS ----------
  const selectedList = matches.filter((m) => selected.has(m.assetId));
  return (
    <Screen bottomInset={160}>
      <ScreenHeader
        title={`${matches.length} found`}
        subtitle={matches.length ? 'Tap photos to select or deselect. Likely matches are already selected.' : undefined}
      />

      {scanError ? (
        <Card style={{ borderColor: colors.warning, borderWidth: 1.5, gap: space.xs }}>
          <AppText variant="bodyStrong" color={colors.warning}>Scan stopped early</AppText>
          <AppText variant="small">{scanError}</AppText>
        </Card>
      ) : null}

      {!matches.length ? (
        <Card tone="info" style={{ gap: space.sm }}>
          <AppText variant="bodyStrong">No medical documents found</AppText>
          <AppText variant="small">Try a longer time range, or add files directly with "Import many files".</AppText>
          <Button title="Scan again" variant="secondary" onPress={() => setStep('setup')} />
        </Card>
      ) : (
        <>
          <ChipGroup
            options={(Object.keys(counts) as MedicalCategory[]).map((c) => ({ value: c, label: `${CATEGORY_LABEL[c]} (${counts[c]})` }))}
            value={filter}
            onChange={setFilter}
          />

          <View style={styles.row}>
            <Button title="Select all" variant="ghost" onPress={() => setSelected(new Set(visible.map((m) => m.assetId)))} />
            <Button title="Clear" variant="ghost" onPress={() => setSelected(new Set())} />
          </View>

          <View style={styles.grid}>
            {visible.map((m) => {
              const on = selected.has(m.assetId);
              return (
                <Pressable
                  key={m.assetId}
                  onPress={() => toggle(m.assetId)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={`${m.label}, ${on ? 'selected' : 'not selected'}`}
                  style={[styles.tile, { width: tile }, on && styles.tileOn]}
                >
                  <Image source={{ uri: m.uri }} style={{ width: '100%', height: tile }} resizeMode="cover" />
                  <View style={styles.tileText}>
                    <AppText variant="caption" numberOfLines={1}>{m.label}</AppText>
                    {m.confidence === 'low' ? <AppText variant="caption" color={colors.warning}>Unsure</AppText> : null}
                  </View>
                  <View style={styles.check}>
                    <Ionicons name={on ? 'checkmark-circle' : 'ellipse-outline'} size={24} color={on ? colors.accent : colors.white} />
                  </View>
                </Pressable>
              );
            })}
          </View>

          <View style={{ gap: space.sm }}>
            <Button title={`Import ${selectedList.length} selected`} icon="cloud-upload-outline" onPress={() => doImport(selectedList)} disabled={!selectedList.length} />
            <Button title={`Import all ${matches.length}`} variant="secondary" onPress={() => doImport(matches)} />
            <Button title="Cancel" variant="ghost" onPress={() => router.back()} />
          </View>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  tile: { borderRadius: radius.button, overflow: 'hidden', backgroundColor: colors.surface, borderWidth: 2, borderColor: 'transparent' },
  tileOn: { borderColor: colors.accent },
  tileText: { padding: space.xs },
  check: { position: 'absolute', top: 6, right: 6 },
});
