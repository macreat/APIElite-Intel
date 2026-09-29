/**
 * WCAG 2.1 contrast check for the Elite design tokens.
 * Reads src/styles/tokens.css, blends translucent layers over their real
 * background, and fails when any pair the UI uses is below its threshold.
 * Run: node scripts/check-contrast.mjs (also part of `npm test`).
 */
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../src/styles/tokens.css", import.meta.url), "utf8");
const tokens = Object.fromEntries([...css.matchAll(/--([a-z0-9-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1], m[2]]));

const hex = (name) => {
  const value = tokens[name];
  if (!value) throw new Error(`unknown token --${name}`);
  return [1, 3, 5].map((i) => parseInt(value.slice(i, i + 2), 16));
};
const over = (fg, alpha, bg) => fg.map((c, i) => Math.round(c * alpha + bg[i] * (1 - alpha)));
const lum = (rgb) =>
  rgb
    .map((c) => c / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
const ratio = (a, b) => {
  const [l1, l2] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
};

const page = hex("navy-900");
const card = over(hex("navy-700"), 0.6, page); // .card: navy-700 at 60 % over the page
const bar = hex("navy-800");
const chipOn = (name) => over(hex(name), 0.12, card); // status chips: 12 % tint on a card

const AA = 4.5;
const LARGE = 3;
const pairs = [
  ["body text on page", hex("slate-100"), page, AA],
  ["body text on card", hex("slate-100"), card, AA],
  ["muted text on page", hex("slate-400"), page, AA],
  ["muted text on card", hex("slate-400"), card, AA],
  ["muted text on bars and fields", hex("slate-400"), bar, AA],
  ["placeholder on fields", hex("slate-400"), bar, AA],
  ["accent text on page", hex("mint-500"), page, AA],
  ["accent text on card", hex("mint-500"), card, AA],
  ["primary button label", hex("navy-900"), hex("mint-600"), AA],
  ["primary button pressed", hex("navy-900"), hex("mint-700"), AA],
  ["secondary button label", hex("slate-300"), hex("navy-600"), AA],
  ["danger text on card", hex("rose-400"), card, AA],
  ["danger button label", [255, 255, 255], hex("rose-600"), AA],
  ["waiting chip", hex("amber-400"), chipOn("amber-400"), AA],
  ["in-progress chip", hex("cyan-400"), chipOn("cyan-400"), AA],
  ["done chip", hex("mint-500"), chipOn("mint-500"), AA],
  ["failed chip", hex("rose-400"), chipOn("rose-400"), AA],
  ["neutral chip", hex("slate-300"), chipOn("slate-400"), AA],
  ["active nav pill", hex("mint-500"), over(hex("mint-600"), 0.1, bar), AA],
  ["focus ring against page", hex("mint-400"), page, LARGE],
  ["field border against its field", hex("field-border"), bar, LARGE],
  ["field border against the page", hex("field-border"), page, LARGE],
];

let failed = 0;
for (const [name, fg, bg, min] of pairs) {
  const r = ratio(fg, bg);
  const ok = r >= min;
  if (!ok) failed += 1;
  console.log(`${ok ? "pass" : "FAIL"}  ${r.toFixed(2).padStart(5)}:1  (min ${min})  ${name}`);
}
if (failed) {
  console.error(`\n${failed} contrast pair(s) below WCAG AA`);
  process.exit(1);
}
console.log(`\nAll ${pairs.length} pairs meet WCAG AA.`);
