// Basic abuse protection, in memory. It is per server instance: behind several instances each one counts on its own, which
// is enough for a demo and is noted in the documentation. A shared store would be the next step for production.

export class SlidingWindow {
  #hits = new Map<string, number[]>();
  readonly limit: number;
  readonly windowMs: number;
  constructor(limit: number, windowMs: number) {
    this.limit = limit;
    this.windowMs = windowMs;
  }
  /** True (and counted) if the key is still under its limit. */
  take(key: string, now = Date.now()): boolean {
    const from = now - this.windowMs;
    const hits = (this.#hits.get(key) ?? []).filter((t) => t > from);
    if (hits.length >= this.limit) {
      this.#hits.set(key, hits);
      return false;
    }
    hits.push(now);
    this.#hits.set(key, hits);
    if (this.#hits.size > 5000) this.#sweep(from);
    return true;
  }
  #sweep(from: number): void {
    for (const [k, v] of this.#hits) if (!v.some((t) => t > from)) this.#hits.delete(k);
  }
}

export class Concurrency {
  #by = new Map<string, number>();
  #total = 0;
  readonly perKey: number;
  readonly global: number;
  constructor(perKey: number, global: number) {
    this.perKey = perKey;
    this.global = global;
  }
  /** Returns a release function, or null when the key or the server is at its limit. */
  acquire(key: string): (() => void) | null {
    if (this.#total >= this.global || (this.#by.get(key) ?? 0) >= this.perKey) return null;
    this.#by.set(key, (this.#by.get(key) ?? 0) + 1);
    this.#total++;
    let done = false;
    return () => {
      if (done) return;
      done = true;
      this.#total--;
      const n = (this.#by.get(key) ?? 1) - 1;
      if (n <= 0) this.#by.delete(key);
      else this.#by.set(key, n);
    };
  }
}
