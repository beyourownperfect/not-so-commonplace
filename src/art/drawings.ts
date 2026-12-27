/**
 * Cover drawings, as the inside of a 240 x 320 SVG. `ink` is the title color that reads on each one.
 */
export interface Art {
  ink: string;
  svg: string;
}

export const HERO_SCENE =
  '<circle cx="1000" cy="190" r="176" fill="#F9D77E"/><path d="M0 380V290C150 262 260 306 420 290S700 220 860 250S1130 170 1280 220V380z" fill="#DE7463"/><path d="M0 380V330C200 308 330 344 560 326S960 276 1280 306V380z" fill="#A9443F"/><path d="M-10 333l9 23h-18zM-10 347l13 23h-26zM-10 359l17 23h-34zM24 340l8 19h-16zM24 352l11 19h-23zM24 363l14 19h-29zM53 310l13 33h-27zM53 330l19 33h-39zM53 349l25 33h-49zM84 311l13 33h-27zM84 331l19 33h-38zM84 349l24 33h-49zM105 348l6 16h-13zM105 358l9 16h-18zM105 366l12 16h-23zM148 318l12 29h-24zM148 336l17 29h-34zM148 353l22 29h-44zM174 334l9 22h-18zM174 347l13 22h-26zM174 360l16 22h-33zM198 318l12 29h-24zM198 336l17 29h-34zM198 353l22 29h-44zM231 313l13 32h-26zM231 332l18 32h-37zM231 350l24 32h-47zM262 308l14 34h-28zM262 329l20 34h-40zM262 348l25 34h-51zM303 334l9 22h-18zM303 347l13 22h-26zM303 360l16 22h-33zM339 315l13 31h-25zM339 334l18 31h-36zM339 351l23 31h-46zM368 348l6 16h-13zM368 358l9 16h-18zM368 366l12 16h-23zM404 344l7 17h-14zM404 355l10 17h-20zM404 365l13 17h-26zM428 311l13 33h-27zM428 331l19 33h-38zM428 349l24 33h-49zM448 347l7 16h-13zM448 357l9 16h-19zM448 366l12 16h-24zM488 331l10 23h-19zM488 345l14 23h-27zM488 359l17 23h-35zM520 324l11 27h-22zM520 340l16 27h-31zM520 355l20 27h-40zM557 321l11 28h-23zM557 338l16 28h-33zM557 354l21 28h-42zM586 312l13 32h-26zM586 332l19 32h-38zM586 350l24 32h-48zM617 340l8 19h-16zM617 352l11 19h-23zM617 363l14 19h-29zM659 342l7 18h-15zM659 353l11 18h-21zM659 364l14 18h-27zM-10 372H660V383H-10z" fill="#1F5A55"/><path d="M985 283l19 46h-37zM985 311l27 46h-53zM985 336l34 46h-68zM1019 264l22 54h-44zM1019 297l32 54h-63zM1019 328l40 54h-81zM1046 307l14 34h-28zM1046 328l20 34h-40zM1046 348l26 34h-51zM1071 281l19 46h-38zM1071 309l27 46h-54zM1071 336l35 46h-69zM1119 248l25 62h-50zM1119 286l36 62h-72zM1119 320l46 62h-92zM1148 309l14 34h-27zM1148 329l20 34h-39zM1148 348l25 34h-50zM1184 254l24 59h-48zM1184 290l34 59h-69zM1184 323l44 59h-88zM1219 239l27 66h-53zM1219 279l38 66h-77zM1219 316l49 66h-98zM1248 261l23 56h-45zM1248 295l32 56h-65zM1248 326l42 56h-83zM1273 283l19 46h-37zM1273 311l27 46h-53zM1273 336l34 46h-68zM985 372H1300V383H985z" fill="#1F5A55"/><g transform="translate(780 381) scale(1.15)"><path d="M108 -118c-14 -22 16 -34 2 -60s18 -34 6 -66" fill="none" stroke="#FFF1E6" stroke-width="9" stroke-linecap="round"/><rect x="98" y="-112" width="20" height="50" fill="#12302F"/><path d="M-12 -52L70 -112L152 -52z" fill="#B5321A"/><rect x="4" y="-54" width="132" height="54" fill="#12302F"/><rect x="24" y="-40" width="32" height="26" fill="#F9D77E"/><path d="M40 -40v26M24 -27h32" stroke="#12302F" stroke-width="3"/><rect x="86" y="-42" width="26" height="42" fill="#F4A79A"/></g>';

