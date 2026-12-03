/// <reference lib="dom" />

export type SoundCue =
  | "tap"
  | "confirm"
  | "switchBall"
  | "attackPhysical"
  | "attackSpecial"
  | "attackStatus"
  | "hitNormal"
  | "hitSuper"
  | "hitResist"
  | "hitCrit"
  | "protect"
  | "miss"
  | "statUp"
  | "statDown"
  | "heal"
  | "faint"
  | "victory"
  | "defeat";

type ToneSpec = {
  type: OscillatorType;
  freqStart: number;
  freqEnd?: number;
  startOffset: number;
  duration: number;
  gain: number;
};

const MUTE_STORAGE_KEY = "pokebot_arena_muted";

const CUE_TONES: Record<
  Exclude<SoundCue, "hitNormal" | "hitCrit" | "attackPhysical">,
  ToneSpec[]
> = {
  tap: [
    { type: "square", freqStart: 660, freqEnd: 880, startOffset: 0, duration: 0.045, gain: 0.07 },
  ],
  confirm: [
    { type: "square", freqStart: 587, startOffset: 0, duration: 0.055, gain: 0.08 },
    { type: "square", freqStart: 880, startOffset: 0.055, duration: 0.08, gain: 0.08 },
  ],
  switchBall: [
    { type: "triangle", freqStart: 360, freqEnd: 920, startOffset: 0, duration: 0.11, gain: 0.11 },
    { type: "square", freqStart: 1046, startOffset: 0.11, duration: 0.06, gain: 0.08 },
  ],
  attackSpecial: [
    { type: "sawtooth", freqStart: 320, freqEnd: 980, startOffset: 0, duration: 0.16, gain: 0.08 },
    {
      type: "triangle",
      freqStart: 640,
      freqEnd: 1240,
      startOffset: 0.08,
      duration: 0.14,
      gain: 0.07,
    },
  ],
  attackStatus: [
    { type: "triangle", freqStart: 520, freqEnd: 780, startOffset: 0, duration: 0.12, gain: 0.08 },
    { type: "sine", freqStart: 780, freqEnd: 520, startOffset: 0.1, duration: 0.12, gain: 0.07 },
  ],
  hitSuper: [
    { type: "square", freqStart: 220, freqEnd: 120, startOffset: 0, duration: 0.09, gain: 0.12 },
    { type: "square", freqStart: 660, startOffset: 0.07, duration: 0.07, gain: 0.1 },
    { type: "square", freqStart: 988, startOffset: 0.13, duration: 0.11, gain: 0.1 },
  ],
  hitResist: [
    { type: "triangle", freqStart: 190, freqEnd: 110, startOffset: 0, duration: 0.11, gain: 0.1 },
  ],
  protect: [
    { type: "triangle", freqStart: 880, freqEnd: 1320, startOffset: 0, duration: 0.08, gain: 0.09 },
    { type: "sine", freqStart: 1320, startOffset: 0.07, duration: 0.11, gain: 0.08 },
  ],
  miss: [
    { type: "triangle", freqStart: 420, freqEnd: 240, startOffset: 0, duration: 0.12, gain: 0.08 },
  ],
  statUp: [
    { type: "square", freqStart: 440, startOffset: 0, duration: 0.06, gain: 0.07 },
    { type: "square", freqStart: 554, startOffset: 0.06, duration: 0.06, gain: 0.07 },
    { type: "square", freqStart: 659, startOffset: 0.12, duration: 0.06, gain: 0.07 },
    { type: "square", freqStart: 880, startOffset: 0.18, duration: 0.1, gain: 0.08 },
  ],
  statDown: [
    { type: "square", freqStart: 587, startOffset: 0, duration: 0.07, gain: 0.07 },
    { type: "square", freqStart: 440, startOffset: 0.07, duration: 0.07, gain: 0.07 },
    { type: "square", freqStart: 294, startOffset: 0.14, duration: 0.12, gain: 0.08 },
  ],
  heal: [
    { type: "sine", freqStart: 523, startOffset: 0, duration: 0.08, gain: 0.08 },
    { type: "sine", freqStart: 659, startOffset: 0.07, duration: 0.08, gain: 0.08 },
    { type: "sine", freqStart: 784, startOffset: 0.14, duration: 0.12, gain: 0.09 },
  ],
  faint: [
    { type: "square", freqStart: 440, freqEnd: 130, startOffset: 0, duration: 0.34, gain: 0.1 },
    {
      type: "triangle",
      freqStart: 220,
      freqEnd: 70,
      startOffset: 0.06,
      duration: 0.32,
      gain: 0.09,
    },
  ],
  victory: [
    { type: "square", freqStart: 523, startOffset: 0, duration: 0.09, gain: 0.09 },
    { type: "square", freqStart: 659, startOffset: 0.09, duration: 0.09, gain: 0.09 },
    { type: "square", freqStart: 784, startOffset: 0.18, duration: 0.09, gain: 0.09 },
    { type: "square", freqStart: 1046, startOffset: 0.27, duration: 0.24, gain: 0.1 },
  ],
  defeat: [
    { type: "triangle", freqStart: 392, startOffset: 0, duration: 0.14, gain: 0.09 },
    { type: "triangle", freqStart: 349, startOffset: 0.14, duration: 0.14, gain: 0.09 },
    { type: "triangle", freqStart: 294, startOffset: 0.28, duration: 0.28, gain: 0.1 },
  ],
};

