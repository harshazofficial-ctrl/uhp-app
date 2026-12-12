// Import many files at once — e.g. open WhatsApp's saved-files folder in
// the iPhone file picker, tap "Select", choose files (or Select All).

import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, View } from 'react-native';
import { AppText } from '../../src/components/AppText';
import { Button } from '../../src/components/Button';
import { Card } from '../../src/components/Card';
import { Screen } from '../../src/components/Screen';
import { ScreenHeader } from '../../src/components/ScreenHeader';
import { colors, space } from '../../src/design/tokens';
import { ImportDone } from '../../src/features/importer/ImportDone';
import { importFiles, ImportSummary } from '../../src/features/importer/importQueue';
import { ProgressBar } from '../../src/features/importer/ProgressBar';
import { chooseManyFiles } from '../../src/features/records/pickFile';
import { PickedFile } from '../../src/features/records/types';
import { useAuth } from '../../src/lib/auth';

export default function ImportManyFiles() {
  const { user } = useAuth();
  const [files, setFiles] = useState<PickedFile[]>([]);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [summary, setSummary] = useState<ImportSummary | null>(null);

  const pick = async () => {
    try {
      setBusy(true);
      const picked = await chooseManyFiles();
      setFiles(picked);
    } catch {
      Alert.alert('Could not open files', 'Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const doImport = async () => {
    if (!user) return;
    setBusy(true);
    const s = await importFiles(user.id, files, (done, total) => setProgress({ done, total }));
    setBusy(false);
    setSummary(s);
  };

  if (summary) {
    return (
      <Screen>
        <ScreenHeader title="Import complete" />
        <ImportDone summary={summary} />
      </Screen>
    );
  }

  return (
    <Screen>
      <ScreenHeader title="Import many files" subtitle="Add up to 50 PDFs or images at once." />

      <Card tone="info" style={{ gap: space.sm }}>
        <AppText variant="bodyStrong">Tip: WhatsApp documents</AppText>
        <AppText variant="small">
          In WhatsApp, open a chat → tap the PDF or photo → Share → Save to Files. Then tap "Choose files" below, open that folder, tap Select and pick them all.
        </AppText>
      </Card>

      {files.length ? (
        <Card style={{ gap: space.sm }}>
          <AppText variant="bodyStrong">{files.length} file{files.length === 1 ? '' : 's'} chosen</AppText>
          {files.slice(0, 12).map((f, i) => (
            <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
              <Ionicons name={f.mimeType === 'application/pdf' ? 'document-text-outline' : 'image-outline'} size={18} color={colors.accent} />
              <AppText variant="small" numberOfLines={1} style={{ flex: 1 }}>{f.name}</AppText>
            </View>
          ))}
          {files.length > 12 ? <AppText variant="caption" color={colors.inkMuted}>…and {files.length - 12} more</AppText> : null}
        </Card>
      ) : null}

      {busy && progress.total ? (
        <Card style={{ gap: space.sm }}>
          <ProgressBar done={progress.done} total={progress.total} />
          <AppText variant="small">Adding {progress.done} of {progress.total}…</AppText>
        </Card>
      ) : null}

      <View style={{ gap: space.sm }}>
        {files.length ? (
          <>
            <Button title={`Import ${files.length} file${files.length === 1 ? '' : 's'}`} icon="cloud-upload-outline" onPress={doImport} loading={busy} />
            <Button title="Choose different files" variant="ghost" onPress={pick} disabled={busy} />
          </>
        ) : (
          <Button title="Choose files" icon="folder-open-outline" onPress={pick} loading={busy} />
        )}
        <Button title="Cancel" variant="ghost" onPress={() => router.back()} disabled={busy} />
      </View>
    </Screen>
  );
}
