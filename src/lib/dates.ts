// Small date helpers. Dates are stored as YYYY-MM-DD text.

export function isValidISODate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

// Returns an error message, or null when the date is fine (empty is allowed).
export function checkPastDate(value: string, label = 'Date'): string | null {
  const v = value.trim();
  if (!v) return null;
  if (!isValidISODate(v)) return `${label}: use the format YYYY-MM-DD, e.g. 1990-05-21.`;
  if (v < '1900-01-01') return `${label} looks too early.`;
  const today = new Date().toISOString().slice(0, 10);
  if (v > today) return `${label} cannot be in the future.`;
  return null;
}

export function ageFrom(dob: string | null): number | null {
  if (!dob || !isValidISODate(dob)) return null;
  const [y, m, d] = dob.split('-').map(Number);
  const now = new Date();
  let age = now.getFullYear() - y;
  if (now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d)) age -= 1;
  return age >= 0 ? age : null;
}

export function formatDate(iso: string | null): string {
  if (!iso || !isValidISODate(iso)) return '';
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}
