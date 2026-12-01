import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';

interface StoredUser {
  uid: string;
  username: string;
  passwordHash: string;
  createdAt: number;
}

interface StoredSnap {
  id: string;
  senderId: string;
  senderUsername: string;
  recipientId: string;
  recipientUsername: string;
  type: 'photo' | 'text';
  caption: string;
  mediaData: string;
  durationSeconds: number;
  status: 'sent' | 'opened';
  createdAt: number;
  openedAt?: number;
}

interface StoreState {
  adminPasswordHash?: string;
  users: Record<string, StoredUser>;
  usernames: Record<string, string>;
  contacts: Record<string, string[]>;
  snaps: StoredSnap[];
}

interface AuthUser {
  uid: string;
  username: string;
  role: 'user' | 'admin';
}

interface AuthedRequest extends Request {
  authUser?: AuthUser;
}

const PORT = Number(process.env.PORT) || 3000;
const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DATA_FILE = path.join(DATA_DIR, 'oncechat-store.json');
const USERNAME_RE = /^[a-z0-9_]{3,24}$/;
const SAFE_ID_RE = /^[a-zA-Z0-9_-]{1,64}$/;
const SAFE_DATA_IMAGE_RE = /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/;

function loadStore(): StoreState {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<StoreState>;
      return {
        adminPasswordHash:
          typeof parsed.adminPasswordHash === 'string'
            ? parsed.adminPasswordHash
            : undefined,
        users: parsed.users && typeof parsed.users === 'object' ? parsed.users : {},
        usernames:
          parsed.usernames && typeof parsed.usernames === 'object' ? parsed.usernames : {},
        contacts:
          parsed.contacts && typeof parsed.contacts === 'object' ? parsed.contacts : {},
        snaps: Array.isArray(parsed.snaps) ? parsed.snaps : [],
      };
    }
  } catch (err) {
    console.error('Failed to read store file, starting fresh:', err);
  }
  return { users: {}, usernames: {}, contacts: {}, snaps: [] };
}

const store: StoreState = loadStore();

