import { supabase } from './supabase';

const imageTypes = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export async function uploadBusinessImage(file, userId, businessId, folder) {
  const extension = imageTypes[file.type];
  if (!extension) throw new Error('Choose a JPEG, PNG or WebP image.');
  if (file.size > 5 * 1024 * 1024) throw new Error('Images must be 5 MB or smaller.');

  const browserCrypto = globalThis.crypto;
  const imageId = browserCrypto && typeof browserCrypto.randomUUID === 'function'
    ? browserCrypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  const path = `${userId}/${businessId}/${folder}/${imageId}.${extension}`;
  const { error } = await supabase.storage.from('business-assets').upload(path, file, {
    contentType: file.type,
    cacheControl: '3600',
    upsert: false,
  });
  if (error) throw new Error(error.message);

  const { data } = supabase.storage.from('business-assets').getPublicUrl(path);
  return { path, url: data.publicUrl };
}

export async function removeBusinessImage(imageUrl) {
  if (!imageUrl) return;
  const expectedUrl = new URL(supabase.storage.from('business-assets').getPublicUrl('probe').data.publicUrl);
  const candidateUrl = new URL(imageUrl);
  const bucketPath = '/storage/v1/object/public/business-assets/';
  if (candidateUrl.origin !== expectedUrl.origin || !candidateUrl.pathname.startsWith(bucketPath)) return;
  const path = decodeURIComponent(candidateUrl.pathname.slice(bucketPath.length));
  const { error } = await supabase.storage.from('business-assets').remove([path]);
  if (error) throw new Error(error.message);
}

export async function uploadProfileAvatar(file, userId) {
  const extension = imageTypes[file.type];
  if (!extension) throw new Error('Choose a JPEG, PNG or WebP profile picture.');
  if (file.size > 5 * 1024 * 1024) throw new Error('Profile pictures must be 5 MB or smaller.');

  const browserCrypto = globalThis.crypto;
  const imageId = browserCrypto && typeof browserCrypto.randomUUID === 'function'
    ? browserCrypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  const path = `${userId}/avatar/${imageId}.${extension}`;
  const { error: uploadError } = await supabase.storage.from('profile-avatars').upload(path, file, {
    contentType: file.type,
    cacheControl: '3600',
    upsert: false,
  });
  if (uploadError) throw new Error(uploadError.message);

  const { data, error: signedUrlError } = await supabase.storage.from('profile-avatars').createSignedUrl(path, 604800);
  if (signedUrlError) {
    try { await removeProfileAvatar(path); }
    catch (cleanupError) { console.error('Could not clean up an unused profile avatar upload.', cleanupError); }
    throw new Error(signedUrlError.message);
  }
  return { path, url: data.signedUrl };
}

export async function removeProfileAvatar(path) {
  if (!path) return;
  const { error } = await supabase.storage.from('profile-avatars').remove([path]);
  if (error) throw new Error(error.message);
}
