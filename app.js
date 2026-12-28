// THE HOUSE AROUND THE GAME. Fetches the engine, plays the sound, keeps the saves, and answers
// what src/home.rs asks for through `skrot`.
import { FILES } from './files.js';

const $ = s => document.querySelector(s);
const ask = new URLSearchParams(location.search);
const touch = ask.has('tummar') || (matchMedia('(pointer: coarse)').matches && navigator.maxTouchPoints > 0);
const iphone = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const installed = matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || navigator.standalone === true;
const store = (() => { try { localStorage.setItem('?', '1'); localStorage.removeItem('?'); return localStorage; } catch { return null; } })();
const read = k => { try { return store?.getItem('skrot/' + k) ?? undefined; } catch { return undefined; } };
const write = (k, v) => { try { store.setItem('skrot/' + k, v); return true; } catch { return false; } };

const english = () => { try { const p = read('prefs.json'); return p ? !!JSON.parse(p).english : !/^(sv|nb|nn|no|da)/i.test(navigator.language); } catch { return false; } };
const t = (sv, en) => english() ? en : sv;
document.documentElement.lang = t('sv', 'en');
$('#what').textContent = t('Tomten letar efter skiftnyckeln …', 'Santa is looking for the spanner …');
$('#turn-text').textContent = t('Vrid telefonen', 'Turn your phone');

// Whether the browser reads the newer, quicker kind of sums. An iPhone does from 16.4.
const simd = (() => { try { return WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11])); } catch { return false; } })();
const VOICE = simd ? FILES.voice : FILES.plain;

// --- the glass: three picture points where one would do is wasted warmth --------------------
let most = 2; // three for a newer telephone, see go()
const real = Object.getOwnPropertyDescriptor(window, 'devicePixelRatio') ?? Object.getOwnPropertyDescriptor(Window.prototype, 'devicePixelRatio');
Object.defineProperty(window, 'devicePixelRatio', { configurable: true, get: () => Math.min(real.get.call(window), most) });
// or the engine measures the true points behind our back
if (globalThis.ResizeObserverEntry) delete ResizeObserverEntry.prototype.devicePixelContentBoxSize;

// --- sound: an orchestra in its own thread, see voice.js and player.js ----------------------
let ctx, worker, beat = 0, waiting = [];
async function orchestra() {
  if (ctx) return;
  const AC = window.AudioContext ?? window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC({ latencyHint: 'interactive' });
  try {
    await ctx.audioWorklet.addModule('player.js');
    const player = new AudioWorkletNode(ctx, 'player', { numberOfInputs: 0, outputChannelCount: [2] });
    // nobody hears the top third on a telephone, but the battery feels it
    const rate = ctx.sampleRate > 40000 ? ctx.sampleRate * 2 / 3 : ctx.sampleRate;
    const { port1, port2 } = new MessageChannel();
    worker = new Worker('voice.js');
    worker.onmessage = e => { beat = e.data; };
    worker.onerror = e => console.error('ljud: ' + e.message);
    worker.postMessage({ wasm: VOICE, rate, port: port1 }, [port1]);
    player.port.postMessage({ step: rate / ctx.sampleRate, port: port2 }, [port2]);
    player.connect(ctx.destination);
    for (const w of waiting) worker.postMessage(w, [w.buffer]);
    waiting = [];
  } catch (e) { console.error('ljud: ' + e); }
}
const wake = () => { if (!document.hidden && ctx && ctx.state !== 'running') ctx.resume().catch(() => {}); };
for (const e of ['pointerdown', 'pointerup', 'touchend', 'keydown']) window.addEventListener(e, () => { orchestra().then(wake); wake(); firstTouch(); }, { capture: true, passive: true });

// --- staying awake, staying large -----------------------------------------------------------
let lock, large = false;
async function awake() { try { if (!document.hidden && navigator.wakeLock && (!lock || lock.released)) lock = await navigator.wakeLock.request('screen'); } catch {} }
function firstTouch() {
  awake();
  if (large || installed || !touch || iphone) return;
  // refused while the finger is on its way down, granted when it lifts; once is enough
  document.documentElement.requestFullscreen?.({ navigationUI: 'hide' })?.then(() => { large = true; return screen.orientation?.lock?.('landscape'); }).catch(() => {});
}
let gone = false;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { gone = true; ctx?.suspend(); } else { awake(); wake(); }
});
window.addEventListener('pagehide', () => { gone = true; });

