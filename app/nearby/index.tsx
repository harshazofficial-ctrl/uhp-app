// Nearby care — hospitals, specialist doctors, pharmacies and labs near you.
// Google map with numbered pins + a matching list with distance, opening
// status, call and directions. Emergency numbers are always at the top.

import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { ActivityIndicator, Image, Linking, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '../../src/components/AppText';
import { Button } from '../../src/components/Button';
import { Card } from '../../src/components/Card';
import { ChipGroup } from '../../src/components/ChipGroup';
import { Screen } from '../../src/components/Screen';
import { ScreenHeader } from '../../src/components/ScreenHeader';
import { TextField } from '../../src/components/TextField';
import { colors, radius, space } from '../../src/design/tokens';
import {
  CATEGORIES,
  Category,
  Coords,
  distanceKm,
  formatDistance,
  getLocation,
  Place,
  SearchResult,
  searchNearby,
  SPECIALTIES,
} from '../../src/features/nearby/api';

export default function Nearby() {
  const [category, setCategory] = useState<Category>('hospital');
  const [specialty, setSpecialty] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [openNow, setOpenNow] = useState(false);
  const [coords, setCoords] = useState<Coords | null>(null);
  const [result, setResult] = useState<SearchResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function search() {
    setError(null);
    if (category === 'specialist' && !specialty && !text.trim()) {
      setError('Choose a type of specialist, or type a name.');
      return;
    }
    setBusy(true);
    let here = coords;
    if (!here) {
      const loc = await getLocation();
      if (!loc.coords) {
        setBusy(false);
        setError(loc.error);
        return;
      }
      here = loc.coords;
      setCoords(here);
    }
    const r = await searchNearby({ category, specialty, text, coords: here, openNow });
    setBusy(false);
    if (r.error) setError(r.error);
    else setResult(r.data);
  }

  async function refreshLocation() {
    setCoords(null);
    const loc = await getLocation();
    if (loc.coords) setCoords(loc.coords);
    else setError(loc.error);
  }

  function directions(p: Place) {
    const url = p.maps_url ?? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.name)}&query_place_id=${p.id}`;
    Linking.openURL(url);
  }

  const results = result?.results ?? [];

  return (
    <Screen>
      <ScreenHeader title="Nearby care" subtitle="Hospitals, specialists, pharmacies and labs near you." />

      <Card style={styles.emergency}>
        <Ionicons name="warning-outline" size={22} color={colors.critical} />
        <View style={{ flex: 1, gap: space.xs }}>
          <AppText variant="bodyStrong" color={colors.critical}>Medical emergency?</AppText>
          <AppText variant="small">Call now — don't wait to search.</AppText>
          <View style={styles.callRow}>
            <Pressable style={styles.callBtn} onPress={() => Linking.openURL('tel:112')} accessibilityRole="button" accessibilityLabel="Call 112, India emergency">
              <Ionicons name="call" size={16} color={colors.white} />
              <AppText variant="caption" color={colors.white}>112 India</AppText>
            </Pressable>
            <Pressable style={styles.callBtn} onPress={() => Linking.openURL('tel:108')} accessibilityRole="button" accessibilityLabel="Call 108, India ambulance">
              <Ionicons name="call" size={16} color={colors.white} />
              <AppText variant="caption" color={colors.white}>108 Ambulance</AppText>
            </Pressable>
            <Pressable style={styles.callBtn} onPress={() => Linking.openURL('tel:999')} accessibilityRole="button" accessibilityLabel="Call 999, UK emergency">
              <Ionicons name="call" size={16} color={colors.white} />
              <AppText variant="caption" color={colors.white}>999 UK</AppText>
            </Pressable>
          </View>
        </View>
      </Card>

      <View style={{ gap: space.md }}>
        <ChipGroup<Category>
          allowClear={false}
          options={CATEGORIES}
          value={category}
          onChange={(v) => {
            if (v) {
              setCategory(v);
              setResult(null);
            }
          }}
        />
        {category === 'specialist' ? (
          <ChipGroup label="Type of specialist" options={SPECIALTIES} value={specialty} onChange={setSpecialty} />
        ) : null}
        <TextField
          label={category === 'specialist' ? 'Or a doctor / clinic name (optional)' : 'Name (optional)'}
          value={text}
          onChangeText={setText}
          placeholder={category === 'hospital' ? 'e.g. Apollo, NHS, children\'s' : category === 'lab' ? 'e.g. thyroid test, MRI' : ''}
          maxLength={80}
          returnKeyType="search"
          onSubmitEditing={search}
        />
        <ChipGroup
          options={[{ value: 'open', label: 'Open now only' }]}
          value={openNow ? 'open' : null}
          onChange={(v) => setOpenNow(v === 'open')}
        />
        <Button title="Search near me" icon="search" onPress={search} loading={busy} />
        {error ? <AppText variant="small" color={colors.critical}>{error}</AppText> : null}
      </View>

      {busy && !result ? <ActivityIndicator color={colors.accent} /> : null}

      {result ? (
        <>
          {result.map ? (
            <View style={styles.mapWrap}>
              <Image
                source={{ uri: result.map }}
                style={styles.map}
                resizeMode="cover"
                accessibilityLabel={`Google map with ${Math.min(results.length, result.labels.length)} numbered places near you`}
              />
            </View>
          ) : null}

          {results.length ? (
            <Card style={{ gap: 0, paddingVertical: space.xs }}>
              {results.map((p, i) => {
                const label = result.labels[i];
                const km = coords ? distanceKm(coords, { lat: p.lat, lng: p.lng }) : null;
                return (
                  <View key={p.id} style={[styles.place, i > 0 && styles.divider]}>
                    <View style={styles.pin}>
                      <AppText variant="caption" color={colors.white}>{label ?? '•'}</AppText>
                    </View>
                    <View style={{ flex: 1, gap: 2 }}>
                      <AppText variant="bodyStrong">{p.name}</AppText>
                      <AppText variant="small" color={colors.inkMuted}>
                        {[p.type, km !== null ? formatDistance(km) : null].filter(Boolean).join(' · ')}
                      </AppText>
                      {p.address ? <AppText variant="caption" color={colors.inkMuted}>{p.address}</AppText> : null}
                      <View style={styles.metaRow}>
                        {p.temporarily_closed ? (
                          <AppText variant="caption" color={colors.critical}>Temporarily closed</AppText>
                        ) : p.open_now === true ? (
                          <AppText variant="caption" color={colors.success}>Open now</AppText>
                        ) : p.open_now === false ? (
                          <AppText variant="caption" color={colors.warning}>Closed now</AppText>
                        ) : null}
                        {p.rating !== null ? (
                          <AppText variant="caption" color={colors.inkMuted}>
                            ★ {p.rating.toFixed(1)}{p.rating_count ? ` (${p.rating_count.toLocaleString()})` : ''} on Google
                          </AppText>
                        ) : null}
                      </View>
                      <View style={styles.actions}>
                        {p.phone_intl || p.phone ? (
                          <Pressable
                            style={styles.action}
                            onPress={() => Linking.openURL(`tel:${(p.phone_intl ?? p.phone ?? '').replace(/[^\d+]/g, '')}`)}
                            accessibilityRole="button"
                            accessibilityLabel={`Call ${p.name}`}
                          >
                            <Ionicons name="call-outline" size={16} color={colors.accent} />
                            <AppText variant="caption" color={colors.accent}>Call</AppText>
                          </Pressable>
                        ) : null}
                        <Pressable style={styles.action} onPress={() => directions(p)} accessibilityRole="button" accessibilityLabel={`Directions to ${p.name}`}>
                          <Ionicons name="navigate-outline" size={16} color={colors.accent} />
                          <AppText variant="caption" color={colors.accent}>Directions</AppText>
                        </Pressable>
                      </View>
                    </View>
                  </View>
                );
              })}
            </Card>
          ) : (
            <AppText variant="small" color={colors.inkMuted}>
              Nothing found within about 10 km. Try another type, remove "Open now only", or type a name.
            </AppText>
          )}

          <View style={{ gap: space.xs }}>
            <AppText variant="caption" color={colors.inkMuted}>
              Results and ratings from Google Maps. Distances are straight-line. Check opening times and services before you go.
            </AppText>
            <AppText variant="caption" color={colors.inkMuted}>
              UHP does not recommend or endorse any doctor, hospital or business.
            </AppText>
            <Button title="Update my location" variant="ghost" icon="locate-outline" onPress={refreshLocation} />
          </View>
        </>
      ) : (
        <AppText variant="caption" color={colors.inkMuted}>
          Your location is used only for this search, rounded to about 100 m, and is not saved.
        </AppText>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  emergency: { flexDirection: 'row', gap: space.md, borderColor: colors.critical, backgroundColor: colors.criticalSoft },
  callRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.xs },
  callBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 40,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    backgroundColor: colors.critical,
  },
  mapWrap: { borderRadius: radius.card, overflow: 'hidden', borderWidth: 1, borderColor: colors.border },
  map: { width: '100%', aspectRatio: 16 / 9 },
  place: { flexDirection: 'row', gap: space.md, paddingVertical: space.md },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  pin: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  actions: { flexDirection: 'row', gap: space.lg, marginTop: space.xs },
  action: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 36 },
});
