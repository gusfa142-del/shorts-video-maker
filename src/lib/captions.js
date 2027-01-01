// Kelompokkan kata menjadi baris subtitle pendek (maks. 3 kata).
export function toCaptionLines(words, maxWords = 3) {
  const lines = [];
  let cur = [];
  words.forEach((w, i) => {
    cur.push(w);
    const next = words[i + 1];
    if (!next || cur.length >= maxWords || /[.?!,]$/.test(w.text) || next.start - w.end > 0.5) {
      lines.push({ start: cur[0].start, end: w.end, words: cur });
      cur = [];
    }
  });
  return lines;
}

// Ubah teks hasil edit kembali menjadi kata bertimestamp di dalam rentang baris.
export function retime(line, text) {
  const parts = text.trim().split(/\s+/).filter(Boolean);
  if (parts.length === line.words.length) return { ...line, words: line.words.map((w, i) => ({ ...w, text: parts[i] })) };
  const step = (line.end - line.start) / (parts.length || 1);
  return { ...line, words: parts.map((p, i) => ({ text: p, start: line.start + i * step, end: line.start + (i + 1) * step })) };
}

const time = (t) => {
  const [h, m, s] = t.trim().replace(',', '.').split(':').map(Number);
  return h * 3600 + m * 60 + s;
};

// Impor SRT: waktu per kata dibagi rata di dalam tiap blok.
export function parseSrt(src) {
  return src.replace(/\r/g, '').split(/\n\n+/).flatMap((block) => {
    const rows = block.split('\n');
    const i = rows.findIndex((r) => r.includes('-->'));
    if (i < 0) return [];
    const [start, end] = rows[i].split('-->').map(time);
    const text = rows.slice(i + 1).join(' ').replace(/<[^>]+>/g, '').trim();
    if (!text) return [];
    return retime({ start, end, words: [] }, text).words;
  });
}
