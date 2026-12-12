// Placeholder helper. Any button whose feature is not built yet calls this,
// so it clearly tells the user which milestone will bring it — no silent,
// do-nothing buttons.

import { Alert } from 'react-native';

export function comingSoon(feature: string, milestone: number) {
  Alert.alert(feature, `Coming soon — this arrives in Milestone ${milestone}.`);
}
