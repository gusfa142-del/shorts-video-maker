// Render satu klip ke video vertikal 1080x1920 memakai canvas + MediaRecorder.
export const W = 1080;
export const H = 1920;
const FONT = "Anton, Oswald, 'Arial Narrow', Impact, sans-serif";
const COLORS = ['#ffe81a', '#2dfc7c'];
const EMOJI = [[/rumah|keluarga/, '🏠'], [/uang|duit|bayar|harga/, '💰'], [/serius|kaget|gila|parah|astaga/, '😱'],
  [/lucu|ketawa|haha/, '😂'], [/cantik|ganteng|cinta|sayang/, '😍'], [/nangis|sedih/, '😢'], [/marah/, '😡'], [/musik|lagu|biola/, '🎻']];

function wrap(ctx, text, maxWidth) {
  const lines = [''];
  for (const word of text.split(/\s+/)) {
    const i = lines.length - 1;
    const next = lines[i] ? `${lines[i]} ${word}` : word;
    if (ctx.measureText(next).width <= maxWidth || !lines[i]) lines[i] = next;
    else lines.push(word);
  }
  return lines;
}

function outlined(ctx, text, x, y, color, maxWidth) {
  ctx.lineWidth = 12;
  ctx.strokeStyle = '#000';
  ctx.strokeText(text, x, y, maxWidth);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y, maxWidth);
}

export function drawFrame(ctx, video, t, { clip, lines, opts }) {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);
  if (!vw) return;

  const index = lines.findLastIndex((l) => l.start <= t);
  const line = lines[index];
  // Zoom sinematik: dorongan halus + "punch in" bergantian tiap dua baris.
  let zoom = 1;
  if (opts.zoom && line) {
    const punch = Math.floor(index / 2) % 2 ? 1.14 : 1;
    zoom = punch + Math.min(t - line.start, 2) * 0.015;
  }
  ctx.save();
  if (opts.grade) ctx.filter = 'contrast(1.08) saturate(1.15)';
  if (opts.fit === 'blur') {
    const bg = Math.max(W / vw, H / vh);
    ctx.save();
    ctx.filter = 'blur(40px) brightness(0.5)';
    ctx.drawImage(video, (W - vw * bg) / 2, (H - vh * bg) / 2, vw * bg, vh * bg);
    ctx.restore();
    const s = (W / vw) * zoom;
    ctx.drawImage(video, (W - vw * s) * 0.5, (H - vh * s) / 2, vw * s, vh * s);
  } else {
    const s = Math.max(W / vw, H / vh) * zoom;
    ctx.drawImage(video, (W - vw * s) * (clip.x ?? 0.5), (H - vh * s) * 0.4, vw * s, vh * s);
  }
  ctx.restore();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';

  if (clip.hook) {
    ctx.font = `64px ${FONT}`;
    wrap(ctx, clip.hook.toUpperCase(), W - 160).slice(0, 3)
      .forEach((row, i) => outlined(ctx, row, W / 2, 190 + i * 78, '#fff'));
  }

  if (line && t <= line.end + 0.4) {
    let size = 78;
    const total = () => line.words.reduce((a, w) => a + ctx.measureText(`${w.text} `).width, 0);
    ctx.font = `${size}px ${FONT}`;
    while (total() > W - 100 && size > 40) ctx.font = `${(size -= 4)}px ${FONT}`;
    const y = H * 0.7;
    let x = (W - total()) / 2;
    ctx.textAlign = 'left';
    line.words.forEach((w, i) => {
      const next = line.words[i + 1];
      const active = t >= w.start && t < (next ? next.start : line.end + 0.4);
      outlined(ctx, w.text, x, y, active ? COLORS[index % COLORS.length] : '#fff');
      x += ctx.measureText(`${w.text} `).width;
    });
    ctx.textAlign = 'center';
    const text = line.words.map((w) => w.text).join(' ').toLowerCase();
    const emoji = opts.emoji && EMOJI.find(([re]) => re.test(text));
    if (emoji) {
      ctx.font = '120px sans-serif';
      ctx.fillText(emoji[1], W / 2, y - 140);
    }
  }

  if (opts.watermark) {
    ctx.font = `40px ${FONT}`;
    ctx.globalAlpha = 0.6;
    outlined(ctx, opts.watermark, W / 2, H - 260, '#fff', W - 100);
    ctx.globalAlpha = 1;
  }
  if (opts.progress) {
    ctx.fillStyle = COLORS[0];
    ctx.fillRect(0, H - 14, W * Math.min(1, Math.max(0, (t - clip.start) / (clip.end - clip.start))), 14);
  }
}

const once = (el, name) => new Promise((res, rej) => {
  el.addEventListener(name, res, { once: true });
  el.addEventListener('error', () => rej(new Error('Video tidak bisa diputar di browser ini.')), { once: true });
});

export async function renderClip({ url, clip, lines, opts, canvas, onProgress }) {
  const video = document.createElement('video');
  video.preload = 'auto';
  video.playsInline = true;
  const loaded = once(video, 'loadeddata');
  video.src = url;
  await loaded;
  const seeked = once(video, 'seeked');
  video.currentTime = Math.max(clip.start, 0.001);
  await seeked;
  await document.fonts?.ready;

  const ctx = canvas.getContext('2d');
  const audio = new AudioContext();
  const dest = audio.createMediaStreamDestination();
  audio.createMediaElementSource(video).connect(dest); // suara masuk ke rekaman, tidak ke speaker
  await audio.resume();
  drawFrame(ctx, video, clip.start, { clip, lines, opts });
  const stream = new MediaStream([...canvas.captureStream(30).getVideoTracks(), ...dest.stream.getAudioTracks()]);
  const type = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/webm;codecs=vp9,opus', 'video/webm']
    .find((m) => MediaRecorder.isTypeSupported(m));
  const recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 10_000_000 });
  const chunks = [];
  recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const stopped = new Promise((res) => (recorder.onstop = res));

  try {
    recorder.start(1000);
    await video.play();
    await new Promise((resolve) => {
      const tick = () => {
        const t = video.currentTime;
        drawFrame(ctx, video, t, { clip, lines, opts });
        onProgress?.(Math.min(1, (t - clip.start) / (clip.end - clip.start)));
        if (t >= clip.end || video.ended) resolve();
        else requestAnimationFrame(tick);
      };
      tick();
    });
    recorder.stop();
    await stopped;
  } finally {
    video.pause();
    stream.getTracks().forEach((tr) => tr.stop());
    audio.close();
  }
  return { blob: new Blob(chunks, { type: type.split(';')[0] }), ext: type.startsWith('video/mp4') ? 'mp4' : 'webm' };
}
