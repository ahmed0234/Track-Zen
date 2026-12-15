const ALPHABET =
  "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
const LENGTH = 14;

// "tz_" + 14 random base62 characters (~83 bits). Uses rejection sampling so
// every character is equally likely.
export function generateTrackingId(): string {
  let id = "";
  while (id.length < LENGTH) {
    for (const byte of crypto.getRandomValues(new Uint8Array(LENGTH * 2))) {
      if (byte < 248 && id.length < LENGTH) id += ALPHABET[byte % 62];
    }
  }
  return `tz_${id}`;
}

export function isTrackingId(value: unknown): value is string {
  return typeof value === "string" && /^tz_[0-9A-Za-z]{14}$/.test(value);
}
