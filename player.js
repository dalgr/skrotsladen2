// The loudspeaker: plays what the orchestra has written, at the pace of the telephone.
class Player extends AudioWorkletProcessor {
  constructor() {
    super();
    this.queue = []; this.at = 1; this.step = 1; this.gain = 0; this.dry = false; this.heard = 0;
    this.h = [new Float32Array(4), new Float32Array(4)]; // the last four moments, for the curve between them
    this.port.onmessage = e => {
      this.step = e.data.step;
      this.pit = e.data.port;
      this.pit.onmessage = m => this.queue.push({ d: m.data, i: 0, n: m.data.length / 2 });
    };
  }
  next() {
    const q = this.queue[0];
    if (!q) return false;
    for (let c = 0; c < 2; c++) { const h = this.h[c]; h[0] = h[1]; h[1] = h[2]; h[2] = h[3]; h[3] = q.d[q.i + c * q.n]; }
    if (++q.i === q.n) this.queue.shift();
    return true;
  }
  process(_, [out]) {
    const n = out[0].length;
    for (let i = 0; i < n; i++) {
      let has = true;
      while (this.at >= 1 && (has = this.next())) this.at -= 1;
      if (!has) this.dry = this.pit !== undefined && this.heard > 0;
      // fades in, and out if the orchestra has fallen behind, instead of clicking
      this.gain += ((has ? 1 : 0) - this.gain) * 0.004;
      const t = has ? this.at : 1;
      for (let c = 0; c < 2; c++) {
        const [a, b, d, e] = this.h[c];
        const v = b + 0.5 * t * (d - a + t * (2 * a - 5 * b + 4 * d - e + t * (3 * (b - d) + e - a)));
        if (out[c]) out[c][i] = v * this.gain;
      }
      if (has) this.at += this.step;
    }
    this.heard += n;
    if (this.pit && this.queue.length < 40) {
      let left = 0;
      for (const q of this.queue) left += q.n - q.i;
      // tell the pit now and then, not a thousand times a second
      if ((this.tick = (this.tick ?? 0) + 1) % 2 === 0 || this.dry) { this.pit.postMessage({ left, dry: this.dry }); this.dry = false; }
    }
    return true;
  }
}
registerProcessor('player', Player);
