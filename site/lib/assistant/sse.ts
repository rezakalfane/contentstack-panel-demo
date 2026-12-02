// Server-Sent Events: an incremental parser (used for the upstream stream and by the browser) and an encoder.

export interface SseMessage {
  event: string;
  data: string;
}

/** Feed it text pieces as they arrive; it returns the complete messages found so far. Tolerates \n, \r\n and split chunks. */
export class SseParser {
  #buf = "";
  push(chunk: string): SseMessage[] {
    this.#buf += chunk.replace(/\r\n?/g, "\n");
    const out: SseMessage[] = [];
    let i: number;
    while ((i = this.#buf.indexOf("\n\n")) !== -1) {
      const block = this.#buf.slice(0, i);
      this.#buf = this.#buf.slice(i + 2);
      let event = "message";
      const data: string[] = [];
      for (const line of block.split("\n")) {
        if (line.startsWith(":")) continue;
        const k = line.indexOf(":");
        const field = k === -1 ? line : line.slice(0, k);
        const value = k === -1 ? "" : line.slice(k + 1).replace(/^ /, "");
        if (field === "event") event = value;
        else if (field === "data") data.push(value);
      }
      if (data.length) out.push({ event, data: data.join("\n") });
    }
    return out;
  }
}

export const encodeSse = (event: string, data: unknown): string => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
