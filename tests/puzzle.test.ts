import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import puzzles from "../src/data/puzzles.json";
import retired from "../src/data/retired-puzzles.json";
import { measureEffort, rate } from "../src/lib/effort";
import {
  colOf,
  countStars,
  findAutoCrosses,
  findClashes,
  findSolutions,
  isSolved,
  rowOf,
  sizeOf,
  solveByLogic,
} from "../src/lib/puzzle";

/** 一覧から外した問題も含めた、公開した全問題 */
const published = [...puzzles, ...retired];

// 各行がそのまま1部屋の盤面。部屋のルールは行のルールと同じになる
const makeStripes = (size: number) =>
  Array.from({ length: size }, (_, i) => String(i).repeat(size)).join("");
const stripes = makeStripes(8);
const at = (row: number, col: number, size = 8) => row * size + col;

describe("自動の✕", () => {
  it("縦と横の全部と、斜めの隣だけに付く", () => {
    const expected = [
      // 上下の列と、左右の行
      [0, 1], [2, 1], [3, 1], [4, 1], [1, 0], [1, 2], [1, 3], [1, 4],
      // 斜めの隣
      [0, 0], [0, 2], [2, 0], [2, 2],
    ].map(([row, col]) => at(row, col, 5));
    expect(findAutoCrosses(5, [at(1, 1, 5)])).toEqual(new Set(expected));
  });

  it("角の猫でも、反対側の端へはみ出さない", () => {
    const crosses = findAutoCrosses(5, [at(0, 4, 5)]);
    expect(crosses.has(at(1, 3, 5))).toBe(true);
    expect(crosses.has(at(1, 0, 5))).toBe(false);
    expect(crosses.size).toBe(9);
  });

  it("猫のいるマスには付かない。猫がいなければ何も付かない", () => {
    const cats = [at(0, 0, 5), at(0, 3, 5)];
    const crosses = findAutoCrosses(5, cats);
    expect(cats.some((cat) => crosses.has(cat))).toBe(false);
    expect(findAutoCrosses(5, []).size).toBe(0);
  });
});

describe("ルール", () => {
  it.each([
    ["同じ行", at(0, 0), at(0, 5), true],
    ["同じ列", at(0, 0), at(5, 0), true],
    ["斜めに隣り合う", at(0, 0), at(1, 1), true],
    ["斜めでも離れている", at(0, 0), at(2, 2), false],
  ])("%s", (_, a, b, expected) => {
    expect(findClashes(stripes, [a, b]).size > 0).toBe(expected);
  });

  it("行・列・隣接に問題がなくても、同じ部屋なら反則", () => {
    const oneRoom = "0".repeat(64);
    expect(findClashes(oneRoom, [at(0, 0), at(2, 2)])).toEqual(
      new Set([at(0, 0), at(2, 2)]),
    );
  });

  it("行の右端と次の行の左端は、どの大きさでも隣り合わない", () => {
    for (const size of [6, 10]) {
      const cats = [at(0, size - 1, size), at(1, 0, size)];
      expect(findClashes(makeStripes(size), cats).size).toBe(0);
    }
  });

  it.each([6, 8, 10])("%i×%iでは、部屋の数だけ猫がそろうまで正解にしない", (size) => {
    const board = makeStripes(size);
    const [solution] = findSolutions(board, 1);
    expect(solution).toHaveLength(size);
    expect(isSolved(board, solution)).toBe(true);
    expect(isSolved(board, solution.slice(1))).toBe(false);
  });

  it("答えが複数ある盤面は、論理だけでは解けないと判定する", () => {
    expect(findSolutions(stripes, 2)).toHaveLength(2);
    expect(solveByLogic(stripes).solved).toBe(false);
  });
});

describe("難しさの星", () => {
  it.each([
    [7, 0],
    [8, 1],
    [11, 1],
    [12, 2],
    [16, 2],
    [17, 3],
    [22, 3],
    [23, 4],
    [30, 4],
    [31, 5],
    [Infinity, 6],
  ])("手間%dなら星%i", (effort, expected) => {
    expect(countStars(effort)).toBe(expected);
  });

  it("仮置きを2か所重ねても解けなければ星7", () => {
    expect(countStars(Infinity, 80)).toBe(6);
    expect(countStars(Infinity, Infinity)).toBe(7);
  });

  // 速く測る処理を、定義どおりに書いたものと比べる
  it.each([1, 2])("仮置き%iか所までの手間が、定義どおりに数えたものと同じ", (depth) => {
    const slowEffort = (rooms: string, guesses: number[] = []): number => {
      const { solved, contradiction, steps, candidates } = solveByLogic(rooms, {
        basicOnly: true,
        guesses,
      });
      if (solved || contradiction) return steps;
      if (guesses.length === depth) return Infinity;
      const efforts = candidates.map((cells) =>
        cells.reduce(
          (sum, cell) => (sum === Infinity ? sum : sum + slowEffort(rooms, [...guesses, cell])),
          0,
        ),
      );
      return (guesses.length > 0 ? steps : 0) + Math.min(...efforts);
    };
    // 2か所は時間がかかるので、間引いて比べる
    for (const rooms of published.filter((_, i) => depth === 1 || i % 12 === 0)) {
      expect(measureEffort(rooms, depth)).toBe(slowEffort(rooms));
    }
  }, 60_000);

  it("基本の考え方で解ける問題の手間は、その手数", () => {
    const { solved, steps } = solveByLogic(puzzles[0], { basicOnly: true });
    expect(solved).toBe(true);
    expect(measureEffort(puzzles[0])).toBe(steps);
  });

  it("仮置きした猫が正解なら解け、間違いなら行き詰まる", () => {
    const rooms = puzzles[puzzles.length - 1];
    const [solution] = findSolutions(rooms, 1);
    for (const guess of solution) {
      expect(solveByLogic(rooms, { guesses: [guess] }).solved).toBe(true);
    }
    expect(solveByLogic(rooms, { guesses: solution }).solved).toBe(true);
    const wrong = [...rooms].findIndex((_, cell) => !solution.includes(cell));
    expect(solveByLogic(rooms, { guesses: [wrong] }).solved).toBe(false);
  });

  it("星6は仮置き1か所では解けず、2か所まで重ねれば解ける", () => {
    const rooms = puzzles[34];
    expect(measureEffort(rooms)).toBe(Infinity);
    expect(measureEffort(rooms, 2)).toBeLessThan(Infinity);
  });

  it("星7は仮置きを2か所重ねても解けない", () => {
    expect(measureEffort(puzzles[puzzles.length - 1], 2)).toBe(Infinity);
  });
});

