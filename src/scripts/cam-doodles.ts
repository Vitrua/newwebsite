// Doodles for the live cam: small SVG drawings (viewBox 0 0 100 100, standing on the ground at the bottom),
// turned into hand-drawn looking pictures by the `wax` filter (wobbly lines + paper grain).

const S = 'stroke="#6b3d1c" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"';
const T = 'stroke="#6b3d1c" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"';

/** Wobbly lines and waxy grain. `seed` varies the wobble so repeated things don't look identical. */
export const waxFilter = (seed = 3, wobble = 1.8) => `<filter id="wax" x="-10%" y="-10%" width="120%" height="120%">
  <feTurbulence type="fractalNoise" baseFrequency=".08" numOctaves="2" seed="${seed}" result="w"/>
  <feDisplacementMap in="SourceGraphic" in2="w" scale="${wobble}" xChannelSelector="R" yChannelSelector="G" result="d"/>
  <feTurbulence type="fractalNoise" baseFrequency="1.6" numOctaves="1" seed="${seed + 7}" result="g"/>
  <feColorMatrix in="g" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 -0.85 1.12" result="gm"/>
  <feComposite in="d" in2="gm" operator="in"/>
</filter>`;

export const DOODLES: Record<string, string> = {
  // ───── nature & roadside ─────
  tree: `<rect x="45" y="60" width="10" height="38" fill="#b5824f" ${S}/><circle cx="34" cy="52" r="17" fill="#8cc25a" ${S}/><circle cx="66" cy="52" r="17" fill="#8cc25a" ${S}/><circle cx="50" cy="36" r="24" fill="#9fd06a" ${S}/><path d="M40 34q4-6 10-4M58 46q4-3 7 1" fill="none" ${T}/>`,
  pine: `<rect x="46" y="80" width="8" height="18" fill="#b5824f" ${S}/><path d="M50 8 74 44H26Z" fill="#6aa85e" ${S}/><path d="M50 26 80 66H20Z" fill="#5f9e57" ${S}/><path d="M50 46 86 86H14Z" fill="#579650" ${S}/>`,
  snowpine: `<rect x="46" y="80" width="8" height="18" fill="#b5824f" ${S}/><path d="M50 8 74 44H26Z" fill="#6aa85e" ${S}/><path d="M50 26 80 66H20Z" fill="#5f9e57" ${S}/><path d="M50 46 86 86H14Z" fill="#579650" ${S}/><path d="M50 8 62 26 54 24 48 28 40 26Z M36 50q8 6 14 0q8 6 18 0l-6-10H40Z M24 72q10 6 26 0q14 6 28 0l-8-10H30Z" fill="#fff" ${T}/>`,
  palm: `<path d="M48 98C50 74 44 54 54 32" fill="none" stroke="#6b3d1c" stroke-width="10" stroke-linecap="round"/><path d="M48 98C50 74 44 54 54 32" fill="none" stroke="#c98d55" stroke-width="5" stroke-linecap="round"/><path d="M54 32Q30 18 10 36Q32 30 54 34ZM54 32Q76 14 94 32Q72 28 54 34ZM54 32Q46 8 24 10Q44 18 54 32ZM54 32Q66 6 86 12Q64 16 54 32ZM54 32Q60 52 72 62Q56 50 54 34Z" fill="#7cbf5a" ${S}/><circle cx="50" cy="38" r="4" fill="#8a5a30" ${T}/><circle cx="58" cy="38" r="4" fill="#8a5a30" ${T}/>`,
  cactus: `<path d="M42 98V30q0-10 8-10t8 10v68Z" fill="#7cb35a" ${S}/><path d="M42 60H30q-6 0-6-6V40q0-5 4-5t4 5v12h10M58 52h10V34q0-5 4-5t4 5v18q0 8-8 8H58" fill="#7cb35a" ${S}/><path d="M50 30v60M46 40l-3-2M54 48l3-2M46 70l-3-2" fill="none" ${T}/>`,
  house: `<rect x="22" y="50" width="56" height="48" fill="#f3d9b1" ${S}/><path d="M14 54 50 20 86 54Z" fill="#e0765c" ${S}/><rect x="44" y="72" width="13" height="26" fill="#9a6a44" ${S}/><rect x="28" y="60" width="11" height="11" fill="#bfe3f0" ${S}/><rect x="62" y="60" width="11" height="11" fill="#bfe3f0" ${S}/><rect x="64" y="26" width="8" height="16" fill="#c9876a" ${S}/>`,
  tower: `<rect x="26" y="12" width="48" height="86" fill="#c9d3dc" ${S}/>${[20, 34, 48, 62, 76].map((y) => `<rect x="33" y="${y}" width="9" height="8" fill="#fff3b0" ${T}/><rect x="58" y="${y}" width="9" height="8" fill="#fff3b0" ${T}/>`).join('')}<rect x="44" y="84" width="12" height="14" fill="#8c98a3" ${T}/>`,
  shop: `<rect x="16" y="40" width="68" height="58" fill="#f6e3c4" ${S}/><path d="M12 40h76l-6 14H18Z" fill="#e85d75" ${S}/><path d="M24 40v14M36 40v14M48 40v14M60 40v14M72 40v14" ${T}/><rect x="22" y="62" width="24" height="20" fill="#bfe3f0" ${S}/><rect x="56" y="62" width="16" height="36" fill="#9a6a44" ${S}/>`,
  bush: `<path d="M16 98Q12 76 30 74Q34 58 50 64Q66 54 72 70Q90 72 86 98Z" fill="#79b556" ${S}/><circle cx="38" cy="82" r="3" fill="#e85d75"/><circle cx="62" cy="78" r="3" fill="#e85d75"/>`,
  rock: `<path d="M14 98Q18 74 40 72Q56 60 72 74Q90 80 86 98Z" fill="#c9c2b5" ${S}/><path d="M40 80q8-4 14 2" fill="none" ${T}/>`,
  flower: `<path d="M50 98V56" ${S}/><path d="M50 82q-14-2-16-12q12 0 16 12Z" fill="#7cbf5a" ${S}/>${[0, 72, 144, 216, 288].map((a) => `<circle cx="${50 + 11 * Math.cos((a * Math.PI) / 180)}" cy="${46 + 11 * Math.sin((a * Math.PI) / 180)}" r="8" fill="#f7a6c1" ${T}/>`).join('')}<circle cx="50" cy="46" r="7" fill="#f6c33b" ${T}/>`,
  lamp: `<path d="M50 98V24q0-8 10-8h12" fill="none" stroke="#6b3d1c" stroke-width="5" stroke-linecap="round"/><path d="M64 16h18l-4 10H68Z" fill="#f6e29b" ${S}/><path d="M42 98h16" ${S}/>`,
  snowman: `<circle cx="50" cy="74" r="22" fill="#fff" ${S}/><circle cx="50" cy="38" r="15" fill="#fff" ${S}/><circle cx="45" cy="35" r="2" fill="#3a2a1e"/><circle cx="55" cy="35" r="2" fill="#3a2a1e"/><path d="M50 40l12 3-12 2Z" fill="#f29a2e" ${T}/><path d="M36 52q14 6 28 0l2 6q-16 6-32 0Z" fill="#e0453a" ${T}/><path d="M36 22h28M40 22V8h20v14" fill="#3a2a1e" ${S}/>`,
  sign: `<rect x="46" y="40" width="8" height="58" fill="#b5824f" ${S}/><path d="M8 14h76l10 15-10 15H8Z" fill="#f3d9b1" ${S}/>`,
  boat: `<path d="M50 18V70" ${S}/><path d="M52 20 82 64H52Z" fill="#fff" ${S}/><path d="M48 28 24 64h24Z" fill="#f6e29b" ${S}/><path d="M12 72h76l-12 18H24Z" fill="#e0765c" ${S}/><path d="M6 96q8-5 16 0t16 0 16 0 16 0 16 0" fill="none" stroke="#4f8fbf" stroke-width="3" stroke-linecap="round"/>`,
  buoy: `<path d="M38 88 44 50h12l6 38Z" fill="#e0453a" ${S}/><path d="M41 70h18" stroke="#fff" stroke-width="6"/><path d="M50 50V36" ${S}/><circle cx="50" cy="32" r="5" fill="#f6e29b" ${S}/><path d="M24 92q8-5 16 0t16 0 16 0" fill="none" stroke="#4f8fbf" stroke-width="3" stroke-linecap="round"/>`,
  fish: `<path d="M20 60q24-26 48 0q-24 26-48 0Z" fill="#f6a13b" ${S}/><path d="M68 60l16-12v24Z" fill="#f6a13b" ${S}/><circle cx="32" cy="56" r="2.5" fill="#3a2a1e"/><path d="M14 96q10-8 20 0M66 96q10-8 20 0" fill="none" stroke="#4f8fbf" stroke-width="3" stroke-linecap="round"/>`,
  cloud: `<path d="M14 70Q6 70 8 60Q10 50 22 52Q24 36 40 38Q50 24 64 34Q80 30 82 46Q96 48 92 62Q92 72 80 72Z" fill="#fff" stroke="#9fb5c8" stroke-width="2.6" stroke-linejoin="round"/>`,
  raincloud: `<path d="M14 70Q6 70 8 60Q10 50 22 52Q24 36 40 38Q50 24 64 34Q80 30 82 46Q96 48 92 62Q92 72 80 72Z" fill="#c9d0d8" stroke="#7d8a96" stroke-width="2.6" stroke-linejoin="round"/>`,
  bird: `<path d="M20 52Q34 36 50 52Q66 36 80 52" fill="none" ${S}/>`,
  umbrella: `<path d="M10 52Q12 14 50 12Q88 14 90 52Q82 44 70 52Q60 42 50 52Q40 42 30 52Q18 44 10 52Z" fill="#e85d75" ${S}/><path d="M30 52Q34 26 50 12M70 52Q66 26 50 12" fill="none" ${T}/><path d="M50 52V88q0 8-8 8t-8-8" fill="none" stroke="#6b3d1c" stroke-width="4" stroke-linecap="round"/>`,
  // ───── things typical of a country ─────
  pizza: `<path d="M14 24Q50 4 86 24L50 96Z" fill="#f6c33b" ${S}/><path d="M14 24Q50 4 86 24" fill="none" stroke="#d58a3a" stroke-width="9" stroke-linecap="round"/><path d="M14 24Q50 4 86 24" fill="none" ${S}/><circle cx="44" cy="38" r="7" fill="#e0563c" ${T}/><circle cx="60" cy="50" r="6" fill="#e0563c" ${T}/><circle cx="48" cy="66" r="5" fill="#e0563c" ${T}/><path d="M60 30l4 4M38 54l4-2" ${T}/>`,
  baguette: `<path d="M10 80Q6 70 18 64L80 26Q92 20 94 30Q96 38 86 44L24 88Q12 92 10 80Z" fill="#e3a35b" ${S}/><path d="M30 68l10-12M46 58l10-12M62 48l10-12" fill="none" ${T}/>`,
  croissant: `<path d="M8 70Q12 30 50 26Q88 30 92 70Q80 58 70 62Q62 46 50 46Q38 46 30 62Q20 58 8 70Z" fill="#e8a95c" ${S}/><path d="M30 62q4-12 8-14M50 46v-12M70 62q-4-12-8-14" fill="none" ${T}/>`,
  pretzel: `<path d="M50 70Q20 96 14 62Q10 30 40 36Q56 40 50 70Q44 40 60 36Q90 30 86 62Q80 96 50 70Z" fill="none" stroke="#6b3d1c" stroke-width="15" stroke-linecap="round"/><path d="M50 70Q20 96 14 62Q10 30 40 36Q56 40 50 70Q44 40 60 36Q90 30 86 62Q80 96 50 70Z" fill="none" stroke="#b8743a" stroke-width="10" stroke-linecap="round"/><circle cx="24" cy="50" r="1.8" fill="#fff"/><circle cx="74" cy="48" r="1.8" fill="#fff"/><circle cx="60" cy="78" r="1.8" fill="#fff"/>`,
  cheese: `<path d="M10 74 80 34 92 54V82H10Z" fill="#f6d35b" ${S}/><path d="M10 74 80 34 92 54Z" fill="#fbe28a" ${S}/><circle cx="34" cy="80" r="5" fill="#e8b93b" ${T}/><circle cx="62" cy="72" r="7" fill="#e8b93b" ${T}/><circle cx="80" cy="64" r="3.5" fill="#e8b93b" ${T}/>`,
  tulip: `<path d="M50 98V50" ${S}/><path d="M50 84Q30 80 28 60Q46 66 50 84ZM50 90Q70 84 72 66Q54 70 50 90Z" fill="#7cbf5a" ${S}/><path d="M34 22Q34 52 50 54Q66 52 66 22L58 32 50 18 42 32Z" fill="#e85d75" ${S}/>`,
  waffle: `<rect x="16" y="20" width="68" height="68" rx="12" fill="#e6b067" ${S}/><path d="M33 22v64M50 22v64M67 22v64M18 37h64M18 54h64M18 71h64" ${T}/>`,
  orange: `<circle cx="50" cy="60" r="32" fill="#f6a13b" ${S}/><path d="M50 28q4-10 14-12q-2 12-14 12Z" fill="#7cbf5a" ${T}/><path d="M40 50l2 2M58 66l2 2M60 48l2 2" ${T}/>`,
  teapot: `<path d="M24 50Q22 92 50 92Q78 92 76 50Z" fill="#a8d1e7" ${S}/><path d="M76 58Q94 54 92 38" fill="none" ${S}/><path d="M24 58Q8 56 10 70Q12 80 26 80" fill="none" ${S}/><path d="M30 50Q50 34 70 50" fill="#c6e3f2" ${S}/><circle cx="50" cy="36" r="5" fill="#f6c33b" ${T}/><circle cx="44" cy="70" r="4" fill="#fff" ${T}/><circle cx="58" cy="66" r="4" fill="#fff" ${T}/>`,
  shamrock: `<path d="M50 60Q56 80 66 96" fill="none" ${S}/>${[[50, 36], [34, 56], [66, 56]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="15" fill="#6dbb5a" ${S}/>`).join('')}`,
  hotdog: `<path d="M8 60Q8 84 50 84Q92 84 92 60Z" fill="#e8b067" ${S}/><path d="M6 56Q6 44 18 46H82Q94 44 94 56Q94 64 82 64H18Q6 64 6 56Z" fill="#d0603a" ${S}/><path d="M16 54l8-6 8 6 8-6 8 6 8-6 8 6 8-6 8 6" fill="none" stroke="#f6c33b" stroke-width="3.5" stroke-linecap="round"/>`,
  maple: `<path d="M50 96V74M50 74 40 80 42 70 22 72 30 62 16 54 26 50 20 36 34 40 36 28 46 38 50 12 54 38 64 28 66 40 80 36 74 50 84 54 70 62 78 72 58 70 60 80Z" fill="#e0453a" ${S}/>`,
  taco: `<path d="M10 80Q10 30 50 30Q90 30 90 80Z" fill="#f6c95b" ${S}/><path d="M18 76Q20 54 32 50Q40 40 50 46Q60 40 68 50Q80 54 82 76" fill="#7cbf5a" ${T}/><circle cx="38" cy="58" r="5" fill="#e0453a" ${T}/><circle cx="60" cy="56" r="5" fill="#e0453a" ${T}/>`,
  ball: `<circle cx="50" cy="60" r="34" fill="#fff" ${S}/><path d="M50 46 62 55 58 69H42L38 55Z" fill="#3a2a1e" ${T}/><path d="M50 46V28M62 55l16-6M58 69l10 14M42 69 32 83M38 55l-16-6" fill="none" ${T}/>`,
  sushi: `<rect x="14" y="54" width="72" height="34" rx="14" fill="#fff" ${S}/><path d="M12 56Q14 34 50 36Q86 34 88 56Q70 52 50 54Q30 52 12 56Z" fill="#f39a7a" ${S}/><path d="M24 44q8 4 14 0M48 42q8 4 14 0M70 44q4 2 8 0" fill="none" stroke="#fff" stroke-width="3"/><rect x="44" y="34" width="12" height="54" fill="#3c4a3a" ${T}/>`,
  lantern: `<path d="M50 4V16" ${S}/><rect x="36" y="14" width="28" height="8" fill="#f6c33b" ${S}/><ellipse cx="50" cy="50" rx="30" ry="30" fill="#e0453a" ${S}/><path d="M50 20Q34 50 50 80M50 20Q66 50 50 80M50 20Q22 50 50 80M50 20Q78 50 50 80" fill="none" ${T}/><rect x="36" y="78" width="28" height="8" fill="#f6c33b" ${S}/><path d="M50 86V98M46 98h8" ${S}/>`,
  teacup: `<path d="M22 50H74Q74 84 48 84Q22 84 22 50Z" fill="#fff" ${S}/><path d="M74 56Q90 56 86 68Q82 76 70 74" fill="none" ${S}/><path d="M12 88h76" ${S}/><path d="M38 40q-6-8 0-14t0-14M52 40q-6-8 0-14t0-14" fill="none" stroke="#9fb5c8" stroke-width="2.6" stroke-linecap="round"/><path d="M30 62h36" stroke="#c96a3a" stroke-width="4"/>`,
  olive: `<path d="M10 90Q50 70 92 20" fill="none" ${S}/>${[[30, 72, -30], [52, 54, -40], [70, 36, -50]].map(([x, y, r]) => `<ellipse cx="${x}" cy="${y - 10}" rx="12" ry="5" transform="rotate(${r} ${x} ${y - 10})" fill="#8fb35a" ${T}/><ellipse cx="${x + 6}" cy="${y + 6}" rx="6" ry="8" fill="#5d6b2f" ${T}/>`).join('')}`,
  kangaroo: `<path d="M50 8 90 48 50 88 10 48Z" fill="#f6c33b" ${S}/><path d="M34 66Q30 52 42 44Q48 30 56 30L60 24 62 32Q66 36 60 40Q54 44 56 52Q62 60 70 66Q58 64 52 60L46 66Z" fill="#3a2a1e"/><path d="M48 88V98" ${S}/>`,
  // ───── landmarks on the horizon ─────
  eiffel: `<path d="M50 4 56 38 64 70 80 98H64Q50 76 36 98H20L36 70 44 38Z" fill="#b98a5e" ${S}/><path d="M40 38h20M34 70h32M46 22h8" ${S}/><path d="M44 38 58 70M56 38 42 70" fill="none" ${T}/>`,
  colosseum: `<path d="M6 98V40Q50 24 94 40V98Z" fill="#e8c99a" ${S}/><path d="M94 40V56L80 52V44" fill="#d9b680" ${T}/>${[52, 70, 86].map((y) => [14, 28, 42, 56, 70].map((x) => `<path d="M${x} ${y + 10}v-6q0-6 5-6t5 6v6" fill="#b98a5e" ${T}/>`).join('')).join('')}<path d="M6 60Q50 46 94 60M6 78Q50 64 94 78" fill="none" ${T}/>`,
  bigben: `<rect x="38" y="30" width="24" height="68" fill="#d9b680" ${S}/><path d="M36 30 50 4 64 30Z" fill="#7d8a96" ${S}/><circle cx="50" cy="42" r="8" fill="#fff" ${S}/><path d="M50 42v-5M50 42l4 2" ${T}/><path d="M42 58h16M42 72h16M42 86h16" ${T}/>`,
  pyramids: `<path d="M6 98 38 36 70 98Z" fill="#e8c27a" ${S}/><path d="M38 36 46 98" fill="none" ${T}/><path d="M48 98 72 56 96 98Z" fill="#dcb267" ${S}/>`,
  torii: `<path d="M6 22Q50 30 94 22L90 32Q50 38 10 32Z" fill="#e0453a" ${S}/><rect x="16" y="44" width="68" height="7" fill="#e0453a" ${S}/><rect x="24" y="32" width="9" height="66" fill="#e0453a" ${S}/><rect x="67" y="32" width="9" height="66" fill="#e0453a" ${S}/><rect x="46" y="34" width="8" height="10" fill="#e0453a" ${T}/>`,
  fuji: `<path d="M0 98 38 32H62L100 98Z" fill="#8fa9c9" ${S}/><path d="M38 32H62L72 50 62 46 56 54 48 46 40 54 34 46 28 50Z" fill="#fff" ${S}/>`,
  pagoda: `${[[78, 34, 22], [56, 28, 18], [34, 22, 14]].map(([y, w, h]) => `<rect x="${50 - w * 0.6}" y="${y - h + 6}" width="${w * 1.2}" height="${h}" fill="#f3d9b1" ${T}/><path d="M${50 - w - 8} ${y - h + 8}Q50 ${y - h - 6} ${50 + w + 8} ${y - h + 8}L${50 + w} ${y - h + 14}H${50 - w}Z" fill="#c9503d" ${S}/>`).join('')}<path d="M50 4V16" ${S}/><rect x="26" y="84" width="48" height="14" fill="#f3d9b1" ${S}/>`,
  windmill: `<path d="M36 98 42 40H58L64 98Z" fill="#e8d3b0" ${S}/><path d="M40 40Q50 26 60 40Z" fill="#9a6a44" ${S}/><path d="M50 36 18 10M50 36 82 10M50 36 22 66M50 36 78 66" stroke="#6b3d1c" stroke-width="3"/><path d="M50 36 28 18 22 24ZM50 36 72 18 78 24ZM50 36 28 58 24 52ZM50 36 72 58 78 52Z" fill="#fff" ${T}/><rect x="46" y="80" width="8" height="18" fill="#9a6a44" ${T}/>`,
  onion: `<rect x="28" y="54" width="44" height="44" fill="#f3d9b1" ${S}/><path d="M30 56Q24 38 50 24Q76 38 70 56Z" fill="#e0453a" ${S}/><path d="M40 52q2-14 10-24M60 52q-2-14-10-24" fill="none" stroke="#fff" stroke-width="3"/><path d="M50 24V8M44 14h12" ${S}/><rect x="8" y="66" width="16" height="32" fill="#f3d9b1" ${S}/><path d="M8 68Q6 56 16 50Q26 56 24 68Z" fill="#6fb0d8" ${S}/><rect x="76" y="66" width="16" height="32" fill="#f3d9b1" ${S}/><path d="M76 68Q74 56 84 50Q94 56 92 68Z" fill="#7cbf5a" ${S}/>`,
  mosque: `<rect x="22" y="60" width="56" height="38" fill="#f1e6cf" ${S}/><path d="M26 62Q26 30 50 28Q74 30 74 62Z" fill="#8fc1d8" ${S}/><path d="M50 28V16" ${S}/><rect x="82" y="22" width="9" height="76" fill="#f1e6cf" ${S}/><path d="M80 24 86 8 93 24Z" fill="#8fc1d8" ${S}/><path d="M80 50h13" ${T}/><rect x="42" y="78" width="16" height="20" fill="#9a6a44" ${T}/>`,
  temple: `<path d="M8 38 50 14 92 38Z" fill="#f1e6cf" ${S}/><rect x="10" y="38" width="80" height="8" fill="#f1e6cf" ${S}/>${[18, 34, 50, 66, 82].map((x) => `<rect x="${x - 4}" y="46" width="8" height="42" fill="#f8f1e2" ${T}/>`).join('')}<rect x="6" y="88" width="88" height="10" fill="#f1e6cf" ${S}/>`,
  taj: `<rect x="20" y="58" width="60" height="40" fill="#f6f2ea" ${S}/><path d="M28 60Q22 34 50 16Q78 34 72 60Z" fill="#fbf8f2" ${S}/><path d="M50 16V4" ${S}/><path d="M42 98V76q0-8 8-8t8 8v22" fill="#d9e6ee" ${T}/>${[6, 88].map((x) => `<rect x="${x}" y="30" width="6" height="68" fill="#f6f2ea" ${T}/><path d="M${x - 1} 32 ${x + 3} 22 ${x + 7} 32Z" fill="#fbf8f2" ${T}/>`).join('')}`,
  // ───── more nature ─────
  acacia: `<path d="M48 98Q50 70 44 52M50 70Q60 60 66 50M46 60Q36 54 30 48" fill="none" stroke="#6b3d1c" stroke-width="6" stroke-linecap="round"/><path d="M48 98Q50 70 44 52" fill="none" stroke="#b5824f" stroke-width="3"/><path d="M8 46Q12 30 34 32Q46 22 62 30Q86 26 94 42Q80 50 56 48Q30 54 8 46Z" fill="#8fbf5a" ${S}/>`,
  giraffe: `<path d="M30 98V66M44 98V66M60 98V64M72 98V64" ${S}/><path d="M24 70Q24 54 44 54H70Q80 54 80 64Q80 72 70 72H30Q24 72 24 70Z" fill="#f2c46a" ${S}/><path d="M70 58 78 14 88 12 92 18 84 22 80 60Z" fill="#f2c46a" ${S}/><circle cx="36" cy="62" r="3.5" fill="#b8743a"/><circle cx="52" cy="60" r="4" fill="#b8743a"/><circle cx="64" cy="66" r="3" fill="#b8743a"/><circle cx="80" cy="34" r="2.5" fill="#b8743a"/><circle cx="86" cy="16" r="1.5" fill="#3a2a1e"/><path d="M80 12V6M85 11V5" ${T}/><path d="M24 66Q16 70 18 80" fill="none" ${T}/>`,
  grass: `<path d="M20 98Q22 70 14 54M30 98Q30 66 38 50M42 98Q40 62 30 44M54 98Q56 64 66 48M64 98Q62 70 58 56M74 98Q78 72 88 60" fill="none" stroke="#6b3d1c" stroke-width="5" stroke-linecap="round"/><path d="M20 98Q22 70 14 54M30 98Q30 66 38 50M42 98Q40 62 30 44M54 98Q56 64 66 48M64 98Q62 70 58 56M74 98Q78 72 88 60" fill="none" stroke="#c9b45a" stroke-width="2.4" stroke-linecap="round"/>`,
  jungletree: `<path d="M44 98Q48 70 46 40H56Q54 70 58 98Z" fill="#9a6a44" ${S}/><path d="M50 46Q14 52 10 30Q24 30 34 36Q24 16 48 10Q52 24 50 30Q60 8 84 18Q74 30 62 34Q86 30 92 48Q70 56 50 46Z" fill="#4f9a4a" ${S}/><path d="M30 34Q40 38 48 44M70 30Q62 38 54 44" fill="none" ${T}/><path d="M56 60Q66 66 64 80" fill="none" stroke="#5aa64a" stroke-width="3"/>`,
  fern: `<path d="M50 98Q48 60 26 30M50 98Q54 60 76 32M50 98V40" fill="none" ${S}/>${[[38, 50], [32, 40], [44, 62], [62, 50], [68, 42], [56, 64], [46, 52], [54, 50]].map(([x, y], i) => `<path d="M${x} ${y}q${i % 2 ? 10 : -10}-6 ${i % 2 ? 14 : -14} 2q${i % 2 ? -8 : 8} 6 ${i % 2 ? -14 : 14} -2Z" fill="#5aa64a" ${T}/>`).join('')}`,
  parrot: `<path d="M50 98V70" stroke="#9a6a44" stroke-width="6"/><path d="M20 70H80" ${S}/><path d="M52 66Q36 64 38 44Q40 28 54 28Q66 30 64 46Q62 62 52 66Z" fill="#e0453a" ${S}/><path d="M52 66Q54 84 46 96L56 92Q62 78 58 64Z" fill="#4f8fbf" ${T}/><path d="M60 34Q70 34 70 42L62 42Z" fill="#f6c33b" ${T}/><circle cx="56" cy="36" r="2.5" fill="#3a2a1e"/><path d="M42 48Q50 54 56 52" fill="none" stroke="#f6c33b" stroke-width="4"/>`,
  cypress: `<path d="M50 4Q70 40 64 80Q58 96 50 96Q42 96 36 80Q30 40 50 4Z" fill="#4f7f45" ${S}/><path d="M50 20Q54 44 50 70M42 50q4 6 4 14M58 46q-4 6-2 16" fill="none" ${T}/><rect x="47" y="94" width="6" height="5" fill="#9a6a44"/>`,
  olivetree: `<path d="M48 98Q44 80 50 70Q40 64 36 56M50 70Q58 62 64 58" fill="none" stroke="#6b3d1c" stroke-width="7" stroke-linecap="round"/><path d="M48 98Q44 80 50 70" fill="none" stroke="#9a7a5a" stroke-width="4"/><path d="M10 52Q8 36 26 34Q32 20 50 24Q68 18 76 32Q94 32 92 50Q86 62 64 58Q50 66 34 60Q14 64 10 52Z" fill="#a8b67a" ${S}/><circle cx="30" cy="46" r="2" fill="#5d6b2f"/><circle cx="62" cy="40" r="2" fill="#5d6b2f"/><circle cx="74" cy="50" r="2" fill="#5d6b2f"/>`,
  vine: `<path d="M8 96V40M92 96V40M8 50H92M8 70H92" ${S}/>${[20, 36, 52, 68, 84].map((x) => `<path d="M${x} 96V48" stroke="#8a5a30" stroke-width="3"/><circle cx="${x - 4}" cy="54" r="6" fill="#6dab4f" ${T}/><circle cx="${x + 4}" cy="60" r="5" fill="#6dab4f" ${T}/><circle cx="${x}" cy="66" r="2.8" fill="#7a3f7a"/><circle cx="${x + 3}" cy="69" r="2.8" fill="#7a3f7a"/><circle cx="${x - 2}" cy="71" r="2.8" fill="#7a3f7a"/>`).join('')}`,
  haybale: `<path d="M10 96V58Q10 40 30 40H70Q90 40 90 58V96Z" fill="#f2d27a" ${S}/><ellipse cx="30" cy="68" rx="20" ry="28" fill="#f6dd92" ${S}/><path d="M30 52q8 4 8 16t-8 16q-8-4-8-16t8-16" fill="none" ${T}/><path d="M50 44v52M70 44v52" ${T}/>`,
  sunflower: `<path d="M50 98V40" stroke="#5aa64a" stroke-width="5"/><path d="M50 80Q34 76 30 62Q46 64 50 80ZM50 70Q66 66 70 54Q54 56 50 70Z" fill="#6dbb5a" ${T}/>${Array.from({ length: 12 }, (_, i) => { const a = (i * Math.PI) / 6; return `<ellipse cx="${50 + 17 * Math.cos(a)}" cy="${30 + 17 * Math.sin(a)}" rx="8" ry="4" transform="rotate(${(i * 30)} ${50 + 17 * Math.cos(a)} ${30 + 17 * Math.sin(a)})" fill="#f6c33b" ${T}/>`; }).join('')}<circle cx="50" cy="30" r="11" fill="#8a5a30" ${S}/>`,
  cow: `<path d="M24 96V72M34 96V74M66 96V74M76 96V72" ${S}/><path d="M18 74Q16 50 40 50H70Q86 50 84 70Q82 80 70 80H30Q18 82 18 74Z" fill="#fff" ${S}/><path d="M36 54q8 4 6 12q-8 2-10-6ZM62 64q8-2 10 6q-6 6-12 0Z" fill="#3a2a1e"/><path d="M78 52Q96 46 94 62Q92 72 82 70" fill="#f6e3e3" ${S}/><circle cx="86" cy="54" r="1.8" fill="#3a2a1e"/><path d="M80 46l-4-6M90 46l4-6" ${T}/><path d="M18 66Q8 70 10 82" fill="none" ${T}/>`,
  fence: `<path d="M4 64H96M4 82H96" stroke="#6b3d1c" stroke-width="7" stroke-linecap="round"/><path d="M4 64H96M4 82H96" stroke="#c98d55" stroke-width="3.5" stroke-linecap="round"/>${[12, 36, 60, 84].map((x) => `<path d="M${x - 5} 98V54l5-6 5 6v44Z" fill="#d9a066" ${T}/>`).join('')}`,
  reeds: `${[[30, 30], [42, 18], [54, 26], [66, 36]].map(([x, y]) => `<path d="M${x} 98V${y + 14}" stroke="#6b8f3a" stroke-width="3"/><rect x="${x - 4}" y="${y}" width="8" height="18" rx="4" fill="#8a5a30" ${T}/>`).join('')}<path d="M20 98Q24 70 14 56M76 98Q74 74 86 60" fill="none" stroke="#7cb35a" stroke-width="4" stroke-linecap="round"/>`,
  swan: `<path d="M20 78Q20 92 50 92Q80 92 84 74Q70 82 56 78Q44 74 40 64Q36 42 50 34Q56 30 60 36L56 40Q48 40 48 52Q48 64 60 68" fill="#fff" ${S}/><path d="M60 36 72 34 62 42Z" fill="#f29a2e" ${T}/><circle cx="56" cy="38" r="1.6" fill="#3a2a1e"/><path d="M6 96q10-6 20 0t20 0 20 0 20 0" fill="none" stroke="#4f8fbf" stroke-width="3" stroke-linecap="round"/>`,
  tumbleweed: `<circle cx="50" cy="66" r="28" fill="#e8d3a0" ${S}/><path d="M28 54Q50 74 72 54M26 70Q50 50 74 72M36 44Q46 70 40 92M64 44Q54 70 62 92" fill="none" ${T}/>`,
  reindeer: `<path d="M30 96V70M38 96V72M64 96V72M72 96V70" ${S}/><path d="M24 72Q22 54 40 54H68Q78 54 78 66Q78 76 66 76H32Q24 78 24 72Z" fill="#a8774a" ${S}/><path d="M74 58 82 38Q90 36 90 44L86 56Z" fill="#a8774a" ${S}/><path d="M80 38Q74 24 66 22M78 30 72 28M84 38Q92 22 98 22M88 30 94 30" fill="none" ${T}/><circle cx="88" cy="44" r="1.8" fill="#e0453a"/><path d="M28 58Q20 60 22 66" fill="none" ${T}/>`,
  camel: `<path d="M26 96V66M36 96V68M64 96V68M74 96V66" ${S}/><path d="M20 66Q18 52 30 50Q34 30 46 40Q54 26 62 40Q70 48 74 52Q78 44 84 32Q92 28 94 36L88 42Q84 58 78 66Z" fill="#d9a85a" ${S}/><circle cx="90" cy="34" r="1.6" fill="#3a2a1e"/><path d="M20 60Q12 62 14 72" fill="none" ${T}/>`,
  beachumbrella: `<path d="M52 98 40 30" stroke="#6b3d1c" stroke-width="4" stroke-linecap="round"/><path d="M8 40Q20 6 60 10Q90 16 92 42Q78 36 68 42Q58 32 48 40Q36 30 26 40Q18 34 8 40Z" fill="#e85d75" ${S}/><path d="M28 39Q32 18 42 12M58 41Q62 22 62 10M76 40Q80 26 74 14" fill="none" stroke="#fff" stroke-width="5"/><path d="M8 40Q20 6 60 10Q90 16 92 42" fill="none" ${S}/><path d="M14 96h60l6-14H20Z" fill="#7cc4e8" ${S}/>`,
  shell: `<path d="M50 92Q20 92 14 64Q12 40 50 24Q88 40 86 64Q80 92 50 92Z" fill="#f7c9b5" ${S}/><path d="M50 92V28M50 92 30 38M50 92 70 38M50 92 18 58M50 92 82 58" fill="none" ${T}/><path d="M40 92h20l-4 6H44Z" fill="#f7c9b5" ${T}/>`,
  sandcastle: `<path d="M12 98V60H24V52H32V60H40V40H48V32H56V40H64V60H72V52H80V60H88V98Z" fill="#f0d29a" ${S}/><path d="M44 98V80q6-8 12 0v18" fill="#c9a66a" ${T}/><path d="M52 32V12l12 5-12 5" fill="#e0453a" ${T}/>`,
  starfish: `<path d="M50 34 58 56 82 58 62 72 70 96 50 82 30 96 38 72 18 58 42 56Z" fill="#f29a6a" ${S}/><circle cx="50" cy="62" r="2" fill="#fff"/><circle cx="44" cy="70" r="1.5" fill="#fff"/><circle cx="57" cy="70" r="1.5" fill="#fff"/>`,
  // ───── more landmarks ─────
  castle: `<rect x="20" y="44" width="60" height="54" fill="#d7cfc2" ${S}/><rect x="10" y="30" width="18" height="68" fill="#e3dbcf" ${S}/><rect x="72" y="30" width="18" height="68" fill="#e3dbcf" ${S}/><path d="M8 32 19 10 30 32ZM70 32 81 10 92 32Z" fill="#4f8fbf" ${S}/><path d="M20 44v-6h8v6h8v-6h8v6h8v-6h8v6h8v-6h8v6" fill="none" ${S}/><path d="M42 98V78q8-10 16 0v20" fill="#9a6a44" ${S}/><rect x="16" y="46" width="6" height="9" fill="#5a6a7a"/><rect x="78" y="46" width="6" height="9" fill="#5a6a7a"/>`,
  cathedral: `<rect x="20" y="50" width="60" height="48" fill="#d9cdb6" ${S}/><path d="M24 50 30 8 36 50ZM64 50 70 8 76 50Z" fill="#b9a98e" ${S}/><path d="M36 50 50 30 64 50Z" fill="#c9b99e" ${S}/><circle cx="50" cy="64" r="9" fill="#bfe3f0" ${S}/><path d="M42 98V82q8-10 16 0v16" fill="#9a6a44" ${T}/><path d="M28 60v14M72 60v14" ${T}/>`,
  chalet: `<rect x="20" y="52" width="60" height="46" fill="#c98d55" ${S}/><path d="M10 56 50 18 90 56Z" fill="#9a5a3a" ${S}/><path d="M20 66H80M20 80H80" ${T}/><rect x="30" y="58" width="12" height="12" fill="#bfe3f0" ${T}/><rect x="58" y="58" width="12" height="12" fill="#bfe3f0" ${T}/><path d="M30 70h12M58 70h12" stroke="#e0453a" stroke-width="3"/><path d="M42 46h16v-8H42Z" fill="#f3d9b1" ${T}/>`,
  lighthouse: `<path d="M36 98 42 30H58L64 98Z" fill="#fff" ${S}/><path d="M39 70H61M40 52H60" stroke="#e0453a" stroke-width="8"/><path d="M36 98 42 30H58L64 98Z" fill="none" ${S}/><rect x="38" y="18" width="24" height="12" fill="#f6e29b" ${S}/><path d="M36 18 50 6 64 18Z" fill="#e0453a" ${S}/><path d="M62 24l26-8M62 24l26 8" stroke="#f6e29b" stroke-width="3"/>`,
  redeemer: `<path d="M36 98 42 70H58L64 98Z" fill="#b8b2a6" ${S}/><path d="M10 30H90V36H58L56 70H44L42 36H10Z" fill="#e8e4dc" ${S}/><circle cx="50" cy="22" r="7" fill="#e8e4dc" ${S}/>`,
  opera: `<path d="M6 98H94V86H6Z" fill="#e3dbcf" ${S}/><path d="M14 86Q16 50 40 40Q32 62 34 86ZM34 86Q38 40 66 28Q56 56 60 86ZM58 86Q64 54 88 46Q82 68 84 86Z" fill="#fbf8f2" ${S}/><path d="M24 86Q26 66 36 56M48 86Q52 58 62 44M72 86Q74 70 82 60" fill="none" ${T}/>`,
  cntower: `<path d="M46 98 48 40H52L54 98Z" fill="#c9d3dc" ${S}/><ellipse cx="50" cy="40" rx="12" ry="6" fill="#d7dde3" ${S}/><path d="M48 34V16M50 16V2" ${S}/><rect x="45" y="20" width="10" height="5" fill="#d7dde3" ${T}/>`,
  liberty: `<path d="M38 98H62V84H38Z" fill="#a8c7b8" ${S}/><path d="M40 84Q38 50 50 40Q60 48 60 84Z" fill="#8fc7b0" ${S}/><circle cx="50" cy="34" r="7" fill="#8fc7b0" ${S}/><path d="M43 28 40 20M50 26V18M57 28 60 20" ${T}/><path d="M56 46 66 18" stroke="#6b3d1c" stroke-width="6" stroke-linecap="round"/><path d="M56 46 66 18" stroke="#8fc7b0" stroke-width="3" stroke-linecap="round"/><path d="M62 16Q66 4 70 16Z" fill="#f6c33b" ${T}/>`,
  parliament: `<rect x="6" y="56" width="88" height="42" fill="#f1e6cf" ${S}/><path d="M34 56Q34 30 50 26Q66 30 66 56Z" fill="#c9503d" ${S}/><path d="M50 26V10" ${S}/>${[14, 24, 76, 86].map((x) => `<path d="M${x - 3} 56V40l3-8 3 8v16" fill="#f1e6cf" ${T}/>`).join('')}${[14, 26, 38, 62, 74, 86].map((x) => `<path d="M${x - 3} 92V74q3-4 6 0v18" fill="#bfe3f0" ${T}/>`).join('')}`,
  twintowers: `${[34, 66].map((x) => `<path d="M${x - 9} 98V30l9-24 9 24v68Z" fill="#d7dde3" ${S}/><path d="M${x - 9} 46h18M${x - 9} 62h18M${x - 9} 78h18" ${T}/>`).join('')}<path d="M43 54H57" ${S}/>`,
  stupa: `<path d="M20 98H80L72 84H28Z" fill="#f6d35b" ${S}/><path d="M28 84Q28 56 50 52Q72 56 72 84Z" fill="#f6e29b" ${S}/><path d="M50 52 44 40H56ZM50 40 46 28H54ZM50 28V8" fill="#f6c33b" ${S}/>`,
  steppyramid: `<path d="M6 98H94L86 84H14ZM14 84H86L78 70H22ZM22 70H78L70 56H30ZM30 56H70L62 42H38Z" fill="#c9b99e" ${S}/><rect x="40" y="28" width="20" height="14" fill="#b9a98e" ${S}/><path d="M44 98 48 42H52L56 98" fill="#b9a98e" ${T}/>`,
  moai: `<path d="M30 98V60Q28 30 34 16Q50 8 64 16Q70 40 68 98Z" fill="#9a948a" ${S}/><path d="M38 40H62M46 40V66Q50 72 54 66V40" fill="none" ${S}/><path d="M40 78H60" ${T}/><path d="M34 16Q50 4 64 16" fill="#b8743a" ${T}/>`,
  burj: `<path d="M38 98 44 40 48 14 50 2 52 14 56 40 62 98Z" fill="#c9d3dc" ${S}/><path d="M44 60h12M46 40h8M48 24h4" ${T}/>`,
  // ───── more food ─────
  beer: `<rect x="22" y="30" width="44" height="64" rx="4" fill="#f6c33b" ${S}/><path d="M66 44Q84 44 84 60Q84 76 66 76" fill="none" stroke="#6b3d1c" stroke-width="5"/><path d="M18 34Q20 18 34 22Q40 12 52 18Q66 14 70 30Z" fill="#fff" ${S}/><path d="M34 46v38M50 46v38" stroke="#fff3b0" stroke-width="3"/>`,
  sausage: `<path d="M12 70Q8 40 40 46Q60 50 76 40Q92 34 92 50Q92 72 64 72Q50 72 36 80Q14 90 12 70Z" fill="#c9603a" ${S}/><path d="M30 60q4-4 8 0M56 56q4-4 8 0" fill="none" stroke="#f6c33b" stroke-width="3"/>`,
  chocolate: `<rect x="18" y="20" width="56" height="74" rx="4" fill="#7a4a2a" ${S}/><path d="M18 44H74M18 68H74M46 20V94" stroke="#5a3418" stroke-width="3"/><path d="M14 56H78V98H14Z" fill="#e0453a" ${S}/><path d="M24 70h44M24 80h30" stroke="#fff" stroke-width="3"/>`,
  dumpling: `<path d="M10 76Q12 40 50 40Q88 40 90 76Q70 88 50 86Q30 88 10 76Z" fill="#fbf3e2" ${S}/><path d="M24 56q4 6 8 0q4 6 8 0q4 6 8 0q4 6 8 0q4 6 8 0q4 6 8 0" fill="none" ${T}/>`,
  ramen: `<path d="M8 50H92Q90 92 50 92Q10 92 8 50Z" fill="#e85d75" ${S}/><path d="M12 50H88" ${S}/><ellipse cx="50" cy="50" rx="40" ry="8" fill="#f6dd92" ${T}/><circle cx="36" cy="48" r="7" fill="#fff" ${T}/><circle cx="36" cy="48" r="3" fill="#f6c33b"/><path d="M60 8 52 50M72 10 60 50" stroke="#b8743a" stroke-width="3"/><path d="M48 66h10M42 74h20" stroke="#fff" stroke-width="3"/>`,
  curry: `<path d="M8 54H92Q88 88 50 88Q12 88 8 54Z" fill="#fff" ${S}/><ellipse cx="50" cy="54" rx="42" ry="10" fill="#f29a2e" ${S}/><circle cx="36" cy="52" r="5" fill="#fbf3e2" ${T}/><circle cx="58" cy="54" r="4" fill="#6dbb5a" ${T}/><path d="M40 40q-4-8 0-16M56 40q-4-8 0-16" fill="none" stroke="#9fb5c8" stroke-width="2.6" stroke-linecap="round"/>`,
  goulash: `<path d="M10 50H90Q88 88 50 88Q12 88 10 50Z" fill="#7a5a3a" ${S}/><ellipse cx="50" cy="50" rx="40" ry="9" fill="#c9503d" ${S}/><circle cx="36" cy="49" r="5" fill="#f6c33b" ${T}/><circle cx="60" cy="51" r="5" fill="#e0763a" ${T}/><path d="M74 20 60 48" stroke="#b8743a" stroke-width="5" stroke-linecap="round"/>`,
  paella: `<ellipse cx="50" cy="64" rx="44" ry="22" fill="#3a3a3a" ${S}/><ellipse cx="50" cy="60" rx="38" ry="17" fill="#f6c33b" ${S}/><path d="M30 58q6-6 12 0M54 54q6-6 12 0" fill="none" stroke="#e0453a" stroke-width="4"/><circle cx="42" cy="66" r="3" fill="#6dbb5a"/><circle cx="62" cy="64" r="3" fill="#6dbb5a"/><path d="M4 64H0M96 64h4" ${S}/>`,
  tart: `<path d="M14 58H86L78 86H22Z" fill="#e3a35b" ${S}/><ellipse cx="50" cy="58" rx="36" ry="10" fill="#f6d35b" ${S}/><path d="M36 56q6-4 10 0M54 58q6-4 10 0" fill="none" stroke="#a5542a" stroke-width="4"/>`,
  espresso: `<path d="M28 50H68Q68 82 48 82Q28 82 28 50Z" fill="#fff" ${S}/><path d="M68 56Q82 56 80 66Q78 72 66 72" fill="none" ${S}/><path d="M16 88h64" ${S}/><ellipse cx="48" cy="52" rx="18" ry="4" fill="#7a4a2a"/><path d="M42 42q-4-8 0-14M54 42q-4-8 0-14" fill="none" stroke="#9fb5c8" stroke-width="2.6" stroke-linecap="round"/>`,
  banana: `<path d="M14 40Q20 86 76 84Q90 82 88 74Q50 76 28 36Q22 28 14 40Z" fill="#f6d35b" ${S}/><path d="M14 40l-4-8 8 2" fill="#8a5a30" ${T}/><path d="M30 52Q44 72 70 78" fill="none" ${T}/>`,
  pineapple: `<ellipse cx="50" cy="68" rx="24" ry="28" fill="#f6c33b" ${S}/><path d="M32 52 68 84M30 66 60 94M40 44 72 72M68 52 32 84M70 66 40 94M60 44 28 72" stroke="#c98d2a" stroke-width="2.2"/><path d="M50 42Q36 26 28 24Q42 30 46 40Q44 18 50 6Q56 18 54 40Q58 30 72 24Q64 26 50 42Z" fill="#6dbb5a" ${S}/>`,
  coconut: `<circle cx="44" cy="64" r="30" fill="#8a5a30" ${S}/><path d="M60 40Q74 44 76 58Q70 70 58 68Q52 54 60 40Z" fill="#fbf3e2" ${S}/><path d="M66 46 86 10" stroke="#e85d75" stroke-width="4" stroke-linecap="round"/><circle cx="36" cy="58" r="3" fill="#5a3418"/><circle cx="46" cy="54" r="3" fill="#5a3418"/>`,
  avocado: `<path d="M50 8Q76 12 80 56Q82 94 50 94Q18 94 20 56Q24 12 50 8Z" fill="#5a8a3a" ${S}/><path d="M50 18Q70 22 72 56Q72 86 50 86Q28 86 28 56Q30 22 50 18Z" fill="#d9e8a0" ${T}/><circle cx="50" cy="62" r="13" fill="#9a6a44" ${S}/>`,
  matryoshka: `<path d="M50 6Q70 6 68 30Q82 46 80 74Q78 96 50 96Q22 96 20 74Q18 46 32 30Q30 6 50 6Z" fill="#e0453a" ${S}/><circle cx="50" cy="26" r="13" fill="#fbe8d8" ${S}/><circle cx="45" cy="25" r="1.8" fill="#3a2a1e"/><circle cx="55" cy="25" r="1.8" fill="#3a2a1e"/><circle cx="44" cy="30" r="2.5" fill="#f7a6c1"/><circle cx="56" cy="30" r="2.5" fill="#f7a6c1"/><path d="M36 64Q50 50 64 64Q64 82 50 84Q36 82 36 64Z" fill="#f6c33b" ${T}/><circle cx="50" cy="68" r="5" fill="#e85d75" ${T}/>`,
  kiwi: `<circle cx="50" cy="60" r="34" fill="#8a6a3a" ${S}/><circle cx="50" cy="60" r="28" fill="#8fc75a" ${T}/><ellipse cx="50" cy="60" rx="9" ry="6" fill="#f3f0d0"/>${Array.from({ length: 10 }, (_, i) => { const a = (i * Math.PI) / 5; return `<circle cx="${50 + 15 * Math.cos(a)}" cy="${60 + 12 * Math.sin(a)}" r="1.8" fill="#2a2a1e"/>`; }).join('')}`,
  mate: `<path d="M30 40Q24 94 50 94Q76 94 70 40Z" fill="#b8743a" ${S}/><ellipse cx="50" cy="40" rx="20" ry="6" fill="#6dab4f" ${S}/><path d="M58 40 72 6" stroke="#c9d3dc" stroke-width="5" stroke-linecap="round"/><path d="M36 60Q50 66 64 60" fill="none" ${T}/>`,
  // ───── even more roadside things ─────
  sheep: `<path d="M28 96V78M38 96V80M62 96V80M72 96V78" ${S}/><path d="M20 70Q14 62 22 56Q22 44 36 46Q42 36 54 42Q66 36 72 46Q86 46 84 60Q90 70 80 76Q74 84 60 80Q50 86 40 80Q26 84 20 70Z" fill="#fbf8f2" ${S}/><ellipse cx="84" cy="56" rx="9" ry="11" fill="#5a4a3e" ${S}/><circle cx="87" cy="53" r="1.6" fill="#fff"/><path d="M76 50q-6-2-8 2" fill="#5a4a3e" ${T}/>`,
  mushroom: `<rect x="40" y="58" width="20" height="38" rx="8" fill="#fbf3e2" ${S}/><path d="M10 62Q12 20 50 18Q88 20 90 62Z" fill="#e0453a" ${S}/><circle cx="34" cy="40" r="6" fill="#fff"/><circle cx="62" cy="32" r="5" fill="#fff"/><circle cx="72" cy="50" r="4" fill="#fff"/><circle cx="46" cy="54" r="3.5" fill="#fff"/>`,
  deer: `<path d="M30 96V68M38 96V70M64 96V70M72 96V68" ${S}/><path d="M24 70Q22 54 40 54H66Q78 54 78 64Q78 74 66 74H32Q24 76 24 70Z" fill="#c98d55" ${S}/><path d="M72 58 78 34Q86 30 90 38L84 54Z" fill="#c98d55" ${S}/><path d="M80 32Q76 18 70 16M84 32Q88 18 96 16" fill="none" ${T}/><circle cx="86" cy="38" r="1.6" fill="#3a2a1e"/><circle cx="40" cy="62" r="2" fill="#fff"/><circle cx="50" cy="60" r="2" fill="#fff"/><circle cx="58" cy="64" r="2" fill="#fff"/>`,
  bench: `<path d="M14 62H86V70H14ZM16 44H84V54H16Z" fill="#c98d55" ${S}/><path d="M22 70V96M78 70V96M24 54V62M76 54V62" stroke="#6b3d1c" stroke-width="5"/>`,
  bicycle: `<circle cx="24" cy="74" r="18" fill="none" ${S}/><circle cx="76" cy="74" r="18" fill="none" ${S}/><path d="M24 74 40 44H66L76 74M40 44 52 74H24M52 74 66 44M36 36H48M62 34 70 30" fill="none" stroke="#e0453a" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/><path d="M60 30h14" ${S}/><path d="M12 54h20l-4 6H16Z" fill="#c98d55" ${T}/>`,
  mailbox: `<path d="M46 98V58" stroke="#6b3d1c" stroke-width="7"/><path d="M46 98V58" stroke="#b5824f" stroke-width="3"/><path d="M22 58V36Q22 22 40 22H66Q80 22 80 36V58Z" fill="#4f8fbf" ${S}/><path d="M80 30h8v-10h-8" fill="#e0453a" ${T}/><path d="M30 40h30" stroke="#fff" stroke-width="3"/>`,
  scarecrow: `<path d="M50 98V30M18 46H82" stroke="#6b3d1c" stroke-width="5"/><path d="M34 44H66L70 74H30Z" fill="#6fae55" ${S}/><path d="M38 52h24M40 62h20" ${T}/><circle cx="50" cy="26" r="13" fill="#f2d27a" ${S}/><path d="M32 16H68L60 4H40Z" fill="#9a6a44" ${S}/><circle cx="45" cy="25" r="1.8" fill="#3a2a1e"/><circle cx="55" cy="25" r="1.8" fill="#3a2a1e"/><path d="M44 32q6 4 12 0" fill="none" ${T}/><path d="M18 46l-4 6M18 46l-2 8M82 46l4 6M82 46l2 8" ${T}/>`,
  fountain: `<path d="M10 98V80H90V98Z" fill="#d7cfc2" ${S}/><path d="M12 80Q50 70 88 80" fill="#7cc4e8" ${T}/><path d="M44 80V54H56V80" fill="#e3dbcf" ${S}/><path d="M30 54H70L66 46H34Z" fill="#d7cfc2" ${S}/><path d="M50 46V20M50 22Q36 22 32 44M50 22Q64 22 68 44" fill="none" stroke="#4fa3d9" stroke-width="3" stroke-linecap="round"/>`,
  vespa: `<circle cx="24" cy="82" r="12" fill="#3a3a3a" ${S}/><circle cx="78" cy="82" r="12" fill="#3a3a3a" ${S}/><path d="M16 72Q16 50 42 54H60Q64 72 86 72Q90 80 84 80H30Q18 80 16 72Z" fill="#8fd0c0" ${S}/><path d="M60 54 70 22M64 22H80" fill="none" ${S}/><path d="M32 54Q32 44 46 46H56V54Z" fill="#9a6a44" ${S}/><circle cx="76" cy="30" r="4" fill="#f6e29b" ${T}/>`,
  rabbit: `<ellipse cx="50" cy="78" rx="24" ry="18" fill="#fbf8f2" ${S}/><circle cx="66" cy="58" r="12" fill="#fbf8f2" ${S}/><path d="M62 48Q56 20 62 18Q68 20 66 46M70 48Q74 22 80 22Q84 26 74 48" fill="#fbf8f2" ${S}/><circle cx="70" cy="56" r="1.8" fill="#3a2a1e"/><circle cx="28" cy="74" r="6" fill="#fff" ${T}/><circle cx="76" cy="60" r="2" fill="#f7a6c1"/>`,
  appletree: `<rect x="45" y="60" width="10" height="38" fill="#b5824f" ${S}/><circle cx="50" cy="40" r="30" fill="#8cc25a" ${S}/>${[[38, 30], [60, 26], [66, 48], [42, 52], [52, 40]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5" fill="#e0453a" ${T}/>`).join('')}`,
  tractor: `<circle cx="30" cy="74" r="20" fill="#3a3a3a" ${S}/><circle cx="30" cy="74" r="8" fill="#f6c33b" ${T}/><circle cx="78" cy="84" r="12" fill="#3a3a3a" ${S}/><circle cx="78" cy="84" r="5" fill="#f6c33b" ${T}/><path d="M18 54V26H46V54H90V74H50Z" fill="#e0453a" ${S}/><rect x="24" y="32" width="18" height="16" fill="#bfe3f0" ${T}/><path d="M70 54V40" ${S}/>`,
  xmastree: `<rect x="44" y="84" width="12" height="14" fill="#9a6a44" ${S}/><path d="M50 10 76 46H24ZM50 28 82 66H18ZM50 48 88 86H12Z" fill="#4f9a4a" ${S}/><path d="M50 4 53 10 60 10 54 14 56 20 50 16 44 20 46 14 40 10 47 10Z" fill="#f6c33b" ${T}/>${[[44, 40, '#e0453a'], [58, 56, '#f6c33b'], [38, 62, '#4fa3d9'], [62, 76, '#e0453a'], [34, 80, '#f6c33b'], [52, 70, '#e85d75']].map(([x, y, c]) => `<circle cx="${x}" cy="${y}" r="3.5" fill="${c}" ${T}/>`).join('')}`,
  pumpkin: `<path d="M50 40Q86 36 86 68Q86 96 50 94Q14 96 14 68Q14 36 50 40Z" fill="#f29a2e" ${S}/><path d="M50 42Q38 60 40 94M50 42Q62 60 60 94M50 42Q24 52 26 90M50 42Q76 52 74 90" fill="none" ${T}/><path d="M50 40 54 24 60 26 56 40Z" fill="#6dab4f" ${T}/>`,
  butterfly: `<path d="M50 40Q30 14 18 30Q10 46 48 52Q20 58 28 74Q40 82 50 56Q60 82 72 74Q80 58 52 52Q90 46 82 30Q70 14 50 40Z" fill="#f7a6c1" ${S}/><path d="M50 36V64M50 36l-6-10M50 36l6-10" fill="none" ${T}/>`,
  // ───── seasons and festivities ─────
  gift: `<rect x="18" y="44" width="64" height="52" fill="#e0453a" ${S}/><rect x="12" y="32" width="76" height="16" fill="#e85d75" ${S}/><path d="M50 32V96" stroke="#f6c33b" stroke-width="8"/><path d="M50 32Q34 10 26 22Q24 32 50 32Q76 32 74 22Q66 10 50 32Z" fill="#f6c33b" ${T}/>`,
  candycane: `<path d="M58 96V30Q58 10 42 10Q26 10 26 26" fill="none" stroke="#6b3d1c" stroke-width="15" stroke-linecap="round"/><path d="M58 96V30Q58 10 42 10Q26 10 26 26" fill="none" stroke="#fff" stroke-width="10" stroke-linecap="round"/><path d="M53 88h10M53 72h10M53 56h10M53 40h10M48 14l8 8M32 14l4 10" stroke="#e0453a" stroke-width="5"/>`,
  santahat: `<path d="M14 78Q22 30 58 18Q84 14 90 46L80 50Q76 32 62 34Q76 60 84 78Z" fill="#e0453a" ${S}/><rect x="8" y="74" width="84" height="18" rx="9" fill="#fff" ${S}/><circle cx="84" cy="52" r="10" fill="#fff" ${S}/>`,
  partyhat: `<path d="M24 92 50 8 76 92Z" fill="#7cc4e8" ${S}/><path d="M36 54l24 12M30 74l38 10M42 32l14 8" stroke="#f6c33b" stroke-width="6"/><path d="M24 92 50 8 76 92Z" fill="none" ${S}/><circle cx="50" cy="8" r="8" fill="#e85d75" ${S}/>`,
  witchhat: `<path d="M8 84Q50 70 92 84Q90 96 50 96Q10 96 8 84Z" fill="#5a3f7a" ${S}/><path d="M26 82Q38 50 44 22Q50 4 70 14Q56 18 58 40Q62 64 74 82Z" fill="#6a4a8e" ${S}/><path d="M28 78Q50 70 72 78L72 84Q50 76 28 84Z" fill="#f29a2e" ${T}/>`,
  bunnyears: `<path d="M30 96Q14 40 26 12Q38 4 42 30Q46 60 44 96Z" fill="#fff" ${S}/><path d="M30 80Q22 40 28 20Q34 18 36 34Q38 60 38 80Z" fill="#f7a6c1"/><path d="M56 96Q54 60 58 30Q62 4 74 12Q86 40 70 96Z" fill="#fff" ${S}/><path d="M62 80Q62 60 64 34Q66 18 72 20Q78 40 70 80Z" fill="#f7a6c1"/><path d="M20 96H80" stroke="#7cc4e8" stroke-width="8" stroke-linecap="round"/>`,
  greenhat: `<path d="M22 70V26H78V70Z" fill="#3f9a4f" ${S}/><path d="M6 72Q50 62 94 72Q94 84 50 84Q6 84 6 72Z" fill="#3f9a4f" ${S}/><rect x="22" y="58" width="56" height="10" fill="#222"/><rect x="44" y="56" width="12" height="14" fill="#f6c33b" ${T}/>`,
  egg: `<path d="M50 10Q78 12 80 58Q82 94 50 94Q18 94 20 58Q22 12 50 10Z" fill="#a8d8f0" ${S}/><path d="M22 50Q36 42 50 50T78 50M20 66Q36 58 50 66T80 66" fill="none" stroke="#f7a6c1" stroke-width="5"/><circle cx="40" cy="32" r="4" fill="#f6c33b"/><circle cx="58" cy="80" r="4" fill="#f6c33b"/>`,
  mask: `<path d="M6 40Q50 24 94 40Q96 70 74 72Q60 72 50 60Q40 72 26 72Q4 70 6 40Z" fill="#f6c33b" ${S}/><path d="M22 46Q30 40 40 48Q32 56 22 46ZM60 48Q70 40 78 46Q68 56 60 48Z" fill="#3a2a1e"/><path d="M80 34Q92 6 98 14Q90 22 86 38M74 32Q78 4 86 6Q82 20 80 34" fill="#e85d75" ${T}/><path d="M50 64V96" stroke="#6b3d1c" stroke-width="4"/>`,
  rose: `<path d="M50 98V46" stroke="#4f8a45" stroke-width="5"/><path d="M50 76Q34 70 30 58Q46 62 50 76Z" fill="#6dbb5a" ${T}/><path d="M30 34Q28 12 50 12Q72 12 70 34Q66 50 50 50Q34 50 30 34Z" fill="#e0453a" ${S}/><path d="M42 26Q50 18 58 26Q54 36 46 34" fill="none" ${T}/>`,
  jackolantern: `<path d="M50 34Q88 30 88 64Q88 94 50 92Q12 94 12 64Q12 30 50 34Z" fill="#f29a2e" ${S}/><path d="M50 34 54 18 60 20 56 34Z" fill="#6dab4f" ${T}/><path d="M28 52 38 46 40 58ZM72 52 62 46 60 58Z" fill="#5a3418"/><path d="M28 70Q50 86 72 70L64 72 60 66 54 74 48 66 42 74 36 66Z" fill="#5a3418"/>`,
  bat: `<path d="M50 50Q40 36 28 40Q18 30 6 34Q14 42 12 52Q24 48 32 58Q40 52 50 58Q60 52 68 58Q76 48 88 52Q86 42 94 34Q82 30 72 40Q60 36 50 50Z" fill="#3a2a3e" stroke="#2a1a2e" stroke-width="2" stroke-linejoin="round"/><circle cx="46" cy="48" r="1.6" fill="#f6c33b"/><circle cx="54" cy="48" r="1.6" fill="#f6c33b"/>`,
  sakura: `<path d="M48 98Q50 70 44 54M48 72Q60 64 64 54" fill="none" stroke="#6b3d1c" stroke-width="7" stroke-linecap="round"/><path d="M48 98Q50 70 44 54" fill="none" stroke="#8a5a48" stroke-width="4"/><path d="M10 50Q6 30 26 28Q30 12 50 16Q70 10 76 26Q96 28 92 48Q90 62 70 60Q56 70 40 62Q16 66 10 50Z" fill="#f9c5d5" ${S}/>${[[28, 40], [48, 28], [66, 38], [80, 50], [38, 54], [58, 50]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3" fill="#f7a6c1"/>`).join('')}`,
  diya: `<path d="M14 66Q16 90 50 90Q84 90 86 66Z" fill="#d9763a" ${S}/><path d="M14 66H86" ${S}/><path d="M24 74q6 4 12 0M44 76q6 4 12 0M64 74q6 4 12 0" fill="none" stroke="#f6c33b" stroke-width="3"/><path d="M50 62Q38 48 50 26Q62 48 50 62Z" fill="#f6c33b" ${S}/><path d="M50 58Q44 50 50 40Q56 50 50 58Z" fill="#fff3b0"/>`,
  marigold: `<path d="M50 98V58" stroke="#4f8a45" stroke-width="5"/>${Array.from({ length: 10 }, (_, i) => { const a = (i * Math.PI) / 5; return `<circle cx="${50 + 13 * Math.cos(a)}" cy="${42 + 13 * Math.sin(a)}" r="9" fill="#f29a2e" ${T}/>`; }).join('')}<circle cx="50" cy="42" r="10" fill="#f6c33b" ${S}/>`,
  icecream: `<path d="M14 96V52H86V96Z" fill="#fbf3e2" ${S}/><path d="M10 52Q14 36 50 36Q86 36 90 52Z" fill="#7cc4e8" ${S}/><path d="M24 36V24M76 36V24M18 24H82" ${S}/><circle cx="30" cy="96" r="7" fill="#3a3a3a" ${T}/><circle cx="70" cy="96" r="7" fill="#3a3a3a" ${T}/><path d="M42 74 50 92 58 74Z" fill="#e3a35b" ${T}/><circle cx="46" cy="70" r="7" fill="#f7a6c1" ${T}/><circle cx="55" cy="68" r="7" fill="#fff3b0" ${T}/>`,
  firecracker: `<rect x="34" y="34" width="32" height="62" rx="4" fill="#e0453a" ${S}/><path d="M34 50h32M34 80h32" stroke="#f6c33b" stroke-width="5"/><path d="M50 34Q50 18 62 12" fill="none" ${S}/><path d="M62 4l2 6 6 2-6 2-2 6-2-6-6-2 6-2Z" fill="#f6c33b"/>`,
  // ───── geeky finds (rare) ─────
  d20: `<path d="M50 30 80 47V81L50 98 20 81V47Z" fill="#8a6fd1" ${S}/><path d="M50 30 66 66H34ZM20 47 34 66 20 81M80 47 66 66 80 81M34 66 50 98 66 66" fill="none" ${T}/><text x="50" y="61" font-size="13" font-family="sans-serif" font-weight="bold" text-anchor="middle" fill="#fff">20</text>`,
  floppy: `<path d="M22 52H72L82 62V98H22Z" fill="#3b6fb6" ${S}/><rect x="36" y="52" width="30" height="16" fill="#cfd6de" ${T}/><rect x="56" y="55" width="6" height="10" fill="#3b6fb6"/><rect x="30" y="76" width="44" height="22" fill="#fff" ${T}/><path d="M36 84H66M36 91H58" fill="none" ${T}/>`,
  gamepad: `<path d="M18 74Q18 62 32 62H68Q82 62 82 74L88 92Q90 99 82 98L70 88H30L18 98Q10 99 12 92Z" fill="#9aa3b0" ${S}/><path d="M28 72V82M23 77H33" fill="none" stroke="#2b1d14" stroke-width="4" stroke-linecap="round"/><circle cx="66" cy="72" r="3.6" fill="#e2574c" ${T}/><circle cx="74" cy="79" r="3.6" fill="#f2c94c" ${T}/><circle cx="58" cy="79" r="3.6" fill="#5aa0e0" ${T}/>`,
  cassette: `<rect x="14" y="60" width="72" height="38" rx="4" fill="#f2c94c" ${S}/><rect x="24" y="68" width="52" height="18" rx="3" fill="#fff" ${T}/><circle cx="37" cy="77" r="5" fill="#6b3d1c"/><circle cx="63" cy="77" r="5" fill="#6b3d1c"/><path d="M30 98 34 90H66L70 98" fill="none" ${T}/>`,
  retropc: `<rect x="22" y="40" width="56" height="44" rx="5" fill="#e8dcc0" ${S}/><rect x="30" y="47" width="40" height="28" rx="3" fill="#3d7f5a" ${T}/><text x="34" y="66" font-size="11" font-family="monospace" fill="#b6f5a0">&gt;_</text><path d="M14 98 20 88H80L86 98Z" fill="#d8cba8" ${S}/><path d="M28 93H72" fill="none" ${T}/>`,
  arcade: `<path d="M28 98V30Q28 22 36 22H64Q72 22 72 30V98Z" fill="#d94f64" ${S}/><rect x="34" y="32" width="32" height="24" fill="#2e3f73" ${T}/><path d="M38 50 44 42 50 48 56 38 62 46" fill="none" stroke="#f2c94c" stroke-width="2.4"/><path d="M28 62H72V70H28Z" fill="#b83a50" ${T}/><path d="M42 62V56" ${T}/><circle cx="42" cy="55" r="3" fill="#f2c94c" ${T}/><circle cx="56" cy="66" r="2.6" fill="#5aa0e0"/><circle cx="63" cy="66" r="2.6" fill="#7cc06a"/>`,
  ufo: `<path d="M50 64 30 98M50 64 70 98" stroke="#f9e79f" stroke-width="10" opacity=".55"/><ellipse cx="50" cy="56" rx="38" ry="11" fill="#b9c3cf" ${S}/><path d="M32 52Q34 32 50 32Q66 32 68 52Z" fill="#a8e0f0" ${S}/><circle cx="30" cy="58" r="3" fill="#f2c94c"/><circle cx="50" cy="61" r="3" fill="#f2c94c"/><circle cx="70" cy="58" r="3" fill="#f2c94c"/>`,
  rocket: `<path d="M50 14Q68 32 66 76H34Q32 32 50 14Z" fill="#f4f1ea" ${S}/><circle cx="50" cy="44" r="7" fill="#7cc8e8" ${T}/><path d="M34 62 22 84 36 80ZM66 62 78 84 64 80Z" fill="#e2574c" ${S}/><path d="M42 76 46 92 50 84 54 92 58 76Z" fill="#f29a2e" ${T}/><path d="M38 24Q50 20 62 24" fill="none" stroke="#e2574c" stroke-width="4"/>`,
  robot: `<path d="M50 14V24" ${S}/><circle cx="50" cy="12" r="4" fill="#e2574c" ${T}/><rect x="32" y="24" width="36" height="28" rx="4" fill="#b9c3cf" ${S}/><circle cx="42" cy="37" r="4.5" fill="#7cc8e8" ${T}/><circle cx="58" cy="37" r="4.5" fill="#7cc8e8" ${T}/><path d="M43 46H57" ${T}/><rect x="30" y="56" width="40" height="28" rx="4" fill="#9aa3b0" ${S}/><path d="M30 62 18 74M70 62 82 74" ${S}/><path d="M40 84V98M60 84V98" stroke="#6b3d1c" stroke-width="7" stroke-linecap="round"/><circle cx="50" cy="70" r="5" fill="#f2c94c" ${T}/>`,
  potion: `<rect x="44" y="30" width="12" height="16" fill="#c9e6f0" ${T}/><rect x="42" y="22" width="16" height="9" rx="2" fill="#b5824f" ${T}/><path d="M44 46Q20 56 22 76Q24 98 50 98Q76 98 78 76Q80 56 56 46Z" fill="#c9e6f0" ${S}/><path d="M25 72Q50 64 75 72Q76 94 50 95Q24 94 25 72Z" fill="#e05aa8"/><circle cx="40" cy="80" r="3" fill="#fff" opacity=".8"/><circle cx="58" cy="76" r="2" fill="#fff" opacity=".8"/>`,
  chest: `<path d="M16 62H84V98H16Z" fill="#b5824f" ${S}/><path d="M16 62Q16 40 50 40Q84 40 84 62Z" fill="#c98d55" ${S}/><path d="M22 60Q30 50 40 54Q50 46 60 54Q70 50 78 60" fill="#f2c94c" ${T}/><rect x="44" y="62" width="12" height="14" fill="#f2c94c" ${T}/><path d="M16 74H44M56 74H84M30 40V98M70 40V98" fill="none" ${T}/>`,
  swordstone: `<path d="M14 98Q16 74 34 70Q50 62 68 70Q86 74 88 98Z" fill="#b2b0a8" ${S}/><path d="M48 70V20L50 12 52 20V70Z" fill="#dfe6ee" ${S}/><path d="M36 28H64" stroke="#6b3d1c" stroke-width="7" stroke-linecap="round"/><path d="M36 28H64" stroke="#f2c94c" stroke-width="3" stroke-linecap="round"/><path d="M50 26V8" stroke="#8a5a30" stroke-width="5" stroke-linecap="round"/><circle cx="50" cy="6" r="3.5" fill="#f2c94c" ${T}/>`,
  crystalball: `<path d="M30 98 36 80H64L70 98Z" fill="#8a5a30" ${S}/><circle cx="50" cy="56" r="26" fill="#bfa6f0" ${S}/><path d="M36 48Q40 38 50 36" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/><path d="M54 60l3-6 3 6-6-3h6z" fill="#fff"/>`,
  pixelheart: `<path d="M48 98V72" stroke="#8a5a30" stroke-width="6"/><path d="M26 30H42V38H58V30H74V38H82V54H74V62H66V70H58V78H42V70H34V62H26V54H18V38H26Z" fill="#e2574c" ${S}/><rect x="30" y="38" width="8" height="8" fill="#fff" opacity=".7"/>`,

  // ───── added fandom, gaming, sci-fi and fantasy doodles ─────
  dragonball: `<g ${S}>
    <circle cx="50" cy="52" r="34" fill="#f69b24" ${S}/>
    <circle cx="50" cy="52" r="34" fill="none" stroke="#d87816" stroke-width="2"/>
    ${[[50,52],[35,35],[65,35],[35,69],[65,69]].map(([x,y]) =>
      `<path d="M${x} ${y-5}l1.8 3.5 3.8.5-2.8 2.7.7 3.8-3.5-1.8-3.5 1.8.7-3.8-2.8-2.7 3.8-.5Z" fill="#e0453a"/>`
    ).join('')}</g>`,
  pokeball: `<g ${S}>
    <circle cx="50" cy="54" r="34" fill="#fff" ${S}/>
    <path d="M16 54a34 34 0 0 1 68 0Z" fill="#e0453a"/>
    <path d="M16 54H84" stroke="#302b35" stroke-width="6"/>
    <circle cx="50" cy="54" r="11" fill="#fff" stroke="#302b35" stroke-width="5"/>
    <circle cx="50" cy="54" r="5" fill="#e9edf0"/></g>`,
  strawhat: `<g ${S}>
    <path d="M12 68Q50 58 88 68L94 82Q50 94 6 82Z" fill="#e9b64d" ${S}/>
    <path d="M30 68Q28 24 50 20Q72 24 70 68Z" fill="#edc56a" ${S}/>
    <path d="M28 54Q50 60 72 54L72 64Q50 70 28 64Z" fill="#e0453a" ${T}/>
    <path d="M35 28Q50 18 65 28" fill="none" stroke="#fff0c4" stroke-width="2"/></g>`,
  sharingan: `<g ${S}>
    <circle cx="50" cy="52" r="34" fill="#e0453a" ${S}/>
    <circle cx="50" cy="52" r="19" fill="none" stroke="#591b25" stroke-width="2.5"/>
    <circle cx="50" cy="52" r="5" fill="#591b25"/>
    ${[0,120,240].map(a =>
      `<circle cx="${50+24*Math.cos(a*Math.PI/180)}" cy="${52+24*Math.sin(a*Math.PI/180)}" r="4" fill="#591b25"/>`
    ).join('')}</g>`,
  senzu: `<g ${S}>
    <path d="M24 66Q18 38 42 30Q64 20 78 42Q88 64 62 78Q38 90 24 66Z" fill="#8ccf58" ${S}/>
    <path d="M32 68Q48 40 70 38" fill="none" stroke="#d8ef9c" stroke-width="3" stroke-linecap="round"/>
    <path d="M47 52Q38 40 36 30M47 52Q64 44 75 48" fill="none" stroke="#4f9a4a" stroke-width="2"/></g>`,
  animeEye: `<g ${S}>
    <path d="M8 52Q50 8 92 52Q50 96 8 52Z" fill="#fff" ${S}/>
    <circle cx="50" cy="52" r="20" fill="#54a7dc" ${S}/>
    <circle cx="50" cy="52" r="11" fill="#182c43"/>
    <circle cx="43" cy="44" r="5" fill="#fff"/>
    <path d="M8 52Q50 8 92 52" fill="none" ${S}/></g>`,
  lightsaber: `<g ${S}>
    <path d="M50 12V72" stroke="#70e9ff" stroke-width="13" stroke-linecap="round" opacity=".3"/>
    <path d="M50 12V72" stroke="#b9f8ff" stroke-width="6" stroke-linecap="round"/>
    <path d="M50 12V72" stroke="#fff" stroke-width="2" stroke-linecap="round"/>
    <rect x="42" y="70" width="16" height="23" rx="3" fill="#9ca8b5" ${S}/>
    <rect x="40" y="76" width="20" height="5" fill="#454f5b" ${T}/>
    <rect x="44" y="84" width="12" height="3" fill="#e0453a" ${T}/>
    <path d="M46 94h8" ${T}/></g>`,
  blaster: `<g ${S}>
    <path d="M14 30H76L88 42H60V58H40V46H14Z" fill="#555f6d" ${S}/>
    <path d="M40 46H58V82H38V56Z" fill="#343c48" ${S}/>
    <rect x="16" y="34" width="40" height="5" fill="#9da9b7" ${T}/>
    <circle cx="76" cy="36" r="4" fill="#e0453a" ${T}/>
    <path d="M18 48h12" stroke="#aeb8c2" stroke-width="3"/></g>`,
  deathstar: `<g ${S}>
    <circle cx="50" cy="52" r="38" fill="#b9c3cf" ${S}/>
    <path d="M14 52H86M20 32H80M20 72H80" fill="none" stroke="#8b98a7" stroke-width="2"/>
    <circle cx="66" cy="34" r="10" fill="#8995a3" ${S}/>
    <circle cx="66" cy="34" r="6" fill="#dbe2e8"/>
    <path d="M50 14Q68 52 50 90" fill="none" stroke="#8995a3" stroke-width="2"/></g>`,
  bb8: `<g ${S}>
    <circle cx="50" cy="65" r="26" fill="#e9edf0" ${S}/>
    <path d="M30 54Q50 40 70 54M27 66H73M34 82Q50 70 66 82" fill="none" stroke="#e88c37" stroke-width="7"/>
    <circle cx="50" cy="25" r="15" fill="#e9edf0" ${S}/>
    <circle cx="50" cy="23" r="6" fill="#3b4858"/>
    <circle cx="38" cy="28" r="3" fill="#e88c37"/>
    <circle cx="64" cy="30" r="3" fill="#e88c37"/></g>`,
  spacehelmet: `<g ${S}>
    <path d="M18 60Q18 18 50 14Q82 18 82 60V76H18Z" fill="#dce5ed" ${S}/>
    <path d="M25 54Q25 26 50 24Q75 26 75 54Q75 68 50 70Q25 68 25 54Z" fill="#79b8d9" ${T}/>
    <path d="M18 64H82V78H18Z" fill="#a2afbd" ${S}/>
    <circle cx="40" cy="48" r="3" fill="#fff"/>
    <path d="M50 14V7M42 8H58" ${T}/></g>`,
  warpdrive: `<g ${S}>
    <path d="M10 50H90" stroke="#74c9f5" stroke-width="5" stroke-linecap="round"/>
    <path d="M20 35H80M25 65H75" stroke="#9adcf7" stroke-width="3" stroke-linecap="round"/>
    <path d="M50 15 64 50 50 85 36 50Z" fill="#e5edf5" ${S}/>
    <circle cx="50" cy="50" r="8" fill="#4ca7e0"/>
    <path d="M50 15V85" stroke="#fff" stroke-width="2"/></g>`,
  subaruHat: `<g ${S}>
    <path d="M16 58Q18 28 50 22Q82 28 84 58Z" fill="#e9f2f7" ${S}/>
    <path d="M16 58Q50 50 84 58L94 68Q50 82 6 68Z" fill="#398ec5" ${S}/>
    <path d="M25 48Q50 36 75 48" fill="none" stroke="#398ec5" stroke-width="5"/>
    <circle cx="50" cy="50" r="11" fill="#fff" ${S}/>
    <path d="M40 49Q42 40 50 42Q58 40 60 49L55 53 50 50 45 53Z" fill="#f4c83d" ${T}/>
    <circle cx="46" cy="48" r="1.5" fill="#333"/>
    <circle cx="54" cy="48" r="1.5" fill="#333"/>
    <path d="M47 54Q50 57 53 54" fill="none" stroke="#e78b25" stroke-width="2"/></g>`,
  duck: `<g ${S}>
    <ellipse cx="48" cy="62" rx="30" ry="23" fill="#fff1a8" ${S}/>
    <circle cx="67" cy="35" r="17" fill="#fff1a8" ${S}/>
    <path d="M79 34 98 40 79 45Z" fill="#f29a2e" ${T}/>
    <circle cx="72" cy="31" r="2.5" fill="#303030"/>
    <path d="M26 65Q10 52 16 42Q30 48 35 58" fill="#f6d35b" ${T}/>
    <path d="M38 82V92M58 82V92" stroke="#f29a2e" stroke-width="4" stroke-linecap="round"/></g>`,
  catEars: `<g ${S}>
    <path d="M14 50 22 10 48 34 76 10 86 50Z" fill="#343c4d" ${S}/>
    <path d="M22 38 26 20 40 36Z" fill="#f7a6c1"/>
    <path d="M60 36 76 20 80 38Z" fill="#f7a6c1"/>
    <path d="M18 52Q50 40 82 52" fill="none" stroke="#343c4d" stroke-width="8" stroke-linecap="round"/></g>`,
  vtuberMic: `<g ${S}>
    <rect x="37" y="12" width="26" height="48" rx="13" fill="#b8c5d5" ${S}/>
    <path d="M29 40V48Q29 78 50 78Q71 78 71 48V40" fill="none" ${S}/>
    <path d="M50 78V94M38 94H62" ${S}/>
    <path d="M42 24H58M42 32H58M42 40H58" stroke="#70869b" stroke-width="3"/>
    <circle cx="50" cy="50" r="4" fill="#e85d75"/></g>`,
  triforce: `<g ${S}>
    <path d="M50 8 26 48H74Z" fill="#f6c33b" ${S}/>
    <path d="M26 52 6 88H46Z" fill="#f6c33b" ${S}/>
    <path d="M74 52 54 88H94Z" fill="#f6c33b" ${S}/>
    <path d="M50 8 26 48H74Z" fill="none" stroke="#b98b27" stroke-width="2"/></g>`,
  masterSword: `<g ${S}>
    <path d="M50 5 61 62H39Z" fill="#c9e5f4" ${S}/>
    <path d="M50 5V62" stroke="#fff" stroke-width="3"/>
    <path d="M30 62H70L65 73H35Z" fill="#e7b83e" ${S}/>
    <rect x="44" y="72" width="12" height="22" rx="3" fill="#347aaf" ${S}/>
    <path d="M50 74V92" stroke="#dce9f1" stroke-width="2"/>
    <circle cx="50" cy="96" r="5" fill="#e7b83e" ${T}/></g>`,
  rupee: `<g ${S}>
    <path d="M50 6 82 50 50 94 18 50Z" fill="#48c6a1" ${S}/>
    <path d="M50 6 50 94M18 50H82" stroke="#d4fff1" stroke-width="2"/>
    <path d="M50 12 74 50 50 86 26 50Z" fill="none" stroke="#239b80" stroke-width="2"/></g>`,
  minecraftDiamond: `<g ${S}>
    <path d="M24 30H76L91 50 50 94 9 50Z" fill="#4bd8e9" ${S}/>
    <path d="M24 30 50 94 50 50 9 50ZM76 30 50 50 91 50Z" fill="#8df4fa" ${T}/>
    <path d="M24 30 34 50H66L76 30" fill="none" stroke="#c8ffff" stroke-width="3"/></g>`,
  minecraftCreeper: `<g ${S}>
    <rect x="18" y="12" width="64" height="64" fill="#67ad45" ${S}/>
    <rect x="30" y="30" width="14" height="14" fill="#243d28"/>
    <rect x="56" y="30" width="14" height="14" fill="#243d28"/>
    <path d="M44 46H56V58H64V70H36V58H44Z" fill="#243d28"/>
    <path d="M34 76V96M66 76V96" stroke="#243d28" stroke-width="9"/></g>`,
  minecraftPickaxe: `<g ${S}>
    <path d="M48 42 63 57 40 88 30 78Z" fill="#9b754b" ${S}/>
    <path d="M15 30 27 12H88L76 34H48L39 46H22Z" fill="#61cfe1" ${S}/>
    <path d="M27 12 48 30M76 34 88 12" fill="none" stroke="#b4f7ff" stroke-width="3"/></g>`,
  oneRing: `<g ${S}>
    <ellipse cx="50" cy="56" rx="34" ry="22" fill="none" stroke="#e4b94f" stroke-width="11"/>
    <ellipse cx="50" cy="56" rx="34" ry="22" fill="none" stroke="#fff0a6" stroke-width="3"/>
    <path d="M34 51Q50 42 66 51" fill="none" stroke="#fff3ba" stroke-width="2"/></g>`,
  wizardWand: `<g ${S}>
    <path d="M25 84 75 16" stroke="#79502f" stroke-width="8" stroke-linecap="round"/>
    <path d="M25 84 75 16" stroke="#c18a55" stroke-width="3" stroke-linecap="round"/>
    <path d="M74 10 78 2 82 10 90 14 82 18 78 26 74 18 66 14Z" fill="#f6d35b" ${T}/>
    <circle cx="78" cy="14" r="3" fill="#fff"/></g>`,
  pokeberry: `<g ${S}>
    <path d="M50 88Q18 72 26 43Q34 17 50 27Q66 17 74 43Q82 72 50 88Z" fill="#e0453a" ${S}/>
    <path d="M50 30Q38 12 22 18Q28 35 48 37" fill="#65a84d" ${T}/>
    <path d="M50 30Q62 12 78 18Q72 35 52 37" fill="#65a84d" ${T}/>
    <circle cx="40" cy="49" r="4" fill="#fff" opacity=".7"/></g>`,
  pixelMushroom: `<g ${S}>
    <path d="M20 50V34H28V26H40V18H60V26H72V34H80V50Z" fill="#e0453a" ${S}/>
    <rect x="30" y="30" width="10" height="10" fill="#fff"/>
    <rect x="58" y="30" width="10" height="10" fill="#fff"/>
    <path d="M35 50H65V86H35Z" fill="#f4e5d0" ${S}/>
    <rect x="39" y="60" width="7" height="7" fill="#d9a98a"/>
    <rect x="54" y="72" width="7" height="7" fill="#d9a98a"/></g>`,
  dndPotion: `<g ${S}>
    <path d="M42 12H58V38Q80 54 76 78Q72 96 50 96Q28 96 24 78Q20 54 42 38Z" fill="#c9e4f5" ${S}/>
    <rect x="40" y="8" width="20" height="9" rx="2" fill="#a9784b" ${T}/>
    <path d="M27 68Q50 60 73 68Q78 94 50 94Q22 94 27 68Z" fill="#8a5bd4" ${T}/>
    <circle cx="39" cy="77" r="3" fill="#fff" opacity=".7"/>
    <circle cx="60" cy="82" r="2" fill="#fff" opacity=".7"/></g>`,
  kamehouse: `<g ${S}><path d="M14 48 50 20 86 48V88H14Z" fill="#f6d9a8" ${S}/><path d="M8 50 50 12 92 50Z" fill="#e85d75" ${S}/><rect x="38" y="62" width="24" height="26" fill="#7cc4e8" ${T}/><rect x="20" y="58" width="12" height="12" fill="#bfe3f0" ${T}/><path d="M8 90H92" ${S}/><circle cx="76" cy="30" r="5" fill="#f6c33b" ${T}/></g>`,
  kunai: `<g ${S}><path d="M50 8Q38 30 50 48Q62 30 50 8Z" fill="#c9d3dc" ${S}/><path d="M50 48V82" stroke="#6b3d1c" stroke-width="8" stroke-linecap="round"/><path d="M50 48V82" stroke="#c98d55" stroke-width="3"/><circle cx="50" cy="90" r="8" fill="none" ${S}/></g>`,
  mangabook: `<g ${S}><path d="M12 18Q32 10 50 24V90Q30 76 12 84Z" fill="#fff" ${S}/><path d="M88 18Q68 10 50 24V90Q70 76 88 84Z" fill="#f3f0e8" ${S}/><path d="M50 24V90" ${T}/><path d="M20 34h22M20 42h18M58 34h22M58 42h18" ${T}/><circle cx="32" cy="60" r="9" fill="#e85d75" ${T}/><path d="M60 66l10-12 10 12Z" fill="#7cc4e8" ${T}/></g>`,
  animehair: `<g ${S}><path d="M18 78Q8 34 34 16Q50 2 66 16Q94 30 82 78L72 62 66 90 52 64 38 92 32 62Z" fill="#f2c33b" ${S}/><path d="M28 48Q42 36 50 48Q62 34 76 48" fill="none" stroke="#fff0a0" stroke-width="4" stroke-linecap="round"/><path d="M38 26 48 42M62 20 56 42" ${T}/></g>`,
  pikachutail: `<g ${S}><path d="M28 94 40 72 30 58 48 48 40 30 58 18 58 38 76 48 66 62 80 76 66 94Z" fill="#f6c33b" ${S}/><path d="M58 18 78 8 78 30 58 38Z" fill="#8a5a30" ${T}/><path d="M42 70 62 62" fill="none" ${T}/></g>`,
  pokedex: `<g ${S}><rect x="22" y="8" width="56" height="86" rx="7" fill="#e0453a" ${S}/><rect x="30" y="22" width="40" height="34" rx="3" fill="#bfe3f0" ${T}/><circle cx="50" cy="39" r="9" fill="#fff" ${T}/><circle cx="50" cy="39" r="4" fill="#e0453a"/><circle cx="34" cy="68" r="3" fill="#f6c33b"/><path d="M44 68H66M34 80H66" ${T}/><circle cx="50" cy="14" r="2" fill="#fff"/></g>`,
  berry: `<g ${S}><path d="M50 36Q20 32 18 62Q18 92 50 94Q82 92 82 62Q80 32 50 36Z" fill="#e85d75" ${S}/><path d="M50 38Q38 18 24 22Q34 36 50 38Q62 16 78 22Q66 36 50 38Z" fill="#6dbb5a" ${T}/><path d="M50 38V28" ${T}/><circle cx="36" cy="58" r="3" fill="#fff" opacity=".7"/></g>`,
  nintendostar: `<g ${S}><path d="M50 6 61 36 94 36 68 56 78 90 50 70 22 90 32 56 6 36 39 36Z" fill="#f6c33b" ${S}/><circle cx="42" cy="48" r="3" fill="#3a2a1e"/><circle cx="58" cy="48" r="3" fill="#3a2a1e"/><path d="M44 58Q50 64 56 58" fill="none" ${T}/></g>`,
  minecrafttnt: `<g ${S}><rect x="16" y="20" width="68" height="70" fill="#e0453a" ${S}/><rect x="16" y="34" width="68" height="30" fill="#fff" ${T}/><path d="M26 42h48M26 56h48" stroke="#e0453a" stroke-width="3"/><text x="50" y="55" font-size="17" font-family="monospace" font-weight="bold" text-anchor="middle" fill="#e0453a">TNT</text><path d="M50 20V8" ${S}/><path d="M50 8l8-4" stroke="#f6c33b" stroke-width="4"/></g>`,
  spaceship: `<g ${S}><path d="M50 8Q78 28 70 76H30Q22 28 50 8Z" fill="#c9d3dc" ${S}/><circle cx="50" cy="42" r="10" fill="#7cc4e8" ${T}/><path d="M30 60 12 82 34 78ZM70 60 88 82 66 78Z" fill="#e0453a" ${S}/><path d="M42 76 50 98 58 76Z" fill="#f6c33b" ${T}/><path d="M50 8V22" ${T}/></g>`,
  headphones: `<g ${S}><path d="M18 58V44Q18 12 50 12Q82 12 82 44V58" fill="none" stroke="#3a3a3a" stroke-width="9" stroke-linecap="round"/><rect x="10" y="48" width="20" height="34" rx="7" fill="#7cc4e8" ${S}/><rect x="70" y="48" width="20" height="34" rx="7" fill="#e85d75" ${S}/><path d="M18 56v18M82 56v18" ${T}/></g>`,
  sortinghat: `<g ${S}><path d="M12 82Q50 66 88 82Q90 94 50 94Q10 94 12 82Z" fill="#6b4b35" ${S}/><path d="M26 78Q34 48 40 20Q48 2 70 12Q56 20 62 42Q66 64 78 78Z" fill="#795a3e" ${S}/><path d="M34 58Q48 52 62 58" fill="none" stroke="#b5824f" stroke-width="4"/><path d="M40 32q8 4 14 0M52 42q8-4 14 0" fill="none" ${T}/></g>`,
  goldensnitch: `<g ${S}><circle cx="50" cy="50" r="17" fill="#f6c33b" ${S}/><path d="M34 46Q12 20 8 38Q12 58 34 54M66 46Q88 20 92 38Q88 58 66 54" fill="#fff" stroke="#c9d3dc" stroke-width="2.5" stroke-linejoin="round"/><path d="M50 33V67M36 50H64" ${T}/><circle cx="44" cy="44" r="3" fill="#fff"/></g>`,
  hogwartsletter: `<g ${S}><rect x="16" y="22" width="68" height="60" fill="#f3d9b1" ${S}/><path d="M16 22 50 52 84 22" fill="#ead0a4" ${S}/><circle cx="50" cy="56" r="10" fill="#e0453a" ${T}/><path d="M44 56h12M50 50v12" stroke="#f6c33b" stroke-width="2.5"/><path d="M26 70h48" stroke="#b5824f" stroke-width="2"/></g>`,
  elvenleaf: `<g ${S}><path d="M50 8Q88 26 78 62Q68 88 24 94Q12 50 50 8Z" fill="#8fc75a" ${S}/><path d="M50 8Q46 52 24 94M50 8Q58 42 78 62M50 38 34 48M48 58 66 54M38 76 58 70" fill="none" stroke="#4f8a45" stroke-width="2.5"/><circle cx="50" cy="8" r="3" fill="#f6c33b"/></g>`,
  hobbitpipe: `<g ${S}><path d="M18 72Q18 54 36 54H62Q76 54 76 66Q76 76 62 76H36" fill="none" stroke="#9a6a44" stroke-width="10" stroke-linecap="round"/><path d="M62 54V30Q62 20 74 20H82Q90 20 90 32V54" fill="#b5824f" ${S}/><path d="M82 20Q94 8 86 4" fill="none" stroke="#9fb5c8" stroke-width="3" stroke-linecap="round"/><path d="M18 72H36" ${T}/></g>`,
  spidermanMask: `<g ${S}><path d="M50 10Q15 10 18 48Q20 82 50 92Q80 82 82 48Q85 10 50 10Z" fill="#e0443e" ${S}/><path d="M50 12V88M20 42Q50 50 80 42M26 24 50 42 74 24M26 70 50 52 74 70" fill="none" ${T}/><path d="M24 48Q38 36 48 50Q36 62 24 48ZM76 48Q62 36 52 50Q64 62 76 48Z" fill="#fff" ${S}/></g>`,
  batSignal: `<g ${S}><path d="M50 10 58 34 86 24 72 48 90 66 62 64 50 90 38 64 10 66 28 48 14 24 42 34Z" fill="#f6c33b" ${S}/><path d="M30 49Q38 37 48 46Q50 48 50 50Q52 48 54 46Q64 37 70 49Q72 62 50 72Q28 62 30 49Z" fill="#292929"/></g>`,
  captainShield: `<g ${S}><circle cx="50" cy="50" r="42" fill="#d9433d" ${S}/><circle cx="50" cy="50" r="30" fill="#fff" ${T}/><circle cx="50" cy="50" r="19" fill="#2773b9" ${T}/><path d="M50 34 54 45 66 45 56 52 60 64 50 57 40 64 44 52 34 45 46 45Z" fill="#fff"/></g>`,
  ironManHelmet: `<g ${S}><path d="M22 20 50 8 78 20 84 58 50 92 16 58Z" fill="#c83c35" ${S}/><path d="M34 30 50 20 66 30 72 60 50 78 28 60Z" fill="#e8b33e" ${T}/><path d="M29 46 45 43 41 52 29 54ZM71 46 55 43 59 52 71 54Z" fill="#9de5f2"/><path d="M38 66H62" ${T}/></g>`,
  wonderWomanTiara: `<g ${S}><path d="M14 68Q50 90 86 68L78 38 50 50 22 38Z" fill="#e7b33c" ${S}/><path d="M50 12 58 42 50 54 42 42Z" fill="#e0443e" ${T}/><circle cx="50" cy="29" r="5" fill="#fff"/></g>`,
  greenLantern: `<g ${S}><path d="M35 18H65L72 34 65 82H35L28 34Z" fill="#4a9c60" ${S}/><path d="M35 40H65V68H35Z" fill="#fff" ${T}/><circle cx="50" cy="54" r="10" fill="#4a9c60"/><path d="M50 10V18" ${S}/></g>`,
  deathNote: `<g ${S}><path d="M20 10H80V90H20Z" fill="#242424" ${S}/><path d="M28 18H72V82H28Z" fill="#292929" ${T}/><text x="50" y="49" text-anchor="middle" font-size="12" font-family="serif" fill="#eee">DEATH</text><text x="50" y="64" text-anchor="middle" font-size="12" font-family="serif" fill="#eee">NOTE</text></g>`,
  attackTitanKey: `<g ${S}><circle cx="50" cy="50" r="20" fill="none" stroke="#c8a65a" stroke-width="7"/><path d="M50 70V94M50 80H68V90H50" ${S}/><path d="M50 12V30M40 20H60" ${T}/></g>`,
  alchemyCircle: `<g ${S}><circle cx="50" cy="50" r="39" fill="none" stroke="#c95b4c" stroke-width="2.5"/><circle cx="50" cy="50" r="29" fill="none" stroke="#c95b4c" stroke-width="2"/><path d="M50 12 84 70H16Z M16 30H84 M28 70 72 30" fill="none" stroke="#c95b4c" stroke-width="2"/><circle cx="50" cy="50" r="7" fill="none" stroke="#c95b4c" stroke-width="2"/></g>`,
  nezukoBamboo: `<g ${S}><rect x="25" y="15" width="50" height="70" rx="8" fill="#77a65b" ${S}/><path d="M25 32H75M25 58H75" ${T}/><path d="M30 15 70 85M70 15 30 85" stroke="#d9e5bd" stroke-width="3"/><path d="M30 50H70" stroke="#e6c6a0" stroke-width="8"/></g>`,
  narutoHeadband: `<g ${S}><path d="M10 38Q50 20 90 38L86 65Q50 50 14 65Z" fill="#272d36" ${S}/><rect x="32" y="32" width="36" height="29" rx="5" fill="#b6c3cc" ${T}/><path d="M43 44Q55 34 60 45Q55 54 45 49Q55 49 56 43" fill="none" stroke="#4b555f" stroke-width="2.5"/></g>`,
  gundamHead: `<g ${S}><path d="M25 28 50 10 75 28 70 76 50 91 30 76Z" fill="#e9e9e9" ${S}/><path d="M25 30 12 10 37 22M75 30 88 10 63 22" fill="#e9c23c" ${S}/><path d="M31 43 69 43 65 58 35 58Z" fill="#2779b8" ${T}/><path d="M50 57V80M38 70H62" ${T}/><path d="M44 22 50 34 56 22" fill="#e0443e"/></g>`,
  gameboy: `<g ${S}><rect x="20" y="8" width="60" height="84" rx="7" fill="#a7a3b5" ${S}/><rect x="27" y="18" width="46" height="34" rx="3" fill="#647d6b" ${T}/><path d="M36 68H49V74H36ZM31 63V79H37" fill="#333" ${S}/><circle cx="64" cy="70" r="6" fill="#bc4b5a"/><circle cx="54" cy="82" r="4" fill="#555"/></g>`,
  pacman: `<g ${S}><path d="M50 50 85 28A40 40 0 1 0 85 72Z" fill="#f6d33c" ${S}/><circle cx="55" cy="29" r="4" fill="#222"/></g>`,
  spaceInvader: `<g ${S}><path d="M22 24H38V14H46V24H54V14H62V24H78V38H86V62H70V72H60V62H40V72H30V62H14V38H22Z" fill="#66b86d" ${S}/><path d="M30 38H38M62 38H70" stroke="#222" stroke-width="5"/><path d="M30 72V84M70 72V84" ${T}/></g>`,
  sonicRing: `<g ${S}><circle cx="50" cy="50" r="34" fill="none" stroke="#f6c33b" stroke-width="12"/><circle cx="50" cy="50" r="21" fill="none" stroke="#ffe99b" stroke-width="3"/></g>`,
  triforceBlock: `<g ${S}><path d="M50 10 72 48H28Z M28 48 50 86H6Z M72 48 94 86H50Z" fill="#e9c23c" ${S}/><path d="M50 10 72 48H28Z" fill="#f5d76e"/><path d="M28 48 50 86H6Z" fill="#e3b83c"/><path d="M72 48 94 86H50Z" fill="#f0cc53"/></g>`,
  portalGun: `<g ${S}><path d="M25 30 75 30 82 58 18 58Z" fill="#d6dce2" ${S}/><rect x="40" y="58" width="20" height="28" rx="5" fill="#6f7d8d" ${S}/><circle cx="50" cy="42" r="13" fill="#f0a4e7" ${T}/><path d="M20 24 34 30M80 24 66 30" ${T}/></g>`,
  arcadeStick: `<g ${S}><rect x="15" y="26" width="70" height="60" rx="8" fill="#383b4a" ${S}/><rect x="25" y="36" width="50" height="28" rx="3" fill="#5b8eab" ${T}/><path d="M38 72V58" stroke="#dce2e7" stroke-width="5" stroke-linecap="round"/><circle cx="38" cy="55" r="7" fill="#e0443e"/><circle cx="62" cy="72" r="6" fill="#e0443e"/><circle cx="76" cy="72" r="6" fill="#f1c342"/></g>`,
  tardis: `<g ${S}><rect x="26" y="8" width="48" height="84" fill="#315c99" ${S}/><rect x="33" y="28" width="34" height="55" fill="#e9edf2" ${T}/><path d="M50 28V83M33 55H67M33 38H67M33 70H67" stroke="#315c99" stroke-width="3"/><rect x="44" y="12" width="12" height="8" fill="#dcecf7" ${T}/><rect x="31" y="4" width="38" height="6" fill="#242a35" ${S}/><circle cx="50" cy="23" r="2" fill="#f6d33c"/></g>`,
  fluxCapacitor: `<g ${S}><path d="M25 18H75V82H25Z" fill="#dce3e9" ${S}/><path d="M50 18V35L32 55M50 35 68 55M50 35V66" fill="none" stroke="#e0443e" stroke-width="5" stroke-linecap="round"/><path d="M32 55V70M68 55V70M50 66V78" stroke="#e0443e" stroke-width="5"/><circle cx="50" cy="35" r="5" fill="#f6c33b"/></g>`,
  starTrekBadge: `<g ${S}><path d="M50 8 88 30 75 85H25L12 30Z" fill="#e9c23c" ${S}/><path d="M50 23 68 40 50 72 32 40Z" fill="#fff" ${T}/><path d="M50 31V62" stroke="#c5a342" stroke-width="3"/></g>`,
  alienEgg: `<g ${S}><path d="M50 8Q83 14 78 58Q74 90 50 94Q26 90 22 58Q17 14 50 8Z" fill="#a3b78a" ${S}/><path d="M28 42Q50 30 72 42M25 58Q50 46 75 58M34 76Q50 68 66 76" fill="none" stroke="#526c51" stroke-width="3"/><path d="M50 8V28" ${T}/></g>`,
  droid: `<g ${S}><circle cx="50" cy="50" r="34" fill="#dce1e6" ${S}/><path d="M20 42H80M24 59H76" ${T}/><circle cx="50" cy="30" r="10" fill="#4184a8" ${T}/><circle cx="34" cy="50" r="5" fill="#e0443e"/><circle cx="66" cy="50" r="5" fill="#e9c23c"/><path d="M38 76 30 90M62 76 70 90" ${T}/></g>`,
  pokeballPlus: `<g ${S}><circle cx="50" cy="50" r="38" fill="#fff" ${S}/><path d="M12 50H88A38 38 0 0 1 12 50Z" fill="#e0443e"/><path d="M12 50H88" stroke="#333" stroke-width="5"/><circle cx="50" cy="50" r="11" fill="#fff" stroke="#333" stroke-width="4"/></g>`,
  potionFlask: `<g ${S}><path d="M39 10H61V32L78 68Q84 88 64 90H36Q16 88 22 68L39 32Z" fill="#d6e5ed" ${S}/><path d="M30 64Q50 54 70 64L78 79Q75 88 64 88H36Q24 88 22 79Z" fill="#8e65c6"/><path d="M39 10H61M39 24H61" ${T}/><path d="M42 73Q50 67 58 73" fill="none" stroke="#d9c5fa" stroke-width="3"/></g>`,
  spellbook: `<g ${S}><path d="M18 15H75Q84 15 84 25V86H24Q18 86 18 78Z" fill="#694c9c" ${S}/><path d="M24 24H76V78H24Z" fill="#f3e6c4" ${T}/><path d="M50 34 55 47 68 52 55 57 50 70 45 57 32 52 45 47Z" fill="#b38cdb"/><path d="M26 78H80" ${T}/></g>`,
  mimicChest: `<g ${S}><rect x="15" y="42" width="70" height="43" rx="7" fill="#8e5937" ${S}/><path d="M15 42Q15 15 50 15Q85 15 85 42Z" fill="#b47a47" ${S}/><path d="M15 42H85M50 42V85" ${T}/><path d="M35 55 42 62 50 55 58 62 65 55" fill="none" stroke="#fff" stroke-width="3"/><path d="M35 74 42 68 50 74 58 68 65 74" fill="none" stroke="#fff" stroke-width="3"/></g>`,
  crystalBall: `<g ${S}><circle cx="50" cy="45" r="33" fill="#9a8bc8" ${S}/><path d="M28 50Q38 20 61 26Q78 30 72 53Q62 74 40 67Z" fill="#d7d0f5" opacity=".65"/><path d="M28 77H72L82 89H18Z" fill="#8c684c" ${S}/><circle cx="40" cy="38" r="5" fill="#fff" opacity=".7"/></g>`,
  dragonEgg: `<g ${S}><path d="M50 8Q83 30 76 66Q72 92 50 94Q28 92 24 66Q17 30 50 8Z" fill="#4b8eaa" ${S}/><path d="M50 12 42 34 55 43 38 60 50 88M50 12 60 30 48 43 64 59 50 88" fill="none" stroke="#c3e0e7" stroke-width="3"/><path d="M28 48 40 44M60 44 72 48" ${T}/></g>`,
  treasureMap: `<g ${S}><path d="M15 20 35 12 65 20 85 12V80L65 88 35 80 15 88Z" fill="#e7c58d" ${S}/><path d="M35 12V80M65 20V88" ${T}/><path d="M28 48Q40 30 54 50T72 45" fill="none" stroke="#9a7040" stroke-width="3" stroke-dasharray="4 3"/><path d="M55 54 62 40 69 54Z" fill="#e0443e"/></g>`,
  spiderWeb: `<g ${S}><path d="M50 10V90 M10 50H90 M22 22L78 78 M78 22L22 78 M50 10L22 22L10 50L22 78L50 90L78 78L90 50L78 22Z M50 10L50 50L78 22 M90 50L50 50L78 78 M50 90L50 50L22 78 M10 50L50 50L22 22" ${T}/></g>`,
  superheroEmblem: `<g ${S}><path d="M50 10L88 25L82 70L50 90L18 70L12 25Z" ${T}/><path d="M50 25L58 43L77 43L62 55L68 75L50 63L32 75L38 55L23 43L42 43Z" ${T}/></g>`,
  comicBubble: `<g ${S}><path d="M15 18Q15 10 25 10H75Q85 10 85 20V62Q85 72 75 72H45L25 90V72H25Q15 72 15 62Z" ${T}/><path d="M35 40L43 28L50 42L58 28L66 40" ${T}/></g>`,
  kryptonite: `<g ${S}><path d="M50 8L76 25L85 57L60 88L28 80L12 50L24 20Z" ${T}/><path d="M50 8L48 47L85 57 M48 47L28 80 M48 47L12 50" ${T}/></g>`,
  sailorMoonCompact: `<g ${S}><circle cx="50" cy="50" r="34" ${T}/><path d="M50 16V84 M16 50H84 M27 27L73 73 M73 27L27 73" ${T}/><path d="M50 30L55 43L69 44L58 53L62 67L50 59L38 67L42 53L31 44L45 43Z" ${T}/></g>`,
  kunaiStar: `<g ${S}><path d="M50 10L59 37L87 25L68 50L87 75L59 63L50 90L41 63L13 75L32 50L13 25L41 37Z" ${T}/><circle cx="50" cy="50" r="8" ${T}/></g>`,
  mangaPanel: `<g ${S}><rect x="14" y="10" width="72" height="80" rx="3" ${T}/><path d="M14 52H86 M50 10V52 M50 52L35 90 M50 52L86 70" ${T}/><circle cx="32" cy="30" r="9" ${T}/><path d="M60 25L77 18 M60 34L78 29 M60 43L76 40" ${T}/></g>`,
  animeSparkles: `<g ${S}><path d="M50 8L57 39L88 50L57 57L50 88L43 57L12 50L43 39Z" ${T}/><path d="M78 10L82 23L95 27L82 31L78 44L74 31L61 27L74 23Z M20 68L24 78L34 82L24 86L20 96L16 86L6 82L16 78Z" ${T}/></g>`,
  nintendoController: `<g ${S}><path d="M22 35Q10 35 10 52L14 75Q17 88 28 80L42 65H58L72 80Q83 88 86 75L90 52Q90 35 78 35Z" ${T}/><path d="M28 45V63 M19 54H37" ${T}/><circle cx="68" cy="49" r="4" ${T}/><circle cx="78" cy="60" r="4" ${T}/></g>`,
  pixelHeart: `<g ${S}><path d="M25 20H40V30H50V20H75V35H85V60H75V75H60V85H40V75H25V60H15V35H25Z" ${T}/></g>`,
  tetrisBlock: `<g ${S}><rect x="15" y="15" width="25" height="25" ${T}/><rect x="40" y="15" width="25" height="25" ${T}/><rect x="65" y="15" width="25" height="25" ${T}/><rect x="40" y="40" width="25" height="25" ${T}/></g>`,
  sonicShoes: `<g ${S}><path d="M15 58Q30 58 40 40L54 48Q64 58 83 58Q91 58 90 72H15Z" ${T}/><path d="M35 68H80 M45 52L57 59 M40 40L53 45" ${T}/></g>`,
  rubiksCube: `<g ${S}><path d="M50 10L88 30V72L50 92L12 72V30Z" ${T}/><path d="M50 10V92 M12 30L88 72 M88 30L12 72 M12 51L50 71L88 51" ${T}/></g>`,
  hologram: `<g ${S}><path d="M50 12L20 72H80Z" ${T}/><path d="M20 72L50 88L80 72 M32 54H68 M38 40H62" ${T}/><circle cx="50" cy="30" r="6" ${T}/></g>`,
  satellite: `<g ${S}><rect x="38" y="38" width="24" height="24" rx="4" ${T}/><path d="M38 44L20 26L10 36L28 54 M62 56L80 74L90 64L72 46 M50 38V20 M50 62V80" ${T}/><path d="M10 20L20 10L30 20L20 30Z M70 80L80 70L90 80L80 90Z" ${T}/></g>`,
  robotAntenna: `<g ${S}><rect x="20" y="28" width="60" height="55" rx="12" ${T}/><path d="M50 28V15 M42 15H58" ${T}/><circle cx="38" cy="50" r="5" ${T}/><circle cx="62" cy="50" r="5" ${T}/><path d="M38 68H62" ${T}/></g>`,
  blackHole: `<g ${S}><ellipse cx="50" cy="50" rx="40" ry="18" transform="rotate(-25 50 50)" ${T}/><ellipse cx="50" cy="50" rx="17" ry="29" transform="rotate(-25 50 50)" ${T}/><circle cx="50" cy="50" r="12" ${T}/></g>`,
  cyberChip: `<g ${S}><rect x="25" y="25" width="50" height="50" rx="6" ${T}/><rect x="37" y="37" width="26" height="26" ${T}/><path d="M37 10V25 M50 10V25 M63 10V25 M37 75V90 M50 75V90 M63 75V90 M10 37H25 M10 50H25 M10 63H25 M75 37H90 M75 50H90 M75 63H90" ${T}/></g>`,
  fairyWings: `<g ${S}><path d="M48 48Q10 5 15 50Q18 75 48 53 M52 48Q90 5 85 50Q82 75 52 53 M48 55Q20 45 25 80Q35 92 49 60 M52 55Q80 45 75 80Q65 92 51 60" ${T}/><path d="M50 35V75 M44 42L50 50L56 42" ${T}/></g>`,
  wizardHat: `<g ${S}><path d="M20 78Q50 65 80 78L88 86H12Z" ${T}/><path d="M30 73L50 12L72 73Z" ${T}/><path d="M42 48L58 48 M50 35L54 42L62 43L56 48L58 56L50 52L43 56L45 48L39 43L47 42Z" ${T}/></g>`,
  dragonClaw: `<g ${S}><path d="M20 80Q25 60 35 45L45 20L52 42L62 15L67 44L80 28L78 55Q75 75 55 85Z" ${T}/><path d="M35 45L45 55L55 48L67 55L78 55" ${T}/></g>`,
  enchantedKey: `<g ${S}><circle cx="30" cy="35" r="18" ${T}/><circle cx="30" cy="35" r="7" ${T}/><path d="M45 48L82 85 M65 68L75 58 M75 78L85 68" ${T}/><path d="M30 5V13 M5 35H13 M30 57V65 M52 35H60" ${T}/></g>`,
  crystalSword: `<g ${S}><path d="M50 8L68 38L50 70L32 38Z" ${T}/><path d="M50 8V70 M32 38H68 M50 70V88 M35 88H65 M42 78L58 78" ${T}/></g>`,
  filmReel: `<g ${S}><circle cx="50" cy="50" r="38" ${T}/><circle cx="50" cy="50" r="12" ${T}/><circle cx="50" cy="25" r="8" ${T}/><circle cx="72" cy="42" r="8" ${T}/><circle cx="64" cy="70" r="8" ${T}/><circle cx="35" cy="72" r="8" ${T}/><circle cx="27" cy="42" r="8" ${T}/></g>`,
  clapperboard: `<g ${S}><path d="M15 35H85V85H15Z" ${T}/><path d="M15 35L20 15H90L85 35Z" ${T}/><path d="M30 15L40 35 M55 15L65 35 M80 15L90 35 M25 55H75 M25 68H60" ${T}/></g>`,
  retroCassette: `<g ${S}><rect x="10" y="22" width="80" height="56" rx="8" ${T}/><rect x="22" y="32" width="56" height="23" rx="4" ${T}/><circle cx="36" cy="44" r="7" ${T}/><circle cx="64" cy="44" r="7" ${T}/><path d="M30 68H70 M40 78L45 68 M60 78L55 68" ${T}/></g>`,
  vinylRecord: `<g ${S}><circle cx="50" cy="50" r="39" ${T}/><circle cx="50" cy="50" r="25" ${T}/><circle cx="50" cy="50" r="8" ${T}/><path d="M50 11V25 M75 50H89 M50 75V89 M11 50H25" ${T}/></g>`,
  mysteryBox: `<g ${S}><path d="M15 32L50 12L85 32V75L50 90L15 75Z" ${T}/><path d="M15 32L50 52L85 32 M50 52V90 M35 22L68 42 M50 52L68 42" ${T}/><path d="M50 58V72 M50 78V80" ${T}/></g>`,
  // ───── lunar new year: the animal of the year, on a red paper plaque ─────
  zrat: `<path d="M50 78V98" stroke="#8a5a30" stroke-width="5" stroke-linecap="round"/><path d="M50 2V10" ${S}/><circle cx="50" cy="44" r="34" fill="#e0453a" ${S}/><circle cx="50" cy="44" r="28" fill="none" stroke="#f6d35b" stroke-width="2"/><path d="M30 54Q30 38 48 38Q60 38 66 46L74 48 68 52Q64 58 52 58H34Z" fill="#f6d35b"/><circle cx="58" cy="38" r="5" fill="#f6d35b"/><circle cx="66" cy="47" r="1.6" fill="#e0453a"/><path d="M32 54Q22 56 24 46Q26 38 34 40" fill="none" stroke="#f6d35b" stroke-width="2.4" stroke-linecap="round"/><path d="M50 78 44 92M50 78 50 94M50 78 56 92" stroke="#f6c33b" stroke-width="2.4" stroke-linecap="round"/>`,
  zox: `<path d="M50 78V98" stroke="#8a5a30" stroke-width="5" stroke-linecap="round"/><path d="M50 2V10" ${S}/><circle cx="50" cy="44" r="34" fill="#e0453a" ${S}/><circle cx="50" cy="44" r="28" fill="none" stroke="#f6d35b" stroke-width="2"/><path d="M26 40H62Q70 40 72 46L76 52 70 56H64V64H58V56H38V64H32V56Q24 54 26 40Z" fill="#f6d35b"/><path d="M64 40Q62 32 56 32M70 40Q74 32 80 34" fill="none" stroke="#f6d35b" stroke-width="3" stroke-linecap="round"/><path d="M26 42 20 50" stroke="#f6d35b" stroke-width="2.4" stroke-linecap="round"/><path d="M50 78 44 92M50 78 50 94M50 78 56 92" stroke="#f6c33b" stroke-width="2.4" stroke-linecap="round"/>`,
  ztiger: `<path d="M50 78V98" stroke="#8a5a30" stroke-width="5" stroke-linecap="round"/><path d="M50 2V10" ${S}/><circle cx="50" cy="44" r="34" fill="#e0453a" ${S}/><circle cx="50" cy="44" r="28" fill="none" stroke="#f6d35b" stroke-width="2"/><path d="M24 44Q26 36 36 36H60L66 30 68 36Q76 38 76 46Q74 52 66 52V62H60V54H40V62H34V54Q24 54 24 44Z" fill="#f6d35b"/><path d="M40 38 42 48M48 37 50 48M56 38 58 48" stroke="#e0453a" stroke-width="2.4" stroke-linecap="round"/><path d="M24 44Q16 40 18 30" fill="none" stroke="#f6d35b" stroke-width="3" stroke-linecap="round"/><circle cx="70" cy="42" r="1.6" fill="#e0453a"/><path d="M50 78 44 92M50 78 50 94M50 78 56 92" stroke="#f6c33b" stroke-width="2.4" stroke-linecap="round"/>`,
  zrabbit: `<path d="M50 78V98" stroke="#8a5a30" stroke-width="5" stroke-linecap="round"/><path d="M50 2V10" ${S}/><circle cx="50" cy="44" r="34" fill="#e0453a" ${S}/><circle cx="50" cy="44" r="28" fill="none" stroke="#f6d35b" stroke-width="2"/><path d="M30 56Q26 44 38 40Q50 36 60 42Q70 40 72 48Q72 56 62 58Z" fill="#f6d35b"/><path d="M64 42Q60 22 66 18Q70 24 68 42ZM68 42Q72 24 78 24Q78 32 72 44Z" fill="#f6d35b"/><circle cx="28" cy="50" r="4" fill="#f6d35b"/><circle cx="68" cy="48" r="1.6" fill="#e0453a"/><path d="M50 78 44 92M50 78 50 94M50 78 56 92" stroke="#f6c33b" stroke-width="2.4" stroke-linecap="round"/>`,
  zdragon: `<path d="M50 78V98" stroke="#8a5a30" stroke-width="5" stroke-linecap="round"/><path d="M50 2V10" ${S}/><circle cx="50" cy="44" r="34" fill="#e0453a" ${S}/><circle cx="50" cy="44" r="28" fill="none" stroke="#f6d35b" stroke-width="2"/><path d="M22 54Q30 36 40 46Q48 56 56 42Q62 32 70 34L78 32 74 38Q78 42 72 44Q66 44 62 50Q54 62 44 54Q36 46 30 58Z" fill="#f6d35b"/><path d="M38 44 40 38 43 44M52 46 55 40 57 46" fill="#f6d35b"/><circle cx="72" cy="37" r="1.5" fill="#e0453a"/><path d="M78 34Q84 30 82 26" fill="none" stroke="#f6d35b" stroke-width="2" stroke-linecap="round"/><path d="M50 78 44 92M50 78 50 94M50 78 56 92" stroke="#f6c33b" stroke-width="2.4" stroke-linecap="round"/>`,
  zsnake: `<path d="M50 78V98" stroke="#8a5a30" stroke-width="5" stroke-linecap="round"/><path d="M50 2V10" ${S}/><circle cx="50" cy="44" r="34" fill="#e0453a" ${S}/><circle cx="50" cy="44" r="28" fill="none" stroke="#f6d35b" stroke-width="2"/><path d="M24 58Q36 64 44 56Q50 48 40 44Q30 40 38 32Q46 26 58 30Q68 34 66 42" fill="none" stroke="#f6d35b" stroke-width="7" stroke-linecap="round"/><ellipse cx="67" cy="44" rx="7" ry="5" fill="#f6d35b"/><path d="M73 46 78 48M78 48 80 46M78 48 80 50" stroke="#f6d35b" stroke-width="1.6"/><circle cx="68" cy="42" r="1.4" fill="#e0453a"/><path d="M50 78 44 92M50 78 50 94M50 78 56 92" stroke="#f6c33b" stroke-width="2.4" stroke-linecap="round"/>`,
  zhorse: `<path d="M50 78V98" stroke="#8a5a30" stroke-width="5" stroke-linecap="round"/><path d="M50 2V10" ${S}/><circle cx="50" cy="44" r="34" fill="#e0453a" ${S}/><circle cx="50" cy="44" r="28" fill="none" stroke="#f6d35b" stroke-width="2"/><path d="M26 44Q28 38 36 38H54L60 26Q64 22 70 26L76 34 72 36 66 32 62 42V48H58V62H52V50H36V62H30V50Q24 50 26 44Z" fill="#f6d35b"/><path d="M58 26Q54 30 54 38" fill="none" stroke="#e0453a" stroke-width="2.4"/><path d="M26 42Q18 44 18 54" fill="none" stroke="#f6d35b" stroke-width="3" stroke-linecap="round"/><path d="M50 78 44 92M50 78 50 94M50 78 56 92" stroke="#f6c33b" stroke-width="2.4" stroke-linecap="round"/>`,
  zgoat: `<path d="M50 78V98" stroke="#8a5a30" stroke-width="5" stroke-linecap="round"/><path d="M50 2V10" ${S}/><circle cx="50" cy="44" r="34" fill="#e0453a" ${S}/><circle cx="50" cy="44" r="28" fill="none" stroke="#f6d35b" stroke-width="2"/><path d="M28 42H58L64 34 72 38 70 46 66 46V52H62V62H56V52H38V62H32V52Q26 50 28 42Z" fill="#f6d35b"/><path d="M64 34Q60 24 68 22Q76 24 72 32" fill="none" stroke="#f6d35b" stroke-width="3" stroke-linecap="round"/><path d="M68 46 66 54" stroke="#f6d35b" stroke-width="2.4" stroke-linecap="round"/><path d="M28 42 24 38" stroke="#f6d35b" stroke-width="2.4" stroke-linecap="round"/><path d="M50 78 44 92M50 78 50 94M50 78 56 92" stroke="#f6c33b" stroke-width="2.4" stroke-linecap="round"/>`,
  zmonkey: `<path d="M50 78V98" stroke="#8a5a30" stroke-width="5" stroke-linecap="round"/><path d="M50 2V10" ${S}/><circle cx="50" cy="44" r="34" fill="#e0453a" ${S}/><circle cx="50" cy="44" r="28" fill="none" stroke="#f6d35b" stroke-width="2"/><circle cx="56" cy="32" r="9" fill="#f6d35b"/><circle cx="46" cy="30" r="4" fill="#f6d35b"/><circle cx="66" cy="30" r="4" fill="#f6d35b"/><path d="M44 42Q44 38 56 38Q66 40 64 52L66 62H60L56 54 50 62H44L46 52Z" fill="#f6d35b"/><path d="M44 50Q30 54 30 42Q30 34 38 36" fill="none" stroke="#f6d35b" stroke-width="3" stroke-linecap="round"/><circle cx="53" cy="32" r="1.4" fill="#e0453a"/><circle cx="59" cy="32" r="1.4" fill="#e0453a"/><path d="M50 78 44 92M50 78 50 94M50 78 56 92" stroke="#f6c33b" stroke-width="2.4" stroke-linecap="round"/>`,
  zrooster: `<path d="M50 78V98" stroke="#8a5a30" stroke-width="5" stroke-linecap="round"/><path d="M50 2V10" ${S}/><circle cx="50" cy="44" r="34" fill="#e0453a" ${S}/><circle cx="50" cy="44" r="28" fill="none" stroke="#f6d35b" stroke-width="2"/><path d="M36 50Q36 38 50 40L58 30Q64 26 66 32L64 40Q66 50 58 56H42Z" fill="#f6d35b"/><path d="M58 30 60 22 63 28 66 22 66 30Z" fill="#f6d35b"/><path d="M66 32 72 34 66 36Z" fill="#f6d35b"/><path d="M38 48Q26 30 30 24Q34 34 40 42M38 50Q22 40 22 30Q30 40 40 46" fill="#f6d35b"/><path d="M48 56V64M54 56V64" stroke="#f6d35b" stroke-width="2.4" stroke-linecap="round"/><circle cx="62" cy="33" r="1.4" fill="#e0453a"/><path d="M50 78 44 92M50 78 50 94M50 78 56 92" stroke="#f6c33b" stroke-width="2.4" stroke-linecap="round"/>`,
  zdog: `<path d="M50 78V98" stroke="#8a5a30" stroke-width="5" stroke-linecap="round"/><path d="M50 2V10" ${S}/><circle cx="50" cy="44" r="34" fill="#e0453a" ${S}/><circle cx="50" cy="44" r="28" fill="none" stroke="#f6d35b" stroke-width="2"/><path d="M28 44Q30 40 38 40H58L62 32Q66 28 70 32L76 40 72 44H66V48H62V62H56V50H38V62H32V50Q26 48 28 44Z" fill="#f6d35b"/><path d="M64 32 60 42" stroke="#e0453a" stroke-width="2.4" stroke-linecap="round"/><path d="M28 42Q22 34 26 28" fill="none" stroke="#f6d35b" stroke-width="3" stroke-linecap="round"/><circle cx="70" cy="37" r="1.4" fill="#e0453a"/><path d="M50 78 44 92M50 78 50 94M50 78 56 92" stroke="#f6c33b" stroke-width="2.4" stroke-linecap="round"/>`,
  zpig: `<path d="M50 78V98" stroke="#8a5a30" stroke-width="5" stroke-linecap="round"/><path d="M50 2V10" ${S}/><circle cx="50" cy="44" r="34" fill="#e0453a" ${S}/><circle cx="50" cy="44" r="28" fill="none" stroke="#f6d35b" stroke-width="2"/><path d="M28 46Q28 34 46 34Q64 34 68 42H74V50H68Q64 58 46 58Q28 58 28 46Z" fill="#f6d35b"/><path d="M36 58V64M58 58V64" stroke="#f6d35b" stroke-width="3" stroke-linecap="round"/><path d="M60 34 64 28 66 36" fill="#f6d35b"/><path d="M28 44Q20 42 22 36Q26 34 24 40" fill="none" stroke="#f6d35b" stroke-width="2" stroke-linecap="round"/><circle cx="62" cy="42" r="1.4" fill="#e0453a"/><circle cx="72" cy="46" r="1" fill="#e0453a"/><path d="M50 78 44 92M50 78 50 94M50 78 56 92" stroke="#f6c33b" stroke-width="2.4" stroke-linecap="round"/>`,
};

/** Doodle that may be drawn in the sky or far away: lighter outline. */
export function doodleSvg(name: string, seed = 3): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -4 108 108" width="216" height="216"><defs>${waxFilter(seed)}</defs><g filter="url(#wax)">${DOODLES[name] ?? ''}</g></svg>`;
}

