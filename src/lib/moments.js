// Pemilihan momen: heuristik lokal (tanpa server / API key).
const HOOK_WORDS = ['ternyata','rahasia','serius','jujur','gila','parah','kaget','asli','masa','kok','kenapa','gimana',
  'tapi','pertama','terakhir','jangan','harus','cantik','ganteng','nangis','marah','lucu','prank','bohong','beneran','wow','astaga','waduh'];

const clean = (w) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

// Gabungkan kata menjadi kalimat berdasarkan tanda baca atau jeda.
export function toSentences(words) {
  const out = [];
  let cur = [];
  words.forEach((w, i) => {
    cur.push(w);
    const next = words[i + 1];
    if (!next || /[.?!…]$/.test(w.text) || next.start - w.end > 0.7 || cur.length >= 18) {
      out.push({ start: cur[0].start, end: w.end, words: cur });
      cur = [];
    }
  });
  return out;
}

function loudness(energy, start, end) {
  const part = energy.slice(Math.floor(start * 10), Math.ceil(end * 10));
  return part.length ? part.reduce((a, b) => a + b, 0) / part.length : 0;
}

// energy: RMS per 0,1 detik. Hasil: momen terbaik yang tidak saling tumpang tindih.
export function pickMoments(words, energy, { min = 20, max = 45, count = 5 } = {}) {
  const s = toSentences(words);
  const avg = energy.reduce((a, b) => a + b, 0) / (energy.length || 1) || 1;
  const candidates = [];
  for (let i = 0; i < s.length; i++) {
    for (let j = i; j < s.length && s[j].end - s[i].start <= max; j++) {
      const dur = s[j].end - s[i].start;
      if (dur < min) continue;
      const ws = s.slice(i, j + 1).flatMap((x) => x.words);
      const hooks = ws.filter((w) => HOOK_WORDS.includes(clean(w.text))).length;
      const questions = ws.filter((w) => w.text.includes('?')).length;
      const opener = s[i].words.some((w) => HOOK_WORDS.includes(clean(w.text)) || w.text.includes('?')) ? 2 : 0;
      const score = (ws.length / dur) * 1.5 + (hooks / dur) * 25 + (questions / dur) * 15 +
        (loudness(energy, s[i].start, s[j].end) / avg) * 2 + opener + (/[.?!]$/.test(ws.at(-1).text) ? 1 : 0);
      candidates.push({ start: s[i].start, end: s[j].end, score });
    }
  }
  // Video pendek: pakai seluruh isi.
  if (!candidates.length && words.length) {
    candidates.push({ start: words[0].start, end: Math.min(words.at(-1).end, words[0].start + max), score: 0 });
  }
  candidates.sort((a, b) => b.score - a.score);
  const picked = [];
  for (const c of candidates) {
    if (picked.length >= count) break;
    if (picked.every((p) => c.end <= p.start || c.start >= p.end)) picked.push({ ...c, hook: makeHook(words, c) });
  }
  return picked;
}

export function makeHook(words, { start, end }) {
  const first = toSentences(words.filter((w) => w.start >= start && w.end <= end + 0.05))[0];
  return first ? first.words.slice(0, 11).map((w) => w.text).join(' ').toUpperCase() : '';
}
