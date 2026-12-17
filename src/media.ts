import {ui} from './i18n/studio';
import type { Values, Field } from '../engine/content';

export type Media = Record<string, string>;
export function attachments(media: Media, fields: Field[], values: Values): Media {
  return Object.fromEntries(fields.flatMap(field => {
    const url = values[field.id];
    return field.kind === 'image' && Object.hasOwn(media, url) ? [[url, media[url]]] : [];
  }));
}

export async function optimize(file: File) {
  if (!['image/jpeg','image/webp','image/png'].includes(file.type) || file.size > 12_000_000) {
    throw new Error(ui("Choose a JPEG, PNG or WebP up to 12 MB."));
  }
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error(ui("This image could not be opened. Try another photo.")); });
  try {
    if (bitmap.width * bitmap.height > 50_000_000) throw new Error(ui("Choose a photo under 50 megapixels."));
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error(ui("Image processing is unavailable. Use an image URL instead."));
    let scale = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
    for (let attempt = 0; attempt < 6; attempt++, scale *= .8) {
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', attempt ? .8 : .86));
      if (!blob || blob.size > 450000 || blob.type !== 'image/jpeg') continue;
      const bytes = new Uint8Array(await blob.arrayBuffer());
      // Canvas encoders may append colour profiles. Keep only the JPEG scan.
      let offset = 2;
      while (bytes[offset] === 255 && (bytes[offset+1] & 0xf0) === 0xe0) {
        offset += 2 + bytes[offset+2] * 256 + bytes[offset+3];
      }
      const jpeg = new Uint8Array(bytes.length - offset + 2);
      jpeg.set([255,216]);
      jpeg.set(bytes.subarray(offset), 2);
      const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', jpeg));
      const hash = Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('');
      let binary = '';
      for (let i = 0; i < jpeg.length; i += 8192) binary += String.fromCharCode(...jpeg.subarray(i, i + 8192));
      return { url: '/pageferry-media/' + hash + '.jpg', encoded: btoa(binary) };
    }
    throw new Error(ui("Could not reduce this image to 450 KB. Try a smaller photo."));
  } finally { bitmap.close(); }
}
