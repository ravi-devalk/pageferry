export function validAsset(value: string, kind: 'link' | 'image') {
  if (value === '') return true;
  if (/[\u0000-\u0020\u007f\\]/u.test(value)) return false;
  if (value.startsWith('/') && !value.startsWith('//')) return true;
  if (kind === 'link' && value.startsWith('#')) return true;
  try {
    const url = new URL(value);
    return !url.username && !url.password && (url.protocol === 'https:' ||
      (kind === 'link' && ['mailto:', 'tel:'].includes(url.protocol)));
  } catch { return false; }
}
