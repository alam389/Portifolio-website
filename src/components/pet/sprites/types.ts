import type { Theme } from "@/components/theme";

export type { Theme };

export const SPRITE_SIZE = 16;

export type Frame = readonly string[];

export type Palette = Readonly<Record<string, string>>;

export interface Variant {
  label: string;
  colors: Palette;
  outline: Readonly<Record<Theme, string>>;
}

export interface SpeciesSprites {
  variants: Readonly<Record<string, Variant>>;
  frames: Readonly<Record<string, Frame>>;
}

export function paletteFor(variant: Variant, theme: Theme): Palette {
  return { ...variant.colors, o: variant.outline[theme] };
}