// --- what the notch takes ------------------------------------------------------------------
let rims = [0, 0, 0, 0];
const measure = () => {
  const s = getComputedStyle($('#rims')), px = k => parseFloat(s[k]) || 0;
  // on an iPhone both sides are kept free; the side without a notch can spare a little
  rims = [px('paddingLeft'), px('paddingTop'), px('paddingRight'), px('paddingBottom')].map((v, i) => i === 3 ? v * .6 : v);
};
measure();
window.addEventListener('resize', () => { measure(); setTimeout(measure, 400); });

// --- postcards -----------------------------------------------------------------------------
const dialog = $('#card');
let url;
function card(jpeg) {
  const file = new File([jpeg.slice()], 'julkort.jpg', { type: 'image/jpeg' });
  if (url) URL.revokeObjectURL(url);
  url = URL.createObjectURL(file);
  dialog.querySelector('img').src = url;
  const share = $('#card-share'), save = $('#card-save');
  share.textContent = t('Skicka', 'Share');
  save.textContent = t('Spara', 'Save');
  $('#card-close').textContent = t('Stäng', 'Close');
  save.href = url;
  share.hidden = !navigator.canShare?.({ files: [file] });
  save.hidden = iphone && !share.hidden; // an iPhone saves from its own share sheet
  share.onclick = () => navigator.share({ files: [file] }).catch(() => {});
  // before iOS 15.4 there are no such windows; then it is laid on top by hand, see style.css
  if (dialog.showModal) { if (!dialog.open) dialog.showModal(); } else dialog.setAttribute('open', '');
}
$('#card-close').onclick = () => dialog.close ? dialog.close() : dialog.removeAttribute('open');

// --- what the game asks for ----------------------------------------------------------------
let chart, shown = 0, fall = trouble;
globalThis.skrot = {
  load: read,
  store: write,
  card,
  now: () => Date.now(),
  has: w => w === 'touch' ? touch : w === 'rich' ? ask.has('fin') : false,
  sound: notes => {
    const n = notes.slice();
    if (worker) worker.postMessage(n, [n.buffer]);
    else { waiting.push(n); if (waiting.length > 2) waiting.shift(); }
    return beat;
  },
  ready: () => {
    shown = performance.now();
    write('motor-start', '');
    if (document.documentElement.dataset.motor === 'webgpu') write('motor-bad', '0');
    keepAll();
    $('#curtain').classList.add('gone');
    setTimeout(() => $('#curtain').remove(), 700);
  },
  // the engine has given up: before the first picture the other one may do better, after it the save will
  size: () => { const r = $('#stage').getBoundingClientRect(); return new Float32Array([r.width || innerWidth, r.height || innerHeight]); },
  stopped: () => { if ($('#curtain')) fall(new Error('motorn stannade')); else if (performance.now() - shown > 30000) location.reload(); },
  left: () => { const g = gone; gone = false; return g; },
  edges: () => Float32Array.from(rims),
  chart: () => { const c = chart; chart = null; return c; },
};

// The first time, the engine arrives before the service worker does; ask it to keep what we use.
async function keepAll() {
  if (!navigator.serviceWorker?.controller && !ask.has('utan-sw')) await navigator.serviceWorker?.ready;
  const f = FILES[document.documentElement.dataset.motor];
  (await navigator.serviceWorker?.getRegistration())?.active?.postMessage({ keep: [f.js, f.wasm, FILES.land, VOICE] });
}

// --- installing it -------------------------------------------------------------------------
function invite() {
  const hint = $('#hint'), button = $('#install');
  if (installed || !touch) return;
  if (iphone) {
    hint.hidden = false;
    hint.textContent = t('Spela i helskärm: tryck på Dela i Safari och välj ”Lägg till på hemskärmen”.', 'For full screen: tap Share in Safari and choose “Add to Home Screen”.');
  }
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    button.textContent = t('Installera spelet', 'Install the game');
    button.hidden = false;
    button.onclick = () => { button.hidden = true; e.prompt(); };
  });
}
invite();

