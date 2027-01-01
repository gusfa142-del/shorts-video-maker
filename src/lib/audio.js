// Ambil audio mono 16 kHz dan kurva kekerasan suara.
export async function decodeAudio(file) {
  const ctx = new AudioContext({ sampleRate: 16000 });
  try {
    const buf = await ctx.decodeAudioData(await file.arrayBuffer());
    const pcm = new Float32Array(buf.length);
    for (let c = 0; c < buf.numberOfChannels; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < d.length; i++) pcm[i] += d[i] / buf.numberOfChannels;
    }
    const energy = [];
    for (let i = 0; i < pcm.length; i += 1600) {
      const part = pcm.subarray(i, i + 1600);
      energy.push(Math.sqrt(part.reduce((a, v) => a + v * v, 0) / part.length));
    }
    return { pcm, energy };
  } finally {
    ctx.close();
  }
}
