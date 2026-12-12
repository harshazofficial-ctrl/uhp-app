// Simple form checks shared by the sign-in and sign-up screens.

export function validateEmail(email: string): string | null {
  const value = email.trim();
  if (!value) return 'Please enter your email.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return 'Please enter a valid email address.';
  return null;
}

export function validatePassword(password: string): string | null {
  if (!password) return 'Please enter a password.';
  if (password.length < 8) return 'Use at least 8 characters.';
  return null;
}
