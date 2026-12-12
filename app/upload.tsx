// Add / Upload sheet — opened by the floating "+" button.
// Pick a document (camera, photos or Files), then fill in its details on
// the next screen. AI reading of documents arrives in Milestone 4.

import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText } from '../src/components/AppText';
import { Card } from '../src/components/Card';
import { ListRow } from '../src/components/ListRow';
import { Section } from '../src/components/Section';
import { colors, space } from '../src/design/tokens';
import { chooseFile, choosePhoto, takePhoto } from '../src/features/records/pickFile';
import { PickedFile } from '../src/features/records/types';

export default function Upload() {
  const [busy, setBusy] = useState(false);

  const pick = async (picker: () => Promise<PickedFile | null>) => {
    if (busy) return;
    setBusy(true);
    try {
      const file = await picker();
      if (!file) return; // cancelled
      router.replace({
        pathname: '/records/new',
        params: { uri: file.uri, name: file.name, mime: file.mimeType, size: file.size != null ? String(file.size) : '' },
      });
    } catch (e) {
      Alert.alert('Could not add document', e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <AppText variant="title" accessibilityRole="header" style={{ flex: 1 }}>
          Add to your health record
        </AppText>
        <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Close" hitSlop={12} style={styles.close}>
          <Ionicons name="close" size={26} color={colors.ink} />
        </Pressable>
      </View>

      <View style={styles.body}>
        <Section title="Upload a document" grouped>
          <ListRow icon="camera-outline" title="Take a photo" subtitle="Prescription or report" onPress={() => pick(takePhoto)} />
          <ListRow icon="images-outline" title="Choose from photos" onPress={() => pick(choosePhoto)} />
          <ListRow icon="document-outline" title="Choose a PDF or file" subtitle="From Files, iCloud, WhatsApp downloads" onPress={() => pick(chooseFile)} />
        </Section>

        {busy ? <ActivityIndicator color={colors.accent} /> : null}

        <Section title="Find documents with AI" grouped>
          <ListRow
            icon="sparkles-outline"
            title="Scan my photos with AI"
            subtitle="Finds prescriptions, reports and bills in your gallery"
            onPress={() => router.replace('/import/gallery')}
          />
          <ListRow
            icon="albums-outline"
            title="Import many files"
            subtitle="Up to 50 PDFs or images at once, e.g. WhatsApp files"
            onPress={() => router.replace('/import/files')}
          />
        </Section>

        <Section title="Add manually" grouped>
          <ListRow icon="medical-outline" title="Medication" subtitle="Add a medicine and set reminders" onPress={() => router.push('/meds/new')} />
          <ListRow icon="speedometer-outline" title="Vitals" subtitle="Blood pressure, glucose, weight and more" onPress={() => router.push('/track/log')} />
        </Section>

        <Card tone="info" style={{ gap: space.xs }}>
          <AppText variant="bodyStrong">Private by design</AppText>
          <AppText variant="small">
            Files are stored in a private space only you can open. Photo tips: lay the page flat, use good light, and fill the frame.
          </AppText>
        </Card>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space.screen,
    paddingTop: space.lg,
    gap: space.md,
  },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  body: { paddingHorizontal: space.screen, paddingTop: space.xl, gap: space.xl },
});
