import { bunny } from "./bunny";
import { cat } from "./cat";
import { dog } from "./dog";
import { outline } from "./outline";
import type { Frame, SpeciesSprites } from "./types";

export { BALL, BALL_COLORS } from "./ball";
export { FOOD, bitten } from "./food";
export { SPRITE_SIZE, paletteFor } from "./types";
export type { Frame, Palette, Theme, Variant } from "./types";

export const SPECIES = { cat, dog, bunny } as const;
export type SpeciesName = keyof typeof SPECIES;
export const SPECIES_NAMES = Object.keys(SPECIES) as SpeciesName[];

export function variantsOf(species: SpeciesName) {
  return Object.entries(SPECIES[species].variants);
}

export const defaultCoat = (species: SpeciesName) => variantsOf(species)[0][0];

export interface Animation {
  frames: readonly string[];
  fps: number;
}

const shared: Record<string, Animation> = {
  idle: { frames: ["idle1", "idle1", "idle1", "idle1", "idle1", "idle2"], fps: 3 },
  sit: { frames: ["sit"], fps: 1 },
  walk: { frames: ["walk1", "walk2", "walk3", "walk4"], fps: 8 },
  jump: { frames: ["crouch", "jump", "fall", "crouch"], fps: 6 },
  sleep: { frames: ["sleep1", "sleep2"], fps: 1.5 },
  held: { frames: ["held"], fps: 1 },
  happy: { frames: ["happy"], fps: 1 },
  eat: { frames: ["eat1", "eat2"], fps: 4 },
};

export const ANIMATIONS: Record<SpeciesName, Record<string, Animation>> = {
  cat: { ...shared, swat: { frames: ["sit", "swat1", "swat2", "swat1"], fps: 6 } },
  dog: { ...shared, carry: { frames: ["carry1", "carry2", "carry3", "carry4"], fps: 8 } },
  bunny: {
    ...shared,
    walk: { ...shared.walk, fps: 10 },
    nudge: { frames: ["nudge1", "nudge2"], fps: 4 },
  },
};

export interface Traits {
  walk: number;
  jump: number;
  fetch: "carry" | "swat" | "nudge";
  ballInterest: number;
  lift: Readonly<Record<string, number>>;
  cursor: "eager" | "stalk" | "skittish";
  notice: number;
}

export const TRAITS: Record<SpeciesName, Traits> = {
  cat: { walk: 22, jump: 190, fetch: "swat", ballInterest: 0.75, lift: { walk2: 1, walk4: 1 }, cursor: "stalk", notice: 0.6 },
  dog: { walk: 30, jump: 120, fetch: "carry", ballInterest: 1, lift: { walk2: 1, walk4: 1 }, cursor: "eager", notice: 1 },
  bunny: { walk: 26, jump: 160, fetch: "nudge", ballInterest: 1, lift: { walk2: 2, walk3: 4 }, cursor: "skittish", notice: 0.8 },
};

const cache = new Map<SpeciesSprites, Record<string, Frame>>();

export function outlinedFrames(species: SpeciesName): Record<string, Frame> {
  const sprites = SPECIES[species];
  let frames = cache.get(sprites);
  if (!frames) {
    frames = Object.fromEntries(
      Object.entries(sprites.frames).map(([name, frame]) => [name, outline(frame)]),
    );
    cache.set(sprites, frames);
  }
  return frames;
}
