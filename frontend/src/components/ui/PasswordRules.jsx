import { PASSWORD_RULES } from '../../utils/password';

/** Live checklist of the password rules; every rule must pass before submit. */
export function PasswordRules({ password = '' }) {
  return (
    <ul className="p-3 rounded-xl text-xs space-y-1 bg-white/[0.03] border border-white/[0.06]">
      {PASSWORD_RULES.map(({ label, test }) => {
        const ok = test(password);
        return (
          <li key={label} className={`flex items-center gap-2 ${ok ? 'text-green-400' : 'text-slate-500'}`}>
            <span aria-hidden>{ok ? '✓' : '○'}</span>
            {label}
          </li>
        );
      })}
    </ul>
  );
}
