import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import chains from "../src/data/chains.json";
import {
  COLS,
  ROWS,
  START_COL,
  chainStars,
  drop,
  goalText,
  joined,
  landing,
  moveToText,
  newState,
  parsePuzzle,
  puzzleToText,
  replay,
  settle,
} from "../src/lib/chain";
import { newChainProgress, parseChainProgress } from "../src/lib/chain-progress";
import { solve } from "../src/lib/chain-solve";

/** 足りない列を空にして、箱を作る */
const box = (...cols: string[]) => Array.from({ length: COLS }, (_, i) => cols[i] ?? "");
/** 2組で全部消す問題。3列目と4列目に、横向きに2回落とすと解ける */
const puzzle = parsePuzzle("0_..ab.ab.._bbaa");
const flat = moveToText({ col: 2, turn: 1 });

describe("消え方", () => {
  it("縦か横に4匹つながると消え、3匹や斜めでは消えない", () => {
    expect(joined(box("aaaa"))).toHaveLength(4);
    expect(joined(box("a", "a", "a", "a"))).toHaveLength(4);
    expect(joined(box("ab", "aa", "ba"))).toHaveLength(4);
    expect(joined(box("aaa"))).toEqual([]);
    expect(joined(box("a", "ba", "cba", "bcda"))).toEqual([]);
  });

  it("5匹以上つながれば、全部消える。離れた組も同時に消える", () => {
    expect(settle(box("aaaaa")).waves.map((gone) => gone.length)).toEqual([5]);
    const two = settle(box("aaaa", "", "bbbbb"));
    expect(two.waves.map((gone) => gone.length)).toEqual([9]);
    expect(two.cols).toEqual(box());
  });

  it("上の猫が落ちて、また4匹つながると連鎖になる", () => {
    const { cols, waves } = settle(box("bbb", "aaab", "ad"));
    expect(waves).toHaveLength(2);
    expect(cols).toEqual(box("", "", "d"));
    expect(settle(box("ccc", "bbbc", "aaab", "a")).waves).toHaveLength(3);
  });
});

describe("組の置き方", () => {
  it("向きごとに、落ちる所が変わる", () => {
    const at = (turn: number) => landing(box(), "ab", { col: 2, turn });
    expect(at(0)).toEqual([[2, "a"], [2, "b"]]);
    expect(at(1)).toEqual([[2, "a"], [3, "b"]]);
    expect(at(2)).toEqual([[2, "b"], [2, "a"]]);
    expect(at(3)).toEqual([[2, "a"], [1, "b"]]);
  });

  it("箱からはみ出す所には置けない", () => {
    expect(landing(box(), "ab", { col: COLS - 1, turn: 1 })).toBeNull();
    expect(landing(box(), "ab", { col: 0, turn: 3 })).toBeNull();
    const high = box("ab".repeat(4).slice(1));
    expect(high[0]).toHaveLength(ROWS - 1);
    expect(landing(high, "cd", { col: 0, turn: 0 })).toBeNull();
    expect(landing(high, "cd", { col: 0, turn: 1 })).not.toBeNull();
  });
});

describe("お題", () => {
  it("問題の文字列を読み、同じ文字列に戻せる", () => {
    expect(puzzle).toEqual({ goal: 0, cols: box("", "", "ab", "ab"), pairs: ["bb", "aa"] });
    expect(puzzleToText(puzzle)).toBe("0_..ab.ab.._bbaa");
    expect(goalText(puzzle)).toBe("2組で、猫を全部消そう");
    expect(goalText({ ...puzzle, goal: 3 })).toBe("2組で、3連鎖しよう");
  });

  it("全部消すお題は、箱が空になると達成。そのあとは落とせない", () => {
    const half = drop(puzzle, newState(puzzle), { col: 2, turn: 1 })!;
    expect(half.next).toEqual({ cols: box("", "", "a", "a"), step: 1, solved: false });
    const done = drop(puzzle, half.next, { col: 2, turn: 1 })!;
    expect(done.next.solved).toBe(true);
    expect(drop(puzzle, done.next, { col: 0, turn: 0 })).toBeNull();
  });

  it("連鎖のお題は、1組で決まった数だけ連鎖すると達成。消えた回数の合計ではない", () => {
    const twice = { ...puzzle, goal: 2 };
    expect(replay(twice, flat + flat)!.solved).toBe(false);
    const chain = parsePuzzle("2_.bbb.aaab..._aabb");
    expect(replay(chain, moveToText({ col: 3, turn: 0 }))!.solved).toBe(true);
  });

  it("組を使い切ったら落とせない。置けない所や知らない文字があれば読まない", () => {
    expect(replay(puzzle, "aa")!.solved).toBe(false);
    expect(replay(puzzle, "aaa")).toBeNull();
    expect(replay(puzzle, moveToText({ col: 0, turn: 3 }))).toBeNull();
    for (const text of ["y", "A", " ", "🐈"]) expect(replay(puzzle, text)).toBeNull();
  });
});