// ───────── what is typical where ─────────
export interface CountryLook { landmark?: string; extra?: string; snacks: string[] }
export const COUNTRY: Record<string, CountryLook> = {
  // Europe
  IT: { landmark: 'colosseum', snacks: ['pizza', 'espresso', 'olive'] },
  FR: { landmark: 'eiffel', snacks: ['baguette', 'croissant', 'cheese'] },
  DE: { landmark: 'castle', snacks: ['pretzel', 'beer', 'sausage'] },
  AT: { landmark: 'cathedral', snacks: ['pretzel', 'chocolate'] },
  CH: { landmark: 'chalet', snacks: ['cheese', 'chocolate'] },
  LI: { landmark: 'castle', snacks: ['cheese'] },
  NL: { landmark: 'windmill', snacks: ['tulip', 'cheese'] },
  BE: { landmark: 'cathedral', snacks: ['waffle', 'chocolate', 'beer'] },
  LU: { landmark: 'castle', snacks: ['waffle'] },
  ES: { snacks: ['paella', 'orange', 'olive'] },
  PT: { landmark: 'lighthouse', snacks: ['tart', 'orange'] },
  GB: { landmark: 'bigben', snacks: ['teapot'] },
  IE: { landmark: 'castle', snacks: ['shamrock'] },
  IS: { landmark: 'lighthouse', snacks: ['fish'] },
  DK: { landmark: 'lighthouse', snacks: ['pretzel'] },
  NO: { landmark: 'lighthouse', snacks: ['fish'] },
  SE: { landmark: 'castle', snacks: ['fish'] },
  FI: { landmark: 'cathedral', snacks: ['fish'] },
  GR: { landmark: 'temple', snacks: ['olive'] },
  CY: { landmark: 'temple', snacks: ['olive', 'orange'] },
  MT: { landmark: 'lighthouse', snacks: ['olive'] },
  TR: { landmark: 'mosque', snacks: ['teacup'] },
  RU: { landmark: 'onion', snacks: ['matryoshka', 'teacup'] },
  UA: { landmark: 'onion', snacks: ['sunflower', 'dumpling'] },
  BY: { landmark: 'onion', snacks: ['dumpling'] },
  PL: { landmark: 'castle', snacks: ['dumpling', 'sausage'] },
  CZ: { landmark: 'castle', snacks: ['beer', 'sausage'] },
  SK: { landmark: 'castle', snacks: ['dumpling'] },
  HU: { landmark: 'parliament', snacks: ['goulash'] },
  SI: { landmark: 'castle', snacks: ['beer'] },
  HR: { landmark: 'cathedral', snacks: ['olive', 'fish'] },
  BA: { landmark: 'mosque', snacks: ['sausage', 'teacup'] },
  RS: { landmark: 'onion', snacks: ['sausage'] },
  ME: { landmark: 'cathedral', snacks: ['olive'] },
  AL: { landmark: 'castle', snacks: ['olive'] },
  MK: { landmark: 'onion', snacks: ['sausage'] },
  XK: { landmark: 'mosque', snacks: ['sausage'] },
  BG: { landmark: 'onion', snacks: ['teacup'] },
  RO: { landmark: 'castle', snacks: ['sausage'] },
  MD: { landmark: 'onion', snacks: ['vine'] },
  EE: { landmark: 'cathedral', snacks: ['fish'] },
  LV: { landmark: 'cathedral', snacks: ['fish'] },
  LT: { landmark: 'castle', snacks: ['dumpling'] },
  MC: { landmark: 'lighthouse', snacks: ['croissant'] },
  SM: { landmark: 'castle', snacks: ['pizza'] },
  VA: { landmark: 'cathedral', snacks: ['pizza'] },
  AD: { landmark: 'chalet', snacks: ['cheese'] },
  // Middle East & Africa
  EG: { landmark: 'pyramids', snacks: ['camel', 'palm'] },
  MA: { landmark: 'mosque', snacks: ['orange', 'teacup'] },
  TN: { landmark: 'mosque', snacks: ['olive', 'teacup'] },
  DZ: { landmark: 'mosque', snacks: ['camel', 'orange'] },
  LY: { landmark: 'mosque', snacks: ['camel'] },
  SA: { landmark: 'mosque', snacks: ['camel'] },
  AE: { landmark: 'burj', snacks: ['camel'] },
  QA: { landmark: 'mosque', snacks: ['camel'] },
  OM: { landmark: 'mosque', snacks: ['camel'] },
  JO: { landmark: 'temple', snacks: ['camel'] },
  IL: { landmark: 'temple', snacks: ['orange', 'avocado'] },
  LB: { landmark: 'temple', snacks: ['olive'] },
  IR: { landmark: 'mosque', snacks: ['teacup'] },
  IQ: { landmark: 'mosque', snacks: ['teacup'] },
  KE: { snacks: ['giraffe', 'teacup'] },
  TZ: { snacks: ['giraffe', 'coconut'] },
  ZA: { landmark: 'lighthouse', snacks: ['giraffe'] },
  ET: { snacks: ['espresso'] },
  NG: { snacks: ['banana'] },
  GH: { snacks: ['chocolate', 'banana'] },
  CI: { snacks: ['chocolate', 'banana'] },
  SN: { snacks: ['coconut'] },
  // Asia & Oceania
  JP: { landmark: 'torii', extra: 'fuji', snacks: ['sushi', 'ramen'] },
  CN: { landmark: 'pagoda', snacks: ['dumpling', 'lantern', 'teacup'] },
  TW: { landmark: 'pagoda', snacks: ['dumpling', 'lantern'] },
  HK: { landmark: 'pagoda', snacks: ['dumpling'] },
  KR: { landmark: 'pagoda', snacks: ['ramen', 'lantern'] },
  VN: { landmark: 'pagoda', snacks: ['ramen', 'lantern'] },
  TH: { landmark: 'stupa', snacks: ['ramen', 'coconut'] },
  LA: { landmark: 'stupa', snacks: ['coconut'] },
  KH: { landmark: 'stupa', snacks: ['coconut'] },
  MM: { landmark: 'stupa', snacks: ['teacup'] },
  MY: { landmark: 'twintowers', snacks: ['coconut', 'curry'] },
  SG: { landmark: 'twintowers', snacks: ['curry'] },
  ID: { landmark: 'stupa', snacks: ['coconut', 'banana'] },
  PH: { snacks: ['pineapple', 'coconut'] },
  IN: { landmark: 'taj', snacks: ['curry', 'teacup'] },
  LK: { landmark: 'stupa', snacks: ['teacup', 'coconut'] },
  NP: { landmark: 'stupa', snacks: ['dumpling'] },
  PK: { landmark: 'mosque', snacks: ['curry'] },
  BD: { landmark: 'mosque', snacks: ['curry'] },
  MN: { snacks: ['dumpling'] },
  KZ: { landmark: 'mosque', snacks: ['teacup'] },
  UZ: { landmark: 'mosque', snacks: ['teacup'] },
  AU: { landmark: 'opera', snacks: ['kangaroo'] },
  NZ: { landmark: 'lighthouse', snacks: ['kiwi'] },
  // Americas
  US: { landmark: 'liberty', snacks: ['hotdog'] },
  CA: { landmark: 'cntower', snacks: ['maple'] },
  MX: { landmark: 'steppyramid', snacks: ['taco', 'avocado', 'cactus'] },
  GT: { landmark: 'steppyramid', snacks: ['avocado', 'banana'] },
  CU: { snacks: ['coconut', 'pineapple'] },
  CR: { snacks: ['pineapple', 'banana', 'parrot'] },
  PA: { snacks: ['banana'] },
  CO: { snacks: ['espresso', 'banana'] },
  EC: { snacks: ['banana'] },
  PE: { landmark: 'steppyramid', snacks: ['avocado'] },
  BR: { landmark: 'redeemer', snacks: ['ball', 'coconut', 'parrot'] },
  AR: { snacks: ['ball', 'mate'] },
  UY: { snacks: ['mate'] },
  PY: { snacks: ['mate'] },
  CL: { landmark: 'moai', snacks: ['avocado'] },
  BO: { snacks: ['mate'] },
  VE: { snacks: ['banana'] },
};

