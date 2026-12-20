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

  const path = `${userId}/${businessId}/${folder}/${crypto.randomUUID()}.${extension}`;
  const { error } = await supabase.storage.from('business-assets').upload(path, file, {
    contentType: file.type,
    cacheControl: '3600',
    upsert: false,
  });
  if (error) throw new Error(error.message);

  const { data } = supabase.storage.from('business-assets').getPublicUrl(path);
  return { path, url: data.publicUrl };
}
