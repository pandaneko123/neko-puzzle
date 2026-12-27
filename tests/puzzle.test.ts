import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import puzzles from "../src/data/puzzles.json";
import {
  colOf,
  countStars,
  findClashes,
  findSolutions,
  isSolved,
  measureEffort,
  rowOf,
  sizeOf,
  solveByLogic,
} from "../src/lib/puzzle";

// 各行がそのまま1部屋の盤面。部屋のルールは行のルールと同じになる
const makeStripes = (size: number) =>
  Array.from({ length: size }, (_, i) => String(i).repeat(size)).join("");
const stripes = makeStripes(8);
const at = (row: number, col: number, size = 8) => row * size + col;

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

  it("基本の考え方で解ける問題の手間は、その手数", () => {
    const { solved, steps } = solveByLogic(puzzles[0], { basicOnly: true });
    expect(solved).toBe(true);
    expect(measureEffort(puzzles[0])).toBe(steps);
  });

  it("仮置きした猫が正解なら解け、間違いなら行き詰まる", () => {
    const rooms = puzzles[35];
    const [solution] = findSolutions(rooms, 1);
    for (const guess of solution) {
      expect(solveByLogic(rooms, { guess }).solved).toBe(true);
    }
    const wrong = [...rooms].findIndex((_, cell) => !solution.includes(cell));
    expect(solveByLogic(rooms, { guess: wrong }).solved).toBe(false);
  });
});

describe("収録した問題", () => {
  it("70問あり、重複しない", () => {
    expect(puzzles).toHaveLength(70);
    expect(new Set(puzzles).size).toBe(70);
  });

  it("前から公開している60問は、1文字も変わっていない", () => {
    const hash = createHash("sha256").update(puzzles.slice(0, 60).join("\n")).digest("hex");
    expect(hash).toBe("bf727eb5b3955c18f288246c859e51c7eb1f7528b7952da702decdfc242c6493");
  });

  it("41問目からは、決めた大きさと星になっている", () => {
    const added = puzzles.slice(40).map((rooms) => {
      return [sizeOf(rooms), countStars(measureEffort(rooms))];
    });
    expect(added).toEqual([
      ...[1, 1, 2].map((stars) => [6, stars]),
      ...[2, 3, 4].map((stars) => [7, stars]),
      ...[5, 5, 5, 6, 6].map((stars) => [8, stars]),
      ...[5, 5, 6, 6, 6].map((stars) => [9, stars]),
      ...[5, 5, 6, 6].map((stars) => [10, stars]),
      ...[1, 1, 2, 2, 3].map((stars) => [9, stars]),
      ...[1, 1, 2, 2, 3].map((stars) => [10, stars]),
    ]);
  });

  describe.each(puzzles.map((rooms, i) => [i + 1, rooms] as const))(
    "%i問目",
    (_, rooms) => {
      it("一辺と同じ数の、つながった部屋に分かれている", () => {
        const size = sizeOf(rooms);
        expect([6, 7, 8, 9, 10]).toContain(size);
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
