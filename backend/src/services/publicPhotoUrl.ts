const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '0.0.0.0']);

export const MISSING_PUBLIC_PHOTO_URL =
  'Brak publicznego adresu zdjęć. Ustaw PUBLIC_BASE_URL na publiczny URL — marketplace nie pobierze zdjęć z localhost.';

export function isPublicPhotoBaseUrl(baseUrl: string | null | undefined): boolean {
  if (!baseUrl || !baseUrl.trim()) return false;
  try {
    const url = new URL(baseUrl.trim());
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;
    const host = url.hostname.toLowerCase();
    if (LOCAL_HOSTS.has(host) || host.endsWith('.localhost') || host.endsWith('.local')) return false;
    return true;
  } catch {
    return false;
  }
}

export function publicPhotoUrls(photoIds: string[], baseUrl: string | null | undefined): string[] {
  if (!isPublicPhotoBaseUrl(baseUrl)) {
    throw new Error(MISSING_PUBLIC_PHOTO_URL);
  }
  const base = baseUrl!.trim().replace(/\/$/, '');
  return photoIds.map((fileId) => `${base}/uploads/${fileId}.jpg`);
}
