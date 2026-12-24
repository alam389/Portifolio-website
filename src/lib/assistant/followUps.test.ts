import { describe, expect, it } from "vitest";
import { FOLLOW_SEP, cleanFollowUps, parseFollowUps, splitFollowUps } from "./followUps";

async function run(chunks: string[], asked = "") {
  const encoder = new TextEncoder();
  const source = new ReadableStream<Uint8Array>({
    start(c) {
      for (const chunk of chunks) c.enqueue(encoder.encode(chunk));
      c.close();
    },
  });
  return new Response(source.pipeThrough(splitFollowUps(asked))).text();
}

describe("splitFollowUps", () => {
  it("splits the questions off wherever the chunks break", async () => {
    const reply = "He built it.\n\nIn C++.\n+++\nWhat is Mneme?\nWhy a CNN?";
    const want = `He built it.\n\nIn C++.${FOLLOW_SEP}What is Mneme?\nWhy a CNN?`;
    expect(await run([reply])).toBe(want);
    expect(await run([...reply])).toBe(want);
  });

  it("splits a delimiter left on the end of the answer's last line", async () => {
    const reply = "I nap on the notes. +++\nWhat is Mneme?";
    const want = `I nap on the notes.${FOLLOW_SEP}What is Mneme?`;
    expect(await run([reply])).toBe(want);
    expect(await run([...reply])).toBe(want);
    expect(await run([..."He knows C++ well."])).toBe("He knows C++ well.");
  });

  it("leaves an answer without questions alone", async () => {
    expect(await run(["One.\n", "\nTwo."])).toBe("One.\n\nTwo.");
  });

  it("never shows the delimiter, even with nothing usable after it", async () => {
    expect(await run(["Done.\n++", "+"])).toBe("Done.");
    expect(await run(["Done.\n+++\nnot a question"])).toBe("Done.");
  });
});

describe("cleanFollowUps", () => {
  it("strips list markers and quotes, and keeps three", () => {
    expect(cleanFollowUps('- "What is A?"\n2. What is B?\n* What is C?\nWhat is D?')).toEqual([
      "What is A?",
      "What is B?",
      "What is C?",
    ]);
  });

  it("drops repeats, what was just asked, links and long lines", () => {
    expect(
      cleanFollowUps(`what is mneme?\nWhy?\nwhy?\nSee https://x.com?\n${"long ".repeat(20)}?`, "What is Mneme"),
    ).toEqual(["Why?"]);
  });
});

it("parseFollowUps takes the text back apart", () => {
  expect(parseFollowUps(`Hi.${FOLLOW_SEP}A?\nB?`)).toEqual({ answer: "Hi.", followUps: ["A?", "B?"] });
  expect(parseFollowUps("Hi.")).toEqual({ answer: "Hi.", followUps: [] });
});
