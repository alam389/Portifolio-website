export const WORDS_PER_SECOND = 4;

export class Pacer {
  private buffer = "";
  private ended = false;
  private credit = 1;
  private last: number | null = null;

  constructor(private wordsPerSecond = WORDS_PER_SECOND) {}

  push(text: string) {
    this.buffer += text;
  }

  end() {
    this.ended = true;
  }

  flush() {
    const out = this.buffer;
    this.buffer = "";
    return out;
  }

  get done() {
    return this.ended && !this.buffer;
  }

  take(now: number): string {
    const dt = this.last === null ? 0 : (now - this.last) / 1000;
    this.last = now;
    this.credit = Math.min(this.credit + dt * this.wordsPerSecond, this.buffer ? 2 : 1);

    let out = "";
    while (this.credit >= 1) {
      const word = /^\s*\S+/.exec(this.buffer)?.[0];
      if (!word || (word.length === this.buffer.length && !this.ended)) break;
      out += word;
      this.buffer = this.buffer.slice(word.length);
      this.credit -= 1;
    }
    if (this.ended && !/\S/.test(this.buffer)) out += this.flush();
    return out;
  }
}
