import React, { useCallback, useEffect, useState } from 'react';
import { Database, KeyRound, Plus, RefreshCw, ShieldCheck, UserCog, X } from 'lucide-react';
import { systemApi, usersApi } from '../services/api';
import { BackupInfo, FailedOutboxMessageDto, ROLE_META, UserDto, UserRole } from '../types/api';
import { formatDateTime } from '../utils/formatters';
import { useToast } from './ToastContext';
import { validateNewPassword } from '../auth/passwordRules';

const ROLES = Object.keys(ROLE_META) as UserRole[];
const input = 'w-full px-3.5 py-2 rounded-xl text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700';

type Modal =
  | { kind: 'create' }
  | { kind: 'edit'; user: UserDto }
  | { kind: 'reset'; user: UserDto }
  | null;

/** Kullanıcı ve sistem yönetimi (yalnızca Admin). */
export const UsersView: React.FC = () => {
  const { showSuccess, showError } = useToast();
  const [users, setUsers] = useState<UserDto[]>([]);
  const [backups, setBackups] = useState<BackupInfo[]>([]);
  const [failed, setFailed] = useState<FailedOutboxMessageDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState<Modal>(null);
  const [busy, setBusy] = useState(false);

  const [form, setForm] = useState({ userName: '', fullName: '', role: 'Operator' as UserRole, password: '', isActive: true });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [u, b, f] = await Promise.all([usersApi.getAll(), systemApi.getBackups(), systemApi.getFailedOutbox()]);
      setUsers(u);
      setBackups(b);
      setFailed(f);
    } catch (err) {
      showError(err, 'Yönetim verileri yüklenemedi');
    } finally {
      setLoading(false);
    }
  }, [showError]);

  useEffect(() => {
    load();
  }, [load]);

  const open = (m: Modal) => {
    if (m?.kind === 'edit') setForm({ ...form, fullName: m.user.fullName, role: m.user.role, isActive: m.user.isActive, password: '' });
    else setForm({ userName: '', fullName: '', role: 'Operator', password: '', isActive: true });
    setModal(m);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modal) return;
    if (modal.kind !== 'edit') {
      const problem = validateNewPassword(form.password);
      if (problem) {
        showError(new Error(problem));
        return;
      }
    }
    setBusy(true);
    try {
      if (modal.kind === 'create') {
        await usersApi.create({ userName: form.userName.trim(), fullName: form.fullName.trim(), role: form.role, password: form.password });
        showSuccess('Kullanıcı oluşturuldu', 'Kullanıcı ilk girişte şifresini değiştirmek zorunda.');
      } else if (modal.kind === 'edit') {
        await usersApi.update(modal.user.id, { fullName: form.fullName.trim(), role: form.role, isActive: form.isActive });
        showSuccess('Kullanıcı güncellendi', modal.user.userName);
      } else {
        await usersApi.resetPassword(modal.user.id, form.password);
        showSuccess('Şifre sıfırlandı', 'Kullanıcı ilk girişte yeni şifre belirleyecek.');
      }
      setModal(null);
      await load();
    } catch (err) {
      showError(err);
    } finally {
      setBusy(false);
    }
  };

  const takeBackup = async () => {
    setBusy(true);
    try {
      const b = await systemApi.createBackup();
      showSuccess('Yedek alındı', `${b.fileName} (${(b.sizeBytes / 1024).toFixed(0)} KB)`);
      await load();
    } catch (err) {
      showError(err, 'Yedek alınamadı');
    } finally {
      setBusy(false);
    }
  };

  const retry = async (id: string) => {
    try {
      await systemApi.retryOutbox(id);
      showSuccess('Yeniden kuyruğa alındı', 'Mesaj bir sonraki turda tekrar işlenecek.');
      await load();
    } catch (err) {
      showError(err);
    }
  };

  const card = 'bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm p-5';

  return (
    <div className="space-y-5">
      <div className={`${card} flex flex-col sm:flex-row sm:items-center justify-between gap-4`}>
        <div>
          <h1 className="text-lg font-bold flex items-center gap-2">
            <UserCog className="w-5 h-5 text-indigo-600" /> Kullanıcılar ve Sistem
          </h1>
          <p className="text-xs text-slate-500 mt-1">Kullanıcı hesapları, roller, veritabanı yedekleri ve arka plan işleri.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={load} className="p-2 rounded-xl border border-slate-200 dark:border-slate-800" title="Yenile">
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button onClick={() => open({ kind: 'create' })} className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white">
            <Plus className="w-4 h-4" /> Yeni Kullanıcı
          </button>
        </div>
      </div>

      <div className={card}>
        <h2 className="text-sm font-bold mb-3 flex items-center gap-2"><ShieldCheck className="w-4 h-4 text-indigo-600" /> Kullanıcılar ({users.length})</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
                <th className="py-2 pr-3">Kullanıcı adı</th>
                <th className="py-2 px-3">Ad soyad</th>
                <th className="py-2 px-3">Rol</th>
                <th className="py-2 px-3">Durum</th>
                <th className="py-2 px-3">Son giriş</th>
                <th className="py-2 pl-3 text-right">İşlem</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="py-2.5 pr-3 font-mono text-xs font-semibold">{u.userName}</td>
                  <td className="py-2.5 px-3">{u.fullName}</td>
                  <td className="py-2.5 px-3 text-xs" title={ROLE_META[u.role].description}>{ROLE_META[u.role].label}</td>
                  <td className="py-2.5 px-3 text-xs">
                    <span className={u.isActive ? 'text-emerald-600' : 'text-slate-400'}>{u.isActive ? 'Aktif' : 'Pasif'}</span>
                    {u.mustChangePassword && <span className="ml-2 text-amber-600">(şifre değişimi bekliyor)</span>}
                  </td>
                  <td className="py-2.5 px-3 text-xs text-slate-500">{u.lastLoginAtUtc ? formatDateTime(u.lastLoginAtUtc) : '—'}</td>
                  <td className="py-2.5 pl-3 text-right space-x-1">
                    <button onClick={() => open({ kind: 'edit', user: u })} className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-800">Düzenle</button>
                    <button onClick={() => open({ kind: 'reset', user: u })} className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300">
                      <KeyRound className="w-3.5 h-3.5 inline" /> Şifre sıfırla
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className={card}>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold flex items-center gap-2"><Database className="w-4 h-4 text-indigo-600" /> Veritabanı yedekleri</h2>
            <button onClick={takeBackup} disabled={busy} className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 text-white dark:bg-slate-700 disabled:opacity-50">Şimdi yedek al</button>
          </div>
          <p className="text-xs text-slate-500 mb-3">Otomatik yedek her gün alınır; son 14 yedek saklanır (ayarlanabilir).</p>
          {backups.length === 0 ? (
            <div className="text-xs text-slate-400">Henüz yedek yok.</div>
          ) : (
            <ul className="text-xs divide-y divide-slate-100 dark:divide-slate-800 max-h-64 overflow-y-auto">
              {backups.map((b) => (
                <li key={b.fileName} className="py-1.5 flex justify-between font-mono">
                  <span>{b.fileName}</span>
                  <span className="text-slate-500">{(b.sizeBytes / 1024).toFixed(0)} KB</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className={card}>
          <h2 className="text-sm font-bold mb-3">Başarısız arka plan mesajları ({failed.length})</h2>
          {failed.length === 0 ? (
            <div className="text-xs text-emerald-600">Sorun yok: işlenemeyen mesaj bulunmuyor.</div>
          ) : (
            <ul className="text-xs space-y-2">
              {failed.map((m) => (
                <li key={m.id} className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900">
                  <div className="flex justify-between gap-2">
                    <span className="font-mono">{m.type.split('.').pop()}</span>
                    <button onClick={() => retry(m.id)} className="px-2 py-0.5 rounded bg-rose-600 text-white font-semibold">Yeniden dene</button>
                  </div>
                  <div className="text-slate-500 mt-1">{formatDateTime(m.occurredOnUtc)} • {m.attempts} deneme</div>
                  {m.error && <div className="text-rose-700 dark:text-rose-300 mt-1 line-clamp-2">{m.error.split('\n')[0]}</div>}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {modal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
          <form onSubmit={submit} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">
                {modal.kind === 'create' ? 'Yeni Kullanıcı' : modal.kind === 'edit' ? `Düzenle: ${modal.user.userName}` : `Şifre Sıfırla: ${modal.user.userName}`}
              </h3>
              <button type="button" onClick={() => setModal(null)} className="text-slate-400"><X className="w-5 h-5" /></button>
            </div>

            {modal.kind === 'create' && (
              <div>
                <label className="block text-xs font-semibold mb-1">Kullanıcı adı *</label>
                <input required minLength={3} maxLength={50} value={form.userName} onChange={(e) => setForm({ ...form, userName: e.target.value })} className={input} placeholder="ornek.kullanici" />
              </div>
            )}
            {modal.kind !== 'reset' && (
              <>
                <div>
                  <label className="block text-xs font-semibold mb-1">Ad soyad *</label>
                  <input required maxLength={100} value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className={input} />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Rol *</label>
                  <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as UserRole })} className={input}>
                    {ROLES.map((r) => (
                      <option key={r} value={r}>{ROLE_META[r].label} — {ROLE_META[r].description}</option>
                    ))}
                  </select>
                </div>
              </>
            )}
            {modal.kind === 'edit' && (
              <label className="inline-flex items-center gap-2 text-xs">
                <input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} /> Hesap aktif
              </label>
            )}
            {modal.kind !== 'edit' && (
              <div>
                <label className="block text-xs font-semibold mb-1">{modal.kind === 'create' ? 'Geçici şifre *' : 'Yeni geçici şifre *'}</label>
                <input required type="password" autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className={input} />
                <p className="text-[11px] text-slate-500 mt-1">En az 8 karakter, harf ve rakam. Kullanıcı ilk girişte değiştirecek.</p>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setModal(null)} className="px-4 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700">Vazgeç</button>
              <button type="submit" disabled={busy} className="px-5 py-2 rounded-xl text-xs font-semibold bg-indigo-600 text-white disabled:opacity-50">Kaydet</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
