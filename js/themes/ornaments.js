/**
 * Authentic Minangkabau Vector Ornaments
 * - Bagonjong Crest (Rumah Gadang twin/triple spire silhouette)
 * - Kalauk Paku Corner Filigree
 * - Pucuak Rabuang / Songket Section Divider
 */
export const ORNAMENTS = {
  bagonjong: `
    <svg viewBox="0 0 180 74" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="M12 56 Q44 50 52 14 Q62 44 90 46 Q118 44 128 14 Q136 50 168 56" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" fill="none"/>
      <path d="M32 58 Q62 52 72 26 Q81 48 90 49 Q99 48 108 26 Q118 52 148 58" stroke="currentColor" stroke-opacity="0.6" stroke-width="1.4" fill="none"/>
      <path d="M90 8 L95 24 L90 36 L85 24 Z" fill="currentColor" fill-opacity="0.85"/>
      <circle cx="52" cy="12" r="3" fill="currentColor"/>
      <circle cx="128" cy="12" r="3" fill="currentColor"/>
      <path d="M24 64 H156" stroke="currentColor" stroke-opacity="0.55" stroke-width="1.2"/>
      <circle cx="90" cy="64" r="3.5" fill="currentColor"/>
    </svg>
  `,
  'bagonjong-sm': `
    <svg viewBox="0 0 120 44" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="M10 34 Q32 30 38 8 Q46 28 60 28 Q74 28 82 8 Q88 30 110 34" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
      <circle cx="60" cy="14" r="2.6" fill="currentColor"/>
      <path d="M26 39 H94" stroke="currentColor" stroke-opacity="0.5" stroke-width="1"/>
    </svg>
  `,
  corner: `
    <svg viewBox="0 0 90 90" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="M4 84 V14 Q4 4 14 4 H84" stroke="currentColor" stroke-width="1.8"/>
      <path d="M12 72 V20 Q12 12 20 12 H72" stroke="currentColor" stroke-opacity="0.55" stroke-width="1.2"/>
      <path d="M16 16 C28 16 32 28 24 34 C18 38 14 30 20 26" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
      <path d="M16 16 C16 28 28 32 34 24" stroke="currentColor" stroke-opacity="0.7" stroke-width="1.2" stroke-linecap="round"/>
      <circle cx="10" cy="10" r="2.5" fill="currentColor"/>
    </svg>
  `,
  divider: `
    <svg width="240" height="28" viewBox="0 0 240 28" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="M6 14 H92 M148 14 H234" stroke="currentColor" stroke-opacity="0.48" stroke-width="1.2"/>
      <path d="M106 14 L120 4 L134 14 L120 24 Z" stroke="currentColor" stroke-width="1.6" fill="currentColor" fill-opacity="0.16"/>
      <path d="M113 14 L120 9 L127 14 L120 19 Z" fill="currentColor"/>
      <circle cx="98" cy="14" r="2.2" fill="currentColor"/>
      <circle cx="142" cy="14" r="2.2" fill="currentColor"/>
    </svg>
  `
};

export function hydrateOrnaments(root = document) {
  root.querySelectorAll('[data-ornament]').forEach((el) => {
    const key = el.getAttribute('data-ornament');
    if (ORNAMENTS[key]) {
      el.innerHTML = ORNAMENTS[key];
    }
  });
}
