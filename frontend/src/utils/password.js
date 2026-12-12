// Mirrors the server rule (NFR-S06): min 8 chars, upper, lower, number, symbol.
export const PASSWORD_RULES = [
  { label: 'At least 8 characters', test: (pw) => pw.length >= 8 },
  { label: 'An uppercase letter',   test: (pw) => /[A-Z]/.test(pw) },
  { label: 'A lowercase letter',    test: (pw) => /[a-z]/.test(pw) },
  { label: 'A number',              test: (pw) => /\d/.test(pw) },
  { label: 'A symbol (e.g. ! @ #)', test: (pw) => /[^A-Za-z0-9]/.test(pw) },
];

export const isStrongPassword = (pw = '') => PASSWORD_RULES.every((rule) => rule.test(pw));