/** 公開した問題の印（SHA-256の先頭8文字）。問題を足したら書き足す。記録がある問題の印は消さない */
const PUBLISHED = `
  1b9a5281 21cd2bba da74f133 ee8e3d72 31301450 a79e1782
  e2da4758 9caa231b 8e0e9118 76ba7f2a 80406e5f 1770ee40
  ded43306 0291fa36 3b3ce9f5 73aa44f8 04581053 cc439bfc
  6d200fc2 9bdf719c 4d254041 4932ddd1 81de8394 e44e5cb2
  23c2b8eb aa6fd611 f93d8d8d 04cec57e 5f2d06e5 428a2629
  aa390032 afe670ce e965bc1d 77d75516 f7f7cbf1 9108e0d6
  2e5a9885 139bbb92 cd8955af 41fda7f6 aa2b2618 6cf3e1fe
  18f31836 16ed71ab 4edd40d7 fb9b9acd f57484fa 9aafe56a
  76001cfe 04ef97de d7d738d8 b381f73a fb349c3d 06ab9005
  55b3e842 77fa779a c7678df1 ee492140 d6fc65c6 88c27e10
  7a63db33 1c36469e d5172a69 5f46a1aa c21e3a6d 11b1bb77
  6131e595 9b9f799e 389080f2 34ee6400
  83c3321d 4cc403b3 0f536fa2 41540db1 8d8c6438 96f7abe7
  7ea51d69 ee588cc0 1c4ce7a7 2a13efa4
`.trim().split(/\s+/);

describe("収録した問題", () => {
  it("入門と星1〜7が5問ずつあり、外した問題とも重複しない", () => {
    const counts = Array(8).fill(0);
    for (const rooms of puzzles) counts[rate(rooms).stars]++;
    expect(counts).toEqual(Array(8).fill(5));
    expect(new Set(published).size).toBe(80);
  });

  it("星が上がるほど、盤面が広くなる", () => {
    const sizes = Array.from({ length: 8 }, () => new Set<number>());
    for (const rooms of puzzles) sizes[rate(rooms).stars].add(sizeOf(rooms));
    expect(sizes.map((set) => [...set])).toEqual([[4, 5], [6], [7], [8], [8], [9], [10], [10]]);
  });

  it("公開した問題が残っていて、1文字も変わっていない", () => {
    const marks = published.map((rooms) =>
      createHash("sha256").update(rooms).digest("hex").slice(0, 8),
    );
    expect(marks).toEqual(expect.arrayContaining(PUBLISHED));
  });

  it("入門から星7までそろい、やさしい順に並んでいる", () => {
    const levels = puzzles.map((rooms) => ({
      stars: rate(rooms).stars,
      size: sizeOf(rooms),
    }));
    expect([...new Set(levels.map(({ stars }) => stars))]).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(levels).toEqual(levels.toSorted((a, b) => a.stars - b.stars || a.size - b.size));
  });

  describe.each(published.map((rooms, i) => [i + 1, rooms] as const))(
    "%i問目",
    (_, rooms) => {
      it("一辺と同じ数の、つながった部屋に分かれている", () => {
        const size = sizeOf(rooms);
        expect([4, 5, 6, 7, 8, 9, 10]).toContain(size);
        expect(new Set(rooms).size).toBe(size);
        for (let room = 0; room < size; room++) {
          const cells = [...rooms].flatMap((id, i) => (id === String(room) ? [i] : []));
          const reached = new Set(cells.slice(0, 1));
          for (const cell of reached) {
            for (const next of cells) {
              const gap =
                Math.abs(rowOf(cell, size) - rowOf(next, size)) +
                Math.abs(colOf(cell, size) - colOf(next, size));
              if (gap === 1) reached.add(next);
            }
          }
          expect(cells.length).toBeGreaterThan(0);
          expect(reached.size).toBe(cells.length);
        }
      });

      it("答えが1つだけで、論理だけで解ける", () => {
        expect(findSolutions(rooms, 2)).toHaveLength(1);
        expect(solveByLogic(rooms).solved).toBe(true);
      });
    },
  );
});