/** 24通りの置き方を、まとめずに全部試して、解けるものを数える。chain-solve.ts の処理は使わない */
function slowAnswers(text: string): string[] {
  const target = parsePuzzle(text);
  const codes = [..."abcdefghijklmnopqrstuvwx"];
  const go = (moves: string): string[] => {
    const state = replay(target, moves);
    if (state === null) return [];
    if (state.solved) return [moves];
    return state.step === target.pairs.length ? [] : codes.flatMap((code) => go(moves + code));
  };
  return go("");
}

describe("置き方を全部試す処理", () => {
  it("同じ箱になる置き方は、1つと数える", () => {
    // 同じ種類の組は、縦が6通り、横が5通り。そのうち、左の2列に触れる4通りで消える
    const found = solve(parsePuzzle("0_aa....._aa"))!;
    expect(found).toMatchObject({ ways: 4, fewest: 1, chain: 1 });
    expect(found.chance).toBeCloseTo(4 / 11);
    expect(solve(puzzle)).toMatchObject({ fewest: 2 });
    expect(solve(puzzle, 0)).toBeNull();
  });
});

it.each([
  [1, 0],
  [0.04, 0],
  [0.039, 1],
  [0.004, 2],
  [0.001, 3],
  [0.0002, 4],
  [0.00007, 5],
  [0.000015, 6],
  [0.000014, 7],
])("解ける割合%fなら星%i", (chance, stars) => {
  expect(chainStars(chance)).toBe(stars);
});

/** 問題の印（SHA-256の先頭8文字）。問題を足したら書き足す。公開した問題の印は消さない */
const PUBLISHED = `
  9367ab8d bfed4631 9115bfd5 2a7166e8 7ee509d1 1b94ef73
  e3a93910 131521a2 04bae4b5 0b25618c 5c2a3cd3 c95fa272
  bbe818d2 6c5a53ac d507b0d2 1eff649f 1a2c9642 e9d05b99
  c470091f b8dcd0db 0e149755 23918750 d94cc9fc e962763a
  dd4bb9ad 56bb0808 2c155a31 e0f11c22 d53997ea 8fe8ff02
  b6ec6de5 9dfe5846 dbef9611 a6b46d0c 4cda03a1 fc22b385
  25bb2e82 8efd9967 a84536a6 287ec34d
`.trim().split(/\s+/);

