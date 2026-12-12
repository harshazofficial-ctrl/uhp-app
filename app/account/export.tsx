// Export my data — a complete data file (JSON) and a readable health
// summary (PDF). Both are made on this phone and opened in the share sheet.

import { useState } from 'react';
import { Alert, View } from 'react-native';
import { AppText } from '../../src/components/AppText';
import { Button } from '../../src/components/Button';
import { Card } from '../../src/components/Card';
import { Screen } from '../../src/components/Screen';
import { ScreenHeader } from '../../src/components/ScreenHeader';
import { colors, space } from '../../src/design/tokens';
import { exportJson, exportPdf } from '../../src/features/account/export';
import { useAuth } from '../../src/lib/auth';

export default function ExportData() {
  const { user } = useAuth();
  const [busy, setBusy] = useState<'pdf' | 'json' | null>(null);

  async function run(kind: 'pdf' | 'json') {
    setBusy(kind);
    try {
      if (kind === 'pdf') await exportPdf(user?.email);
      else await exportJson(user?.email);
    } catch (e) {
      Alert.alert('Export did not finish', (e as Error)?.message || 'Please try again.');
    } finally {
      setBusy(null);
    }
  }

  return (
    <Screen>
      <ScreenHeader title="Export my data" subtitle="Your information belongs to you. Take a copy any time." />

      <Card style={{ gap: space.md }}>
        <AppText variant="heading">Health summary (PDF)</AppText>
        <AppText variant="small" color={colors.inkMuted}>
          A readable summary: personal details, medical history, current medicines, latest and recent readings, checked
          lab results, health events and a list of your documents. Useful to keep or to show a doctor.
        </AppText>
        <Button title="Create PDF summary" icon="document-text-outline" onPress={() => run('pdf')} loading={busy === 'pdf'} disabled={busy !== null} />
      </Card>

      <Card style={{ gap: space.md }}>
        <AppText variant="heading">Complete data (JSON)</AppText>
        <AppText variant="small" color={colors.inkMuted}>
          Everything UHP stores for your account, in a standard format other apps and services can read.
        </AppText>
        <Button title="Create data file" variant="secondary" icon="code-download-outline" onPress={() => run('json')} loading={busy === 'json'} disabled={busy !== null} />
      </Card>

      <View style={{ gap: space.xs }}>
        <AppText variant="caption" color={colors.inkMuted}>
          The files are made on this phone and open in the share sheet, so you choose where they go (Files, AirDrop, email…).
        </AppText>
        <AppText variant="caption" color={colors.inkMuted}>
          Your document photos and PDFs are not copied into these files. Open any record to view or share the original.
        </AppText>
        <AppText variant="caption" color={colors.inkMuted}>
          These files contain private health information. Only share them with people you trust.
        </AppText>
      </View>
    </Screen>
  );
}
