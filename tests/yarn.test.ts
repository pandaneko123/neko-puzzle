import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import yarns from "../src/data/yarns.json";
import { sizeOf } from "../src/lib/puzzle";
import {
  boardOf,
  MAX_PAIRS,
  cellAt,
  chase,
  grab,
  isSolved,
  newLines,
  pairsOf,
  pull,
  sweep,
  yarnStars,
  type Lines,
  type Point,
  type Yarn,
} from "../src/lib/yarn";
import { newYarnProgress, parseYarnProgress } from "../src/lib/yarn-progress";
import { countAnswers, measureEffort } from "../src/lib/yarn-solve";
import { YARNS } from "../src/lib/yarn-art";

const board = [
  "A...",
  ".B.a",
  "....",
  "b...",
].join("");
/** 通ったマスの順に毛糸を引く */
const draw = (lines: Lines, ...cells: number[]): Lines => {
  const taken = grab(board, lines, cells[0])!;
  return cells.slice(1).reduce((now, cell) => pull(board, now, taken.held, cell)!, taken.lines);
};

describe("ルール", () => {
  it("猫と毛糸玉の場所を読み、同じ盤面に戻せる", () => {
    expect(pairsOf(board)).toEqual([[0, 7], [5, 12]]);
    expect(boardOf(4, pairsOf(board))).toBe(board);
  });

  it("全部の組がつながると解ける。余ったマスがあってもよい", () => {
    const half = draw(newLines(board), 0, 1, 2, 3, 7);
    expect(isSolved(board, half)).toBe(false);
    // 毛糸玉の方からも引ける
    expect(isSolved(board, draw(half, 12, 8, 9, 5))).toBe(true);
  });

  it("斜め、離れたマス、ほかの組の猫と毛糸玉には進めない", () => {
    const { lines } = grab(board, newLines(board), 0)!;
    expect(pull(board, lines, 0, 5)).toBeNull();
    expect(pull(board, lines, 0, 2)).toBeNull();
    const next = pull(board, lines, 0, 1)!;
    expect(pull(board, next, 0, 5)).toBeNull();
    // 右の端から、次の行の左の端へは続かない
    expect(pull(board, draw(newLines(board), 0, 1, 2, 3), 0, 4)).toBeNull();
  });

  it("つながったあとは、その先へ進まない", () => {
    expect(pull(board, draw(newLines(board), 0, 1, 2, 3, 7), 0, 11)).toBeNull();
  });

  it("来た道をなぞると戻り、途中をつかむとそこから、端をつかむと最初から引き直す", () => {
    const lines = draw(newLines(board), 0, 1, 2, 3);
    expect(pull(board, lines, 0, 1)![0]).toEqual([0, 1]);
    expect(grab(board, lines, 2)).toEqual({ lines: [[0, 1, 2], []], held: 0 });
    expect(grab(board, lines, 0)).toEqual({ lines: [[0], []], held: 0 });
    expect(grab(board, lines, 7)).toEqual({ lines: [[7], []], held: 0 });
    expect(grab(board, lines, 10)).toBeNull();
  });

  it("ほかの毛糸の上を通ると、相手の毛糸がそこで切れる", () => {
    const lines = draw(newLines(board), 0, 1, 2, 6, 10);
    expect(draw(lines, 5, 6)).toEqual([[0, 1, 2], [5, 6]]);
  });
});

describe("なぞる処理", () => {
  /** 指を動かした順に、毛糸を進める */
  const trace = (...points: Point[]) => {
    let { lines, held } = grab(board, newLines(board), 0)!;
    const trail: Point[] = [];
    points.slice(1).forEach((to, i) => {
      for (const point of sweep(4, points[i], to)) {
        trail.push(point);
        const cell = cellAt(4, point);
        if (cell !== null) lines = chase(board, lines, held, cell, trail);
      }
    });
    return lines[0];
  };

  it("速く動かしても、間のマスを飛ばさない", () => {
    expect(trace([0.5, 0.5], [3.5, 0.5])).toEqual([0, 1, 2, 3]);
  });

  it("斜めに動いたら、指に近い方を通って追いつく", () => {
    expect(trace([0.5, 0.5], [0.5, 1.5], [0.5, 1.95], [1.05, 2.05], [1.5, 2.5])).toEqual([0, 4, 8, 9]);
  });

  it("盤面の外へはみ出しても、ふちのマスをなぞったことにする", () => {
    expect(trace([0.5, 0.5], [0.8, -0.4], [3.4, -0.4])).toEqual([0, 1, 2, 3]);
  });

  it("となりのマスの端をかすっただけでは進まない", () => {
    expect(cellAt(4, [1.05, 0.5])).toBeNull();
    expect(cellAt(4, [1.2, 0.5])).toBe(1);
  });

  it("4マス以上離れたら、勝手につながない", () => {
    const { lines } = grab(board, newLines(board), 0)!;
    expect(chase(board, lines, 0, 15, [])).toEqual(lines);
  });

  it("空いた道があれば、ほかの毛糸を切らずに追いつく", () => {
    const lines = grab(board, draw(newLines(board), 5, 4), 0)!.lines;
    // 0 から 4 を通ると切れるので、1 を通る道だけを使う
    expect(chase(board, lines, 0, 2, [])).toEqual([[0, 1, 2], [5, 4]]);
  });
});

