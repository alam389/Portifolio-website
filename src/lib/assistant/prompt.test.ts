import { describe, expect, it } from "vitest";
import { systemPrompt, turnNote } from "./prompt";
import { serialize } from "./serialize";
import { PETS, soulOf } from "./souls";

describe("the relay rules", () => {
  const text = serialize();

  it.each(PETS)("let the %s tell the answer without changing the facts", (pet) => {
    const soul = soulOf(pet)!;
    expect(soul).toContain("## Telling the answer");
    const prompt = systemPrompt(["profile"], text, { relay: { pet, soul } });
    expect(prompt).toContain(soul);
    expect(prompt).toContain("never the facts");
  });

  it("remind the pet to vary its replies only when there is one", () => {
    expect(turnNote("dog")).toContain("You're the dog");
    expect(turnNote(null)).not.toContain("You're the");
  });

  it("are left out when no pet is relaying", () => {
    expect(systemPrompt(["profile"], text)).not.toContain("<soul>");
  });
});
