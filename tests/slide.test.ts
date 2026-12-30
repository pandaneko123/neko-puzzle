import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import slides from "../src/data/slides.json";
import { sizeOf } from "../src/lib/puzzle";
import { follow, goalOf, hasFallen, slide, slideStars, startOf } from "../src/lib/slide";
import { newSlideProgress, parseSlideProgress } from "../src/lib/slide-progress";
import { CRACKS_MAX, chanceOf, movesSinceStuck, solve } from "../src/lib/slide-solve";

// 魚は右へすべる途中にあり、そこでは止まれない。下へ回り込むと止まれる
const board = [
  "c.f.",
  "....",
  "..x.",
  "x...",
].join("");
const at = (cell: number) => ({ cell, holes: [] });

describe("ルール", () => {
  it("壁か障害物に当たるまで止まらない", () => {
    expect(slide(board, at(0), "r")).toEqual([1, 2, 3]);
    expect(slide(board, at(0), "d")).toEqual([4, 8]);
    expect(slide(board, at(8), "r")).toEqual([9]);
  });

  it("すぐ壁や障害物に当たる向きには動けない", () => {
    expect(slide(board, at(0), "u")).toEqual([]);
    expect(slide(board, at(0), "l")).toEqual([]);
    expect(slide(board, at(8), "d")).toEqual([]);
  });

  it("魚を通り過ぎただけでは、解けたことにならない", () => {
    expect(follow(board, "r")!.cell).toBe(3);
    expect(solve("c.f.".padEnd(16, "x"))).toBeNull();
  });

  it("動けない手や、解けたあとの手が混ざった道は読まない", () => {
    expect(follow(board, "u")).toBeNull();
    expect(follow(board, "z")).toBeNull();
    const direct = "c.fx".padEnd(16, "x");
    expect(follow(direct, "r")!.cell).toBe(2);
    expect(follow(direct, "rl")).toBeNull();
  });
});

describe("ひびの入った氷", () => {
  // 右端の t は、壁ぎわで止まれるひび
  const cracked = ["ct.t", "....", "....", "...f"].join("");

  it("通ると穴になり、上で止まっているあいだは割れない", () => {
    expect(follow(cracked, "r")).toEqual({ cell: 3, holes: [1] });
  });

  it("止まっていたひびから離れると、そこも穴になる", () => {
    expect(follow(cracked, "rd")!.holes).toEqual([1, 3]);
  });

  it("穴にすべり込むと、そこで落ちて、続きの手は読まない", () => {
    const place = follow(cracked, "rl")!;
    expect(place.cell).toBe(1);
    expect(hasFallen(place)).toBe(true);
    expect(hasFallen(startOf(cracked))).toBe(false);
    expect(follow(cracked, "rlr")).toBeNull();
  });
});

describe("解く処理", () => {
  // 上の段を右へ行くと戻れない。下へ行けば魚に着く
  const trap = ["ct.x", ".xxx", "fxxx", "xxxx"].join("");

  it("もう解けない形になってからの手数を数える", () => {
    const solution = solve(trap)!;
    expect(solution).toMatchObject({ moves: 1, path: "d" });
    expect(movesSinceStuck(trap, "", solution)).toBe(0);
    expect(movesSinceStuck(trap, "r", solution)).toBe(1);
    expect(movesSinceStuck(trap, "rl", solution)).toBe(2);
  });

  it("でたらめに動かして解ける割合。落ちる手は選ばない", () => {
    expect(chanceOf(solve(trap)!)).toBe(0.5);
    // ひびがなければ、いつか必ず解ける
    expect(chanceOf(solve(trap.replace("t", "."))!)).toBeCloseTo(1, 4);
  });
});

it.each([
  [1, 0],
  [0.4, 0],
  [0.39, 1],
  [0.2, 1],
  [0.1, 2],
  [0.05, 3],
  [0.02, 4],
  [0.008, 5],
  [0.002, 6],
  [0.0019, 7],
])("解ける割合が%fなら星%i", (chance, stars) => {
  expect(slideStars(chance)).toBe(stars);
});

