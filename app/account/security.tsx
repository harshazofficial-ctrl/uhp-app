// App lock — Face ID / passcode to open UHP, and how soon it locks again.

import { useState } from 'react';
import { Alert, View } from 'react-native';
import { AppText } from '../../src/components/AppText';
import { ChipGroup } from '../../src/components/ChipGroup';
import { Screen } from '../../src/components/Screen';
import { ScreenHeader } from '../../src/components/ScreenHeader';
import { Section } from '../../src/components/Section';
import { ToggleRow } from '../../src/components/ToggleRow';
import { colors, radius, space } from '../../src/design/tokens';
import { LockAfter, useAppLock } from '../../src/lib/appLock';

const AFTER_OPTIONS: { value: '0' | '60' | '300'; label: string }[] = [
  { value: '0', label: 'Immediately' },
  { value: '60', label: 'After 1 minute' },
  { value: '300', label: 'After 5 minutes' },
];

export default function Security() {
  const { enabled, after, method, setEnabled, setAfter } = useAppLock();
  const [busy, setBusy] = useState(false);

  async function toggle(on: boolean) {
    setBusy(true);
    const err = await setEnabled(on);
    setBusy(false);
    if (err) Alert.alert('App lock', err);
  }

  return (
    <Screen>
      <ScreenHeader title="App lock" subtitle="Keep your health information private if someone else uses your phone." />

      <View style={group}>
        <ToggleRow
          title={`Lock UHP with ${method}`}
          description="You'll need to unlock UHP each time you open it. Your iPhone passcode always works as a backup."
          value={enabled}
          onChange={toggle}
          disabled={busy}
        />
      </View>

      {enabled ? (
        <Section title="Lock again when I leave the app">
          <ChipGroup
            allowClear={false}
            options={AFTER_OPTIONS}
            value={String(after) as '0' | '60' | '300'}
            onChange={(v) => v && setAfter(Number(v) as LockAfter)}
          />
        </Section>
      ) : null}

      <AppText variant="caption" color={colors.inkMuted}>
        While the lock is on, UHP's screen is hidden in the app switcher. The setting applies to this phone only.
      </AppText>
    </Screen>
  );
}

const group = {
  backgroundColor: colors.surface,
  borderRadius: radius.card,
  borderWidth: 1,
  borderColor: colors.border,
  overflow: 'hidden' as const,
};
