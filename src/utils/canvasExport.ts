export function normalizeUsernameInput(raw: string): string {
  return raw.replace(/^@+/, '').trim().toLowerCase();
}

export function isValidUsernameFormat(username: string): boolean {
  return /^[a-z0-9_]{3,24}$/.test(username);
}

export function isSafeImageDataUrl(url: string): boolean {
  return /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(url);
}

export function formatTimeAgo(tsMs: number | null | undefined): string {
  if (!tsMs || typeof tsMs !== 'number') return 'upravo';
  const diffSec = Math.max(0, Math.floor((Date.now() - tsMs) / 1000));
  if (diffSec < 60) return 'upravo';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  return `${Math.floor(hrs / 24)}d`;
}

export function compressImageFileToJpeg(file: File, maxChars = 440000): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Neuspjelo učitavanje slike.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Neispravan format slike.'));
      img.onload = () => {
        const maxSide = 960;
        let w = img.naturalWidth;
        let h = img.naturalHeight;
        if (w > maxSide || h > maxSide) {
          if (w >= h) {
            h = Math.round((h * maxSide) / w);
            w = maxSide;
          } else {
            w = Math.round((w * maxSide) / h);
            h = maxSide;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas nije dostupan.'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);

        for (const q of [0.8, 0.68, 0.55, 0.42]) {
          const dataUrl = canvas.toDataURL('image/jpeg', q);
          if (dataUrl.length <= maxChars) {
            resolve(dataUrl);
            return;
          }
        }
        resolve(canvas.toDataURL('image/jpeg', 0.32));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function captureWebcamFrame(video: HTMLVideoElement, maxChars = 440000): string {
  const vw = video.videoWidth || 640;
  const vh = video.videoHeight || 480;
  const maxSide = 900;
  let w = vw;
  let h = vh;
  if (w > maxSide || h > maxSide) {
    if (w >= h) {
      h = Math.round((h * maxSide) / w);
      w = maxSide;
    } else {
      w = Math.round((w * maxSide) / h);
      h = maxSide;
    }
  }
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.save();
  ctx.translate(w, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(video, 0, 0, w, h);
  ctx.restore();

  for (const q of [0.78, 0.65, 0.5]) {
    const url = canvas.toDataURL('image/jpeg', q);
    if (url.length <= maxChars) return url;
  }
  return canvas.toDataURL('image/jpeg', 0.35);
}
