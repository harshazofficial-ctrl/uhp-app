// Shown after a bulk import: what was imported, then the optional
// "Read all with AI" step that sorts the documents and fills in details
// as drafts for the user to review.

import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { View } from 'react-native';
import { AppText } from '../../components/AppText';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { colors, space } from '../../design/tokens';
import { useProfile } from '../../lib/profile';
import { ImportSummary, readAllWithAI, ReadSummary } from './importQueue';
import { ProgressBar } from './ProgressBar';

export function ImportDone({ summary }: { summary: ImportSummary }) {
  const { consents } = useProfile();
  const [reading, setReading] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [result, setResult] = useState<ReadSummary | null>(null);
  const cancelled = useRef(false);

  const count = summary.imported.length;
  const readable = Math.min(count, 25);

  const start = async () => {
    cancelled.current = false;
    setReading(true);
    const r = await readAllWithAI(
      summary.imported.slice(0, 25),
      (done, total) => setProgress({ done, total }),
      () => cancelled.current,
    );
    setReading(false);
    setResult(r);
  };

  return (
    <View style={{ gap: space.lg }}>
      <Card tone="accent" style={{ gap: space.xs }}>
        <AppText variant="heading">
          {count} document{count === 1 ? '' : 's'} added to your records
        </AppText>
        {summary.skipped ? <AppText variant="small">{summary.skipped} were already in UHP and were skipped.</AppText> : null}
        {summary.failed ? <AppText variant="small" color={colors.warning}>{summary.failed} could not be added.</AppText> : null}
        <AppText variant="small" color={colors.inkMuted}>They are stored privately in My Health.</AppText>
      </Card>

      {count > 0 && !result ? (
        <Card tone="info" style={{ gap: space.md }}>
          <AppText variant="bodyStrong">Let AI sort and read them</AppText>
          <AppText variant="small">
            UHP will work out each document's type, date, doctor, medicines and test results. You review every one before anything is saved.
            {count > 25 ? ` Up to 25 documents can be read per day; the first ${readable} will be read now.` : ''}
          </AppText>
          {reading ? (
            <View style={{ gap: space.sm }}>
              <ProgressBar done={progress.done} total={progress.total || readable} />
              <AppText variant="small" color={colors.inkMuted}>
                Reading {progress.done} of {progress.total || readable}… about 20 seconds each.
              </AppText>
              <Button title="Stop" variant="ghost" onPress={() => (cancelled.current = true)} />
            </View>
          ) : consents.ai_processing ? (
            <Button title={`Read ${readable} with AI`} icon="sparkles-outline" onPress={start} />
          ) : (
            <View style={{ gap: space.sm }}>
              <AppText variant="small" color={colors.warning}>AI document reading is switched off in Privacy and consent.</AppText>
              <Button title="Open privacy settings" variant="secondary" onPress={() => router.push('/account/privacy')} />
            </View>
          )}
        </Card>
      ) : null}

      {result ? (
        <Card tone="info" style={{ gap: space.sm }}>
          <AppText variant="bodyStrong">{result.drafted} ready for your review</AppText>
          {result.failed ? <AppText variant="small">{result.failed} could not be read — you can try them again from each record.</AppText> : null}
          {result.stoppedReason ? <AppText variant="small" color={colors.warning}>{result.stoppedReason}</AppText> : null}
          {result.drafted ? <Button title="Review now" icon="checkmark-done-outline" onPress={() => router.replace('/records/queue')} /> : null}
        </Card>
      ) : null}

      <Button title="Go to My Health" variant={result ? 'ghost' : 'secondary'} onPress={() => router.replace('/health')} />
    </View>
  );
}