/** 1組ずつ、通れる道を全部試して数える。yarn-solve.ts の処理は使わない */
function slowCount(text: string): number {
  const size = Math.sqrt(text.length);
  const pairs = pairsOf(text);
  const used = new Set(pairs.flat());
  const near = (cell: number) =>
    [
      cell % size > 0 ? cell - 1 : -1,
      cell % size < size - 1 ? cell + 1 : -1,
      cell - size,
      cell + size,
    ].filter((next) => next >= 0 && next < text.length);
  const go = (index: number, cell: number): number =>
    near(cell).reduce((sum, next) => {
      if (next === pairs[index][1]) {
        return sum + (index === pairs.length - 1 ? 1 : go(index + 1, pairs[index + 1][0]));
      }
      if (used.has(next)) return sum;
      used.add(next);
      const found = go(index, next);
      used.delete(next);
      return sum + found;
    }, 0);
  return go(0, pairs[0][0]);
}

describe("答えの数え方", () => {
  it.each([
    ["となりどうし", "Aa.."],
    ["端から端", "A.......a"],
    ["2組", board],
    ["つなげない", "A.B....b.....a.."],
    ["交わるしかない", ".B.A.a.b."],
  ])("%sで、道を全部試した数と同じになる", (_, text) => {
    expect(countAnswers(text)).toBe(slowCount(text));
  });
});

it.each([
  [40, 0],
  [41, 1],
  [200, 1],
  [1000, 2],
  [4000, 3],
  [15_000, 4],
  [50_000, 5],
  [200_000, 6],
  [200_001, 7],
])("手間%iなら星%i", (effort, stars) => {
  expect(yarnStars({ board, effort })).toBe(stars);
});

it("9×9は星8、10×10は星9", () => {
  expect(yarnStars({ board: ".".repeat(81) })).toBe(8);
  expect(yarnStars({ board: ".".repeat(100) })).toBe(9);
});

it("いちばん多い組の数だけ、ちがう色と印がある", () => {
  for (const key of ["color", "name", "mark"] as const) {
    expect(new Set(YARNS.map((yarn) => yarn[key])).size).toBe(MAX_PAIRS);
  }
});

/** 問題の印（SHA-256の先頭8文字）。問題を足したら書き足す。公開した問題の印は消さない */
const PUBLISHED = `
  dd686820 8c1f2a15 31abb42b d9b1c686 03c7e3af 600ae615
  971d7db5 1fc09c79 0046cec7 17587007 dd249961 245631e7
  a5c772ce cbc5ac5a 332b0410 05da66a4 11da544b af09b6a9
  c5d61d88 7517269c ee44a09c 6e4cf84c 0d7f29c2 f296bea1
  4f96bbf4 b0d5494c ad6137e9 accf6daa de69a12e 81233c68
  9a688021 33a952fc 09a05b15 cad8f5af 479138f5 ba7a3eab
  a19b5b6c f0239c62 d87bb9eb 7aad5dca 011fdcfc f6a793c3
  e585ee20 a687fac9 e724057c 4ab03177 ebd37827 22ad08b4
  208ecee8 38325a61
`.trim().split(/\s+/);

