import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import forests from "../src/data/forests.json";
import { CATS, CELLS, TAPS_MAX, hintCells, placesOf, search, stepsBetween, toForest } from "../src/lib/forest";
import { newForestProgress, parseForestProgress } from "../src/lib/forest-progress";

// 猫は順に、左上、真ん中、右下にかくれる
const forest = toForest([0, 24, 48]);

describe("ルール", () => {
  it("歩数は縦横に数える", () => {
    expect(stepsBetween(0, 48)).toBe(12);
    expect(stepsBetween(24, 32)).toBe(2);
    expect(stepsBetween(6, 7)).toBe(7);
  });

  it("猫がいなければ、歩数がわかる", () => {
    expect(search(forest, [24, 1])).toEqual({ found: [], opened: new Map([[24, 6], [1, 1]]), last: 1 });
  });

  it("見つけると草むらが元に戻り、次の猫がかくれる", () => {
    expect(search(forest, [1, 0])).toEqual({ found: [0], opened: new Map(), last: null });
    expect(search(forest, [1, 0, 1])?.opened).toEqual(new Map([[1, 5]]));
    expect(search(forest, [0, 24, 48])?.found).toEqual([0, 24, 48]);
  });

  it("押せないマスが混ざっていれば読まない", () => {
    expect(search(forest, [1, 1])).toBeNull();
    expect(search(forest, [0, 0])).toBeNull();
    expect(search(forest, [0, 24, 48, 3])).toBeNull();
    for (const cell of [-1, CELLS, 1.5]) expect(search(forest, [cell])).toBeNull();
  });

  it("黄色になるのは、最後に押したマスからその歩数の、まだ押せるマスだけ", () => {
    expect(hintCells(search(forest, [])!)).toEqual([]);
    expect(hintCells(search(forest, [8])!)).toEqual([0, 2, 10, 14, 16, 22]);
    expect(hintCells(search(forest, [2, 8])!)).not.toContain(2);
  });

  it("全部のマスを押しても、回数の上限を超えない", () => {
    const worst = [0, 1, 2];
    const all = Array.from({ length: CELLS }, (_, cell) => cell);
    const taps = worst.flatMap((cat, i) => [
      ...all.filter((cell) => cell !== cat && !worst.slice(0, i).includes(cell)),
      cat,
    ]);
    expect(search(toForest(worst), taps)?.found).toHaveLength(CATS);
    expect(taps).toHaveLength(TAPS_MAX);
  });
});

describe("収録した森", () => {
  it("30の森があり、重複しない", () => {
    expect(forests).toHaveLength(30);
    expect(new Set(forests).size).toBe(30);
  });

  it("公開した森が残っていて、1文字も並びも変わっていない", () => {
    const mark = createHash("sha256").update(forests.slice(0, 30).join()).digest("hex");
    expect(mark.slice(0, 16)).toBe("c278df5d2db0fe78");
  });

  it.each(forests.map((text, i) => [i + 1, text] as const))(
    "%i番目の森は、猫が3匹とも別のマスにいて、歩数が正しい",
    (_, text) => {
      expect(text).toMatch(/^\d{6}$/);
      const places = placesOf(text);
      expect(new Set(places).size).toBe(CATS);
      for (const cell of places) expect(cell).toBeLessThan(CELLS);
      expect(search(text, places)?.found).toEqual(places);
      // 上下左右へ1歩ずつ広がって数えた歩数と比べる
      const reached = new Map([[places[0], 0]]);
      for (const [cell, steps] of reached) {
        const nexts = [cell - 7, cell + 7, cell % 7 ? cell - 1 : -1, cell % 7 < 6 ? cell + 1 : -1];
        for (const next of nexts) {
          if (next >= 0 && next < CELLS && !reached.has(next)) reached.set(next, steps + 1);
        }
      }
      for (const [cell, steps] of reached) {
        if (steps > 0) expect(search(text, [cell])?.opened.get(cell)).toBe(steps);
      }
    },
  );
});

describe("途中経過の読み込み", () => {
  const saved = { taps: [1, 0, 3], fewest: 9, first: 12, sent: true };
  it("保存した状態をそのまま読める", () => {
    expect(parseForestProgress(JSON.stringify(saved), forest)).toEqual(saved);
  });
  it.each([
    ["保存がない", null],
    ["JSONではない", "{"],
    ["押せないマスがある", JSON.stringify({ ...saved, taps: [1, 1] })],
    ["回数が少なすぎる", JSON.stringify({ ...saved, first: 1 })],
    ["記録が文字", JSON.stringify({ ...saved, fewest: "9" })],
  ])("%sなら新しい状態にする", (_, text) => {
    expect(parseForestProgress(text, forest)).toEqual(newForestProgress());
  });
});