describe("収録した問題", () => {
  const boards = chains.map((chain) => chain.board);

  it("入門と星1〜7が5問ずつあり、重複せず、星、組の数、解ける割合の順に並んでいる", () => {
    const levels = chains.map(({ board: text, chance }) => ({
      stars: chainStars(chance),
      pairs: parsePuzzle(text).pairs.length,
      chance,
    }));
    const counts = [0, 1, 2, 3, 4, 5, 6, 7].map(
      (stars) => levels.filter((level) => level.stars === stars).length,
    );
    expect(counts).toEqual([5, 5, 5, 5, 5, 5, 5, 5]);
    expect(new Set(boards).size).toBe(40);
    expect(levels).toEqual(
      levels.toSorted((a, b) => a.stars - b.stars || a.pairs - b.pairs || b.chance - a.chance),
    );
  });

  it("左右を裏返したり、猫の種類を入れかえたりして同じになる問題はない", () => {
    const orders = [..."abcd"].flatMap((a, _, all) =>
      all.flatMap((b) =>
        all.flatMap((c) => all.map((d) => a + b + c + d).filter((text) => new Set(text).size === 4)),
      ),
    );
    const shapeOf = (text: string) => {
      const { goal, cols, pairs } = parsePuzzle(text);
      return orders
        .flatMap((order) => {
          const rename = (cats: string) => cats.replace(/./g, (kind) => order["abcd".indexOf(kind)]);
          const names = pairs.map((pair) => [...rename(pair)].toSorted().join("")).join();
          return [cols, cols.toReversed()].map((list) => `${goal} ${list.map(rename)} ${names}`);
        })
        .toSorted()[0];
    };
    expect(new Set(boards.map(shapeOf)).size).toBe(boards.length);
  });

  it("公開した問題が残っていて、1文字も変わっていない", () => {
    const marks = boards.map((text) => createHash("sha256").update(text).digest("hex").slice(0, 8));
    expect(marks).toEqual(expect.arrayContaining(PUBLISHED));
  });

  it.each(chains.map((chain, i) => [i + 1, chain] as const))(
    "%i問目は形が正しく、ちょうどの組で解け、解ける割合が合っている",
    (number, { board: text, chance }) => {
      // 順位を読むURLに、そのまま入れられる文字だけを使う
      expect(text).toMatch(/^[0234]_[a-d]*(\.[a-d]*){5}_([a-d]{2}){1,4}$/);
      const target = parsePuzzle(text);
      expect(joined(target.cols)).toEqual([]);
      const found = solve(target)!;
      expect(found.chance).toBeCloseTo(chance, 12);
      expect(found.fewest).toBe(target.pairs.length);
      expect(replay(target, found.answer)!.solved).toBe(true);
      if (number > 1) expect(found.chain).toBeGreaterThanOrEqual(2);
      const still = moveToText({ col: START_COL, turn: 0 }).repeat(target.pairs.length);
      expect(replay(target, still)?.solved).not.toBe(true);
    },
    60_000,
  );

  it("2組までの問題は、置き方をまとめずに試しても、同じ答えが見つかる", () => {
    for (const text of boards.filter((name) => parsePuzzle(name).pairs.length <= 2)) {
      const answers = slowAnswers(text);
      const { answer, ways } = solve(parsePuzzle(text))!;
      expect(answers).toContain(answer);
      const boxes = new Set(answers.map((moves) => pathOf(text, moves)));
      expect(boxes.size).toBe(ways);
    }
  });
});

/** 1組ごとに、置いた直後の箱を並べたもの。同じ箱になる置き方を見分けるのに使う */
function pathOf(text: string, moves: string): string {
  const target = parsePuzzle(text);
  let state = newState(target);
  return [...moves]
    .map((code) => {
      const at = code.charCodeAt(0) - 97;
      const { land, next } = drop(target, state, { col: at >> 2, turn: at % 4 })!;
      const placed = [...state.cols];
      for (const [col, kind] of land) placed[col] += kind;
      state = next;
      return placed.join(".");
    })
    .join(" ");
}

describe("途中経過の読み込み", () => {
  const text = puzzleToText(puzzle);
  const saved = {
    ...newChainProgress(),
    started: true,
    paused: true,
    moves: flat,
    seconds: 12,
    best: 9,
    first: 20,
    sent: true,
  };
  it("保存した状態をそのまま読める", () => {
    expect(parseChainProgress(JSON.stringify(saved), text)).toEqual(saved);
  });

  it("お題を達成していれば、解けた状態で読む", () => {
    const progress = parseChainProgress(JSON.stringify({ ...saved, moves: flat + flat }), text);
    expect(progress).toMatchObject({ solved: true, paused: false });
  });

  it.each([
    ["保存がない", null],
    ["JSONではない", "{"],
    ["置けない所がある", JSON.stringify({ ...saved, moves: "d" })],
    ["組の数より多い", JSON.stringify({ ...saved, moves: "aaa" })],
    ["置き方が文字ではない", JSON.stringify({ ...saved, moves: 1 })],
    ["秒数が負", JSON.stringify({ ...saved, seconds: -1 })],
    ["記録が文字", JSON.stringify({ ...saved, best: "4" })],
  ])("%sなら新しい状態にする", (_, broken) => {
    expect(parseChainProgress(broken, text)).toEqual(newChainProgress());
  });
});
