import { supabase } from '@/lib/supabase';

const BUCKET = 'avatars';

/** Lokales Bild hochladen und die öffentliche URL zurückgeben */
export async function uploadAvatar(userId: string, uri: string, mimeType?: string | null): Promise<string> {
  const response = await fetch(uri);
  const bytes = await response.arrayBuffer();
  if (bytes.byteLength > 5 * 1024 * 1024) throw new Error('Das Bild ist größer als 5 MB.');
  const type = mimeType ?? 'image/jpeg';
  const path = `${userId}/${Date.now()}.${type.split('/')[1] ?? 'jpg'}`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, bytes, { contentType: type });
  if (error) throw error;
  return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}

/** Eigene Bilddateien löschen, optional eine behalten */
export async function removeAvatars(userId: string, keepUrl?: string): Promise<void> {
  const { data, error } = await supabase.storage.from(BUCKET).list(userId);
  if (error) throw error;
  const paths = (data ?? []).map((f) => `${userId}/${f.name}`).filter((p) => !keepUrl?.endsWith(p));
  if (paths.length === 0) return;
  const removed = await supabase.storage.from(BUCKET).remove(paths);
  if (removed.error) throw removed.error;
}
