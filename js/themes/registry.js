/**
 * Extensible Theme Registry
 * Designed so new cultural/modern themes (Jawa, Sunda, Modern Botanical, etc.)
 * can be registered cleanly alongside the active Adat Minang themes.
 */
export const THEME_REGISTRY = [
  {
    id: 'minang-marawa',
    name: 'Adat Minang — Marawa Agung',
    shortLabel: 'Adat Minang',
    region: 'Sumatera Barat',
    status: 'active',
    culturalLabel: 'Baralek Gadang • The Wedding of',
    themeColor: '#3D0810',
    swatches: ['#5E0B15', '#D4AF37', '#0F4C3A'],
    description: 'Merah marun songket berpadu emas diraja dan aksen hijau zamrud khas pelaminan Minang.'
  },
  {
    id: 'minang-pandai-sikek',
    name: 'Adat Minang — Songket Pandai Sikek',
    shortLabel: 'Minang Pandai Sikek',
    region: 'Sumatera Barat',
    status: 'active',
    culturalLabel: 'Baralek Gadang • The Wedding of',
    themeColor: '#181417',
    swatches: ['#181417', '#E0B84C', '#7A1C24'],
    description: 'Hitam beludru elegan dengan benang emas tua terinspirasi tenun nagari Pandai Sikek.'
  },
  {
    id: 'minang-puti-bungsu',
    name: 'Adat Minang — Puti Bungsu',
    shortLabel: 'Minang Puti Bungsu',
    region: 'Sumatera Barat',
    status: 'active',
    culturalLabel: 'Baralek Gadang • The Wedding of',
    themeColor: '#0B2D23',
    swatches: ['#0B2D23', '#D9B45B', '#7A1C24'],
    description: 'Hijau zamrud sutera pesisir berpadu emas sampanye yang teduh dan mewah.'
  },
  {
    id: 'jawa-keraton',
    name: 'Adat Jawa — Keraton Agung',
    shortLabel: 'Adat Jawa',
    region: 'Jawa Tengah & DIY',
    status: 'coming_soon',
    swatches: ['#2C1A12', '#C99E48', '#5B3A29'],
    description: 'Nuansa sogan batik, gunungan wayang, dan iringan gending Jawa (Segera Hadir).'
  },
  {
    id: 'sunda-siger',
    name: 'Adat Sunda — Siger Parahyangan',
    shortLabel: 'Adat Sunda',
    region: 'Jawa Barat',
    status: 'coming_soon',
    swatches: ['#FAF6EE', '#C59B38', '#4F6D5A'],
    description: 'Putih melati lembut dengan ornamen Siger Sunda dan kecapi suling (Segera Hadir).'
  },
  {
    id: 'modern-botanical',
    name: 'Modern — Botanical Sage',
    shortLabel: 'Modern Minimalis',
    region: 'Kontemporer',
    status: 'coming_soon',
    swatches: ['#F4F6F0', '#5B725D', '#C6A15B'],
    description: 'Tipografi editorial bersih dengan ilustrasi dedaunan sage yang romantis (Segera Hadir).'
  }
];

export function getThemeById(themeId) {
  return THEME_REGISTRY.find((t) => t.id === themeId && t.status === 'active') || THEME_REGISTRY[0];
}

export function applyTheme(themeId) {
  const theme = getThemeById(themeId);
  document.documentElement.setAttribute('data-theme', theme.id);

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme && theme.themeColor) {
    metaTheme.setAttribute('content', theme.themeColor);
  }

  const coverLabel = document.getElementById('cover-theme-label');
  const activeBadge = document.getElementById('active-theme-badge');
  if (coverLabel) coverLabel.textContent = `Tema: ${theme.shortLabel}`;
  if (activeBadge) activeBadge.textContent = theme.shortLabel;

  return theme;
}