export const DRAWN = {
  cabin: {
    ink: '#12302F',
    svg: '<rect width="240" height="320" fill="#F4A79A"/><circle cx="160" cy="165" r="62" fill="#F9D77E"/><path d="M0 230c60 -30 120 10 240 -20v60H0z" fill="#A9443F"/><path d="M-5 209l8 20h-16zM-5 221l12 20h-23zM-5 232l15 20h-30zM8 189l12 29h-24zM8 207l17 29h-34zM8 223l22 29h-43zM34 193l11 27h-22zM34 210l16 27h-32zM34 225l20 27h-40zM50 199l10 24h-20zM50 214l14 24h-28zM50 228l18 24h-36zM72 202l9 23h-19zM72 216l13 23h-27zM72 229l17 23h-34zM-5 242H80V253H-5z" fill="#1F5A55"/><path d="M190 163l17 41h-33zM190 188l24 41h-48zM190 211l31 41h-61zM206 180l13 33h-27zM206 200l19 33h-39zM206 219l25 33h-49zM231 169l16 38h-31zM231 192l22 38h-44zM231 214l28 38h-57zM243 173l15 36h-30zM243 195l21 36h-42zM243 216l27 36h-54zM190 242H250V253H190z" fill="#1F5A55"/><rect y="250" width="240" height="70" fill="#2F7F7B"/><rect x="114" y="258" width="110" height="9" rx="4.5" fill="#F9D77E"/><rect x="107" y="270" width="88" height="9" rx="4.5" fill="#F9D77E"/><rect x="136" y="282" width="66" height="9" rx="4.5" fill="#F9D77E"/><rect x="129" y="294" width="44" height="9" rx="4.5" fill="#F9D77E"/><rect x="158" y="306" width="22" height="9" rx="4.5" fill="#F9D77E"/><g transform="translate(90 252) scale(0.6)"><path d="M108 -118c-14 -22 16 -34 2 -60s18 -34 6 -66" fill="none" stroke="#FFF1E6" stroke-width="9" stroke-linecap="round"/><rect x="98" y="-112" width="20" height="50" fill="#12302F"/><path d="M-12 -52L70 -112L152 -52z" fill="#B5321A"/><rect x="4" y="-54" width="132" height="54" fill="#12302F"/><rect x="24" y="-40" width="32" height="26" fill="#F9D77E"/><path d="M40 -40v26M24 -27h32" stroke="#12302F" stroke-width="3"/><rect x="86" y="-42" width="26" height="42" fill="#F4A79A"/></g>',
  },
  chairs: {
    ink: '#12302F',
    svg: '<rect width="240" height="320" fill="#F9D77E"/><rect y="262" width="240" height="58" fill="#DE7463"/><g transform="translate(14 290) scale(0.95 0.95)" fill="#B5321A"><rect x="0" y="-96" width="9" height="96"/><rect x="0" y="-92" width="44" height="9"/><rect x="0" y="-74" width="44" height="9"/><rect x="35" y="-96" width="9" height="50"/><path d="M0 -50h50l14 12H0z"/><rect x="52" y="-40" width="9" height="40"/></g><g transform="translate(226 290) scale(-0.95 0.95)" fill="#1F5A55"><rect x="0" y="-96" width="9" height="96"/><rect x="0" y="-92" width="44" height="9"/><rect x="0" y="-74" width="44" height="9"/><rect x="35" y="-96" width="9" height="50"/><path d="M0 -50h50l14 12H0z"/><rect x="52" y="-40" width="9" height="40"/></g><g transform="translate(98 268) scale(0.8 0.8)" fill="#12302F"><rect x="0" y="-96" width="9" height="96"/><rect x="0" y="-92" width="44" height="9"/><rect x="0" y="-74" width="44" height="9"/><rect x="35" y="-96" width="9" height="50"/><path d="M0 -50h50l14 12H0z"/><rect x="52" y="-40" width="9" height="40"/></g>',
  },
  tree: {
    ink: '#12302F',
    svg: '<rect width="240" height="320" fill="#CBE3D8"/><circle cx="42" cy="196" r="24" fill="#F4A79A"/><path d="M0 210h240v110H0z" fill="#5FA58D"/><path d="M84 220L240 292V320H206z" fill="#1F5A55"/><path d="M150 236c50 -6 90 20 110 50v40h-60c-50 -20 -80 -60 -50 -90z" fill="#1F5A55"/><rect x="78" y="150" width="11" height="74" fill="#12302F"/><circle cx="83" cy="138" r="36" fill="#B5321A"/>',
  },
  painting: {
    ink: '#12302F',
    svg: '<rect width="240" height="320" fill="#CBE3D8"/><rect y="276" width="240" height="44" fill="#B5321A"/><rect x="30" y="92" width="180" height="128" fill="#12302F"/><rect x="40" y="102" width="160" height="108" fill="#F4A79A"/><circle cx="158" cy="142" r="19" fill="#F9D77E"/><rect x="40" y="160" width="160" height="50" fill="#2F7F7B"/><path d="M40 176h78v7H40zM60 183h5v22h-5zM98 183h5v22h-5z" fill="#12302F"/><g transform="translate(66 177) scale(0.42)" fill="#FFFFFF"><circle cx="0" cy="-40" r="10"/><path d="M-13 0c0 -34 26 -34 26 0z"/></g><g transform="translate(84 177) scale(0.42)" fill="#F9D77E"><circle cx="0" cy="-40" r="10"/><path d="M-13 0c0 -34 26 -34 26 0z"/></g><g transform="translate(102 177) scale(0.42)" fill="#B5321A"><circle cx="0" cy="-40" r="10"/><path d="M-13 0c0 -34 26 -34 26 0z"/></g><g transform="translate(150 306) scale(1.5)" fill="#12302F"><circle cx="0" cy="-40" r="10"/><path d="M-13 0c0 -34 26 -34 26 0z"/></g>',
  },
  balloon: {
    ink: '#12302F',
    svg: '<rect width="240" height="320" fill="#8CCBBE"/><path d="M0 290c70 -40 150 -30 240 -4v34H0z" fill="#F9D77E"/><circle cx="124" cy="152" r="60" fill="#B5321A"/><path d="M124 92c-34 20 -34 100 0 120c34 -20 34 -100 0 -120z" fill="#F9D77E"/><path d="M84 197L112 240M164 197L136 240" stroke="#12302F" stroke-width="3"/><path d="M106 238h36l-5 24h-26z" fill="#12302F"/>',
  },
  mirror: {
    ink: '#12302F',
    svg: '<rect width="240" height="320" fill="#F7D9CF"/><ellipse cx="120" cy="178" rx="66" ry="92" fill="#B5321A"/><ellipse cx="120" cy="178" rx="55" ry="80" fill="#CBE3D8"/><circle cx="120" cy="164" r="24" fill="#F9D77E"/><path d="M78 230c4 -46 80 -46 84 0c-20 36 -64 36 -84 0z" fill="#5FA58D"/><circle cx="150" cy="238" r="29" fill="#12302F"/><path d="M96 320c4 -64 104 -64 108 0z" fill="#12302F"/>',
  },
  wave: {
    ink: '#12302F',
    svg: '<rect width="240" height="320" fill="#F7D9CF"/><path d="M0 320V250C40 236 70 210 96 168C120 128 170 104 206 122C232 136 226 168 204 166C212 146 184 142 170 166C146 208 180 250 240 246V320z" fill="#2F7F7B"/><path d="M0 320V282C50 270 92 238 122 190C126 246 178 282 240 276V320z" fill="#12302F"/><g transform="translate(186 262) rotate(-8)"><path d="M-22 0h44l-9 13h-26z" fill="#B5321A"/><path d="M-1 -4V-40L20 -6z" fill="#FFFFFF"/></g>',
  },
  lamp: {
    ink: '#FFFFFF',
    svg: '<rect width="240" height="320" fill="#256C68"/><g transform="translate(46 0)"><path d="M120 128L30 276H210z" fill="#F9D77E"/><path d="M120 0v104" stroke="#F4A79A" stroke-width="4"/><path d="M92 130c0 -34 56 -34 56 0z" fill="#B5321A"/><rect y="274" width="240" height="46" fill="#12302F"/><path d="M120 266c-18 -12 -40 -10 -52 -4v14h104v-14c-12 -6 -34 -8 -52 4z" fill="#FFFFFF"/><path d="M120 266v12" stroke="#12302F" stroke-width="2"/></g>',
  },
  candle: {
    ink: '#FFFFFF',
    svg: '<rect width="240" height="320" fill="#7A1F14"/><rect y="276" width="240" height="44" fill="#12302F"/><rect x="102" y="196" width="36" height="84" fill="#FFF1E6"/><path d="M102 196h36v20c-8 16 -12 -6 -18 6s-10 -4 -18 4z" fill="#F4A79A"/><path d="M120 196v-14" stroke="#12302F" stroke-width="5"/><path d="M120 174c-20 -18 20 -26 4 -48s14 -26 4 -42" fill="none" stroke="#FFF1E6" stroke-width="6" stroke-linecap="round"/><rect x="78" y="274" width="84" height="10" rx="5" fill="#F9D77E"/>',
  },
  fish: {
    ink: '#12302F',
    svg: '<rect width="240" height="320" fill="#F9D77E"/><path d="M0 292h240v28H0z" fill="#2F7F7B"/><circle cx="116" cy="256" r="32" fill="none" stroke="#12302F" stroke-width="9"/><path d="M116 256V196M98 246h36" stroke="#12302F" stroke-width="7"/><ellipse cx="116" cy="160" rx="62" ry="38" fill="#B5321A"/><path d="M168 160l44 -32v64z" fill="#B5321A"/><path d="M100 124l24 -26l20 30z" fill="#7A1F14"/><circle cx="82" cy="152" r="9" fill="#FFFFFF"/><circle cx="80" cy="152" r="4" fill="#12302F"/><path d="M118 146c14 8 14 22 0 30" fill="none" stroke="#F4A79A" stroke-width="5"/>',
  },
  boats: {
    ink: '#12302F',
    svg: '<rect width="240" height="320" fill="#F4A79A"/><rect y="252" width="240" height="68" fill="#2F7F7B"/><path d="M88 254h118l-20 34h-80z" fill="#12302F"/><path d="M146 246V112L206 236z" fill="#FFF1E6"/><path d="M138 246V136L98 236z" fill="#F9D77E"/><path d="M92 262c-14 14 -24 12 -34 4" fill="none" stroke="#FFF1E6" stroke-width="3"/><path d="M18 262h42l-8 14h-26z" fill="#B5321A"/><path d="M40 258v-34l-20 32z" fill="#FFF1E6"/>',
  },
  pier: {
    ink: '#12302F',
    svg: '<rect width="240" height="320" fill="#8CCBBE"/><circle cx="176" cy="150" r="34" fill="#F9D77E"/><rect y="212" width="240" height="108" fill="#256C68"/><path d="M0 214h128v9H0zM40 222h6v42h-6zM96 222h6v42h-6z" fill="#12302F"/><g transform="translate(42 215) scale(0.62)" fill="#B5321A"><circle cx="0" cy="-40" r="10"/><path d="M-13 0c0 -34 26 -34 26 0z"/></g><g transform="translate(68 215) scale(0.62)" fill="#F9D77E"><circle cx="0" cy="-40" r="10"/><path d="M-13 0c0 -34 26 -34 26 0z"/></g><g transform="translate(94 215) scale(0.62)" fill="#FFFFFF"><circle cx="0" cy="-40" r="10"/><path d="M-13 0c0 -34 26 -34 26 0z"/></g><rect x="145" y="226" width="80" height="9" rx="4.5" fill="#F9D77E"/><rect x="137" y="242" width="60" height="9" rx="4.5" fill="#F9D77E"/><rect x="165" y="258" width="40" height="9" rx="4.5" fill="#F9D77E"/><rect x="157" y="274" width="20" height="9" rx="4.5" fill="#F9D77E"/>',
  },
  envelope: {
    ink: '#12302F',
    svg: '<rect width="240" height="320" fill="#F9D77E"/><path d="M40 150h160v120H40z" fill="#FFFFFF"/><path d="M40 150l80 66l80 -66z" fill="#F4A79A"/><circle cx="120" cy="212" r="17" fill="#B5321A"/>',
  },
  column: {
    ink: '#FFFFFF',
    svg: '<rect width="240" height="320" fill="#B5321A"/><path d="M58 130h124v16H58zM52 278h136v18H52z" fill="#FFF1E6"/><path d="M72 146h18v132H72zM102 146h14v132h-14zM128 146h14v132h-14zM154 146h16v132h-16z" fill="#FFF1E6"/>',
  },
} satisfies Record<string, Art>;