function resolveAudioContextCtor(): typeof AudioContext | null {
  if (typeof window === "undefined") return null;
  const win = window as Window & { webkitAudioContext?: typeof AudioContext };
  return window.AudioContext ?? win.webkitAudioContext ?? null;
}

/**
 * Lightweight zero-asset retro handheld SFX synthesizer using the browser's
 * Web Audio API. Safely degrades to a no-op when audio is blocked or unavailable.
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted: boolean;

  constructor(private readonly storageKey: string = MUTE_STORAGE_KEY) {
    this.muted = this.readStoredMute();
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMuted(): boolean {
    this.muted = !this.muted;
    this.writeStoredMute(this.muted);
    if (!this.muted) {
      this.unlock();
      this.play("tap");
    }
    return this.muted;
  }

  public unlock(): void {
    if (this.muted) return;
    const context = this.ensureContext();
    if (context && context.state === "suspended") {
      void context.resume().catch(() => undefined);
    }
  }

  public play(cue: SoundCue): void {
    if (this.muted) return;
    const context = this.ensureContext();
    if (!context) return;

    if (context.state === "suspended") {
      void context.resume().catch(() => undefined);
    }

    const now = context.currentTime;
    if (cue === "attackPhysical") {
      this.scheduleNoiseBurst(context, now, 0.08, 0.09, 1400);
      this.scheduleTone(context, now, {
        type: "square",
        freqStart: 280,
        freqEnd: 120,
        startOffset: 0,
        duration: 0.09,
        gain: 0.09,
      });
      return;
    }

    if (cue === "hitNormal") {
      this.scheduleNoiseBurst(context, now, 0.09, 0.11, 900);
      this.scheduleTone(context, now, {
        type: "square",
        freqStart: 200,
        freqEnd: 85,
        startOffset: 0,
        duration: 0.1,
        gain: 0.1,
      });
      return;
    }

    if (cue === "hitCrit") {
      this.scheduleNoiseBurst(context, now, 0.14, 0.13, 1800);
      this.scheduleTone(context, now, {
        type: "square",
        freqStart: 320,
        freqEnd: 95,
        startOffset: 0,
        duration: 0.12,
        gain: 0.12,
      });
      this.scheduleTone(context, now, {
        type: "square",
        freqStart: 1046,
        freqEnd: 1318,
        startOffset: 0.09,
        duration: 0.12,
        gain: 0.1,
      });
      return;
    }

    for (const tone of CUE_TONES[cue]) {
      this.scheduleTone(context, now, tone);
    }
  }

  private ensureContext(): AudioContext | null {
    if (this.ctx) return this.ctx;
    const Ctor = resolveAudioContextCtor();
    if (!Ctor) return null;
    try {
      this.ctx = new Ctor();
      return this.ctx;
    } catch {
      return null;
    }
  }

  private scheduleTone(context: AudioContext, baseTime: number, tone: ToneSpec): void {
    const start = baseTime + tone.startOffset;
    const stop = start + tone.duration;
    const osc = context.createOscillator();
    const gainNode = context.createGain();

    osc.type = tone.type;
    osc.frequency.setValueAtTime(tone.freqStart, start);
    if (tone.freqEnd !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, tone.freqEnd), stop);
    }

    gainNode.gain.setValueAtTime(0.0001, start);
    gainNode.gain.linearRampToValueAtTime(tone.gain, start + 0.01);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, stop);

    osc.connect(gainNode);
    gainNode.connect(context.destination);
    osc.start(start);
    osc.stop(stop + 0.01);
  }

  private scheduleNoiseBurst(
    context: AudioContext,
    start: number,
    duration: number,
    gain: number,
    cutoffHz: number,
  ): void {
    const sampleCount = Math.max(1, Math.floor(context.sampleRate * duration));
    const buffer = context.createBuffer(1, sampleCount, context.sampleRate);
    const channel = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      channel[i] = Math.random() * 2 - 1;
    }

    const source = context.createBufferSource();
    source.buffer = buffer;

    const filter = context.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(cutoffHz, start);

    const gainNode = context.createGain();
    gainNode.gain.setValueAtTime(gain, start);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    source.connect(filter);
    filter.connect(gainNode);
    gainNode.connect(context.destination);
    source.start(start);
    source.stop(start + duration + 0.01);
  }

  private readStoredMute(): boolean {
    try {
      return typeof localStorage !== "undefined" && localStorage.getItem(this.storageKey) === "1";
    } catch {
      return false;
    }
  }

  private writeStoredMute(value: boolean): void {
    try {
      if (typeof localStorage !== "undefined") {
        localStorage.setItem(this.storageKey, value ? "1" : "0");
      }
    } catch {
      // Ignore storage quota / privacy mode errors.
    }
  }
}
