// Bundled caption font catalogue. The famous web-first families are shipped as
// static TTFs (frontend/public/fonts + backend/fonts) so the live preview AND
// the libass burn render the same type. System families stay as-is (Windows /
// fontconfig already have them).
export const FONTS = [
  // Bundled (Google Fonts) — famous in modern video-editor captions
  'Montserrat',
  'Poppins',
  'Roboto',
  'Open Sans',
  'Lato',
  'Nunito Sans',
  'Raleway',
  'Bebas Neue',
  'Anton',
  'Oswald',
  'Archivo',
  'Inter',
  'Barlow',
  'Teko',
  'Josefin Sans',
  'Space Grotesk',
  'Ubuntu',
  'Playfair Display',
  'Merriweather',
  'Comfortaa',
  'Dancing Script',
  'Pacifico',
  'Permanent Marker',
  'Bangers',
  // System-safe families (always available, incl. libass via fontconfig)
  'Arial',
  'Arial Black',
  'Verdana',
  'Georgia',
  'Times New Roman',
  'Courier New',
  'Helvetica',
  'Impact',
]

const BUNDLED = new Set(['Montserrat', 'Poppins', 'Roboto', 'Open Sans', 'Lato', 'Nunito Sans', 'Raleway', 'Bebas Neue', 'Anton', 'Oswald', 'Archivo', 'Inter', 'Barlow', 'Teko', 'Josefin Sans', 'Space Grotesk', 'Ubuntu', 'Playfair Display', 'Merriweather', 'Comfortaa', 'Dancing Script', 'Pacifico', 'Permanent Marker', 'Bangers'])

// Slug keys used by the font file names (shared with scripts/fetch_fonts.ps1
// and backend/fonts).
export const fontSlug = (family: string): string =>
  family.toLowerCase().replace(/[^a-z0-9]+/g, '-')

export const fontFile = (family: string, weight: 'regular' | 'bold'): string | null => {
  if (!BUNDLED.has(family)) return null
  return `/fonts/${fontSlug(family)}-${weight}.ttf`
}

export const isBundledFont = (family: string): boolean => BUNDLED.has(family)