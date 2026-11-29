// Masks bad words (English + Italian) as "f***". Not perfect, but catches the common stuff,
// including simple l33t spellings (sh1t, c@zzo) and spaced phrases (porco dio).
// Add words to the lists below as needed.

// Any word CONTAINING one of these is masked.
const INSIDE = [
  // English
  'fuck', 'shit', 'bitch', 'cunt', 'nigg', 'fagg', 'asshole', 'wank', 'whore', 'slut', 'retard', 'dickhead', 'motherf', 'bollock', 'pussy', 'bullshit',
  // Italian
  'cazz', 'minchi', 'merda', 'merde', 'stronz', 'coglion', 'puttan', 'troia', 'troie', 'zoccol', 'mignott', 'frocio', 'froci', 'ricchion', 'vaffancul', 'fancul', 'porcodio', 'diocane', 'dioporco', 'porcamadonna', 'bocchin', 'sborr', 'inculat',
];
// Masked only as whole words (they are short or appear inside innocent words).
const EXACT = new Set([
  'dick', 'dicks', 'cock', 'cocks', 'tits', 'twat', 'prick', 'cum', 'bastard', 'bastards',
  'culo', 'culi', 'fica', 'figa', 'fighe', 'negro', 'negra', 'negri', 'negre', 'bastardo', 'bastarda', 'bastardi', 'pirla', 'cesso', 'porca', 'porco',
]);
// Phrases spread over several words.
const PHRASES = [/porc[oa]\s*(dio|madonna|giuda)/g, /dio\s*(cane|porco|bestia|maiale|merda)/g, /va\s*fa\s*n?\s*cul\w*/g, /mother\s*fuck\w*/g, /son\s*of\s*a\s*bitch/g];
// Common innocent words that would otherwise be caught by EXACT 'porca/porco' (e.g. "porca miseria" is mild): keep them visible
const ALLOW_AFTER_PORC = /^(miseria|vacca|paletta)$/;

const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', '@': 'a', $: 's', '!': 'i', '€': 'e', '|': 'i', '+': 't' };

export function censor(text) {
  const chars = Array.from(String(text ?? ''));
  const norm = chars.map((c) => {
    const l = c.toLowerCase();
    return (LEET[l] ?? Array.from(l)[0] ?? c).normalize('NFD').replace(/[̀-ͯ]/g, '')[0] ?? c;
  });
  const mask = new Array(chars.length).fill(false);
  const isLetter = (c) => /[a-z]/.test(c);

  // 1. word by word
  let i = 0;
  const words = [];
  while (i < norm.length) {
    if (!isLetter(norm[i])) { i++; continue; }
    let j = i;
    while (j < norm.length && isLetter(norm[j])) j++;
    words.push([i, j]);
    i = j;
  }
  words.forEach(([a, b], k) => {
    const w = norm.slice(a, b).join('').replace(/(.)\1{2,}/g, '$1$1'); // "fuuuuck" → "fuuck"
    const squeezed = w.replace(/(.)\1+/g, '$1');
    let bad = INSIDE.some((x) => w.includes(x) || squeezed.includes(x)) || EXACT.has(w) || EXACT.has(squeezed);
    if (bad && (w === 'porca' || w === 'porco')) {
      const next = words[k + 1] ? norm.slice(words[k + 1][0], words[k + 1][1]).join('') : '';
      if (!next || ALLOW_AFTER_PORC.test(next) || !/^(dio|madonna|giuda|puttana|troia)$/.test(next)) bad = false;
    }
    if (bad) for (let x = a + 1; x < b; x++) mask[x] = true;
  });

  // 2. phrases across spaces
  const flat = norm.join('');
  for (const re of PHRASES) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(flat))) {
      for (let x = m.index + 1; x < m.index + m[0].length; x++) if (norm[x] !== ' ') mask[x] = true;
    }
  }
  return chars.map((c, x) => (mask[x] && /\S/.test(c) ? '*' : c)).join('');
}
