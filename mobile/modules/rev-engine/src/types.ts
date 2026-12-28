export type RevEngine = {
  /** Resolves when the other calls may be used. */
  ready: Promise<void>;
  specs(): string;
  start(): Promise<void>;
  /** Builds an engine and swaps over to it. how: 0 plays the starter, 1 keeps the running engine's speed. */
  load(setup: number[], how: 0 | 1): void;
  /** Turns the running engine into this one. */
  morph(setup: number[]): void;
  command(kind: number, args: number[]): void;
  /** 33 telemetry values, level left and right in dB, recorded seconds or -1, then events. */
  poll(): number[];
  record(): void;
  /** A file URL, or '' when there was nothing to save. */
  saveRecording(name: string): Promise<string>;
};
