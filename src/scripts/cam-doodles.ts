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
};

/** Doodle that may be drawn in the sky or far away: lighter outline. */
export function doodleSvg(name: string, seed = 3): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -4 108 108" width="216" height="216"><defs>${waxFilter(seed)}</defs><g filter="url(#wax)">${DOODLES[name] ?? ''}</g></svg>`;
}

// ───────── what is typical where ─────────
export interface CountryLook { landmark?: string; extra?: string; snacks: string[] }
export const COUNTRY: Record<string, CountryLook> = {
  IT: { landmark: 'colosseum', snacks: ['pizza', 'olive'] },
  FR: { landmark: 'eiffel', snacks: ['baguette', 'croissant', 'cheese'] },
  DE: { snacks: ['pretzel'] },
  AT: { snacks: ['pretzel'] },
  CH: { snacks: ['cheese'] },
  NL: { landmark: 'windmill', snacks: ['tulip', 'cheese'] },
  BE: { snacks: ['waffle'] },
  LU: { snacks: ['waffle'] },
  ES: { snacks: ['orange', 'olive'] },
  PT: { snacks: ['orange'] },
  GB: { landmark: 'bigben', snacks: ['teapot'] },
  IE: { snacks: ['shamrock'] },
  GR: { landmark: 'temple', snacks: ['olive'] },
  TR: { landmark: 'mosque', snacks: ['teacup'] },
  RU: { landmark: 'onion', snacks: ['teacup'] },
  EG: { landmark: 'pyramids', snacks: ['palm'] },
  MA: { landmark: 'mosque', snacks: ['orange', 'teacup'] },
  US: { snacks: ['hotdog'] },
  CA: { snacks: ['maple'] },
  MX: { snacks: ['taco', 'cactus'] },
  BR: { snacks: ['ball'] },
  AR: { snacks: ['ball'] },
  JP: { landmark: 'torii', extra: 'fuji', snacks: ['sushi'] },
  CN: { landmark: 'pagoda', snacks: ['lantern', 'teacup'] },
  TW: { landmark: 'pagoda', snacks: ['lantern'] },
  KR: { landmark: 'pagoda', snacks: ['lantern'] },
  VN: { snacks: ['lantern'] },
  IN: { landmark: 'taj', snacks: ['teacup'] },
  AU: { snacks: ['kangaroo'] },
  NZ: { snacks: ['kangaroo'] },
};

/** Bunting colours (flag stripes, roughly). */
export const FLAG: Record<string, string[]> = {
  IT: ['#2f9a4f', '#fff', '#d9342b'], FR: ['#2b4f9e', '#fff', '#d9342b'], DE: ['#222', '#d9342b', '#f6c33b'], AT: ['#d9342b', '#fff', '#d9342b'],
  CH: ['#d9342b', '#fff'], NL: ['#d9342b', '#fff', '#2b4f9e'], BE: ['#222', '#f6c33b', '#d9342b'], LU: ['#d9342b', '#fff', '#4fa3d9'],
  ES: ['#d9342b', '#f6c33b', '#d9342b'], PT: ['#2f9a4f', '#d9342b'], GB: ['#2b4f9e', '#fff', '#d9342b'], IE: ['#2f9a4f', '#fff', '#f29a2e'],
  GR: ['#2b6fbf', '#fff'], TR: ['#d9342b', '#fff'], RU: ['#fff', '#2b4f9e', '#d9342b'], UA: ['#2b6fbf', '#f6c33b'], PL: ['#fff', '#d9342b'],
  CZ: ['#fff', '#d9342b', '#2b4f9e'], SK: ['#fff', '#2b4f9e', '#d9342b'], HU: ['#d9342b', '#fff', '#2f9a4f'], RO: ['#2b4f9e', '#f6c33b', '#d9342b'],
  BG: ['#fff', '#2f9a4f', '#d9342b'], HR: ['#d9342b', '#fff', '#2b4f9e'], SI: ['#fff', '#2b4f9e', '#d9342b'], RS: ['#d9342b', '#2b4f9e', '#fff'],
  BA: ['#2b4f9e', '#f6c33b'], ME: ['#d9342b', '#f6c33b'], AL: ['#d9342b', '#222'], MK: ['#d9342b', '#f6c33b'], XK: ['#2b4f9e', '#f6c33b'],
  DK: ['#d9342b', '#fff'], SE: ['#2b6fbf', '#f6c33b'], NO: ['#d9342b', '#fff', '#2b4f9e'], FI: ['#fff', '#2b4f9e'], IS: ['#2b4f9e', '#fff', '#d9342b'],
  EE: ['#2b6fbf', '#222', '#fff'], LV: ['#9e2b35', '#fff'], LT: ['#f6c33b', '#2f9a4f', '#d9342b'], BY: ['#d9342b', '#2f9a4f'], MD: ['#2b4f9e', '#f6c33b', '#d9342b'],
  EG: ['#d9342b', '#fff', '#222'], MA: ['#d9342b', '#2f9a4f'], TN: ['#d9342b', '#fff'], DZ: ['#2f9a4f', '#fff', '#d9342b'], LY: ['#d9342b', '#222', '#2f9a4f'],
  US: ['#d9342b', '#fff', '#2b4f9e'], CA: ['#d9342b', '#fff'], MX: ['#2f9a4f', '#fff', '#d9342b'], BR: ['#2f9a4f', '#f6c33b', '#2b4f9e'], AR: ['#7cc4e8', '#fff'],
  CL: ['#fff', '#d9342b', '#2b4f9e'], CO: ['#f6c33b', '#2b4f9e', '#d9342b'], PE: ['#d9342b', '#fff'], JP: ['#fff', '#d9342b'], CN: ['#d9342b', '#f6c33b'],
  KR: ['#fff', '#d9342b', '#2b4f9e'], TW: ['#d9342b', '#2b4f9e'], IN: ['#f29a2e', '#fff', '#2f9a4f'], AU: ['#2b4f9e', '#fff', '#d9342b'], NZ: ['#2b4f9e', '#d9342b'],
  ZA: ['#2f9a4f', '#f6c33b', '#d9342b', '#2b4f9e'], NG: ['#2f9a4f', '#fff'], KE: ['#222', '#d9342b', '#2f9a4f'], IL: ['#fff', '#2b6fbf'], SA: ['#2f9a4f', '#fff'],
  AE: ['#2f9a4f', '#fff', '#222', '#d9342b'], IR: ['#2f9a4f', '#fff', '#d9342b'], TH: ['#d9342b', '#fff', '#2b4f9e'], VN: ['#d9342b', '#f6c33b'], ID: ['#d9342b', '#fff'],
  PH: ['#2b4f9e', '#d9342b', '#f6c33b'], MY: ['#d9342b', '#fff', '#2b4f9e'], SG: ['#d9342b', '#fff'], PK: ['#2f9a4f', '#fff'], BD: ['#2f9a4f', '#d9342b'],
};

export const DESERT = new Set(['EG', 'LY', 'DZ', 'SA', 'AE', 'QA', 'KW', 'OM', 'YE', 'JO', 'IQ', 'NE', 'ML', 'TD', 'MR', 'SD', 'EH', 'BH']);
export const CACTUS_LANDS = new Set(['MX', 'US', 'AR', 'CL', 'PE']);
