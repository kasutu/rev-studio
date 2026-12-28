import { requireNativeModule } from 'expo';
import type { RevEngine } from './types';

const native = requireNativeModule('RevEngine');
const engine: RevEngine = {
  ready: Promise.resolve(),
  specs: () => native.specs(),
  start: () => native.start(),
  load: (setup, how) => native.load(setup, how),
  morph: setup => native.morph(setup),
  command: (kind, args) => native.command(kind, args),
  poll: () => native.poll(),
  record: () => native.record(),
  saveRecording: name => native.saveRecording(name),
};
export default engine;