function saveStore(): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmpFile = `${DATA_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(store), 'utf8');
  fs.renameSync(tmpFile, DATA_FILE);
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, hexHash] = parts;
  if (!salt || !hexHash) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hexHash, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function verifyEnvAdminPassword(candidate: string, envPass: string): boolean {
  const a = crypto.createHash('sha256').update(candidate).digest();
  const b = crypto.createHash('sha256').update(envPass).digest();
  return crypto.timingSafeEqual(a, b);
}

function signToken(user: AuthUser): string {
  const payload = Buffer.from(
    JSON.stringify({
      uid: user.uid,
      username: user.username,
      role: user.role,
      exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
    })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(token: string): AuthUser | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payloadB64)
    .digest('base64url');
  const a = Buffer.from(sigB64);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(payloadB64, 'base64url').toString('utf8')
    ) as { uid?: string; username?: string; role?: string; exp?: number };
    if (
      !parsed.uid ||
      !parsed.username ||
      typeof parsed.exp !== 'number' ||
      parsed.exp < Date.now()
    ) {
      return null;
    }

    if (parsed.role === 'admin' && parsed.uid === 'admin' && parsed.username === 'admin') {
      return { uid: 'admin', username: 'admin', role: 'admin' };
    }

    const existingUser = store.users[parsed.uid];
    if (!existingUser || existingUser.username !== parsed.username) {
      return null;
    }
    return { uid: existingUser.uid, username: existingUser.username, role: 'user' };
  } catch {
    return null;
  }
}

function normalizeUsername(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/^@+/, '').trim().toLowerCase();
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Potrebna je prijava.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  const user = verifyToken(token);
  if (!user) {
    res.status(401).json({ error: 'Sesija je istekla. Prijavi se ponovo.' });
    return;
  }
  req.authUser = user;
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  requireAuth(req, res, () => {
    if (req.authUser?.role !== 'admin') {
      res.status(403).json({ error: 'Pristup dozvoljen samo administratoru.' });
      return;
    }
    next();
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Admin bootstrap status check (does not expose secrets)
  app.get('/api/auth/admin-status', (_req, res) => {
    const envPass = (process.env.ADMIN_PASSWORD || '').trim();
    const configured = envPass.length > 0 || Boolean(store.adminPasswordHash);
    res.json({ configured });
  });

  // One-time inline first-run admin password setup when ADMIN_PASSWORD env is unset
  app.post('/api/auth/admin-setup', (req, res) => {
    const envPass = (process.env.ADMIN_PASSWORD || '').trim();
    if (envPass.length > 0 || store.adminPasswordHash) {
      res.status(409).json({
        error: 'Admin lozinka je već postavljena. Koristi standardnu prijavu.',
      });
      return;
    }

    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Lozinka mora imati između 6 i 128 znakova.' });
      return;
    }

    store.adminPasswordHash = hashPassword(password);
    saveStore();

    const adminUser: AuthUser = { uid: 'admin', username: 'admin', role: 'admin' };
    res.status(201).json({
      token: signToken(adminUser),
      user: adminUser,
    });
  });

  // Register regular user with username + password
  app.post('/api/auth/register', (req, res) => {
    const username = normalizeUsername(req.body?.username);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!USERNAME_RE.test(username)) {
      res.status(400).json({
        error: 'Korisničko ime mora imati 3–24 znaka (mala slova, brojevi ili _).',
      });
      return;
    }
    if (username === 'admin') {
      res.status(403).json({
        error: 'Korisničko ime admin je rezervisano. Prijavi se preko Prijava taba.',
      });
      return;
    }
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Lozinka mora imati između 6 i 128 znakova.' });
      return;
    }
    if (store.usernames[username]) {
      res.status(409).json({ error: 'Ovo korisničko ime je već zauzeto.' });
      return;
    }

    const uid = `u_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
    const newUser: StoredUser = {
      uid,
      username,
      passwordHash: hashPassword(password),
      createdAt: Date.now(),
    };

    store.users[uid] = newUser;
    store.usernames[username] = uid;
    store.contacts[uid] = [];
    saveStore();

    const authUser: AuthUser = { uid, username, role: 'user' };
    res.status(201).json({
      token: signToken(authUser),
      user: authUser,
    });
  });

  // Login with username + password (supports both regular users and 'admin')
  app.post('/api/auth/login', (req, res) => {
    const username = normalizeUsername(req.body?.username);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!USERNAME_RE.test(username) || !password) {
      res.status(400).json({ error: 'Unesi korisničko ime i lozinku.' });
      return;
    }

    if (username === 'admin') {
      const envPass = (process.env.ADMIN_PASSWORD || '').trim();
      const valid = envPass
        ? verifyEnvAdminPassword(password, envPass)
        : Boolean(store.adminPasswordHash && verifyPassword(password, store.adminPasswordHash));

      if (!valid) {
        res.status(401).json({ error: 'Pogrešna admin lozinka.' });
        return;
      }

      const adminUser: AuthUser = { uid: 'admin', username: 'admin', role: 'admin' };
      res.json({
        token: signToken(adminUser),
        user: adminUser,
      });
      return;
    }

    const uid = store.usernames[username];
    const user = uid ? store.users[uid] : undefined;
    if (!user || !verifyPassword(password, user.passwordHash)) {
      res.status(401).json({ error: 'Pogrešno korisničko ime ili lozinka.' });
      return;
    }

    const authUser: AuthUser = { uid: user.uid, username: user.username, role: 'user' };
    res.json({
      token: signToken(authUser),
      user: authUser,
    });
  });

  // Admin: list all registered users with activity counts (never exposes passwords/hashes)
  app.get('/api/admin/users', requireAdmin, (_req, res) => {
    const users = Object.values(store.users)
      .map((u) => {
        const sentCount = store.snaps.filter((s) => s.senderId === u.uid).length;
        const receivedCount = store.snaps.filter((s) => s.recipientId === u.uid).length;
        return {
          uid: u.uid,
          username: u.username,
          createdAt: u.createdAt,
          sentCount,
          receivedCount,
        };
      })
      .sort((a, b) => b.createdAt - a.createdAt);

    res.json({ users });
  });

  // Admin: securely reset a user's password (stored as scrypt hash)
  app.post('/api/admin/users/:uid/reset-password', requireAdmin, (req, res) => {
    const uid = req.params.uid;
    if (!SAFE_ID_RE.test(uid) || !store.users[uid]) {
      res.status(404).json({ error: 'Korisnik nije pronađen.' });
      return;
    }
    const newPassword =
      typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    if (newPassword.length < 6 || newPassword.length > 128) {
      res.status(400).json({ error: 'Nova lozinka mora imati 6–128 znakova.' });
      return;
    }
    store.users[uid].passwordHash = hashPassword(newPassword);
    saveStore();
    res.json({ ok: true });
  });

  // Admin: delete a user account
  app.delete('/api/admin/users/:uid', requireAdmin, (req, res) => {
    const uid = req.params.uid;
    if (!SAFE_ID_RE.test(uid) || !store.users[uid]) {
      res.status(404).json({ error: 'Korisnik nije pronađen.' });
      return;
    }
    const username = store.users[uid].username;
    delete store.users[uid];
    delete store.usernames[username];
    delete store.contacts[uid];
    for (const owner of Object.keys(store.contacts)) {
      store.contacts[owner] = (store.contacts[owner] || []).filter((id) => id !== uid);
    }
    store.snaps = store.snaps.filter(
      (s) => s.senderId !== uid && s.recipientId !== uid
    );
    saveStore();
    res.json({ ok: true });
  });

  // Add/find contact by username
  app.post('/api/contacts', requireAuth, (req: AuthedRequest, res) => {
    const caller = req.authUser!;
    const targetUsername = normalizeUsername(req.body?.username);

    if (!USERNAME_RE.test(targetUsername)) {
      res.status(400).json({ error: 'Neispravno korisničko ime.' });
      return;
    }

    const targetUid = store.usernames[targetUsername];
    const targetUser = targetUid ? store.users[targetUid] : undefined;
    if (!targetUser) {
      res.status(404).json({ error: 'Korisnik s tim username-om nije pronađen.' });
      return;
    }

    if (targetUser.uid === caller.uid) {
      res.json({
        status: 'self',
        contact: { uid: targetUser.uid, username: targetUser.username },
      });
      return;
    }

    const list = store.contacts[caller.uid] || [];
    if (!list.includes(targetUser.uid)) {
      store.contacts[caller.uid] = [targetUser.uid, ...list];
      saveStore();
    }

    res.json({
      status: 'added',
      contact: { uid: targetUser.uid, username: targetUser.username },
    });
  });

  // Sync contacts, directory usernames, and snaps for authenticated user
  app.get('/api/sync', requireAuth, (req: AuthedRequest, res) => {
    const caller = req.authUser!;
    const contactUids = store.contacts[caller.uid] || [];
    const contacts = contactUids
      .map((uid) => store.users[uid])
      .filter((u): u is StoredUser => Boolean(u))
      .map((u) => ({ uid: u.uid, username: u.username }));

    const userSnaps = store.snaps
      .filter((s) => s.senderId === caller.uid || s.recipientId === caller.uid)
      .slice(-150)
      .map((s) => {
        if (s.type === 'photo') {
          return {
            ...s,
            mediaData: '',
          };
        }
        return s;
      });

    const allUsers = Object.values(store.users)
      .map((u) => ({ uid: u.uid, username: u.username }))
      .sort((a, b) => a.username.localeCompare(b.username));

    res.json({ contacts, allUsers, snaps: userSnaps });
  });

  // Send text message or once-view photo snap
  app.post('/api/snaps', requireAuth, (req: AuthedRequest, res) => {
    const caller = req.authUser!;
    if (caller.role === 'admin') {
      res.status(403).json({
        error: 'Admin nalog služi za upravljanje korisnicima. Za chat se prijavi sa običnim nalogom.',
      });
      return;
    }

    const recipientUid =
      typeof req.body?.recipientUid === 'string' ? req.body.recipientUid : '';
    const type = req.body?.type;
    const rawCaption = typeof req.body?.caption === 'string' ? req.body.caption : '';
    const rawMedia = typeof req.body?.mediaData === 'string' ? req.body.mediaData : '';
    const rawDuration = Number(req.body?.durationSeconds ?? 5);

    if (!SAFE_ID_RE.test(recipientUid) || !store.users[recipientUid]) {
      res.status(404).json({ error: 'Primalac nije pronađen.' });
      return;
    }
    if (type !== 'text' && type !== 'photo') {
      res.status(400).json({ error: 'Neispravan tip poruke.' });
      return;
    }

    const caption = rawCaption.trim().slice(0, 500);
    if (type === 'text' && caption.length === 0) {
      res.status(400).json({ error: 'Poruka ne može biti prazna.' });
      return;
    }

    let mediaData = '';
    let durationSeconds = 0;
    if (type === 'photo') {
      if (!SAFE_DATA_IMAGE_RE.test(rawMedia) || rawMedia.length > 550000) {
        res.status(400).json({ error: 'Neispravna ili prevelika slika.' });
        return;
      }
      mediaData = rawMedia;
      durationSeconds = Math.max(1, Math.min(10, Math.round(rawDuration || 5)));
    }

    const recipient = store.users[recipientUid];
    const snap: StoredSnap = {
      id: `snap_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`,
      senderId: caller.uid,
      senderUsername: caller.username,
      recipientId: recipient.uid,
      recipientUsername: recipient.username,
      type,
      caption,
      mediaData,
      durationSeconds,
      status: 'sent',
      createdAt: Date.now(),
    };

    store.snaps.push(snap);
    if (store.snaps.length > 2000) {
      store.snaps = store.snaps.slice(-1500);
    }

    if (recipient.uid !== caller.uid) {
      const recContacts = store.contacts[recipient.uid] || [];
      if (!recContacts.includes(caller.uid)) {
        store.contacts[recipient.uid] = [caller.uid, ...recContacts];
      }
    }

    saveStore();

    res.status(201).json({
      snap: {
        ...snap,
        mediaData: snap.type === 'photo' ? '' : snap.mediaData,
      },
    });
  });

  // Open a once-view photo snap
  app.post('/api/snaps/:id/open', requireAuth, (req: AuthedRequest, res) => {
    const caller = req.authUser!;
    const id = req.params.id;
    if (!SAFE_ID_RE.test(id)) {
      res.status(400).json({ error: 'Neispravan ID.' });
      return;
    }

    const snap = store.snaps.find((s) => s.id === id);
    if (!snap) {
      res.status(404).json({ error: 'Snap nije pronađen.' });
      return;
    }
    if (snap.recipientId !== caller.uid) {
      res.status(403).json({ error: 'Nemaš pristup ovom snapu.' });
      return;
    }
    if (snap.status === 'opened' || !snap.mediaData) {
      res.status(410).json({ error: 'Ova slika je već otvorena.' });
      return;
    }

    const revealedMedia = snap.mediaData;
    snap.status = 'opened';
    snap.openedAt = Date.now();
    snap.mediaData = '';
    saveStore();

    res.json({
      snap: {
        ...snap,
        mediaData: revealedMedia,
      },
    });
  });

  // Delete a snap/message
  app.delete('/api/snaps/:id', requireAuth, (req: AuthedRequest, res) => {
    const caller = req.authUser!;
    const id = req.params.id;
    if (!SAFE_ID_RE.test(id)) {
      res.status(400).json({ error: 'Neispravan ID.' });
      return;
    }

    const idx = store.snaps.findIndex((s) => s.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Poruka nije pronađena.' });
      return;
    }
    const snap = store.snaps[idx];
    if (snap.senderId !== caller.uid && snap.recipientId !== caller.uid) {
      res.status(403).json({ error: 'Nemaš dozvolu.' });
      return;
    }

    store.snaps.splice(idx, 1);
    saveStore();
    res.json({ ok: true });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`OnceChat server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
