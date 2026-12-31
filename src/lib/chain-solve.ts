// 「ねこれんさ」の全部の置き方を試す。問題作りとテストで使う。
import {
  COLS,
  drop,
  moveToText,
  newState,
  type ChainState,
  type Puzzle,
} from "./chain.ts";

/** 今の組の置き方を全部試す。置いたあとの箱が同じになる置き方は、1つにまとめる */
export function choices(puzzle: Puzzle, state: ChainState) {
  const pair = puzzle.pairs[state.step];
  const found = new Map<string, { text: string; chain: number; next: ChainState }>();
  for (let col = 0; col < COLS; col++) {
    for (let turn = 0; turn < 4; turn++) {
      // 2匹が同じ種類なら、逆さや左右を入れかえた向きは、もう片方と同じ
      if (pair[0] === pair[1] && turn >= 2) continue;
      const move = { col, turn };
      const result = drop(puzzle, state, move);
      if (!result) continue;
      const placed = [...state.cols];
      for (const [c, kind] of result.land) placed[c] += kind;
      const name = placed.join(".");
      if (found.has(name)) continue;
      found.set(name, { text: moveToText(move), chain: result.waves.length, next: result.next });
    }
  }
  return [...found.values()];
}

export type Solution = {
  /** 解き方の数 */
  ways: number;
  /** でたらめに置いて解ける割合 */
  chance: number;
  /** 見つけた解き方の1つ */
  answer: string;
  /** いちばん少ない組の数 */
  fewest: number;
  /** 解く途中の、いちばん長い連鎖。解き方のうち、いちばん短いもの */
  chain: number;
};

/** 全部の解き方を数える。limit を超えたら、数えるのをやめて null を返す */
export function solve(puzzle: Puzzle, limit = Infinity): Solution | null {
  const solution: Solution = { ways: 0, chance: 0, answer: "", fewest: Infinity, chain: Infinity };
  const walk = (state: ChainState, chance: number, moves: string, longest: number) => {
    const list = choices(puzzle, state);
    for (const { text, chain, next } of list) {
      const share = chance / list.length;
      const top = Math.max(longest, chain);
      if (next.solved) {
        solution.ways++;
        solution.chance += share;
        solution.answer ||= moves + text;
        solution.fewest = Math.min(solution.fewest, next.step);
        solution.chain = Math.min(solution.chain, top);
      } else if (next.step < puzzle.pairs.length) {
        walk(next, share, moves + text, top);
      }
      if (solution.ways > limit) return;
    }
  };
  walk(newState(puzzle), 1, "", 0);
  return solution.ways > limit ? null : solution;
}
