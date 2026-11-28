// Tiny pixel icons for the UI. Each icon is a 12x12 ASCII bitmap painted
// once into a canvas and exposed to CSS as a data URL (--icon-* variables),
// so icons stay crisp at any size with `image-rendering: pixelated`.
//
// Palette keys: k ink, c cream, w cream highlight, m muted, d dim,
// l lit wood, o wood, a accent, g dark accent, h red, H dark red,
// s light steel, S dark steel, b mana blue, B dark blue.

const PALETTE: Record<string, string> = {
  k: '#170f1c', c: '#eae0bb', w: '#fffde4', m: '#9a8b98', d: '#5f5361',
  l: '#bd8357', o: '#4e3335', a: '#a6c97a', g: '#7fa85a', h: '#e54f3b', H: '#a73632',
  s: '#cfd8dc', S: '#78909c', b: '#7ec8ff', B: '#3f86d0',
};

const BITMAPS = {
  heart: [
    '............',
    '.kkk....kkk.',
    'kHhhhkkhhhhk',
    'kwhhhhhhhhhk',
    'khhhhhhhhhhk',
    '.khhhhhhhhk.',
    '..khhhhhhk..',
    '...khhhhk...',
    '....khhk....',
    '.....kk.....',
    '............',
    '............',
  ],
  sun: [
    '.....cc.....',
    '.....cc.....',
    '.cc..cc..cc.',
    '..c.kkkk.c..',
    '...kwwwwk...',
    'ccckwwwwkccc',
    'ccckwwwwkccc',
    '...kwwwwk...',
    '..c.kkkk.c..',
    '.cc..cc..cc.',
    '.....cc.....',
    '.....cc.....',
  ],
  moon: [
    '....kkkk....',
    '..kkbbbbk...',
    '.kbbbbbbk...',
    '.kbbbbk.....',
    'kbbbbbk.....',
    'kbbbbk......',
    'kbbbbk......',
    'kbbbbbk.....',
    '.kbbbbk.....',
    '.kbbbbbbk...',
    '..kkbbbbk...',
    '....kkkk....',
  ],
  trophy: [
    '.kcccccccck.',
    'kckcccccckck',
    'kkkcccccckkk',
    '.kcccccccck.',
    '..kcccccck..',
    '...kcccck...',
    '....kcck....',
    '.....cc.....',
    '.....cc.....',
    '....kkkk....',
    '..kkllllkk..',
    '.kkkkkkkkkk.',
  ],
  scroll: [
    '.kkkkkkkkkk.',
    'kllllllllllk',
    'kcccccccccck',
    'kcmmmmmmmmck',
    'kcccccccccck',
    'kcmmmmmmmmck',
    'kcccccccccck',
    'kcmmmmmmmmck',
    'kcccccccccck',
    'kllllllllllk',
    '.kkkkkkkkkk.',
    '............',
  ],
  save: [
    '.kkkkkkkkkk.',
    'kmmmmmmmmmmk',
    'kmmkkkkkkkmk',
    'kmmkkkkkkkmk',
    'kmmkkkkkkkmk',
    'kmmmmmmmmmmk',
    'kmmccccccmmk',
    'kmmccccccmmk',
    'kmmccccccmmk',
    'kmmccccccmmk',
    '.kkkkkkkkkk.',
    '............',
  ],
  skull: [
    '...kkkkkk...',
    '..kcccccck..',
    '.kcccccccck.',
    '.kcccccccck.',
    'kcckkcckkcck',
    'kcckkcckkcck',
    'kccckckkccck',
    '.kcccccccck.',
    '..kckckckck.',
    '...kkkkkk...',
    '............',
    '............',
  ],
  boss: [
    'll......llll',
    'klk....klkll',
    '.klk..klklll',
    '.kkkkkkkkkl.',
    'khhhhhhhhhk.',
    'khkkhhkkhhk.',
    'khkkhhkkhhk.',
    'khhhkkkhhhk.',
    '.khhhhhhhhk.',
    '..kkhkkhkk..',
    '...kkkkkk...',
    '............',
  ],
  pick: [
    '....kkkkkk..',
    '..kksssssskk',
    '.kssskkssssk',
    'kssk.kllkksk',
    'ksk..klkk.sk',
    'kk..kllk...k',
    '....klkk....',
    '...kllk.....',
    '..klkk......',
    '.klkk.......',
    '.kkk........',
    '............',
  ],
  ore: [
    '............',
    '...kkkkkk...',
    '..kmmmmmmk..',
    '.kmmkkmmmmk.',
    'kmmkbbkmmmmk',
    'kmkbbbbkmmmk',
    'kmkbbbbkmmmk',
    'kmmmkkmmmmmk',
    'kmmmmmmkkmmk',
    '.kmmmmkbbkmk',
    '..kkkkkkkkk.',
    '............',
  ],
  sword: [
    '.........kk.',
    '........kswk',
    '.......kswsk',
    '......kswsk.',
    '.....kswsk..',
    '..k.kswsk...',
    '.klkkssk....',
    'klkkkkk.....',
    'klk..kk.....',
    'kk..........',
    '............',
    '............',
  ],
  shield: [
    '.kkkkkkkkkk.',
    'kswssllssssk',
    'kswssllssssk',
    'kssssllssssk',
    'kssssllssssk',
    'kssssllssssk',
    'kksssllssskk',
    '.kkssllsskk.',
    '..kksllskk..',
    '...kkllkk...',
    '....kllk....',
    '.....kk.....',
  ],
  boot: [
    '..kkkk......',
    '.kllllk.....',
    '.kllllk.....',
    '.kllllk.....',
    '.kllllk.....',
    '.kllllkkkkk.',
    '.klllllllllk',
    '.klllllllllk',
    '.kkkkkkkkkkk',
    '.kSSSSSSSSSk',
    '.kkkkkkkkkkk',
    '............',
  ],
} as const;

export type IconName = keyof typeof BITMAPS;

/** Exposed for tooling (preview sheets); the UI goes through installIcons(). */
export const ICON_BITMAPS = BITMAPS;
export const ICON_PALETTE = PALETTE;

/** Paints a bitmap into a canvas of `size` x `size` art pixels, scaled by `scale`. */
function paint(bitmap: readonly string[], scale: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 12 * scale;
  canvas.height = 12 * scale;
  const ctx = canvas.getContext('2d')!;
  bitmap.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const color = PALETTE[row[x]];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(x * scale, y * scale, scale, scale);
    }
  });
  return canvas;
}

/** Data URL of an icon; `scale` is an integer enlargement for larger uses. */
export function iconUrl(name: IconName, scale = 1): string {
  return paint(BITMAPS[name], scale).toDataURL();
}

/**
 * Publishes every icon as --icon-<name> on the document root (used by the
 * `.px-icon` classes) and the pickaxe as the UI mouse cursor --px-cursor.
 */
export function installIcons(): void {
  const root = document.documentElement;
  for (const name of Object.keys(BITMAPS) as IconName[]) {
    root.style.setProperty(`--icon-${name}`, `url(${iconUrl(name)})`);
  }
  // 24px cursor (12px art doubled): the pick tip at the top right is the hotspot
  root.style.setProperty('--px-cursor', `url(${iconUrl('pick', 2)}) 22 2, pointer`);
}
