import {framing,type Point,type Fit} from './photo-fit';
import {ui} from './i18n/studio';
import type { Values, Field } from '../engine/content';

export type Media = Record<string, string>;
export function attachments(media: Media, fields: Field[], values: Values): Media {
  return Object.fromEntries(fields.flatMap(field => {
    const url = values[field.id];
    return field.kind === 'image' && Object.hasOwn(media, url) ? [[url, media[url]]] : [];
  }));
}

export async function optimize(file: File,box?:Fit,point?:Point) {
  if (!['image/jpeg','image/webp','image/png'].includes(file.type) || file.size > 12_000_000) {
    throw new Error(ui("Choose a JPEG, PNG or WebP up to 12 MB."));
  }
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error(ui("This image could not be opened. Try another photo.")); });
  try {
    if (bitmap.width * bitmap.height > 50_000_000) throw new Error(ui("Choose a photo under 50 megapixels."));
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error(ui("Image processing is unavailable. Use an image URL instead."));
    const fit=framing(bitmap,box,point);
    let scale = Math.min(1,fit.limit/Math.max(fit.width,fit.height));
    for (let attempt = 0; attempt < 6; attempt++, scale *= .8) {
      canvas.width = Math.max(1, Math.round(fit.width * scale));
      canvas.height = Math.max(1, Math.round(fit.height * scale));
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bitmap,fit.left,fit.top,fit.width,fit.height,0,0, canvas.width, canvas.height);
      const webp = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/webp', attempt ? .78 : .84));
      if (webp?.type === 'image/webp') {
        if (webp.size > 450000) continue;
        const bytes = new Uint8Array(await webp.arrayBuffer());
        // Retain only the opaque lossy frame, stripping encoder metadata.
        const view=new DataView(bytes.buffer);
        for(let i=12;i+8<=bytes.length;){
          const size=view.getUint32(i+4,true);
          if(i+8+size>bytes.length)break;
          if(view.getUint32(i)===0x56503820){
            const out=new Uint8Array(20+size+(size%2));
            out.set([82,73,70,70,0,0,0,0,87,69,66,80]);
            new DataView(out.buffer).setUint32(4,out.length-8,true);
            out.set(bytes.subarray(i,i+8+size),12);
            return {...await photo(out,'webp'),fit};
          }
          i+=8+size+(size%2);
        }
      }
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
      return {...await photo(jpeg,'jpg'),fit};
    }
    throw new Error(ui("Could not reduce this image to 450 KB. Try a smaller photo."));
  } finally { bitmap.close(); }
}

async function photo(bytes:Uint8Array<ArrayBuffer>,extension:string){
      const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
      const hash = Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('');
      let binary = '';
      for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
      return { url: '/pageferry-media/' + hash + '.' + extension, encoded: btoa(binary) };
}
