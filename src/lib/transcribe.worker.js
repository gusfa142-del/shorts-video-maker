import { pipeline } from '@huggingface/transformers';

self.onmessage = async ({ data: { pcm, model } }) => {
  try {
    const asr = await pipeline('automatic-speech-recognition', model, {
      device: navigator.gpu ? 'webgpu' : 'wasm',
      dtype: navigator.gpu ? { encoder_model: 'fp32', decoder_model_merged: 'q4' } : 'q8',
      progress_callback: (p) => p.status === 'progress' && self.postMessage({ status: `Mengunduh model AI: ${p.file} ${Math.round(p.progress)}%` }),
    });
    self.postMessage({ status: 'Mentranskrip audio… (video panjang butuh waktu lama)' });
    const out = await asr(pcm, { language: 'indonesian', task: 'transcribe', return_timestamps: 'word', chunk_length_s: 30, stride_length_s: 5 });
    const words = out.chunks
      .map((c) => ({ text: c.text.trim(), start: c.timestamp[0], end: c.timestamp[1] ?? c.timestamp[0] + 0.3 }))
      .filter((w) => w.text);
    self.postMessage({ words });
  } catch (e) {
    self.postMessage({ error: e.message || String(e) });
  }
};
