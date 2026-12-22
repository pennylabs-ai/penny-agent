/** What the answer to a question can be, and how to read it from what the model noted. */
export interface Kind<T> {
  /** For the model: how to write the value. */
  readonly hint: string;
  /** Makes sense of what the model wrote, or returns undefined. */
  read(written: string): { readonly value: T; readonly text: string } | undefined;
}

/** Anything. */
export const text: Kind<string> = {
  hint: "",
  read(written) {
    const value = written.trim();
    return value === "" ? undefined : { value, text: value };
  },
};

export const number: Kind<number> = {
  hint: "a number in digits",
  read(written) {
    // "1,250.50" is fine. "1,5" could mean two things, so it is not.
    if (!/^-?(\d+|\d{1,3}(,\d{3})+)(\.\d+)?$/.test(written.trim())) return undefined;
    const value = Number(written.replaceAll(",", ""));
    return Number.isFinite(value) ? { value, text: String(value) } : undefined;
  },
};

export const yesNo: Kind<boolean> = {
  hint: "true or false",
  read(written) {
    const word = written.trim().toLowerCase();
    if (word === "true") return { value: true, text: "yes" };
    return word === "false" ? { value: false, text: "no" } : undefined;
  },
};

/** A calendar day. The value is `YYYY-MM-DD`; it is spoken as `Thursday, January 14, 2027`. */
export const dateIn = (locale: string): Kind<string> => ({
  hint: "a date as YYYY-MM-DD",
  read(written) {
    const value = written.trim();
    const day = new Date(`${value}T00:00:00Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(day.getTime())) return undefined;
    // `2027-02-30` parses in some engines, as a day in March.
    if (day.toISOString().slice(0, 10) !== value) return undefined;
    return { value, text: day.toLocaleDateString(locale, { dateStyle: "full", timeZone: "UTC" }) };
  },
});

export const date: Kind<string> = dateIn("en-US");

/** One of a few fixed values. */
export const oneOf = <const T extends readonly string[]>(...values: T): Kind<T[number]> => ({
  hint: `one of: ${values.join(", ")}`,
  read(written) {
    const value = values.find((v) => v.toLowerCase() === written.trim().toLowerCase());
    return value === undefined ? undefined : { value, text: value };
  },
});
