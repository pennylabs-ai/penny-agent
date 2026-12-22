/**
 * The few operations of the core whose Lean meaning is not the obvious JavaScript operator.
 * Hand-written and trusted; the stored traces pin its edge cases to what Lean gives.
 */

/** Natural number division: rounds down, and dividing by zero gives zero. */
export const div = (a: number, b: number): number => (b === 0 ? 0 : Math.floor(a / b));

/** Natural number remainder: the remainder by zero is the number itself. */
export const mod = (a: number, b: number): number => (b === 0 ? a : a % b);

/** Lower-cases ASCII letters only, as Lean's `String.toLower` does. */
export const lower = (s: string): string => s.replace(/[A-Z]/g, (c) => c.toLowerCase());

/** `hay` contains `needle`. Unlike with `includes`, nothing contains the empty text. */
export const has = (hay: string, needle: string): boolean => needle !== "" && hay.includes(needle);

/** Cuts a text at every `mark`. An empty mark is found nowhere. */
export const split = (text: string, mark: string): readonly string[] =>
  mark === "" ? [text] : text.split(mark);

export const mapSome = <A, B>(a: A | null, f: (a: A) => B | null): B | null =>
  a === null ? null : f(a);

export const toList = <A>(a: A | null): readonly A[] => (a === null ? [] : [a]);

export function findSome<A, B>(as: readonly A[], f: (a: A) => B | null): B | null {
  for (const a of as) {
    const b = f(a);
    if (b !== null) return b;
  }
  return null;
}

export function filterMap<A, B>(as: readonly A[], f: (a: A) => B | null): readonly B[] {
  const out: B[] = [];
  for (const a of as) {
    const b = f(a);
    if (b !== null) out.push(b);
  }
  return out;
}

/** The items before the first one that fails the test. */
export function takeWhile<A>(as: readonly A[], f: (a: A) => boolean): readonly A[] {
  const end = as.findIndex((a) => !f(a));
  return end < 0 ? as : as.slice(0, end);
}

/** Structural equality on core values: plain JSON data without `undefined`. */
export function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  return (
    ka.length === kb.length &&
    ka.every(
      (k) =>
        Object.hasOwn(b, k) &&
        same((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]),
    )
  );
}

/** Marks a branch that Lean has proved cannot be reached. */
export function unreachable(): never {
  throw new Error("penny: unreachable branch reached; a value did not match its type");
}

/** A record in which the fields with a default may be left out. */
export type Init<T, K extends keyof T> = Omit<T, K> & { readonly [P in K]?: T[P] | undefined };

export function withDefaults<T, K extends keyof T>(defaults: Pick<T, K>, init: Init<T, K>): T {
  const given = Object.entries(init).filter(([, value]) => value !== undefined);
  return { ...defaults, ...Object.fromEntries(given) } as T;
}
