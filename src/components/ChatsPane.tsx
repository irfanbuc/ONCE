import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  Image as ImageIcon,
  Send,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import {
  addContactByUsername,
  deleteSnapDoc,
  openSnapOnce,
  sendSnapMessage,
} from '../services/onceChatService';
import { FriendContact, SnapDoc, UserAccount } from '../types';
import {
  captureWebcamFrame,
  compressImageFileToJpeg,
  formatTimeAgo,
  isSafeImageDataUrl,
} from '../utils/canvasExport';

interface Props {
  account: UserAccount;
  contacts: FriendContact[];
  allUsers: FriendContact[];
  snaps: SnapDoc[];
  onSyncNow: () => Promise<void>;
  onToast: (msg: string) => void;
}

interface ContactItem {
  uid: string;
  username: string;
  isSelf: boolean;
}

export const ChatsPane: React.FC<Props> = ({
  account,
  contacts,
  allUsers,
  snaps,
  onSyncNow,
  onToast,
}) => {
  const [searchInput, setSearchInput] = useState('');
  const [searching, setSearching] = useState(false);
  const [selectedUid, setSelectedUid] = useState<string | null>(null);

  const [textDraft, setTextDraft] = useState('');
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [photoCaption, setPhotoCaption] = useState('');
  const [sending, setSending] = useState(false);

  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [viewingSnap, setViewingSnap] = useState<SnapDoc | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);

  const allContacts = useMemo(() => {
    const map = new Map<string, ContactItem>();
    map.set(account.uid, {
      uid: account.uid,
      username: account.username,
      isSelf: true,
    });
    contacts.forEach((c) => {
      if (c.uid !== account.uid) {
        map.set(c.uid, { uid: c.uid, username: c.username, isSelf: false });
      }
    });
    snaps.forEach((s) => {
      if (s.senderId !== account.uid && !map.has(s.senderId)) {
        map.set(s.senderId, {
          uid: s.senderId,
          username: s.senderUsername,
          isSelf: false,
        });
      }
      if (s.recipientId !== account.uid && !map.has(s.recipientId)) {
        map.set(s.recipientId, {
          uid: s.recipientId,
          username: s.recipientUsername,
          isSelf: false,
        });
      }
    });
    allUsers.forEach((u) => {
      if (u.uid !== account.uid && !map.has(u.uid)) {
        map.set(u.uid, { uid: u.uid, username: u.username, isSelf: false });
      }
    });
    return Array.from(map.values());
  }, [account, contacts, allUsers, snaps]);

  const filteredContacts = useMemo(() => {
    const q = searchInput.replace(/^@+/, '').trim().toLowerCase();
    if (!q) return allContacts;
    return allContacts.filter((c) => c.username.includes(q));
  }, [allContacts, searchInput]);

  const activeContact = allContacts.find((c) => c.uid === selectedUid) || null;

  const threadSnaps = useMemo(() => {
    if (!selectedUid) return [];
    return snaps
      .filter((s) =>
        selectedUid === account.uid
          ? s.senderId === account.uid && s.recipientId === account.uid
          : (s.senderId === selectedUid && s.recipientId === account.uid) ||
            (s.senderId === account.uid && s.recipientId === selectedUid)
      )
      .sort((a, b) => a.createdAt - b.createdAt);
  }, [selectedUid, snaps, account.uid]);

  useEffect(() => {
    if (!viewingSnap) return;
    if (secondsLeft <= 0) {
      setViewingSnap(null);
      return;
    }
    const timer = setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [viewingSnap, secondsLeft]);

  useEffect(() => {
    if (!cameraOpen) {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      return;
    }

    let cancelled = false;
    async function startCam() {
      setCameraError(null);
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError('Kamera nije podržana. Učitaj sliku sa uređaja.');
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user' },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }
      } catch {
        if (!cancelled) {
          setCameraError('Nema pristupa kameri. Učitaj sliku sa uređaja.');
        }
      }
    }
    startCam();

    return () => {
      cancelled = true;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [cameraOpen]);

  const handleFindUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchInput.trim() || searching) return;
    setSearching(true);
    try {
      const res = await addContactByUsername(searchInput);
      await onSyncNow();
      setSelectedUid(res.contact.uid);
      setSearchInput('');
      if (res.status === 'added') {
        onToast(`Dodan @${res.contact.username}`);
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Korisnik nije pronađen.');
    } finally {
      setSearching(false);
    }
  };

  const handlePickPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressImageFileToJpeg(file);
      setPhotoPreview(compressed);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Greška pri učitavanju slike.');
    }
  };

  const handleCaptureCamera = () => {
    if (!videoRef.current) return;
    const frame = captureWebcamFrame(videoRef.current);
    if (frame) {
      setPhotoPreview(frame);
      setCameraOpen(false);
    }
  };

  const handleSendText = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeContact || !textDraft.trim() || sending) return;
    setSending(true);
    try {
      await sendSnapMessage({
        recipientUid: activeContact.uid,
        type: 'text',
        caption: textDraft.trim(),
        mediaData: '',
      });
      setTextDraft('');
      await onSyncNow();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Slanje nije uspjelo.');
    } finally {
      setSending(false);
    }
  };

  const handleSendPhoto = async () => {
    if (!activeContact || !photoPreview || sending) return;
    setSending(true);
    try {
      await sendSnapMessage({
        recipientUid: activeContact.uid,
        type: 'photo',
        caption: photoCaption.trim(),
        mediaData: photoPreview,
        durationSeconds: 5,
      });
      setPhotoPreview(null);
      setPhotoCaption('');
      await onSyncNow();
      onToast(`Slika poslana za @${activeContact.username}`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Slanje slike nije uspjelo.');
    } finally {
      setSending(false);
    }
  };

  const handleOpenSnap = async (snap: SnapDoc) => {
    try {
      const revealed = await openSnapOnce(snap.id);
      if (!isSafeImageDataUrl(revealed.mediaData)) {
        onToast('Neispravan format slike.');
        return;
      }
      setViewingSnap(revealed);
      setSecondsLeft(Math.max(1, revealed.durationSeconds || 5));
      await onSyncNow();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Slika je već otvorena.');
      await onSyncNow();
    }
  };

  const handleDeleteSnap = async (snapId: string) => {
    try {
      await deleteSnapDoc(snapId);
      await onSyncNow();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Brisanje nije uspjelo.');
    }
  };

  const getStatusInfo = (contact: ContactItem) => {
    const incoming = snaps
      .filter((s) =>
        contact.isSelf
          ? s.senderId === account.uid && s.recipientId === account.uid
          : s.senderId === contact.uid && s.recipientId === account.uid
      )
      .sort((a, b) => b.createdAt - a.createdAt);

    const unopenedPhoto = incoming.find((s) => s.type === 'photo' && s.status === 'sent');
    if (unopenedPhoto) {
      return {
        color: '#FF2D55',
        filled: true,
        label: `Nova slika · ${formatTimeAgo(unopenedPhoto.createdAt)}`,
      };
    }
    const latestText = incoming.find((s) => s.type === 'text');
    if (latestText) {
      return {
        color: '#38BDF8',
        filled: true,
        label: `Poruka · ${formatTimeAgo(latestText.createdAt)}`,
      };
    }
    if (contact.isSelf) {
      return { color: '#52525B', filled: false, label: 'Brzi test na sebi' };
    }
    return { color: '#52525B', filled: false, label: 'Otvori razgovor' };
  };

  return (
    <div className="flex-1 w-full max-w-5xl mx-auto p-3 sm:p-6 grid grid-cols-1 md:grid-cols-12 gap-4 min-h-0">
      <aside
        className={`md:col-span-4 bg-[#14161A] border border-white/10 rounded-3xl flex flex-col overflow-hidden min-h-0 ${
          activeContact ? 'hidden md:flex' : 'flex'
        }`}
      >
        <div className="p-4 border-b border-white/10 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold font-display text-white">Korisnici</h2>
            <span className="text-xs font-mono-tabular text-zinc-400">
              {allContacts.length}
            </span>
          </div>
          <form onSubmit={handleFindUser} className="flex items-center gap-2">
            <div className="relative flex-1">
              <UserPlus className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Pretraži ili dodaj @username"
                className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-[#0B0C0E] border border-white/10 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#FFFC00]"
              />
            </div>
            <button
              type="submit"
              disabled={searching || !searchInput.trim()}
              className="px-3.5 py-2.5 rounded-xl bg-[#FFFC00] text-[#0B0C0E] text-xs font-bold hover:brightness-95 disabled:opacity-40 transition cursor-pointer shrink-0"
            >
              Otvori
            </button>
          </form>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-white/5">
          {filteredContacts.map((contact) => {
            const info = getStatusInfo(contact);
            const isSelected = selectedUid === contact.uid;
            return (
              <button
                key={contact.uid}
                type="button"
                onClick={() => setSelectedUid(contact.uid)}
                className={`w-full px-4 py-3.5 flex items-center gap-3 text-left transition cursor-pointer ${
                  isSelected ? 'bg-white/[0.07]' : 'hover:bg-white/[0.03]'
                }`}
              >
                <div className="w-10 h-10 rounded-xl bg-[#FFFC00] text-[#0B0C0E] font-extrabold font-display text-sm flex items-center justify-center shrink-0">
                  {contact.username.slice(0, 1).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-white truncate">
                    @{contact.username}
                    {contact.isSelf ? ' (ti)' : ''}
                  </p>
                  <div className="flex items-center gap-2 mt-0.5 text-xs text-zinc-400">
                    <span
                      className="w-2.5 h-2.5 rounded-[3px] shrink-0"
                      style={{
                        backgroundColor: info.filled ? info.color : 'transparent',
                        border: `2px solid ${info.color}`,
                      }}
                    />
                    <span className="truncate">{info.label}</span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </aside>

      <section
        className={`md:col-span-8 bg-[#14161A] border border-white/10 rounded-3xl flex flex-col overflow-hidden min-h-0 ${
          activeContact ? 'flex' : 'hidden md:flex'
        }`}
      >
        {!activeContact ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center p-8 space-y-2">
            <p className="text-base font-bold font-display text-white">
              Odaberi ili dodaj korisnika
            </p>
            <p className="text-sm text-zinc-400 max-w-sm">
              Upiši tačno korisničko ime lijevo da odmah pošalješ poruku ili jednokratnu sliku.
            </p>
          </div>
        ) : (
          <>
            <div className="px-4 py-3.5 border-b border-white/10 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setSelectedUid(null)}
                  aria-label="Nazad"
                  className="md:hidden w-9 h-9 rounded-xl bg-white/5 text-white flex items-center justify-center cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <div className="w-9 h-9 rounded-xl bg-[#FFFC00] text-[#0B0C0E] font-bold text-xs flex items-center justify-center shrink-0">
                  {activeContact.username.slice(0, 1).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-white truncate">
                    @{activeContact.username}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {threadSnaps.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs text-zinc-500">
                  Nema poruka još. Pošalji poruku ili sliku ispod.
                </div>
              ) : (
                threadSnaps.map((snap) => {
                  const isMine = snap.senderId === account.uid;
                  const isForMe = snap.recipientId === account.uid;

                  if (snap.type === 'photo') {
                    const canOpen = isForMe && snap.status === 'sent';
                    return (
                      <div
                        key={snap.id}
                        className="rounded-2xl bg-[#0B0C0E] border border-white/10 p-3 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className="w-3.5 h-3.5 rounded-[4px] shrink-0"
                            style={{
                              backgroundColor: canOpen ? '#FF2D55' : 'transparent',
                              border: '2px solid #FF2D55',
                            }}
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-white truncate">
                              {isMine && !isForMe
                                ? `Poslana slika · ${snap.durationSeconds}s`
                                : canOpen
                                ? `Nova slika (${snap.durationSeconds}s)`
                                : 'Slika otvorena'}
                            </p>
                            <p className="text-[11px] text-zinc-500">
                              @{snap.senderUsername} · {formatTimeAgo(snap.createdAt)}
                            </p>
                          </div>
                        </div>

                        {canOpen ? (
                          <button
                            type="button"
                            onClick={() => handleOpenSnap(snap)}
                            className="px-3.5 py-2 rounded-xl bg-[#FF2D55] text-white text-xs font-bold hover:brightness-110 transition cursor-pointer shrink-0"
                          >
                            Otvori sliku
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleDeleteSnap(snap.id)}
                            aria-label="Obriši"
                            className="w-8 h-8 rounded-lg text-zinc-500 hover:text-[#FF2D55] flex items-center justify-center cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  }

                  return (
                    <div
                      key={snap.id}
                      className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                    >
                      <div className="flex items-center gap-2 text-[11px] text-zinc-500 mb-1 px-1">
                        <span>@{snap.senderUsername}</span>
                        <span>·</span>
                        <span>{formatTimeAgo(snap.createdAt)}</span>
                      </div>
                      <div
                        className={`max-w-[82%] rounded-2xl px-4 py-2.5 text-sm flex items-center gap-3 ${
                          isMine
                            ? 'bg-[#FFFC00] text-[#0B0C0E] font-medium'
                            : 'bg-[#0B0C0E] text-white border border-white/10'
                        }`}
                      >
                        <span className="break-words">{snap.caption}</span>
                        <button
                          type="button"
                          onClick={() => handleDeleteSnap(snap.id)}
                          aria-label="Obriši"
                          className={`opacity-50 hover:opacity-100 cursor-pointer shrink-0 ${
                            isMine ? 'text-[#0B0C0E]' : 'text-zinc-400'
                          }`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {photoPreview && isSafeImageDataUrl(photoPreview) && (
              <div className="px-4 py-3 border-t border-white/10 bg-[#0B0C0E] flex items-center gap-3">
                <img
                  src={photoPreview}
                  alt="Preview"
                  className="w-14 h-14 rounded-xl object-cover border border-white/15 shrink-0"
                />
                <input
                  type="text"
                  maxLength={200}
                  value={photoCaption}
                  onChange={(e) => setPhotoCaption(e.target.value)}
                  placeholder="Opis slike (opcionalno)..."
                  className="flex-1 px-3 py-2 rounded-xl bg-[#14161A] border border-white/10 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#FFFC00]"
                />
                <button
                  type="button"
                  onClick={() => {
                    setPhotoPreview(null);
                    setPhotoCaption('');
                  }}
                  aria-label="Otkaži"
                  className="w-9 h-9 rounded-xl bg-white/5 text-zinc-400 hover:text-white flex items-center justify-center cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleSendPhoto}
                  disabled={sending}
                  className="px-4 py-2.5 rounded-xl bg-[#FFFC00] text-[#0B0C0E] text-xs font-bold hover:brightness-95 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
                >
                  Pošalji sliku
                </button>
              </div>
            )}

            <form
              onSubmit={handleSendText}
              className="p-3 border-t border-white/10 flex items-center gap-2"
            >
              <button
                type="button"
                onClick={() => setCameraOpen(true)}
                title="Uslikaj kamerom"
                aria-label="Kamera"
                className="w-10 h-10 rounded-xl bg-white/5 hover:bg-white/10 text-white flex items-center justify-center transition cursor-pointer shrink-0"
              >
                <Camera className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                title="Pošalji sliku sa uređaja"
                aria-label="Slika"
                className="w-10 h-10 rounded-xl bg-white/5 hover:bg-white/10 text-white flex items-center justify-center transition cursor-pointer shrink-0"
              >
                <ImageIcon className="w-4 h-4" />
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handlePickPhoto}
                className="hidden"
              />

              <input
                type="text"
                maxLength={500}
                value={textDraft}
                onChange={(e) => setTextDraft(e.target.value)}
                placeholder="Napiši poruku..."
                className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#0B0C0E] border border-white/10 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#FFFC00]"
              />

              <button
                type="submit"
                disabled={!textDraft.trim() || sending}
                className="h-10 px-4 rounded-xl bg-[#FFFC00] text-[#0B0C0E] font-bold text-xs inline-flex items-center gap-1.5 hover:brightness-95 disabled:opacity-40 transition cursor-pointer shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Pošalji</span>
              </button>
            </form>
          </>
        )}
      </section>

      {cameraOpen && (
        <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-[#14161A] border border-white/15 rounded-3xl overflow-hidden">
            <div className="p-4 flex items-center justify-between border-b border-white/10">
              <span className="text-sm font-bold text-white">Kamera</span>
              <button
                type="button"
                onClick={() => setCameraOpen(false)}
                className="w-8 h-8 rounded-lg bg-white/10 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="relative aspect-[3/4] bg-black flex items-center justify-center">
              {cameraError ? (
                <p className="text-xs text-zinc-400 text-center px-6">{cameraError}</p>
              ) : (
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-cover scale-x-[-1]"
                />
              )}
            </div>

            <div className="p-4 flex items-center justify-center gap-3">
              {!cameraError ? (
                <button
                  type="button"
                  onClick={handleCaptureCamera}
                  className="px-6 py-3 rounded-2xl bg-[#FFFC00] text-[#0B0C0E] font-bold text-sm cursor-pointer"
                >
                  Uslikaj
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setCameraOpen(false);
                    fileInputRef.current?.click();
                  }}
                  className="px-6 py-3 rounded-2xl bg-[#FFFC00] text-[#0B0C0E] font-bold text-sm cursor-pointer"
                >
                  Učitaj sliku
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {viewingSnap && isSafeImageDataUrl(viewingSnap.mediaData) && (
        <div
          onClick={() => setViewingSnap(null)}
          className="fixed inset-0 z-50 bg-black flex items-center justify-center p-4 cursor-pointer"
        >
          <div className="relative w-full max-w-[420px] max-h-[90vh] rounded-3xl overflow-hidden bg-[#14161A] border border-white/15">
            <img
              src={viewingSnap.mediaData}
              alt="Snap"
              referrerPolicy="no-referrer"
              className="w-full max-h-[85vh] object-contain bg-black"
            />
            <div className="absolute inset-x-0 top-0 p-4 flex items-center justify-between bg-gradient-to-b from-black/80 to-transparent">
              <span className="text-sm font-bold text-white">
                @{viewingSnap.senderUsername}
              </span>
              <div className="flex items-center gap-2">
                <span className="w-10 h-10 rounded-full bg-black/70 border-2 border-[#FFFC00] text-[#FFFC00] font-mono-tabular font-bold text-xs flex items-center justify-center">
                  {secondsLeft}s
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setViewingSnap(null);
                  }}
                  className="w-9 h-9 rounded-full bg-black/60 text-white flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            {viewingSnap.caption && (
              <div className="absolute inset-x-0 bottom-4 px-4 text-center">
                <span className="inline-block px-4 py-2 rounded-xl bg-black/75 text-white text-sm font-medium">
                  {viewingSnap.caption}
                </span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
