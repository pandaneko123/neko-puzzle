import { describe, expect, it } from "vitest";
import puzzles from "../src/data/puzzles.json";
import {
  CELL_COUNT,
  SIZE,
  MAX_STARS,
  colOf,
  countStars,
  findClashes,
  findSolutions,
  isSolved,
  rowOf,
  solveByLogic,
} from "../src/lib/puzzle";

// 各行がそのまま1部屋の盤面。部屋のルールは行のルールと同じになる
const stripes = Array.from({ length: SIZE }, (_, i) => String(i).repeat(SIZE)).join("");
const at = (row: number, col: number) => row * SIZE + col;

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
    const oneRoom = "0".repeat(CELL_COUNT);
    expect(findClashes(oneRoom, [at(0, 0), at(2, 2)])).toEqual(
      new Set([at(0, 0), at(2, 2)]),
    );
  });

  it("8匹そろうまで正解にしない", () => {
    const [solution] = findSolutions(stripes, 1);
    expect(isSolved(stripes, solution)).toBe(true);
    expect(isSolved(stripes, solution.slice(1))).toBe(false);
  });

  it("答えが複数ある盤面は、論理だけでは解けないと判定する", () => {
    expect(findSolutions(stripes, 2)).toHaveLength(2);
    expect(solveByLogic(stripes).solved).toBe(false);
  });
});

describe("難しさの星", () => {
  it.each([
    [1, 0, 1],
    [2, 5, 2],
    [2, 6, 3],
    [3, 14, 4],
    [3, 15, 5],
  ])("考え方%i・1匹目まで%i手なら星%i", (level, opening, expected) => {
    expect(countStars({ solved: true, level, steps: 20, opening })).toBe(expected);
  });
});

describe("収録した問題", () => {
  it("35問あり、重複しない", () => {
    expect(puzzles).toHaveLength(35);
    expect(new Set(puzzles).size).toBe(35);
  });

  it("星は1から5まであり、31問目からのおまけだけが5", () => {
    const stars = puzzles.map((rooms) => countStars(solveByLogic(rooms)));
    expect(new Set(stars)).toEqual(new Set([1, 2, 3, 4, 5]));
    expect(stars.map((count) => count === MAX_STARS)).toEqual(puzzles.map((_, i) => i >= 30));
  });

  describe.each(puzzles.map((rooms, i) => [i + 1, rooms] as const))(
    "%i問目",
    (_, rooms) => {
      it("つながった8部屋に分かれている", () => {
        expect(rooms).toMatch(/^[0-7]{64}$/);
        for (let room = 0; room < SIZE; room++) {
          const cells = [...rooms].flatMap((id, i) => (id === String(room) ? [i] : []));
          const reached = new Set(cells.slice(0, 1));
          for (const cell of reached) {
            for (const next of cells) {
              const gap =
                Math.abs(rowOf(cell) - rowOf(next)) + Math.abs(colOf(cell) - colOf(next));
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
