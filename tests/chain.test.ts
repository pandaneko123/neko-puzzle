import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import chains from "../src/data/chains.json";
import {
  COLS,
  KINDS,
  PAIRS,
  ROWS,
  drop,
  joined,
  landing,
  moveToText,
  newState,
  replay,
  settle,
  type ChainState,
} from "../src/lib/chain";
import {
  keepBest,
  newChainProgress,
  parseChainProgress,
  pickOrder,
  toText,
} from "../src/lib/chain-progress";
import { playToEnd } from "./chain-play";

/** 足りない列を空にして、箱を作る */
const box = (...cols: string[]) => Array.from({ length: COLS }, (_, i) => cols[i] ?? "");

describe("消え方と点", () => {
  it("縦か横に4匹つながると消え、3匹や斜めでは消えない", () => {
    expect(joined(box("aaaa"))).toHaveLength(4);
    expect(joined(box("a", "a", "a", "a"))).toHaveLength(4);
    expect(joined(box("ab", "aa", "ba"))).toHaveLength(4);
    expect(joined(box("aaa"))).toEqual([]);
    expect(joined(box("a", "ba", "cba", "bcda"))).toEqual([]);
  });

  it("5匹以上つながれば、全部消える。離れた組も同時に消える", () => {
    expect(settle(box("aaaaa")).waves).toMatchObject([{ points: 50 }]);
    const two = settle(box("aaaa", "", "bbbbb"));
    expect(two.waves).toMatchObject([{ points: 90 }]);
    expect(two.cols).toEqual(box());
  });

  it("上の猫が落ちて、また4匹つながると連鎖になる", () => {
    const { cols, waves } = settle(box("bbb", "aaab", "ad"));
    expect(waves.map(({ points }) => points)).toEqual([40, 160]);
    expect(cols).toEqual(box("", "", "d"));
  });

  it("3連鎖目は360点", () => {
    const { waves } = settle(box("ccc", "bbbc", "aaab", "a"));
    expect(waves.map(({ points }) => points)).toEqual([40, 160, 360]);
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
    const high = box("abababab" + "a");
    expect(high[0]).toHaveLength(ROWS - 1);
    expect(landing(high, "cd", { col: 0, turn: 0 })).toBeNull();
    expect(landing(high, "cd", { col: 0, turn: 1 })).not.toBeNull();
  });

  it("どこにも置けなくなると終わる", () => {
    // 6列を、消えない並びで1段だけ残して埋めたところ。最後の段に横向きで置いていく
    const cols = Array.from({ length: COLS }, (_, i) => (i % 2 ? "cdcdcdcdc" : "ababababa"));
    let state: ChainState = { ...newState(), cols };
    for (const col of [0, 2, 4]) state = drop("cb".repeat(PAIRS), state, { col, turn: 1 })!.next;
    expect(state.cols.every((column) => column.length === ROWS)).toBe(true);
    expect(state.over).toBe(true);
    expect(drop("cb".repeat(PAIRS), state, { col: 0, turn: 0 })).toBeNull();
  });
});

describe("置き方のやり直し", () => {
  it("1組ずつ落としたときと、同じ点になる", () => {
    for (const [i, order] of chains.entries()) {
      const { moves, state } = playToEnd(order, i);
      expect(replay(order, moves)).toEqual(state);
      expect(state.over).toBe(true);
    }
  });

  it("猫の数が合う", () => {
    for (const [i, order] of chains.entries()) {
      let state = newState();
      let gone = 0;
      for (const text of playToEnd(order, i).moves) {
        const code = text.charCodeAt(0) - 97;
        const { waves, next } = drop(order, state, { col: code >> 2, turn: code % 4 })!;
        gone += waves.reduce((sum, wave) => sum + wave.gone.length, 0);
        state = next;
        expect(state.cols.join("").length).toBe(state.step * 2 - gone);
        expect(joined(state.cols)).toEqual([]);
      }
    }
  });

  it("置けない所、知らない文字、終わったあとの置き方があれば読まない", () => {
    expect(replay(chains[0], moveToText({ col: 0, turn: 3 }))).toBeNull();
    for (const text of ["y", "A", " ", "🐈"]) expect(replay(chains[0], text)).toBeNull();
    expect(replay(chains[0], playToEnd(chains[0]).moves + "a")).toBeNull();
  });
});

describe("猫の来る順番", () => {
  it("100通りあり、重複しない", () => {
    expect(chains).toHaveLength(100);
    expect(new Set(chains).size).toBe(100);
  });

  it("どれも30組で、4種類が15匹ずつ。最初の2組は3種類まで", () => {
    for (const order of chains) {
      expect(order).toMatch(new RegExp(`^[${KINDS}]{${PAIRS * 2}}$`));
      for (const kind of KINDS) expect(order.split(kind)).toHaveLength(15 + 1);
      expect(new Set(order.slice(0, 4)).size).toBeLessThanOrEqual(3);
    }
  });

  it("公開した順番が残っていて、1文字も並びも変わっていない", () => {
    const mark = createHash("sha256").update(chains.slice(0, 100).join()).digest("hex");
    expect(mark.slice(0, 16)).toBe("9732827f131ad2b5");
  });

  it("用意した中から選び、続けて同じ順番にはしない", () => {
    const orders = chains.slice(0, 3);
    const picked = new Set(Array.from({ length: 200 }, () => pickOrder(orders, orders[1])));
    expect([...picked].sort()).toEqual([orders[0], orders[2]].sort());
  });
});

describe("途中経過の読み込み", () => {
  const [order, other] = chains;
  const { moves, state } = playToEnd(other);
  const bestPlay = { order: other, moves };
  const saved = { order, moves: "ae", bestPlay, best: state.score, sent: true };

  it("保存した状態をそのまま読める。最高点は、順番と置き方から計算する", () => {
    expect(parseChainProgress(toText(saved), chains)).toEqual(saved);
    expect(toText(saved)).not.toContain('"best"');
    const first = { ...newChainProgress(order), moves: "ae" };
    expect(parseChainProgress(toText(first), chains)).toEqual(first);
  });

  it.each([
    ["保存がない", null],
    ["JSONではない", "{"],
    ["用意していない順番", JSON.stringify({ ...saved, order: "ab".repeat(PAIRS) })],
    ["置けない所がある", JSON.stringify({ ...saved, moves: "d" })],
    ["置き方が文字ではない", JSON.stringify({ ...saved, moves: 1 })],
    ["最高点の回が途中で終わっている", JSON.stringify({ ...saved, bestPlay: { order, moves: "ae" } })],
    ["最高点の回がない", JSON.stringify({ ...saved, bestPlay: undefined })],
  ])("%sなら読まない", (_, text) => {
    expect(parseChainProgress(text, chains)).toBeNull();
  });

  it("高い点を出したときだけ、最高点の回を入れ替えて送り直す", () => {
    const next = { ...saved, moves: "x" };
    expect(keepBest(next, saved.best)).toBe(next);
    expect(keepBest(next, saved.best + 10)).toEqual({
      order,
      moves: "x",
      bestPlay: { order, moves: "x" },
      best: saved.best + 10,
      sent: false,
    });
  });
});
