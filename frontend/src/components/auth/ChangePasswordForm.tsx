import React, { useState } from 'react';
import { KeyRound } from 'lucide-react';
import { useAuth } from '../../auth/AuthContext';
import { validateNewPassword } from '../../auth/passwordRules';

interface Props {
  forced?: boolean;
  onDone?: () => void;
}

export const ChangePasswordForm: React.FC<Props> = ({ forced, onDone }) => {
  const { changePassword, logout, user } = useAuth();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [repeat, setRepeat] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateNewPassword(next) ?? (next !== repeat ? 'Yeni şifreler eşleşmiyor.' : null);
    if (validation) {
      setError(validation);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await changePassword(current, next);
      onDone?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Şifre değiştirilemedi.');
    } finally {
      setBusy(false);
    }
  };

  const input = 'w-full px-3.5 py-2 rounded-xl text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700';

  return (
    <form onSubmit={handleSubmit} className="space-y-4" aria-label="Şifre değiştirme formu">
      <div className="flex items-center gap-2">
        <KeyRound className="w-5 h-5 text-indigo-600" />
        <h2 className="text-base font-bold text-slate-900 dark:text-white">Şifre Değiştir</h2>
      </div>
      {forced && (
        <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-xl p-3 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900">
          Merhaba {user?.fullName}. Güvenliğiniz için devam etmeden önce size verilen geçici şifreyi değiştirmeniz gerekiyor.
        </p>
      )}
      <div>
        <label htmlFor="cp-current" className="block text-xs font-semibold mb-1">Mevcut şifre</label>
        <input id="cp-current" type="password" required autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} className={input} />
      </div>
      <div>
        <label htmlFor="cp-next" className="block text-xs font-semibold mb-1">Yeni şifre</label>
        <input id="cp-next" type="password" required autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} className={input} />
        <p className="text-[11px] text-slate-500 mt-1">En az 8 karakter; en az bir harf ve bir rakam.</p>
      </div>
      <div>
        <label htmlFor="cp-repeat" className="block text-xs font-semibold mb-1">Yeni şifre (tekrar)</label>
        <input id="cp-repeat" type="password" required autoComplete="new-password" value={repeat} onChange={(e) => setRepeat(e.target.value)} className={input} />
      </div>
      {error && (
        <div role="alert" className="p-3 rounded-xl text-xs bg-rose-50 text-rose-700 border border-rose-200">
          {error}
        </div>
      )}
      <div className="flex justify-end gap-2">
        {forced ? (
          <button type="button" onClick={logout} className="px-4 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700">
            Çıkış Yap
          </button>
        ) : (
          <button type="button" onClick={onDone} className="px-4 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700">
            Vazgeç
          </button>
        )}
        <button type="submit" disabled={busy} className="px-5 py-2 rounded-xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-50">
          {busy ? 'Kaydediliyor...' : 'Şifreyi Değiştir'}
        </button>
      </div>
    </form>
  );
};
