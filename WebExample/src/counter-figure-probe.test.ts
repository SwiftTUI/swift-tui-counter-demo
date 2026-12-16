import { expect, test } from "bun:test";
import { counterValueFromRows } from "./counter-figure-probe.ts";

test("the counter probe recognizes painted glyphs with viewport padding", () => {
  expect(counterValueFromRows(["", "    ┏━┓  ", "    ┃┃┃  ", "    ┗━┛  ", "Increment"])).toBe(0);
  expect(counterValueFromRows(["    ╺┓   ", "     ┃  ", "    ╺┻╸ "])).toBe(1);
});

test("obsolete text, missing rows and mixed glyph generations cannot pass", () => {
  expect(counterValueFromRows(["Count: 1"])).toBeUndefined();
  expect(counterValueFromRows(["╺┓", "┃"])).toBeUndefined();
  expect(counterValueFromRows(["╺┓", "┃┃┃", "┗━┛"])).toBeUndefined();
});

test("counter journeys recognize multidigit painted values through twenty", () => {
  expect(counterValueFromRows(["    ╺┓ ┏━┓  ", "     ┃ ┃┃┃  ", "    ╺┻╸┗━┛  "])).toBe(10);
  expect(counterValueFromRows(["  ┏━┓┏━┓ ", "  ┏━┛┃┃┃ ", "  ┗━╸┗━┛ "])).toBe(20);
  expect(counterValueFromRows(["  ╺┓ ╺┓  ", "   ┃  ┃  ", "  ╺┻╸╺┻╸ "])).toBe(11);
  expect(counterValueFromRows(["  ┏━┓┏━┓ ", "  ┏━┛┃┃┃ ", "  ┗━╸╺┻╸ "])).toBeUndefined();
});

test("the ripple counter's checkerboard and border surround the painted figure", () => {
  expect(counterValueFromRows([
    "░▒┏━━━━━━━━━┓▒░",
    "▒░┃   ┏━┓   ┃░▒",
    "░▒┃   ┏━┛   ┃▒░",
    "▒░┃   ┗━╸   ┃░▒",
    "░▒┗━━━━━━━━━┛▒░",
  ])).toBe(2);
});

test("moving ripple margins preserve the exact visible digit columns", () => {
  const rows = [
    "░▒┃┃▀▀╺┓▀┏━┓▀▀┃▒░",
    "▒░▒▀▀▀▀┃▀┃┃┃▀▀▀░▒",
    "░▒░┃▀▀╺┻╸┗━┛▀┃┃▒░",
  ];
  expect(counterValueFromRows(rows)).toBe(10);
  expect(counterValueFromRows([rows[0]!, " " + rows[1], rows[2]!])).toBeUndefined();
});
