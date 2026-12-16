const compact = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 1,
});
const whole = new Intl.NumberFormat("en-US");

// 1234 → "1.2K". Values under 10,000 keep every digit ("9,876").
export function formatCount(value: number): string {
  return value < 10_000 ? whole.format(value) : compact.format(value);
}

export function formatPercent(value: number, digits = 1): string {
  return `${(value * 100).toFixed(digits).replace(/\.0+$/, "")}%`;
}

// Relative change from `previous` to `current`, or null when there's no
// baseline to compare with.
export function relativeChange(current: number, previous: number): number | null {
  if (previous === 0) return null;
  return (current - previous) / previous;
}

const regionNames = new Intl.DisplayNames(["en"], { type: "region" });

// The 258 country and region codes that have a flag emoji (Unicode's
// recommended flag sequences, the same set the flag font in lib/fonts.ts
// draws). Codes outside it, such as old ones (UK, SU, YU) or private-use ones
// (ZZ, XX), would show as two letters instead of a flag.
const FLAG_CODES = new Set(
  (
    "AC AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH " +
    "BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM " +
    "CN CO CP CR CU CV CW CX CY CZ DE DG DJ DK DM DO DZ EA EC EE EG EH ER ES " +
    "ET EU FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT " +
    "GU GW GY HK HM HN HR HT HU IC ID IE IL IM IN IO IQ IR IS IT JE JM JO JP " +
    "KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC " +
    "MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE " +
    "NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY " +
    "QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV " +
    "SX SY SZ TA TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM UN " +
    "US UY UZ VA VC VE VG VI VN VU WF WS XK YE YT ZA ZM ZW "
  ).trim().split(" "),
);

// The flag emoji for an ISO 3166-1 alpha-2 country code, made of the two
// matching regional indicator letters (PK → 🇵🇰), or null when the code is
// missing, malformed or has no flag, so no wrong flag is ever shown.
export function countryFlag(code: string | null | undefined): string | null {
  const upper = code?.trim().toUpperCase();
  if (!upper || !FLAG_CODES.has(upper)) return null;
  return String.fromCodePoint(...[...upper].map((letter) => 0x1f1a5 + letter.charCodeAt(0)));
}

export function countryName(code: string): string {
  try {
    return regionNames.of(code) ?? code;
  } catch {
    return code;
  }
}

// Engaged time, e.g. "45s", "3m 05s", "1h 02m". Under a second shows "0s".
export function formatDuration(ms: number): string {
  const seconds = Math.round(ms / 1000);
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ${String(seconds % 60).padStart(2, "0")}s`;
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m`;
}
