import { existsSync } from "node:fs";
import { expect, test } from "vitest";
import { games } from "../src/lib/games";

test.each(games)("$name のページがある", ({ href }) => {
  expect(href).toMatch(/^\/[a-z]+\/$/);
  expect(existsSync(new URL(`../src/pages${href}index.astro`, import.meta.url))).toBe(true);
});

test("1つの区画に、ゲームは1つだけ", () => {
  expect(new Set(games.map(({ plot }) => plot)).size).toBe(games.length);
});
