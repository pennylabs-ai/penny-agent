/** Finding words and sentences, in any language. Nothing here looks for particular words. */

const words = new Intl.Segmenter(undefined, { granularity: "word" });
const sentences = new Intl.Segmenter(undefined, { granularity: "sentence" });

/** The words of a text in lower case, without punctuation, so that quotes can be found in it. What
 * has no words is kept as it is: "👍" and "?" say something too. Only an empty text says nothing. */
export function plain(text: string): string {
  const normal = text.normalize("NFKC").trim();
  const out: string[] = [];
  for (const { segment, isWordLike } of words.segment(normal)) {
    if (isWordLike) out.push(segment.toLowerCase().replaceAll("’", "'"));
  }
  return out.length === 0 ? normal : out.join(" ");
}

/** Cuts a stream of text into sentences, so that each can be spoken as soon as it is complete. */
export class Sentences {
  #rest = "";

  /** Adds text, and returns the sentences that are now certainly complete. */
  push(text: string): string[] {
    this.#rest += text;
    const parts = [...sentences.segment(this.#rest)].map((s) => s.segment);
    this.#rest = parts.pop() ?? "";
    return parts;
  }

  /** The end of the stream: returns what is left. */
  end(): string[] {
    const rest = this.#rest;
    this.#rest = "";
    return rest.trim() === "" ? [] : [rest];
  }
}
