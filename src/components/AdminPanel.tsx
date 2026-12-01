import React, { useCallback, useEffect, useState } from 'react';
import { KeyRound, RefreshCw, Shield, Trash2 } from 'lucide-react';
import {
  adminDeleteUser,
  adminResetPassword,
  fetchAdminUsers,
} from '../services/onceChatService';
import { AdminUserRow } from '../types';

interface Props {
  onToast: (msg: string) => void;
}

export const AdminPanel: React.FC<Props> = ({ onToast }) => {
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [resetTarget, setResetTarget] = useState<AdminUserRow | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [saving, setSaving] = useState(false);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchAdminUsers();
      setUsers(list);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Greška pri učitavanju korisnika.');
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget || newPassword.length < 6) return;
    setSaving(true);
    try {
      await adminResetPassword(resetTarget.uid, newPassword);
      onToast(`Lozinka promijenjena za @${resetTarget.username}`);
      setResetTarget(null);
      setNewPassword('');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Reset lozinke nije uspio.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteUser = async (user: AdminUserRow) => {
    try {
      await adminDeleteUser(user.uid);
      onToast(`Obrisan korisnik @${user.username}`);
      await loadUsers();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Brisanje nije uspjelo.');
    }
  };

  return (
    <div className="flex-1 w-full max-w-5xl mx-auto p-4 sm:p-6 overflow-y-auto space-y-5">
      <div className="bg-[#14161A] border border-white/10 rounded-3xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-[#FFFC00]">
            <Shield className="w-5 h-5" />
            <h1 className="text-xl font-extrabold font-display text-white">
              Admin pregled korisnika
            </h1>
          </div>
          <p className="text-xs text-zinc-400">
            Lozinke korisnika se čuvaju isključivo kao šifrirani scrypt hash i nisu čitljive — možeš ih ovdje sigurno resetovati.
          </p>
        </div>

        <button
          type="button"
          onClick={loadUsers}
          disabled={loading}
          className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-semibold text-white inline-flex items-center gap-2 transition cursor-pointer shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Osvježi ({users.length})</span>
        </button>
      </div>

      <div className="bg-[#14161A] border border-white/10 rounded-3xl overflow-hidden">
        {users.length === 0 ? (
          <div className="p-10 text-center text-sm text-zinc-400">
            {loading ? 'Učitavanje korisnika...' : 'Nema još registrovanih korisnika.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/10 text-xs text-zinc-400">
                  <th className="py-3.5 px-5 font-medium">Korisnik</th>
                  <th className="py-3.5 px-4 font-medium">Registrovan</th>
                  <th className="py-3.5 px-4 font-medium">Poruke / Slike</th>
                  <th className="py-3.5 px-4 font-medium">Status lozinke</th>
                  <th className="py-3.5 px-5 font-medium text-right">Akcije</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 text-sm">
                {users.map((u) => (
                  <tr key={u.uid} className="hover:bg-white/[0.02]">
                    <td className="py-3.5 px-5">
                      <p className="font-semibold text-white">@{u.username}</p>
                      <p className="text-xs text-zinc-500 font-mono-tabular">{u.uid}</p>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-zinc-300 font-mono-tabular">
                      {new Date(u.createdAt).toLocaleString('bs-BA')}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-zinc-300 font-mono-tabular">
                      {u.sentCount} poslano · {u.receivedCount} primljeno
                    </td>
                    <td className="py-3.5 px-4 text-xs text-zinc-400">
                      Zaštićeno (scrypt hash)
                    </td>
                    <td className="py-3.5 px-5">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setResetTarget(u);
                            setNewPassword('');
                          }}
                          className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-[#FFFC00] hover:text-[#0B0C0E] text-xs font-semibold text-zinc-200 inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                          <span>Promijeni lozinku</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteUser(u)}
                          aria-label={`Obriši @${u.username}`}
                          className="w-8 h-8 rounded-xl bg-white/5 hover:bg-[#FF2D55]/20 hover:text-[#FF2D55] text-zinc-400 flex items-center justify-center transition cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {resetTarget && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <form
            onSubmit={handleResetPassword}
            className="w-full max-w-sm bg-[#14161A] border border-white/15 rounded-3xl p-6 space-y-4"
          >
            <h3 className="text-base font-bold font-display text-white">
              Nova lozinka za @{resetTarget.username}
            </h3>
            <input
              type="password"
              required
              minLength={6}
              maxLength={128}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Unesi novu lozinku (min. 6 znakova)"
              autoFocus
              className="w-full px-4 py-3 rounded-xl bg-[#0B0C0E] border border-white/10 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#FFFC00]"
            />
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                className="flex-1 py-2.5 rounded-xl bg-white/5 text-xs font-semibold text-zinc-300 cursor-pointer"
              >
                Otkaži
              </button>
              <button
                type="submit"
                disabled={saving || newPassword.length < 6}
                className="flex-1 py-2.5 rounded-xl bg-[#FFFC00] text-[#0B0C0E] text-xs font-bold disabled:opacity-50 cursor-pointer"
              >
                {saving ? 'Čuvam...' : 'Sačuvaj'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
