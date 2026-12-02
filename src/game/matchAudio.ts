import { MAX_LAUNCH_SPEED } from "../system";

let context: AudioContext | undefined;
let strike: AudioBuffer | undefined;
const impacts = new Map<"glass" | "cushion", AudioBuffer>();
let lastImpactAt = -Infinity;
const defaults = { mute: false, effects: true, music: false, effectsVolume: 65, musicVolume: 25 };
type AudioSettings = typeof defaults;
const settingsKey = "liongame.audio";
export const audioSettings: AudioSettings = { ...defaults };
try {
  const saved = JSON.parse(localStorage.getItem(settingsKey) ?? "{}");
  for (const key of ["mute", "effects", "music"] as const) {
    if (typeof saved?.[key] === "boolean") audioSettings[key] = saved[key];
  }
  for (const key of ["effectsVolume", "musicVolume"] as const) {
    if (Number.isFinite(saved?.[key])) audioSettings[key] = Math.max(0, Math.min(100, saved[key]));
  }
} catch {
  // Storage is optional.
}

let effectsBus: GainNode | undefined;
const activeEffects = new Set<AudioBufferSourceNode>();

export function stopMatchEffects() {
  for (const source of activeEffects) source.stop();
  activeEffects.clear();
  lastImpactAt = -Infinity;
}
export function saveAudioSettings() {
  if (effectsBus) effectsBus.gain.setTargetAtTime(
    audioSettings.mute || !audioSettings.effects ? 0 : audioSettings.effectsVolume / 100,
    effectsBus.context.currentTime, 0.012
  );
  updateMusic();
  try { localStorage.setItem(settingsKey, JSON.stringify(audioSettings)); } catch { /* optional storage */ }
}

export function unlockMatchAudio() {
  try {
    context ??= new AudioContext();
    if (!effectsBus) {
      effectsBus = context.createGain();
      effectsBus.connect(context.destination);
      effectsBus.gain.value = audioSettings.mute || !audioSettings.effects ? 0 : audioSettings.effectsVolume / 100;
    }
    if (context.state === "suspended") void context.resume().then(updateMusic).catch(() => undefined);
    else updateMusic();
  } catch {
    // Audio availability must never affect play.
  }
}

export function playShotSound(speed: number) {
  const audio = context;
  if (!audio || audio.state !== "running" || !Number.isFinite(speed) || speed <= 0) return;
  const strength = Math.min(1, speed / MAX_LAUNCH_SPEED);
  if (!strike) {
    strike = audio.createBuffer(1, Math.floor(audio.sampleRate * 0.07), audio.sampleRate);
    const samples = strike.getChannelData(0);
    for (let i = 0; i < samples.length; i += 1) {
      const t = i / audio.sampleRate;
      samples[i] = (0.48 * Math.sin(t * 2 * Math.PI * 1240) * Math.exp(-120 * t)
        + 0.30 * Math.sin(t * 2 * Math.PI * 385) * Math.exp(-65 * t)
        + 0.22 * (2 * Math.random() - 1) * Math.exp(-420 * t)) * Math.min(1, t * 2500);
    }
  }
  playBuffer(audio, strike, 1.17 - strength * 0.29, 0.13 + 0.29 * strength);
}

export function playImpactSound(kind: "glass" | "cushion", speed: number) {
  const audio = context;
  if (!audio || audio.state !== "running" || !Number.isFinite(speed) || speed < 18 ||
      audio.currentTime - lastImpactAt < 0.045) return;
  lastImpactAt = audio.currentTime;
  let buffer = impacts.get(kind);
  if (!buffer) {
    const glass = kind === "glass";
    buffer = audio.createBuffer(1, Math.floor(audio.sampleRate * (glass ? 0.065 : 0.055)), audio.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) {
      const t = i / audio.sampleRate;
      samples[i] = Math.min(1, t * 3000) * (glass
        ? (0.54 * Math.sin(t * 2 * Math.PI * 2080) + 0.24 * Math.sin(t * 2 * Math.PI * 3170)) * Math.exp(-105 * t)
        : (0.55 * Math.sin(t * 2 * Math.PI * 173) + 0.3 * (2 * Math.random() - 1)) * Math.exp(-175 * t));
    }
    impacts.set(kind, buffer);
  }
  playBuffer(audio, buffer, 1, 0.07 + 0.23 * Math.sqrt(Math.min(1, speed / MAX_LAUNCH_SPEED)));
}

function playBuffer(audio: AudioContext, buffer: AudioBuffer, rate: number, volume: number) {
  if (!effectsBus || audioSettings.mute || !audioSettings.effects || audioSettings.effectsVolume === 0) return;
  const source = audio.createBufferSource();
  const gain = audio.createGain();
  source.buffer = buffer;
  source.playbackRate.value = rate;
  gain.gain.value = volume;
  source.connect(gain).connect(effectsBus);
  source.onended = () => {
    activeEffects.delete(source);
    source.disconnect();
    gain.disconnect();
  };
  source.start();
  activeEffects.add(source);
}