// --- fetching the engine -------------------------------------------------------------------
const parts = {};
function progress(name, got, of) {
  parts[name] = [Math.min(got, of), of];
  const [a, b] = Object.values(parts).reduce((s, p) => [s[0] + p[0], s[1] + p[1]], [0, 0]);
  $('#bar i').style.width = Math.max(3, a / b * 100) + '%';
}
async function fetched(name, file, size) {
  progress(name, 0, size);
  const r = await fetch(file);
  if (!r.ok) throw new Error(`${file}: ${r.status}`);
  if (!r.body?.getReader) return r;
  let got = 0;
  const from = r.body.getReader();
  const body = new ReadableStream({ async pull(c) {
    const { done, value } = await from.read();
    if (done) { progress(name, size, size); return c.close(); }
    progress(name, got += value.length, size);
    c.enqueue(value);
  } });
  return new Response(body, { headers: { 'Content-Type': r.headers.get('Content-Type') ?? 'application/wasm' } });
}
/// The newer way to the graphics if there is one, and it did not fail us last time.
async function motor() {
  const want = ask.get('motor');
  if (want && FILES[want]) return want;
  // twice in a row it never got as far as a picture: take the other road, and try again in a week
  let bad = +(read('motor-bad') || 0);
  // (a new engine gets a new chance at once)
  if (read('motor-of') !== FILES.webgpu?.wasm || bad >= 2 && !(Date.now() - +(read('motor-when') || 0) < 7 * 864e5)) bad = 0;
  if (read('motor-start') === 'webgpu') fell(++bad);
  if (FILES.webgpu && simd && bad < 2) {
    try { if (await navigator.gpu?.requestAdapter()) return 'webgpu'; } catch {}
  }
  if (!FILES.webgl) return 'webgpu';
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl || !halves(gl)) throw new Old();
  gl.getExtension('WEBGL_lose_context')?.loseContext(); // only asking
  return 'webgl';
}
const fell = n => { write('motor-bad', String(n)); write('motor-when', String(Date.now())); write('motor-of', FILES.webgpu?.wasm ?? ''); };
class Old extends Error {}
/// The game paints with more light than a screen can show. An iPhone before iOS 16.4 may only offer that
/// in half precision, which is what the game uses, except for the glow round the lamps. The engine does
/// not know the word for it, so it is told that all is well, and the glow is given a kind of paper that works.
function halves(gl) {
  if (gl.getExtension('EXT_color_buffer_float')) return true;
  if (!gl.getExtension('EXT_color_buffer_half_float')) return false;
  const P = WebGL2RenderingContext.prototype, { getSupportedExtensions: all, getExtension: one, texStorage2D: paper } = P;
  P.getSupportedExtensions = function () { return [...(all.call(this) ?? []), 'EXT_color_buffer_float']; };
  P.getExtension = function (n) { return one.call(this, n === 'EXT_color_buffer_float' ? 'EXT_color_buffer_half_float' : n); };
  P.texStorage2D = function (t, n, f, w, h) { return paper.call(this, t, n, f === 0x8C3A ? 0x881A : f, w, h); }; // R11F_G11F_B10F: RGBA16F
  return true;
}
/// Safari does not let a shader call a texture or a sampler by a second name (`let t = some_texture;`),
/// and the shaders that come with the engine do. There the first name is put back wherever the second is used.
function firstNames(code) {
  const things = new Set([...code.matchAll(/(\w+)\s*:\s*(?:texture_|sampler)/g)].map(m => m[1]));
  const seconds = [...code.matchAll(/\blet\s+(\w+)\s*=\s*(\w+)\s*;/g)].filter(m => things.has(m[2]));
  for (const { index, 0: line, 1: second, 2: first } of seconds.reverse()) {
    const from = index + line.length;
    let to = from;
    for (let deep = 0; to < code.length; to++) {
      if (code[to] === '{') deep++;
      else if (code[to] === '}' && --deep < 0) break;
    }
    const body = code.slice(from, to).replace(new RegExp(`(\\.\\s*)?\\b${second}\\b`, 'g'), (word, dot) => dot ? word : first);
    code = code.slice(0, index) + body + code.slice(to);
  }
  return code;
}
function trouble(e) {
  console.error(e);
  $('#bar').hidden = true;
  $('#what').textContent = e instanceof Old
    ? t('Den här webbläsaren är för gammal för släden. Det behövs iOS 15 eller en nyare Chrome, Firefox eller Safari.', 'This browser is too old for the sleigh. It needs iOS 15, or a newer Chrome, Firefox or Safari.')
    : navigator.onLine === false
    ? t('Ingen kontakt med nätet. Första gången måste spelet hämtas.', 'No connection. The game has to be fetched the first time.')
    : t('Släden startade inte. Prova att ladda om, eller en nyare webbläsare.', 'The sleigh won’t start. Try reloading, or a newer browser.');
  $('#hint').hidden = e instanceof Old;
  $('#hint').textContent = String(e?.message ?? e).slice(0, 200);
}
async function go() {
  const kind = await motor(), f = FILES[kind];
  document.documentElement.dataset.motor = kind;
  if (kind === 'webgpu') {
    // three points where one would do, unless that was too much for this telephone the last time
    most = touch && read('glass') !== f.wasm ? 3 : 2;
    if (!navigator.gpu.wgslLanguageFeatures?.has('texture_and_sampler_let') || ask.has('namn')) {
      const make = GPUDevice.prototype.createShaderModule;
      GPUDevice.prototype.createShaderModule = function (d) { return make.call(this, { ...d, code: firstNames(d.code) }); };
    }
    // a telephone may take the graphics away while we are in a pocket: start again from the save
    const old = GPUAdapter.prototype.requestDevice;
    GPUAdapter.prototype.requestDevice = async function (...a) {
      const d = await old.apply(this, a);
      d.lost.then(i => { if (i.reason !== 'destroyed') location.reload(); });
      return d;
    };
  } else {
    $('#game').addEventListener('webglcontextlost', () => setTimeout(() => location.reload(), 300));
    // Where a value is the same all over a triangle, WebGL reads it from the last corner and Metal from the
    // first, so Safari rewrites every triangle. Ours have the same value in all corners: any one will do.
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (...a) {
      const gl = get.apply(this, a);
      if (a[0] === 'webgl2') gl?.getExtension('WEBGL_provoking_vertex')?.provokingVertexWEBGL(0x8E4D); // FIRST_VERTEX_CONVENTION
      return gl;
    };
  }
  const [glue, wasm, land] = await Promise.all([
    import('./' + f.js), fetched('wasm', f.wasm, f.size),
    fetched('land', FILES.land, FILES.landSize).then(r => r.arrayBuffer()),
  ]);
  chart = new Uint8Array(land);
  write('motor-start', kind);
  // if it falls over before the first picture, say so, or take the other road
  fall = e => {
    if (!$('#curtain') || $('#curtain').classList.contains('gone') || /control flow/.test(String(e?.message ?? e))) return;
    console.warn('motorn föll: ' + (e?.stack ?? e));
    if (most > 2) { write('glass', f.wasm); if (read('glass') === f.wasm) return location.reload(); }
    if (kind === 'webgpu' && FILES.webgl && !ask.get('motor')) { fell(2); location.reload(); }
    else trouble(e);
  };
  window.addEventListener('error', e => fall(e.error ?? e.message));
  window.addEventListener('unhandledrejection', e => fall(e.reason));
  // a minute without a picture is no slow telephone, it is a WebGPU that has got stuck
  if (kind === 'webgpu') setTimeout(() => { if (!document.hidden) fall(new Error('ingen bild')); }, 60000);
  $('#what').textContent = t('Tomten blandar färgerna …', 'Santa is mixing the paints …');
  try { await glue.default({ module_or_path: wasm }); }
  catch (e) { fall(e); } // how winit says that it has taken over
}
go().catch(trouble);
for (const e of ['beforeunload', 'pagehide']) window.addEventListener(e, () => write('motor-start', ''));
window.addEventListener('contextmenu', e => { if (!dialog.open) e.preventDefault(); });
document.addEventListener('gesturestart', e => e.preventDefault());

if ('serviceWorker' in navigator && !ask.has('utan-sw')) {
  navigator.serviceWorker.register('sw.js').catch(e => console.warn('sw: ' + e));
  navigator.storage?.persist?.().catch(() => {});
}