describe("収録した問題", () => {
  const boards = yarns.map((yarn) => yarn.board);

  it("入門と星1〜9が5問ずつあり、重複せず、星、大きさ、組の数の順に並んでいる", () => {
    const levels = yarns.map((yarn) => ({
      stars: yarnStars(yarn),
      size: sizeOf(yarn.board),
      pairs: pairsOf(yarn.board).length,
    }));
    const counts = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(
      (stars) => levels.filter((level) => level.stars === stars).length,
    );
    expect(counts).toEqual([5, 5, 5, 5, 5, 5, 5, 5, 5, 5]);
    expect(new Set(boards).size).toBe(50);
    expect(levels).toEqual(
      levels.toSorted(
        (a, b) =>
          a.stars - b.stars ||
          a.size - b.size ||
          // 9×9からは、組が多い順
          (a.size > 8 ? b.pairs - a.pairs : a.pairs - b.pairs),
      ),
    );
  });

  it("回した形や裏返した形が同じ問題はない", () => {
    /** 8通りの向きのうち、文字の順で最初になる形。猫と毛糸玉の入れかえも同じとみなす */
    const shapeOf = (text: string) => {
      const last = sizeOf(text) - 1;
      const shapes = Array.from({ length: 8 }, (_, way) => {
        const move = (cell: number) => {
          let [x, y] = [cell % (last + 1), Math.floor(cell / (last + 1))];
          if (way & 1) x = last - x;
          if (way & 2) y = last - y;
          if (way & 4) [x, y] = [y, x];
          return y * (last + 1) + x;
        };
        const pairs = pairsOf(text).map((pair) => pair.map(move).toSorted((a, b) => a - b));
        return `${last} ${pairs.map((pair) => pair.join("-")).toSorted().join(" ")}`;
      });
      return shapes.toSorted()[0];
    };
    expect(new Set(boards.map(shapeOf)).size).toBe(boards.length);
  });

  it("公開した問題が残っていて、1文字も変わっていない", () => {
    const marks = boards.map((text) => createHash("sha256").update(text).digest("hex").slice(0, 8));
    expect(marks).toEqual(expect.arrayContaining(PUBLISHED));
  });

  it.each(yarns.map((yarn: Yarn, i) => [i + 1, yarn] as const))(
    "%i問目は形が正しく、答えが1つだけで、手間が合っている",
    (_, yarn) => {
      const pairs = pairsOf(yarn.board);
      expect([5, 6, 7, 8, 9, 10]).toContain(sizeOf(yarn.board));
      expect(pairs.length).toBeLessThanOrEqual(MAX_PAIRS);
      expect(boardOf(sizeOf(yarn.board), pairs)).toBe(yarn.board);
      expect(countAnswers(yarn.board)).toBe(1);
      // 難しい問題は数えるのに時間がかかるので、星4までで確かめる
      expect(yarn.effort === undefined).toBe(sizeOf(yarn.board) > 8);
      if (yarn.effort !== undefined && yarn.effort <= 15_000) expect(measureEffort(yarn.board)).toBe(yarn.effort);
    },
    // 10×10は、答えを数えるのに何秒かかかる
    60_000,
  );
});

describe("途中経過の読み込み", () => {
  const saved = {
    ...newYarnProgress(board),
    started: true,
    paused: true,
    lines: [[0, 1, 2], [12, 8]],
    seconds: 12,
    best: 9,
    first: 20,
    sent: true,
  };
  it("保存した状態をそのまま読める", () => {
    expect(parseYarnProgress(JSON.stringify(saved), board)).toEqual(saved);
  });

  it("全部つながっていれば、解けた状態で読む", () => {
    const lines = [[0, 1, 2, 3, 7], [5, 9, 8, 12]];
    const progress = parseYarnProgress(JSON.stringify({ ...saved, lines, paused: false }), board);
    expect(progress.solved).toBe(true);
  });

  it.each([
    ["保存がない", null],
    ["JSONではない", "{"],
    ["組の数が違う", JSON.stringify({ ...saved, lines: [[0, 1]] })],
    ["猫でも毛糸玉でもないマスから始まる", JSON.stringify({ ...saved, lines: [[1, 2], []] })],
    ["マスを飛ばしている", JSON.stringify({ ...saved, lines: [[0, 2], []] })],
    ["毛糸が重なっている", JSON.stringify({ ...saved, lines: [[0, 1, 2, 6], [5, 6]] })],
    ["マスが数ではない", JSON.stringify({ ...saved, lines: [[0, "1"], []] })],
    ["秒数が負", JSON.stringify({ ...saved, seconds: -1 })],
    ["記録が文字", JSON.stringify({ ...saved, best: "4" })],
  ])("%sなら新しい状態にする", (_, text) => {
    expect(parseYarnProgress(text, board)).toEqual(newYarnProgress(board));
  });
});
