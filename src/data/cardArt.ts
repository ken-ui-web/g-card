import assets from './cardAssets.json';

export function cardArtUrl(file: string, quality: 'full' | 'preview' = 'full'): string {
  const versions = (assets as Record<string, { full: string; preview: string }>)[file];
  const folder = quality === 'preview' && versions ? 'card-previews' : 'cards';
  const version = versions?.[quality];
  return `${import.meta.env.BASE_URL}images/${folder}/${file}${version ? `?v=${version}` : ''}`;
}
