/** Finding words and sentences, in any language. Nothing here looks for particular words. */

const words = new Intl.Segmenter(undefined, { granularity: "word" });
const sentences = new Intl.Segmenter(undefined, { granularity: "sentence" });
const characters = new Intl.Segmenter(undefined, { granularity: "grapheme" });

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

/** The same text without line breaks or gaps, as it is said aloud. */
export const oneLine = (text: string): string => text.replaceAll(/\s+/g, " ").trim();

/** What makes no sound: spaces, pictures and flags. */
const silent = /^(\s|\p{Extended_Pictographic}|\p{Regional_Indicator})/u;
/** What cannot be seen, and the frame around the digit of a keycap. */
const invisible = /[\p{Default_Ignorable_Code_Point}\u20E3]/gu;

/** What there is to hear of a character, or nothing. */
const sound = (character: string): string =>
  silent.test(character) ? "" : character.normalize().replaceAll(invisible, "");

/**
 * The beginning of `text` that `heard` covers, exactly as it is written in `text`. The two are
 * compared character by character. Spaces and pictures may differ, but nothing counts from the first
 * other difference on: whoever says "twelve hundred" for "1200" has to report "1200".
 */
export function upTo(text: string, heard: string): string {
  const sounds = [...characters.segment(heard.normalize())].map((c) => sound(c.segment)).filter((c) => c !== "");
  let next = 0;
  let end = 0;
  for (const { segment, index } of characters.segment(text)) {
    const expected = sound(segment);
    if (expected === "") continue;
    if (sounds[next] !== expected) return text.slice(0, end);
    next++;
    end = index + segment.length;
  }
  return text;
}

/** Cuts a stream of text into sentences, so that each can be spoken as soon as it is complete. */
export class Sentences {
  #rest = "";

  /** Adds text, and returns the sentences that are now certainly complete. Empty lines go with the
   * sentence that follows them. */
  push(text: string): string[] {
    const parts = [...sentences.segment(this.#rest + text)].map((s) => s.segment);
    const last = parts.pop() ?? "";
    const out: string[] = [];
    let blank = "";
    for (const part of parts) {
      if (part.trim() === "") blank += part;
      else {
        out.push(blank + part);
        blank = "";
      }
    }
    this.#rest = blank + last;
    return out;
  }

  /** The end of the stream: returns what is left. */
  end(): string[] {
    const rest = this.#rest;
    this.#rest = "";
    return rest.trim() === "" ? [] : [rest];
  }
}
