// UHP design tokens — the single source of truth for colours, spacing,
// shapes and type. Every screen and component reads from here, so a
// change in this file restyles the whole app.

export const colors = {
  background: '#FAF8F5', // warm off-white app background
  surface: '#FFFFFF', // cards, sheets
  ink: '#13294B', // headings and primary text (deep navy)
  inkMuted: '#5B6B82', // secondary text, labels
  accent: '#2F8F83', // primary buttons, active tab, links (muted teal)
  accentSoft: '#E3F2EF', // selected chips, accent backgrounds
  infoSoft: '#EAF1FB', // informational cards (soft blue)
  success: '#2E8B57', // taken, in range
  warning: '#C98A1B', // needs review
  critical: '#C0392B', // alerts and missed doses ONLY
  successSoft: '#E6F3EC', // "checked by you" tags
  warningSoft: '#FBF1DF', // "discuss with your doctor" cards
  criticalSoft: '#F8E5E2', // "contact your doctor soon" cards
  border: '#E6E1DA', // card outlines, dividers
  white: '#FFFFFF',
} as const;

// 4-point spacing grid
export const space = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
  screen: 20, // horizontal padding of every screen
} as const;

export const radius = {
  card: 16,
  button: 12,
  pill: 999,
} as const;

// Type scale. Body text is 17 so it stays readable for older users.
export const type = {
  display: { fontSize: 32, lineHeight: 38, fontWeight: '700' },
  title: { fontSize: 24, lineHeight: 30, fontWeight: '700' },
  heading: { fontSize: 20, lineHeight: 26, fontWeight: '600' },
  body: { fontSize: 17, lineHeight: 24, fontWeight: '400' },
  bodyStrong: { fontSize: 17, lineHeight: 24, fontWeight: '600' },
  small: { fontSize: 15, lineHeight: 20, fontWeight: '400' },
  caption: { fontSize: 13, lineHeight: 18, fontWeight: '500' },
} as const;

export type TypeVariant = keyof typeof type;

// One soft shadow level, used on cards
export const shadow = {
  shadowColor: '#13294B',
  shadowOpacity: 0.06,
  shadowRadius: 12,
  shadowOffset: { width: 0, height: 4 },
  elevation: 2,
} as const;

// Minimum touch target (accessibility)
export const touchTarget = 48;
