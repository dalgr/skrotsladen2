// The orchestra pit: turns what the game asks for into sound, a little ahead of the player.
const CHUNK = 512;
let x, port, mem, early = [];
let ahead = 0, want = CHUNK * 4;

function obey(notes) {
  const p = x.inbox(notes.length);
  new Float32Array(x.memory.buffer, p, notes.length).set(notes);
  x.obey();
}
function fill() {
  while (ahead < want) {
    const p = x.render(CHUNK);
    const out = new Float32Array(x.memory.buffer, p, CHUNK * 2).slice();
    port.postMessage(out, [out.buffer]);
    ahead += CHUNK;
  }
  postMessage(x.beat());
}
onmessage = async e => {
  if (e.data instanceof Float32Array) return x ? obey(e.data) : void early.push(e.data);
  const { wasm, rate } = e.data;
  port = e.data.port;
  const r = await fetch(wasm);
  const m = await WebAssembly.instantiate(await r.arrayBuffer(), {});
  m.instance.exports.start(rate);
  x = m.instance.exports;
  for (const n of early.slice(-2)) obey(n);
  early = [];
  port.onmessage = ({ data }) => {
    // data: how much is left to play, and whether it ran dry
    ahead = data.left;
    if (data.dry && want < CHUNK * 16) want += CHUNK;
    fill();
  };
  fill();
};