/** 1手ずつ、行ける場面を全部広げて数える。src の処理は使わない */
function slowCount(text: string): number {
  const size = Math.sqrt(text.length);
  const isOpen = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < size && y < size && text[y * size + x] !== "x";
  // 場面は「猫のマス|穴になったマス」の文字列
  let edge = [`${text.indexOf("c")}|`];
  const seen = new Set(edge);
  for (let count = 0; edge.length > 0; count++) {
    const next: string[] = [];
    for (const scene of edge) {
      const [cell, list] = scene.split("|");
      if (text[Number(cell)] === "f") return count;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const holes = new Set(list.split(",").filter(Boolean).map(Number));
        let [x, y] = [Number(cell) % size, Math.floor(Number(cell) / size)];
        let fell = false;
        while (!fell && isOpen(x + dx, y + dy)) {
          if (text[y * size + x] === "t") holes.add(y * size + x);
          [x, y] = [x + dx, y + dy];
          fell = holes.has(y * size + x);
        }
        const name = `${y * size + x}|${[...holes].sort((a, b) => a - b).join()}`;
        if (fell || seen.has(name)) continue;
        seen.add(name);
        next.push(name);
      }
    }
    edge = next;
  }
  return Infinity;
}

/** 問題の印（SHA-256の先頭8文字）。問題を足したら書き足す。公開した問題の印は消さない */
const PUBLISHED = `
  0db370ef 6c51c739 3232c7c4 fe12dc25 245fe0e2 7e1e70ed
  6b645416 4931160d 3256ac83 4617d702 b8e92e4d dbfcc2a4
  d1f03b9e 00d64cdb a36236b6 50a1da76 24b88fba 5f33d8d3
  1bfbebeb e238a7dc f1d4745e 8187ba31 ce65c2db 3f3c78f6
  092ff4b5 0e7844bc b47b5e33 40cb2d08 3ae85efb 2e0ab533
  bebf9e09 7bcef0fe cb9afe04 5d8be470 5cb8e1df bc8b5d19
  318746bc 1f37cf35 d9c7e2e9 0be93726
`.trim().split(/\s+/);

describe("収録した問題", () => {
  it("入門と星1〜7が5問ずつあり、重複せず、やさしい順に並んでいる", () => {
    const levels = slides.map(({ board: text, chance }) => ({
      stars: slideStars(chance),
      size: sizeOf(text),
    }));
    const counts = [0, 1, 2, 3, 4, 5, 6, 7].map(
      (stars) => levels.filter((level) => level.stars === stars).length,
    );
    expect(counts).toEqual([5, 5, 5, 5, 5, 5, 5, 5]);
    expect(new Set(slides.map(({ board: text }) => text)).size).toBe(40);
    expect(levels).toEqual(levels.toSorted((a, b) => a.stars - b.stars || a.size - b.size));
  });

  it("公開した問題が残っていて、1文字も変わっていない", () => {
    const marks = slides.map(({ board: text }) =>
      createHash("sha256").update(text).digest("hex").slice(0, 8),
    );
    expect(marks).toEqual(expect.arrayContaining(PUBLISHED));
  });

  it.each(slides.map(({ board: text, chance }, i) => [i + 1, text, chance] as const))(
    "%i問目は形が正しく、必ず解けて、最短の手数と難しさが合っている",
    (_, text, chance) => {
      expect(text).toMatch(/^[.xtcf]+$/);
      expect([5, 6, 7, 8]).toContain(sizeOf(text));
      const count = (mark: string) => [...text].filter((other) => other === mark).length;
      expect([count("c"), count("f")]).toEqual([1, 1]);
      expect(count("t")).toBeGreaterThan(0);
      expect(count("t")).toBeLessThanOrEqual(CRACKS_MAX);

      const solution = solve(text)!;
      expect(solution.moves).toBe(slowCount(text));
      expect(solution.path).toHaveLength(solution.moves);
      expect(follow(text, solution.path)!.cell).toBe(goalOf(text));
      expect(chanceOf(solution)).toBeCloseTo(chance, 4);
      // 氷が割れるせいで、近道が使えない
      expect(slowCount(text.replaceAll("t", "."))).toBeLessThan(solution.moves);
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

  it("穴に落ちた状態も読めて、解けたことにはならない", () => {
    const cracked = "ct..".padEnd(16, "x");
    const text = JSON.stringify({ ...saved, path: "rl" });
    expect(parseSlideProgress(text, cracked)).toMatchObject({ path: "rl", solved: false });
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
