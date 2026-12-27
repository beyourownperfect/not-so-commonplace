import { DRAWN, type Art } from './drawings';

const DARK = '#12302F';
const LIGHT = '#FFFFFF';

/** Drawings for themes and books that nobody has drawn a cover for yet. */
const GENERAL: Record<string, Art> = {
  mountain: {
    ink: DARK,
    svg: '<rect width="240" height="320" fill="#A9CDE6"/><circle cx="178" cy="132" r="26" fill="#F9D77E"/><path d="M-10 290L84 142L172 290z" fill="#256C68"/><path d="M84 142L110 184L92 178L80 192L66 170z" fill="#FFF1E6"/><path d="M92 300L176 188L262 300z" fill="#1F5A55"/><path d="M0 276c70 -18 150 12 240 -8v52H0z" fill="#DE7463"/>',
  },
  moon: {
    ink: LIGHT,
    svg: '<rect width="240" height="320" fill="#12302F"/><circle cx="150" cy="150" r="46" fill="#F9D77E"/><circle cx="170" cy="138" r="40" fill="#12302F"/><path d="M0 236h240v84H0z" fill="#256C68"/><rect x="92" y="248" width="86" height="8" rx="4" fill="#F9D77E"/><rect x="106" y="264" width="60" height="8" rx="4" fill="#F9D77E"/><rect x="118" y="280" width="36" height="8" rx="4" fill="#F9D77E"/><circle cx="44" cy="128" r="4" fill="#F4A79A"/><circle cx="72" cy="186" r="4" fill="#F4A79A"/><circle cx="212" cy="204" r="4" fill="#F4A79A"/>',
  },
  key: {
    ink: DARK,
    svg: '<rect width="240" height="320" fill="#F7D9CF"/><circle cx="120" cy="148" r="42" fill="#B5321A"/><circle cx="120" cy="148" r="20" fill="#F7D9CF"/><path d="M111 186h18v104h-18zM129 250h28v16h-28zM129 276h20v14h-20z" fill="#B5321A"/>',
  },
  bridge: {
    ink: DARK,
    svg: '<rect width="240" height="320" fill="#F9D77E"/><circle cx="62" cy="158" r="30" fill="#B5321A"/><path d="M0 262h240v58H0z" fill="#2F7F7B"/><path d="M0 206c60 -34 180 -34 240 0v24H0z" fill="#12302F"/><path d="M30 230h16v52H30zM112 230h16v52h-16zM194 230h16v52h-16z" fill="#12302F"/><path d="M46 230c10 -20 56 -20 66 0zM128 230c10 -20 56 -20 66 0z" fill="#F9D77E"/><rect x="62" y="294" width="60" height="7" rx="3.5" fill="#CBE3D8"/><rect x="142" y="304" width="44" height="7" rx="3.5" fill="#CBE3D8"/>',
  },
  kite: {
    ink: DARK,
    svg: '<rect width="240" height="320" fill="#D5C6EC"/><path d="M0 276c80 -30 160 -10 240 -26v70H0z" fill="#256C68"/><path d="M152 96L200 148L146 204L112 142z" fill="#B5321A"/><path d="M152 96L146 204L112 142z" fill="#F9D77E"/><path d="M146 204c-34 18 6 40 -34 52s-22 26 -40 26" fill="none" stroke="#12302F" stroke-width="4" stroke-linecap="round"/>',
  },
  garden: {
    ink: DARK,
    svg: '<rect width="240" height="320" fill="#CBE3D8"/><path d="M0 268h240v52H0z" fill="#A9443F"/><path d="M57 268v-84h7v84zM117 268V150h7v118zM177 268v-70h7v70z" fill="#1F5A55"/><circle cx="60" cy="174" r="24" fill="#F9D77E"/><circle cx="60" cy="174" r="9" fill="#B5321A"/><circle cx="120" cy="138" r="28" fill="#B5321A"/><circle cx="120" cy="138" r="10" fill="#F9D77E"/><circle cx="180" cy="190" r="20" fill="#F4A79A"/><circle cx="180" cy="190" r="8" fill="#12302F"/><path d="M64 236c18 0 24 -10 24 -20c-16 0 -24 8 -24 20zM117 220c-18 0 -24 -10 -24 -20c16 0 24 8 24 20zM184 246c16 0 20 -8 20 -18c-14 0 -20 8 -20 18z" fill="#1F5A55"/>',
  },
};

const THEME_RULES: [RegExp, Art][] = [
  [/lonel|solitude|\balone\b/i, DRAWN.cabin],
  [/friend|communit|belong/i, DRAWN.chairs],
  [/creativ|\barts?\b|beaut|craft|writing/i, DRAWN.painting],
  [/happi|joy|hope|freedom/i, DRAWN.balloon],
  [/courage|fear|strength|resilien|adversity/i, DRAWN.wave],
  [/wisdom|knowledge|learn|philosoph/i, DRAWN.lamp],
  [/death|dying|grief|loss|mortal/i, DRAWN.candle],
  [/funny|humou?r|quirk|laugh/i, DRAWN.fish],
  [/parent|family|child|mother|father/i, DRAWN.boats],
  [/\bself\b|identity|\bego\b/i, DRAWN.mirror],
  [/\blife\b|living|nature|growth/i, DRAWN.tree],
];

const BOOK_RULES: [RegExp, Art][] = [
  [/letter/i, DRAWN.envelope],
  [/meditation|stoic|rome|greek|republic/i, DRAWN.column],
  [/walden|woods|cabin|forest/i, DRAWN.cabin],
];

const THEME_POOL: Art[] = [
  GENERAL.mountain,
  GENERAL.moon,
  GENERAL.key,
  GENERAL.bridge,
  GENERAL.kite,
  GENERAL.garden,
];
const BOOK_POOL: Art[] = [DRAWN.pier, ...THEME_POOL];

function pick(pool: Art[], seed: string): Art {
  let h = 0;
  for (const ch of seed.trim().toLowerCase()) h = (h * 33 + ch.charCodeAt(0)) >>> 0;
  return pool[h % pool.length];
}

/** The same name always gets the same cover, on every device. */
export function themeArt(name: string): Art {
  return THEME_RULES.find(([re]) => re.test(name))?.[1] ?? pick(THEME_POOL, name);
}

export function bookArt(title: string): Art {
  return BOOK_RULES.find(([re]) => re.test(title))?.[1] ?? pick(BOOK_POOL, title);
}