const R = '#d9342b', Wh = '#fff', B = '#2b4f9e', LB = '#5aa9e0', G = '#2f9a4f', Y = '#f6c33b', K = '#222', O = '#f29a2e', M = '#8e2b35';
/** Bunting colours (the main colours of each flag). */
export const FLAG: Record<string, string[]> = {
  // Europe
  IT: [G, Wh, R], FR: [B, Wh, R], DE: [K, R, Y], AT: [R, Wh, R], CH: [R, Wh], LI: [B, R], NL: [R, Wh, B], BE: [K, Y, R], LU: [R, Wh, LB],
  ES: [R, Y, R], PT: [G, R], GB: [B, Wh, R], IE: [G, Wh, O], IS: [B, Wh, R], DK: [R, Wh], NO: [R, Wh, B], SE: [B, Y], FI: [Wh, B],
  GR: [B, Wh], CY: [Wh, O], MT: [Wh, R], TR: [R, Wh], RU: [Wh, B, R], UA: [B, Y], BY: [R, G], PL: [Wh, R], CZ: [Wh, R, B], SK: [Wh, B, R],
  HU: [R, Wh, G], SI: [Wh, B, R], HR: [R, Wh, B], BA: [B, Y], RS: [R, B, Wh], ME: [R, Y], AL: [R, K], MK: [R, Y], XK: [B, Y], BG: [Wh, G, R],
  RO: [B, Y, R], MD: [B, Y, R], EE: [LB, K, Wh], LV: [M, Wh], LT: [Y, G, R], MC: [R, Wh], SM: [Wh, LB], VA: [Y, Wh], AD: [B, Y, R],
  // Middle East
  IL: [Wh, B], PS: [K, Wh, G, R], LB: [R, Wh, G], SY: [R, Wh, K], JO: [K, Wh, G, R], IQ: [R, Wh, K], IR: [G, Wh, R], SA: [G, Wh], YE: [R, Wh, K],
  OM: [Wh, R, G], AE: [G, Wh, K, R], QA: [M, Wh], BH: [R, Wh], KW: [G, Wh, R, K], GE: [Wh, R], AM: [R, B, O], AZ: [LB, R, G],
  // Africa
  EG: [R, Wh, K], LY: [R, K, G], TN: [R, Wh], DZ: [G, Wh, R], MA: [R, G], MR: [G, Y, R], ML: [G, Y, R], SN: [G, Y, R], GM: [R, B, G], GN: [R, Y, G],
  SL: [G, Wh, B], LR: [R, Wh, B], CI: [O, Wh, G], GH: [R, Y, G], TG: [G, Y, R], BJ: [G, Y, R], BF: [R, G, Y], NE: [O, Wh, G], NG: [G, Wh],
  CM: [G, R, Y], TD: [B, Y, R], CF: [B, Wh, G, Y], SD: [R, Wh, K, G], SS: [K, R, G, B], ET: [G, Y, R], ER: [G, R, B], DJ: [LB, G, Wh], SO: [LB, Wh],
  KE: [K, R, G], UG: [K, Y, R], RW: [LB, Y, G], BI: [R, G, Wh], TZ: [G, Y, K, LB], CD: [LB, Y, R], CG: [G, Y, R], GA: [G, Y, B], GQ: [G, Wh, R],
  AO: [R, K, Y], ZM: [G, R, K, O], ZW: [G, Y, R, K], MW: [K, R, G], MZ: [G, K, Y, R], MG: [Wh, R, G], BW: [LB, Wh, K], NA: [B, R, G], ZA: [G, Y, R, B],
  LS: [B, Wh, G], SZ: [B, Y, R], MU: [R, B, Y, G], CV: [B, Wh, R], ST: [G, Y, R], KM: [Y, Wh, R, B], SC: [B, Y, R, G],
  // Asia
  JP: [Wh, R], CN: [R, Y], TW: [R, B], HK: [R, Wh], MO: [G, Wh], KR: [Wh, R, B], KP: [B, R, Wh], MN: [R, B, Y], VN: [R, Y], TH: [R, Wh, B],
  LA: [R, B, Wh], KH: [B, R, Wh], MM: [Y, G, R], MY: [R, Wh, B, Y], SG: [R, Wh], ID: [R, Wh], PH: [B, R, Wh, Y], BN: [Y, Wh, K], TL: [R, Y, K],
  IN: [O, Wh, G], PK: [G, Wh], BD: [G, R], LK: [M, Y, O, G], NP: [R, B], BT: [Y, O], MV: [R, G], AF: [K, R, G], KZ: [LB, Y], UZ: [LB, Wh, G],
  TM: [G, Wh], KG: [R, Y], TJ: [R, Wh, G],
  // Oceania
  AU: [B, Wh, R], NZ: [B, R, Wh], PG: [K, R, Y], FJ: [LB, B, Wh], WS: [R, B], TO: [R, Wh], VU: [R, G, K, Y], SB: [B, G, Y],
  // Americas
  US: [R, Wh, B], CA: [R, Wh], MX: [G, Wh, R], GT: [LB, Wh], BZ: [B, R], HN: [B, Wh], SV: [B, Wh], NI: [B, Wh], CR: [B, Wh, R], PA: [R, Wh, B],
  CU: [B, Wh, R], DO: [B, Wh, R], HT: [B, R], JM: [G, Y, K], BS: [LB, Y, K], TT: [R, K, Wh], BB: [B, Y], CO: [Y, B, R], VE: [Y, B, R],
  EC: [Y, B, R], PE: [R, Wh], BO: [R, Y, G], BR: [G, Y, B], PY: [R, Wh, B], UY: [Wh, LB, Y], AR: [LB, Wh, Y], CL: [Wh, R, B], GY: [G, Y, R],
  SR: [G, Wh, R], GL: [Wh, R], PR: [R, Wh, B],
};

export const DESERT = new Set(['EG', 'LY', 'DZ', 'SA', 'AE', 'QA', 'KW', 'OM', 'YE', 'JO', 'IQ', 'NE', 'ML', 'TD', 'MR', 'SD', 'EH', 'BH']);
export const CACTUS_LANDS = new Set(['MX', 'US', 'AR', 'CL', 'PE']);
export const CAMEL_LANDS = new Set(['EG', 'LY', 'DZ', 'MA', 'TN', 'SA', 'AE', 'QA', 'KW', 'OM', 'YE', 'JO', 'IQ', 'NE', 'ML', 'TD', 'MR', 'SD', 'EH', 'BH', 'IR', 'IN', 'PK', 'MN', 'KZ', 'UZ', 'TM']);
