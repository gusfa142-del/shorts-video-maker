import React, { useEffect, useRef, useState } from 'react';
import { decodeAudio } from './lib/audio.js';
import { pickMoments } from './lib/moments.js';
import { toCaptionLines, retime, parseSrt } from './lib/captions.js';
import { drawFrame, renderClip, W, H } from './lib/render.js';

const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

function App() {
  const [file, setFile] = useState(null);
  const [url, setUrl] = useState('');
  const [model, setModel] = useState('onnx-community/whisper-base_timestamped');
  const [length, setLength] = useState(45);
  const [words, setWords] = useState([]);
  const [lines, setLines] = useState([]);
  const [clips, setClips] = useState([]);
  const [selected, setSelected] = useState(0);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [opts, setOpts] = useState({ fit: 'crop', zoom: true, grade: true, emoji: true, progress: true, watermark: '' });
  const canvas = useRef(null);
  const preview = useRef(null);
  const worker = useRef(null);
  const clip = clips[selected];

  useEffect(() => () => url && URL.revokeObjectURL(url), [url]);
  useEffect(() => () => result && URL.revokeObjectURL(result.url), [result]);
  useEffect(() => () => worker.current?.terminate(), []);

  // Pratinjau diam pada momen terpilih.
  useEffect(() => {
    const video = preview.current;
    if (!video || !clip || busy) return;
    const draw = () => drawFrame(canvas.current.getContext('2d'), video, clip.start + 0.6, { clip, lines, opts });
    video.onseeked = draw;
    video.onloadeddata = draw;
    if (Math.abs(video.currentTime - clip.start - 0.6) > 0.05) video.currentTime = clip.start + 0.6;
    else draw();
  }, [clip, lines, opts, busy]);

  const chooseFile = (f) => {
    setFile(f ?? null);
    setUrl(f ? URL.createObjectURL(f) : '');
    setWords([]); setLines([]); setClips([]); setResult(null); setStatus('');
  };

  const apply = (newWords, energy) => {
    if (!newWords.length) throw new Error('Tidak ada ucapan yang terdeteksi.');
    const found = pickMoments(newWords, energy, { min: Math.min(20, length - 5), max: length });
    setWords(newWords);
    setLines(toCaptionLines(newWords));
    setClips(found);
    setSelected(0);
    setResult(null);
    setStatus(`${found.length} momen ditemukan. Periksa subtitle, lalu buat videonya.`);
  };

  const run = async (srtFile) => {
    setBusy(true);
    try {
      setStatus('Membaca audio…');
      const { pcm, energy } = await decodeAudio(file);
      if (srtFile) return apply(parseSrt(await srtFile.text()), energy);
      const found = await new Promise((resolve, reject) => {
        worker.current ??= new Worker(new URL('./lib/transcribe.worker.js', import.meta.url), { type: 'module' });
        worker.current.onmessage = ({ data }) => {
          if (data.status) setStatus(data.status);
          else if (data.error) reject(new Error(data.error));
          else resolve(data.words);
        };
        worker.current.onerror = (e) => reject(new Error(e.message || 'Worker AI gagal dimuat.'));
        worker.current.postMessage({ pcm, model }, [pcm.buffer]);
      });
      apply(found, energy);
    } catch (e) {
      setStatus(`Gagal: ${e.message}`);
    } finally {
      setBusy(false);
    }
  };

  const make = async () => {
    setBusy(true);
    setResult(null);
    try {
      const { blob, ext } = await renderClip({
        url, clip, lines, opts, canvas: canvas.current,
        onProgress: (p) => setStatus(`Merender ${Math.round(p * 100)}% — jangan pindah tab.`),
      });
      setResult({ url: URL.createObjectURL(blob), name: `short-${selected + 1}.${ext}` });
      setStatus('Selesai.');
    } catch (e) {
      setStatus(`Gagal: ${e.message}`);
    } finally {
      setBusy(false);
    }
  };

  const patchClip = (patch) => setClips((all) => all.map((c, i) => (i === selected ? { ...c, ...patch } : c)));
  const option = (key, value) => setOpts((o) => ({ ...o, [key]: value }));

  return (
    <div className="app">
      <header>
        <h1>🎬 AI Shorts Video Maker</h1>
        <p>Ubah podcast atau wawancara menjadi YouTube Shorts 9:16.</p>
      </header>

      <main>
        <section className="box">
          <h2>1. Upload video</h2>
          <input type="file" accept="video/*" disabled={busy} onChange={(e) => chooseFile(e.target.files[0])} />
          <label>Durasi maksimal Shorts
            <select value={length} onChange={(e) => setLength(+e.target.value)}>
              {[30, 45, 60].map((n) => <option key={n} value={n}>{n} detik</option>)}
            </select>
          </label>
          <label>Model subtitle
            <select value={model} onChange={(e) => setModel(e.target.value)}>
              <option value="onnx-community/whisper-tiny_timestamped">Cepat</option>
              <option value="onnx-community/whisper-base_timestamped">Seimbang</option>
              <option value="onnx-community/whisper-small_timestamped">Akurat (unduhan besar)</option>
            </select>
          </label>
          <button disabled={!file || busy} onClick={() => run()}>Mulai Membuat Shorts</button>
          <label className="srt">Atau pakai file subtitle .srt sendiri
            <input type="file" accept=".srt" disabled={!file || busy}
              onChange={(e) => { if (e.target.files[0]) run(e.target.files[0]); e.target.value = ''; }} />
          </label>
          {status && <p className="status" role="status">{status}</p>}
        </section>

        {clip && (
          <section className="box editor">
            <div>
              <canvas ref={canvas} width={W} height={H} />
              <video ref={preview} src={url} preload="auto" muted playsInline hidden />
            </div>
            <div>
              <h2>2. Pilih momen</h2>
              <div className="moments">
                {clips.map((c, i) => (
                  <button key={c.start} className={i === selected ? 'on' : ''} disabled={busy}
                    onClick={() => { setSelected(i); setResult(null); }}>
                    {fmt(c.start)}–{fmt(c.end)}
                  </button>
                ))}
              </div>

              <h2>3. Atur</h2>
              <fieldset disabled={busy}>
                <label>Judul hook
                  <textarea rows="2" value={clip.hook} onChange={(e) => patchClip({ hook: e.target.value })} />
                </label>
                <label>Bingkai
                  <select value={opts.fit} onChange={(e) => option('fit', e.target.value)}>
                    <option value="crop">Potong penuh 9:16</option>
                    <option value="blur">Video utuh + latar blur</option>
                  </select>
                </label>
                {opts.fit === 'crop' && (
                  <label>Posisi potong (kiri ↔ kanan)
                    <input type="range" min="0" max="1" step="0.01" value={clip.x ?? 0.5} onChange={(e) => patchClip({ x: +e.target.value })} />
                  </label>
                )}
                <div className="checks">
                  {[['zoom', 'Zoom sinematik'], ['grade', 'Efek warna'], ['emoji', 'Emoji'], ['progress', 'Progress bar']].map(([k, name]) => (
                    <label key={k}><input type="checkbox" checked={opts[k]} onChange={(e) => option(k, e.target.checked)} /> {name}</label>
                  ))}
                </div>
                <label>Watermark (opsional)
                  <input type="text" value={opts.watermark} onChange={(e) => option('watermark', e.target.value)} />
                </label>
                <details>
                  <summary>Perbaiki subtitle</summary>
                  {lines.map((l, i) => (l.end > clip.start && l.start < clip.end) && (
                    <input type="text" key={l.start} defaultValue={l.words.map((w) => w.text).join(' ')}
                      onBlur={(e) => setLines((all) => all.map((x, j) => (j === i ? retime(x, e.target.value) : x)))} />
                  ))}
                </details>
              </fieldset>

              <button disabled={busy} onClick={make}>4. Buat video</button>
              {result && (
                <div className="result">
                  <video src={result.url} controls playsInline />
                  <a href={result.url} download={result.name}>⬇ Unduh {result.name}</a>
                </div>
              )}
            </div>
          </section>
        )}
        {words.length > 0 && !clip && <p className="status">Tidak ada momen yang cocok.</p>}
      </main>

      <footer>AI Shorts Video Maker © 2027</footer>
    </div>
  );
}

export default App;
