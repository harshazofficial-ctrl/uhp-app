// New record — shows the picked file and asks for its details, then
// uploads it to private storage and saves the record.

import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { Image, StyleSheet, View } from 'react-native';
import { AppText } from '../../src/components/AppText';
import { Card } from '../../src/components/Card';
import { Screen } from '../../src/components/Screen';
import { ScreenHeader } from '../../src/components/ScreenHeader';
import { colors, radius, space } from '../../src/design/tokens';
import { createDocument } from '../../src/features/records/api';
import { DetailsForm } from '../../src/features/records/DetailsForm';
import { DocMime, PickedFile } from '../../src/features/records/types';
import { useAuth } from '../../src/lib/auth';

const ALLOWED: DocMime[] = ['image/jpeg', 'image/png', 'image/heic', 'application/pdf'];

export default function NewRecord() {
  const { user } = useAuth();
  const params = useLocalSearchParams<{ uri?: string; name?: string; mime?: string; size?: string }>();

  const mime = ALLOWED.includes(params.mime as DocMime) ? (params.mime as DocMime) : null;
  if (!params.uri || !mime) {
    return (
      <Screen>
        <ScreenHeader title="Add a record" />
        <AppText variant="body">No file was selected. Please go back and choose a document.</AppText>
      </Screen>
    );
  }

  const file: PickedFile = {
    uri: params.uri,
    name: params.name || 'document',
    mimeType: mime,
    size: params.size ? Number(params.size) : null,
  };
  const isPdf = mime === 'application/pdf';
  const suggestedTitle = isPdf ? file.name.replace(/\.pdf$/i, '').replace(/[-_]+/g, ' ').slice(0, 80) : '';

  const save = async (details: Parameters<typeof createDocument>[2]) => {
    if (!user) return 'Please sign in again.';
    const result = await createDocument(user.id, file, details);
    if (result.error !== null) return result.error;
    router.replace(`/records/${result.data.id}`);
    return null;
  };

  return (
    <Screen>
      <ScreenHeader title="Add record details" subtitle="This helps you find it later." />

      <Card style={styles.preview}>
        {isPdf ? (
          <View style={styles.pdf}>
            <Ionicons name="document-text" size={40} color={colors.accent} />
            <AppText variant="bodyStrong" numberOfLines={2} style={{ flex: 1 }}>
              {file.name}
            </AppText>
          </View>
        ) : (
          <Image source={{ uri: file.uri }} style={styles.image} resizeMode="contain" accessibilityLabel="Selected photo" />
        )}
        {file.size ? (
          <AppText variant="caption" color={colors.inkMuted}>
            {(file.size / (1024 * 1024)).toFixed(1)} MB
          </AppText>
        ) : null}
      </Card>

      <DetailsForm initial={{ title: suggestedTitle }} submitLabel="Save to my records" onSubmit={save} onCancel={() => router.back()} />

      <AppText variant="caption" color={colors.inkMuted} align="center">
        From Milestone 4, UHP can read the document for you and fill these in — you will always check before saving.
      </AppText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  preview: { gap: space.sm, alignItems: 'center' },
  image: { width: '100%', height: 260, borderRadius: radius.button, backgroundColor: colors.background },
  pdf: { flexDirection: 'row', alignItems: 'center', gap: space.md, alignSelf: 'stretch' },
});
