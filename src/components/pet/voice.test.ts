import { existsSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CLIPS, finishTalking, hasVoice, hush, primeVoice, startTalking } from "./voice";

describe("pet voices", () => {
  it("has a file for every clip", () => {
    for (const url of Object.values(CLIPS).flat()) expect(existsSync(join(process.cwd(), "public", url)), url).toBe(true);
  });

  it("gives the cat and dog a voice, and leaves the bunny silent", () => {
    expect([hasVoice("cat"), hasVoice("dog"), hasVoice("bunny")]).toEqual([true, true, false]);
  });
});

describe("talking", () => {
  const played: number[] = [];
  let stopped = 0;

  class FakeAudio {
    state = "running";
    currentTime = 0;
    decodeAudioData = async () => ({ duration: 0.5 });
    createGain = () => ({ gain: { value: 0, setTargetAtTime: () => {} }, connect: () => {} });
    createBufferSource() {
      const source = {
        buffer: null,
        playbackRate: { value: 1 },
        onended: () => {},
        connect: (next: unknown) => next,
        start: () => {
          played.push(source.playbackRate.value);
          setTimeout(() => source.onended(), 500);
        },
        stop: () => void stopped++,
      };
      return source;
    }
  }

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("AudioContext", FakeAudio);
    vi.stubGlobal("fetch", async () => new Response("clip"));
    played.length = 0;
    stopped = 0;
    primeVoice("cat");
  });
  afterEach(async () => {
    hush();
    await vi.runAllTimersAsync();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("keeps going at varied pitch while the answer types, then stops", async () => {
    void startTalking("cat");
    await vi.advanceTimersByTimeAsync(4000);
    const during = played.length;
    expect(during).toBeGreaterThan(2);
    expect(new Set(played).size).toBe(during);
    finishTalking();
    await vi.advanceTimersByTimeAsync(5000);
    expect(played.length).toBe(during);
  });

  it("makes one sound for an answer that's over at once", async () => {
    void startTalking("cat");
    finishTalking();
    await vi.advanceTimersByTimeAsync(5000);
    expect(played.length).toBe(1);
  });

  it("gives up on a very long answer, and can be cut off", async () => {
    void startTalking("cat");
    await vi.advanceTimersByTimeAsync(60000);
    expect(played.length).toBe(9);
    void startTalking("cat");
    await vi.advanceTimersByTimeAsync(100);
    hush();
    await vi.advanceTimersByTimeAsync(5000);
    expect(played.length).toBe(10);
    expect(stopped).toBe(1);
  });
});
