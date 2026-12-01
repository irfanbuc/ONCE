import { AdminUserRow, FriendContact, SnapDoc, UserAccount } from '../types';
import { isValidUsernameFormat, normalizeUsernameInput } from '../utils/canvasExport';

let memoryBearerToken: string | null = null;

export function clearSessionToken(): void {
  memoryBearerToken = null;
}

async function apiFetch<T>(url: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (!headers.has('Content-Type') && init.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (memoryBearerToken) {
    headers.set('Authorization', `Bearer ${memoryBearerToken}`);
  }

  const res = await fetch(url, { ...init, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg =
      typeof data?.error === 'string' ? data.error : `Greška (${res.status}).`;
    throw new Error(msg);
  }
  return data as T;
}

export async function fetchAdminStatus(): Promise<{ configured: boolean }> {
  return apiFetch<{ configured: boolean }>('/api/auth/admin-status');
}

export async function setupAdminPassword(password: string): Promise<UserAccount> {
  if (password.length < 6) {
    throw new Error('Admin lozinka mora imati najmanje 6 karaktera.');
  }
  const data = await apiFetch<{ token: string; user: UserAccount }>(
    '/api/auth/admin-setup',
    {
      method: 'POST',
      body: JSON.stringify({ password }),
    }
  );
  memoryBearerToken = data.token;
  return data.user;
}

export async function registerWithUsername(
  rawUsername: string,
  password: string
): Promise<UserAccount> {
  const username = normalizeUsernameInput(rawUsername);
  if (!isValidUsernameFormat(username)) {
    throw new Error('Korisničko ime mora imati 3–24 znaka (mala slova, brojevi ili _).');
  }
  if (password.length < 6) {
    throw new Error('Lozinka mora imati najmanje 6 karaktera.');
  }

  const data = await apiFetch<{ token: string; user: UserAccount }>(
    '/api/auth/register',
    {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }
  );
  memoryBearerToken = data.token;
  return data.user;
}

export async function loginWithUsername(
  rawUsername: string,
  password: string
): Promise<UserAccount> {
  const username = normalizeUsernameInput(rawUsername);
  if (!isValidUsernameFormat(username)) {
    throw new Error('Unesi ispravno korisničko ime (3–24 znaka).');
  }
  if (!password) {
    throw new Error('Unesi lozinku.');
  }

  const data = await apiFetch<{ token: string; user: UserAccount }>(
    '/api/auth/login',
    {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }
  );
  memoryBearerToken = data.token;
  return data.user;
}

export async function fetchSync(): Promise<{
  contacts: FriendContact[];
  allUsers: FriendContact[];
  snaps: SnapDoc[];
}> {
  return apiFetch<{
    contacts: FriendContact[];
    allUsers: FriendContact[];
    snaps: SnapDoc[];
  }>('/api/sync');
}

export async function addContactByUsername(rawUsername: string): Promise<{
  status: 'added' | 'self';
  contact: FriendContact;
}> {
  const username = normalizeUsernameInput(rawUsername);
  return apiFetch<{ status: 'added' | 'self'; contact: FriendContact }>(
    '/api/contacts',
    {
      method: 'POST',
      body: JSON.stringify({ username }),
    }
  );
}

export async function sendSnapMessage(params: {
  recipientUid: string;
  type: 'photo' | 'text';
  caption: string;
  mediaData: string;
  durationSeconds?: number;
}): Promise<SnapDoc> {
  const data = await apiFetch<{ snap: SnapDoc }>('/api/snaps', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  return data.snap;
}

export async function openSnapOnce(snapId: string): Promise<SnapDoc> {
  const data = await apiFetch<{ snap: SnapDoc }>(
    `/api/snaps/${encodeURIComponent(snapId)}/open`,
    { method: 'POST' }
  );
  return data.snap;
}

export async function deleteSnapDoc(snapId: string): Promise<void> {
  await apiFetch<{ ok: boolean }>(`/api/snaps/${encodeURIComponent(snapId)}`, {
    method: 'DELETE',
  });
}

export async function fetchAdminUsers(): Promise<AdminUserRow[]> {
  const data = await apiFetch<{ users: AdminUserRow[] }>('/api/admin/users');
  return data.users;
}

export async function adminResetPassword(
  uid: string,
  newPassword: string
): Promise<void> {
  await apiFetch<{ ok: boolean }>(
    `/api/admin/users/${encodeURIComponent(uid)}/reset-password`,
    {
      method: 'POST',
      body: JSON.stringify({ newPassword }),
    }
  );
}

export async function adminDeleteUser(uid: string): Promise<void> {
  await apiFetch<{ ok: boolean }>(`/api/admin/users/${encodeURIComponent(uid)}`, {
    method: 'DELETE',
  });
}
