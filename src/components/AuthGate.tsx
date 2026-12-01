import React, { useEffect, useState } from 'react';
import { Lock, Shield, User } from 'lucide-react';
import {
  fetchAdminStatus,
  loginWithUsername,
  registerWithUsername,
  setupAdminPassword,
} from '../services/onceChatService';
import { UserAccount } from '../types';
import { normalizeUsernameInput } from '../utils/canvasExport';
import { OnceChatLogo } from './OnceChatLogo';

interface Props {
  onAuthenticated: (user: UserAccount) => void;
}

export const AuthGate: React.FC<Props> = ({ onAuthenticated }) => {
  const [mode, setMode] = useState<'login' | 'register'>('register');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [adminConfigured, setAdminConfigured] = useState<boolean>(true);

  useEffect(() => {
    fetchAdminStatus()
      .then((res) => setAdminConfigured(res.configured))
      .catch(() => setAdminConfigured(true));
  }, []);

  const isAdminFirstSetup =
    normalizeUsernameInput(username) === 'admin' && !adminConfigured;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      let user: UserAccount;
      if (isAdminFirstSetup) {
        user = await setupAdminPassword(password);
      } else if (mode === 'register' && normalizeUsernameInput(username) !== 'admin') {
        user = await registerWithUsername(username, password);
      } else {
        user = await loginWithUsername(username, password);
      }
      onAuthenticated(user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Prijava nije uspjela.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0B0C0E] text-[#F4F5F7] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-[#14161A] border border-white/10 rounded-3xl p-7 sm:p-8 space-y-6">
        <div className="flex flex-col items-center text-center space-y-3">
          <OnceChatLogo size={48} />
          <div className="space-y-1">
            <h1 className="text-2xl font-extrabold font-display tracking-tight text-white">
              OnceChat
            </h1>
            <p className="text-sm text-zinc-400">
              Poruke i slike koje se otvaraju jednom.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1 p-1 bg-[#0B0C0E] border border-white/10 rounded-xl">
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError(null);
            }}
            className={`py-2.5 text-xs font-bold rounded-lg transition cursor-pointer ${
              mode === 'register'
                ? 'bg-[#FFFC00] text-[#0B0C0E]'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            Novi nalog
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`py-2.5 text-xs font-bold rounded-lg transition cursor-pointer ${
              mode === 'login'
                ? 'bg-[#FFFC00] text-[#0B0C0E]'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            Prijava
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="oncechat-username"
              className="block text-xs font-medium text-zinc-400"
            >
              Korisničko ime
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="oncechat-username"
                type="text"
                autoComplete="username"
                required
                minLength={3}
                maxLength={24}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="npr. irfan_96 ili admin"
                className="w-full pl-10 pr-4 py-3 rounded-xl bg-[#0B0C0E] border border-white/10 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-[#FFFC00]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="oncechat-password"
              className="block text-xs font-medium text-zinc-400"
            >
              {isAdminFirstSetup ? 'Postavi admin lozinku (prvi put)' : 'Lozinka'}
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="oncechat-password"
                type="password"
                autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Najmanje 6 znakova"
                className="w-full pl-10 pr-4 py-3 rounded-xl bg-[#0B0C0E] border border-white/10 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-[#FFFC00]"
              />
            </div>
          </div>

          {isAdminFirstSetup && (
            <div className="rounded-xl bg-[#FFFC00]/10 border border-[#FFFC00]/30 p-3 text-xs text-[#FFFC00] flex items-start gap-2">
              <Shield className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Prvo podešavanje: lozinka koju sada uneseš biće postavljena za{' '}
                <strong>admin</strong> nalog.
              </span>
            </div>
          )}

          {error && (
            <p className="rounded-xl bg-[#FF2D55]/10 border border-[#FF2D55]/30 p-3 text-xs text-[#FF2D55] font-medium">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full h-12 rounded-xl bg-[#FFFC00] text-[#0B0C0E] font-bold text-sm hover:brightness-95 active:scale-[0.99] transition disabled:opacity-50 cursor-pointer"
          >
            {loading
              ? 'Sačekaj...'
              : isAdminFirstSetup
              ? 'Postavi admin lozinku i uđi'
              : mode === 'register' && normalizeUsernameInput(username) !== 'admin'
              ? 'Kreiraj nalog'
              : 'Prijavi se'}
          </button>
        </form>
      </div>
    </div>
  );
};
