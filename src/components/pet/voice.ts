import type { SpeciesName } from "./sprites";

export const CLIPS: Record<SpeciesName, string[]> = {
  cat: ["/sounds/meow-1.m4a", "/sounds/meow-2.m4a", "/sounds/meow-3.m4a"],
  dog: ["/sounds/bark-1.m4a", "/sounds/bark-2.m4a", "/sounds/bark-3.m4a"],
  bunny: [],
};

const VOLUME = 0.25;
const MAX_SOUNDS = 9;
const PITCH: Record<SpeciesName, [number, number]> = { cat: [1.1, 1.55], dog: [0.95, 1.3], bunny: [1, 1] };

export const hasVoice = (species: SpeciesName) => CLIPS[species].length > 0;

let context: AudioContext | null = null;
let current: { source: AudioBufferSourceNode; gain: GainNode } | null = null;
let talk: { done: boolean; hushed: boolean } | null = null;
const loaded = new Map<string, Promise<AudioBuffer | null>>();

function load(ctx: AudioContext, url: string): Promise<AudioBuffer | null> {
  let clip = loaded.get(url);
  if (!clip) {
    clip = fetch(url)
      .then((res) => (res.ok ? res.arrayBuffer() : Promise.reject(new Error(`${res.status}`))))
      .then((data) => ctx.decodeAudioData(data))
      .catch(() => {
        loaded.delete(url);
        return null;
      });
    loaded.set(url, clip);
  }
  return clip;
}

export function primeVoice(species: SpeciesName) {
  if (!hasVoice(species) || typeof AudioContext === "undefined") return;
  context ??= new AudioContext();
  if (context.state !== "running") void context.resume().catch(() => {});
  for (const url of CLIPS[species]) void load(context, url);
}

function play(ctx: AudioContext, clip: AudioBuffer, rate: number, volume: number): Promise<void> {
  const source = ctx.createBufferSource();
  const gain = ctx.createGain();
  source.buffer = clip;
  source.playbackRate.value = rate;
  gain.gain.value = volume;
  source.connect(gain).connect(ctx.destination);
  return new Promise((resolve) => {
    const sound = { source, gain };
    current = sound;
    source.onended = () => {
      if (current === sound) current = null;
      resolve();
    };
    source.start();
  });
}

const between = (low: number, high: number) => low + Math.random() * (high - low);
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function pickClip(species: SpeciesName, last?: string): string {
  const clips = CLIPS[species].filter((url) => url !== last);
  return clips[Math.floor(Math.random() * clips.length)];
}

export async function playVoice(species: SpeciesName) {
  const ctx = context;
  if (!ctx || talk || current || !hasVoice(species)) return;
  const clip = await load(ctx, pickClip(species));
  if (clip && ctx.state === "running" && !talk && !current) await play(ctx, clip, 1, VOLUME);
}

export async function startTalking(species: SpeciesName) {
  const ctx = context;
  hush();
  if (!ctx || !hasVoice(species)) return;
  const mine = { done: false, hushed: false };
  talk = mine;
  const [low, high] = PITCH[species];
  let url: string | undefined;
  let phrase = 0;
  for (let said = 0; said < MAX_SOUNDS && (said === 0 || !mine.done); said++) {
    url = pickClip(species, url);
    const clip = await load(ctx, url);
    if (mine.hushed || !clip || ctx.state !== "running") break;
    if (phrase === 0) phrase = Math.random() < 0.5 ? 2 : 3;
    phrase--;
    const rate = phrase === 0 ? between(low, (low + high) / 2) : between((low + high) / 2, high);
    await play(ctx, clip, rate, VOLUME * between(0.65, 1));
    if (mine.done || mine.hushed) break;
    await wait(phrase === 0 ? between(450, 900) : between(40, 160));
  }
  if (talk === mine) talk = null;
}

export function finishTalking() {
  if (talk) talk.done = true;
}

export function hush() {
  if (talk) talk.hushed = true;
  talk = null;
  if (!current || !context) return;
  const { source, gain } = current;
  current = null;
  gain.gain.setTargetAtTime(0, context.currentTime, 0.02);
  source.stop(context.currentTime + 0.1);
}