const cueNotes = {
  click: [74], select: [67, 74], join: [60, 64, 71], ready: [65, 72], start: [60, 67, 76],
  hole: [72, 76, 81], bonus: [67, 74, 79], lion: [31], elimination: [39],
  turn: [65], yourTurn: [65, 72], victory: [60, 64, 67, 72], defeat: [62, 57, 53],
} as const;
export type AudioCue = keyof typeof cueNotes;
const cues = new Map<AudioCue, AudioBuffer>();
const cueDuration: Partial<Record<AudioCue, number>> = {
  click: 0.085, hole: 0.26, bonus: 0.29, lion: 0.55, elimination: 0.17,
  turn: 0.12, yourTurn: 0.14, victory: 0.41, defeat: 0.32,
};

function mixNote(samples: Float32Array, rate: number, note: number, start: number,
  duration: number, gain: number, rough = false) {
  const offset = Math.round(rate * start);
  const length = Math.min(Math.round(rate * duration), samples.length - offset);
  const frequency = 440 * Math.pow(2, (note - 69) / 12);
  for (let i = 0; i < length; i++) {
    const t = i / rate;
    const phase = t * 2 * Math.PI * frequency;
    const attack = Math.min(1, t / (rough ? 0.028 : 0.009));
    const release = Math.min(1, (duration - t) / 0.045);
    const tone = rough ? Math.sin(phase + Math.sin(phase * 0.51) * 2.6) + 0.18 * (Math.random() * 2 - 1)
      : Math.sin(phase) + 0.24 * Math.sin(2.002 * phase) * Math.exp(-7 * t)
        + 0.10 * Math.sin(3.006 * phase) * Math.exp(-14 * t);
    samples[offset + i] += gain * tone * attack * release * Math.exp(-(rough ? 4 : 5) * t);
  }
}

export function playAudioCue(cue: AudioCue) {
  const audio = context;
  if (!audio || audio.state !== "running") return;
  let buffer = cues.get(cue);
  if (!buffer) {
    const notes = cueNotes[cue];
    const rough = cue === "lion" || cue === "elimination";
    const duration = cueDuration[cue] ?? 0.23;
    const interval = 0.07;
    buffer = audio.createBuffer(1, Math.ceil(audio.sampleRate * (duration + interval * (notes.length - 1))), audio.sampleRate);
    const samples = buffer.getChannelData(0);
    notes.forEach((note, index) => mixNote(samples, audio.sampleRate, note,
      index * interval, duration, rough ? 0.34 : 0.16, rough));
    cues.set(cue, buffer);
  }
  playBuffer(audio, buffer, 1, 1);
}

let musicSource: AudioBufferSourceNode | undefined;
let musicGain: GainNode | undefined;
let musicBuffer: AudioBuffer | undefined;
let gameMusic = false;

export function setGameMusic(playing: boolean) {
  gameMusic = playing;
  updateMusic();
}

function updateMusic() {
  const audio = context;
  if (!audio || audio.state !== "running") return;
  const volume = audioSettings.mute || !audioSettings.music ? 0 :
    audioSettings.musicVolume / 100 * (gameMusic ? 0.22 : 0.38);
  if (volume > 0 && !musicSource) {
    if (!musicBuffer) {
      const beat = 60 / 76;
      const chords = [
        [41, 57, 60, 64, 67], [46, 56, 60, 62, 67], [39, 55, 58, 62, 65], [44, 55, 59, 62, 65],
        [43, 53, 57, 58, 62], [48, 58, 62, 64, 69], [41, 57, 60, 64, 69], [48, 58, 61, 64, 67],
      ];
      const melody = [76, 74, 70, 71, 69, 72, 76, 73];
      musicBuffer = audio.createBuffer(1, Math.floor(audio.sampleRate * beat * 32), audio.sampleRate);
      const samples = musicBuffer.getChannelData(0);
      chords.forEach(([bass, ...voicing], bar) => {
        const start = bar * 4 * beat;
        mixNote(samples, audio.sampleRate, bass, start, beat * 1.5, 0.24);
        mixNote(samples, audio.sampleRate, bass + 7, start + beat * 2, beat * 1.35, 0.16);
        voicing.forEach((note, i) => {
          mixNote(samples, audio.sampleRate, note, start + beat * 0.65 + i * 0.012, beat * 1.35, 0.085);
          mixNote(samples, audio.sampleRate, note, start + beat * 2.65 + i * 0.009, beat * 1.05, 0.062);
        });
        mixNote(samples, audio.sampleRate, melody[bar], start + beat * 1.65, beat * 0.85, 0.08);
      });
    }
    musicGain = audio.createGain();
    musicGain.gain.value = 0;
    musicSource = audio.createBufferSource();
    musicSource.buffer = musicBuffer;
    musicSource.loop = true;
    musicSource.connect(musicGain).connect(audio.destination);
    musicSource.start();
  }
  musicGain?.gain.setTargetAtTime(volume, audio.currentTime, 0.25);
}
