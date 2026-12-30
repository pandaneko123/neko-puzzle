import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import slides from "../src/data/slides.json";
import { sizeOf } from "../src/lib/puzzle";
import { countMoves, follow, slide, slideStars } from "../src/lib/slide";
import { newSlideProgress, parseSlideProgress } from "../src/lib/slide-progress";

// 魚は右へすべる途中にあり、そこでは止まれない。下へ回り込むと止まれる
const board = [
  "c.f.",
  "....",
  "..x.",
  "x...",
].join("");

describe("ルール", () => {
  it("壁か障害物に当たるまで止まらない", () => {
    expect(slide(board, 0, "r")).toEqual([1, 2, 3]);
    expect(slide(board, 0, "d")).toEqual([4, 8]);
    expect(slide(board, 8, "r")).toEqual([9]);
  });

  it("すぐ壁や障害物に当たる向きには動けない", () => {
    expect(slide(board, 0, "u")).toEqual([]);
    expect(slide(board, 0, "l")).toEqual([]);
    expect(slide(board, 8, "d")).toEqual([]);
  });

  it("魚を通り過ぎただけでは、解けたことにならない", () => {
    expect(follow(board, "r")).toBe(3);
    expect(countMoves("c.f.".padEnd(16, "x"))).toBe(Infinity);
  });

  it("動けない手や、解けたあとの手が混ざった道は読まない", () => {
    expect(follow(board, "u")).toBeNull();
    expect(follow(board, "z")).toBeNull();
    const direct = "c.fx".padEnd(16, "x");
    expect(follow(direct, "r")).toBe(2);
    expect(follow(direct, "rl")).toBeNull();
  });
});

it.each([
  [3, 0],
  [4, 1],
  [5, 1],
  [6, 2],
  [8, 3],
  [10, 4],
  [12, 4],
  [13, 5],
  [14, 6],
  [19, 6],
  [20, 7],
  [99, 7],
])("最短%i手なら星%i", (moves, stars) => {
  expect(slideStars(moves)).toBe(stars);
});

/** 1手ずつ、行ける場所を全部広げて数える。slide.ts の処理は使わない */
function slowCount(text: string): number {
  const size = Math.sqrt(text.length);
  const isOpen = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < size && y < size && text[y * size + x] !== "x";
  let reached = new Set([text.indexOf("c")]);
  for (let count = 0; count <= text.length; count++) {
    if (reached.has(text.indexOf("f"))) return count;
    const next = new Set(reached);
    for (const cell of reached) {
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        let [x, y] = [cell % size, Math.floor(cell / size)];
        while (isOpen(x + dx, y + dy)) [x, y] = [x + dx, y + dy];
        next.add(y * size + x);
      }
    }
    reached = next;
  }
  return Infinity;
}

/** 問題の印（SHA-256の先頭8文字）。問題を足したら書き足す。公開した問題の印は消さない */
const PUBLISHED = `
  e6398d33 6a93378d 35be2ccf c845a251 79332b4f 2a28511f
  f5c37d34 d01163a7 413a5721 43e70294 d8ccd68a c96d849d
  6cff996d d6509b36 2e77ec31 dd34cc11 8f72e258 b9244925
  dae7d225 086b7cce ae94de58 ff6d064a 9ee07eb0 2ea759c6
  517e5fc6 c902f3f3 937905cb d4c3c63d a640b938 4274a71f
  c94a2850 443bea99 935bb6b6 5508b622 1b3eb836 59fc4c9c
  b5047062 5986021f 1f910a27 01b64db7 ea1e5335 852f742f
  bbaf0ef0 e3f7c9f5 a456284a 7610880e ccb67a03 a52f6ce2
  a84f6e7f 9d2f52e2
`.trim().split(/\s+/);

describe("収録した問題", () => {
  it("入門と星1〜5が5問ずつ、星6と星7が10問ずつあり、重複せず、やさしい順に並んでいる", () => {
    const levels = slides.map((text) => ({
      stars: slideStars(countMoves(text)),
      size: sizeOf(text),
    }));
    const counts = [0, 1, 2, 3, 4, 5, 6, 7].map(
      (stars) => levels.filter((level) => level.stars === stars).length,
    );
    expect(counts).toEqual([5, 5, 5, 5, 5, 5, 10, 10]);
    expect(new Set(slides).size).toBe(50);
    expect(levels).toEqual(levels.toSorted((a, b) => a.stars - b.stars || a.size - b.size));
  });

  it("公開した問題が残っていて、1文字も変わっていない", () => {
    const marks = slides.map((text) => createHash("sha256").update(text).digest("hex").slice(0, 8));
    expect(marks).toEqual(expect.arrayContaining(PUBLISHED));
  });

  it.each(slides.map((text, i) => [i + 1, text] as const))(
    "%i問目は形が正しく、必ず解けて、最短の手数が合っている",
    (_, text) => {
      expect(text).toMatch(/^[.xcf]+$/);
      expect([6, 7, 8, 9, 10]).toContain(sizeOf(text));
      expect([...text].filter((mark) => mark === "c")).toHaveLength(1);
      expect([...text].filter((mark) => mark === "f")).toHaveLength(1);
      expect(slowCount(text)).toBeLessThan(Infinity);
      expect(countMoves(text)).toBe(slowCount(text));
    },
  );
});

describe("途中経過の読み込み", () => {
  const saved = {
    ...newSlideProgress(),
    started: true,
    paused: true,
    path: "dr",
    seconds: 12,
    best: 9,
    fewest: 4,
    first: 20,
    sent: true,
  };
  it("保存した状態をそのまま読める", () => {
    expect(parseSlideProgress(JSON.stringify(saved), board)).toEqual(saved);
  });

  it.each([
    ["保存がない", null],
    ["JSONではない", "{"],
    ["動けない手がある", JSON.stringify({ ...saved, path: "u" })],
    ["秒数が負", JSON.stringify({ ...saved, seconds: -1 })],
    ["記録が文字", JSON.stringify({ ...saved, fewest: "4" })],
  ])("%sなら新しい状態にする", (_, text) => {
    expect(parseSlideProgress(text, board)).toEqual(newSlideProgress());
  });
});
