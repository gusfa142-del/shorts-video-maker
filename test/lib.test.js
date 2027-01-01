import test from 'node:test';
import assert from 'node:assert/strict';
import { pickMoments } from '../src/lib/moments.js';
import { toCaptionLines, parseSrt, retime } from '../src/lib/captions.js';

const words = Array.from({ length: 400 }, (_, i) => ({ text: i % 10 === 9 ? 'kan?' : i === 200 ? 'serius' : 'saya', start: i * 0.4, end: i * 0.4 + 0.35 }));

test('momen berdurasi sesuai batas dan tidak tumpang tindih', () => {
  const m = pickMoments(words, Array(1600).fill(0.1), { min: 20, max: 45 });
  assert.ok(m.length > 1);
  for (const a of m) {
    assert.ok(a.end - a.start >= 20 && a.end - a.start <= 45);
    for (const b of m) if (a !== b) assert.ok(a.end <= b.start || a.start >= b.end);
  }
});
test('video pendek tetap menghasilkan momen', () => assert.equal(pickMoments(words.slice(0, 10), [0.1]).length, 1));
test('baris subtitle maks 3 kata', () => assert.ok(toCaptionLines(words).every((l) => l.words.length <= 3)));
test('impor SRT dan edit baris', () => {
  const w = parseSrt('1\r\n00:00:01,000 --> 00:00:03,000\r\nhalo semua\r\n');
  assert.deepEqual(w.map((x) => [x.text, x.start, x.end]), [['halo', 1, 2], ['semua', 2, 3]]);
  assert.equal(retime({ start: 1, end: 3, words: w }, 'a b c d').words.length, 4);
});
