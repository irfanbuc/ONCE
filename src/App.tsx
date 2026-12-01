import React, { useCallback, useEffect, useState } from 'react';
import { LogOut } from 'lucide-react';
import { AdminPanel } from './components/AdminPanel';
import { AuthGate } from './components/AuthGate';
import { ChatsPane } from './components/ChatsPane';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OnceChatLogo } from './components/OnceChatLogo';
import { clearSessionToken, fetchSync } from './services/onceChatService';
import { FriendContact, SnapDoc, UserAccount } from './types';

function OnceChatWorkspace() {
  const [account, setAccount] = useState<UserAccount | null>(null);
  const [contacts, setContacts] = useState<FriendContact[]>([]);
  const [allUsers, setAllUsers] = useState<FriendContact[]>([]);
  const [snaps, setSnaps] = useState<SnapDoc[]>([]);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const triggerToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((cur) => (cur === msg ? null : cur));
    }, 2600);
  }, []);

  const syncNow = useCallback(async () => {
    if (!account || account.role === 'admin') return;
    try {
      const data = await fetchSync();
      setContacts(data.contacts);
      setAllUsers(data.allUsers || []);
      setSnaps(data.snaps);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('istekla') || msg.includes('prijava')) {
        clearSessionToken();
        setAccount(null);
      }
    }
  }, [account]);

  useEffect(() => {
    if (!account || account.role === 'admin') return;
    syncNow();
    const timer = setInterval(syncNow, 2000);
    return () => clearInterval(timer);
  }, [account, syncNow]);

  const handleLogout = () => {
    clearSessionToken();
    setAccount(null);
    setContacts([]);
    setAllUsers([]);
    setSnaps([]);
  };

  if (!account) {
    return <AuthGate onAuthenticated={(user) => setAccount(user)} />;
  }

  return (
    <div className="h-screen bg-[#0B0C0E] text-[#F4F5F7] flex flex-col overflow-hidden">
      <header className="h-14 bg-[#0B0C0E] border-b border-white/10 px-4 sm:px-6 flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-2.5 shrink-0">
          <OnceChatLogo size={28} />
          <span className="text-lg font-extrabold font-display tracking-tight">
            OnceChat
          </span>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <span className="text-xs font-semibold text-zinc-300 truncate max-w-[140px]">
            @{account.username}
          </span>
          <button
            type="button"
            onClick={handleLogout}
            className="px-3 py-1.5 rounded-xl bg-[#14161A] border border-white/10 hover:border-white/25 text-xs font-semibold text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Odjavi se</span>
          </button>
        </div>
      </header>

      {toastMsg && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl bg-[#FFFC00] text-[#0B0C0E] text-xs font-bold shadow-lg pointer-events-none">
          {toastMsg}
        </div>
      )}

      {account.role === 'admin' ? (
        <AdminPanel onToast={triggerToast} />
      ) : (
        <ChatsPane
          account={account}
          contacts={contacts}
          allUsers={allUsers}
          snaps={snaps}
          onSyncNow={syncNow}
          onToast={triggerToast}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <OnceChatWorkspace />
    </ErrorBoundary>
  );
}
