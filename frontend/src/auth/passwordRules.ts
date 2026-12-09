/** Şifre en az 8 karakter, en az bir harf ve bir rakam içermelidir (backend kuralıyla aynı). */
export function validateNewPassword(password: string): string | null {
  if (password.length < 8) return 'Şifre en az 8 karakter olmalıdır.';
  if (!/\p{L}/u.test(password) || !/\d/.test(password)) return 'Şifre en az bir harf ve bir rakam içermelidir.';
  return null;
}
