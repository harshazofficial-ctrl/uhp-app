// Turns database / network errors into short, non-technical messages.
// The technical detail is never shown to the user (it could leak internals).

export function friendlyDbError(error: { message?: string; code?: string } | null | undefined): string {
  if (!error) return 'Something went wrong. Please try again.';
  const m = (error.message ?? '').toLowerCase();
  if (m.includes('network') || m.includes('fetch')) return 'No internet connection. Please try again.';
  if (m.includes('jwt') || m.includes('not authenticated')) return 'Your session has ended. Please sign in again.';
  if (error.code === '23514' || m.includes('check constraint')) return 'One of the values is not valid. Please check and try again.';
  if (error.code === '42P01' || m.includes('does not exist')) return 'UHP is still being set up. Please try again later.';
  if (m.includes('invalid api key')) return "UHP can't connect to its server right now. Please try again later.";
  return 'Something went wrong. Please try again.';
}
