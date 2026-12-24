import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { SpeciesName } from "@/components/pet/sprites";

export const PETS = ["cat", "dog", "bunny"] as const satisfies readonly SpeciesName[];
export type Pet = (typeof PETS)[number];

export const isPet = (value: unknown): value is Pet => PETS.includes(value as Pet);

const cache = new Map<Pet, string | null>();

export function soulOf(pet: Pet): string | null {
  if (!cache.has(pet)) {
    try {
      cache.set(pet, readFileSync(join(process.cwd(), "src/components/pet/souls", `${pet}.md`), "utf8"));
    } catch (err) {
      console.error("[assistant] soul unreadable", pet, err);
      cache.set(pet, null);
    }
  }
  return cache.get(pet) ?? null;
}
