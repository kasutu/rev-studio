import type { RevEngine } from './types';
import code from '../web/wasm';

let x: any, ctx: AudioContext;
const put = (a: number[]) => { new Float64Array(x.memory.buffer, x.rc_io(), a.length).set(a); return a.length; };
const engine: RevEngine = {
  ready: WebAssembly.compile(Uint8Array.from(atob(code), c => c.charCodeAt(0))).then(async mod => {
    const imports: any = {};
    for (const i of WebAssembly.Module.imports(mod)) (imports[i.module] ??= {})[i.name] = () => 0;
    x = (await WebAssembly.instantiate(mod, imports)).exports; x._initialize?.();
  }),
  specs() { const p = x.rc_specs(), v = new Uint8Array(x.memory.buffer); let e = p; while (v[e]) e++; return new TextDecoder().decode(v.slice(p, e)); },
  async start() {
    ctx = new AudioContext({ sampleRate: 48000 }); const node = ctx.createScriptProcessor(1024, 0, 2);
    node.onaudioprocess = e => { x.rc_build(); const p = x.rc_pull(1024), a = new Float32Array(x.memory.buffer, p, 2048); for (const c of [0, 1]) { const o = e.outputBuffer.getChannelData(c); for (let i = 0; i < 1024; i++) o[i] = a[2 * i + c]; } };
    node.connect(ctx.destination); (globalThis as any).__node = node; await ctx.resume();
  },
  load: (a, how) => x.rc_load(put(a), how),
  morph: a => x.rc_morph(put(a)),
  command: (k, a) => x.rc_command(k, put(a)),
  poll: () => { const n = x.rc_poll(); return Array.from(new Float64Array(x.memory.buffer, x.rc_io(), n)); },
  record() {},
  saveRecording: async () => '',
};
export default engine;
