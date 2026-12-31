// 「ねこれんさ」の問題を、PLAN に足りない分だけ作り、src/data/chains.json に加えて、星、組の数、解ける割合の順に並べ直す。
// 公開した問題は、遊んだ人の記録が使えなくなるので、作り直さない。
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import {
  COLS,
  KINDS,
  START_COL,
  chainStars,
  joined,
  moveToText,
  newState,
  parsePuzzle,
  puzzleToText,
  replay,
  type Puzzle,
} from "../src/lib/chain.ts";
import { choices, solve } from "../src/lib/chain-solve.ts";

const SEED = 20261231;
/** 1つの列に、はじめから積む猫の上限 */
const HEIGHT = 5;
// そのお題、組の数、星の問題を、全部で count 問にする。
// chain は解くのに必要な連鎖の数、cats ははじめから積む猫の数の範囲
type Plan = { stars: number; goal: number; pairs: number; count: number; chain: number; cats: [number, number] };
const PLAN: Plan[] = [
  { stars: 0, goal: 0, pairs: 1, count: 1, chain: 1, cats: [2, 7] },
  { stars: 0, goal: 2, pairs: 1, count: 2, chain: 2, cats: [6, 11] },
  { stars: 0, goal: 0, pairs: 1, count: 2, chain: 2, cats: [6, 11] },
  { stars: 1, goal: 2, pairs: 2, count: 2, chain: 2, cats: [5, 10] },
  { stars: 1, goal: 0, pairs: 2, count: 3, chain: 2, cats: [4, 10] },
  { stars: 2, goal: 3, pairs: 2, count: 2, chain: 3, cats: [9, 14] },
  { stars: 2, goal: 0, pairs: 2, count: 3, chain: 2, cats: [6, 12] },
  { stars: 3, goal: 3, pairs: 2, count: 2, chain: 3, cats: [9, 15] },
  { stars: 3, goal: 0, pairs: 2, count: 3, chain: 3, cats: [8, 14] },
  { stars: 4, goal: 3, pairs: 3, count: 2, chain: 3, cats: [7, 13] },
  { stars: 4, goal: 0, pairs: 3, count: 3, chain: 2, cats: [6, 12] },
  { stars: 5, goal: 4, pairs: 3, count: 2, chain: 4, cats: [11, 17] },
  { stars: 5, goal: 0, pairs: 3, count: 3, chain: 3, cats: [7, 14] },
  { stars: 6, goal: 4, pairs: 4, count: 2, chain: 4, cats: [9, 16] },
  { stars: 6, goal: 0, pairs: 4, count: 3, chain: 3, cats: [6, 14] },
  { stars: 7, goal: 4, pairs: 4, count: 2, chain: 4, cats: [9, 17] },
  { stars: 7, goal: 0, pairs: 4, count: 3, chain: 3, cats: [7, 15] },
];

let seed = 0;
/** 0以上1未満の乱数（mulberry32） */
function random(): number {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const int = (count: number) => Math.floor(random() * count);
const between = (min: number, max: number) => min + int(max - min + 1);

/** 最後の1組でお題を達成できる箱を、でたらめに作る。できなければ null */
function lastStep({ goal, pairs, chain, cats: [min, max] }: Plan): Puzzle | null {
  // 手前の組の分だけ、多めに積む
  const total = between(min, max) + pairs * 2;
  const kinds = [...KINDS].sort(() => random() - 0.5);
  const counts: number[] = [];
  for (let rest = total; rest >= 4 && counts.length < KINDS.length; rest -= counts.at(-1)!) {
    counts.push(Math.min(rest, rest < 8 ? rest : between(4, 5)));
  }
  const cats = counts.flatMap((count, i) => Array<string>(count).fill(kinds[i]));
  for (let i = cats.length - 1; i > 0; i--) {
    const j = int(i + 1);
    [cats[i], cats[j]] = [cats[j], cats[i]];
  }
  const pair = cats.splice(0, 2).join("");
  const cols = Array<string>(COLS).fill("");
  for (const kind of cats) {
    // となり合う列に寄せて、連鎖が起きやすくする
    const col = random() < 0.8 ? 1 + int(4) : int(COLS);
    if (cols[col].length >= HEIGHT + 1) return null;
    cols[col] += kind;
  }
  if (joined(cols).length > 0) return null;
  const puzzle = { goal, cols, pairs: [pair] };
  const done = choices(puzzle, newState(puzzle)).some(
    (choice) => choice.next.solved && choice.chain >= chain,
  );
  return done ? puzzle : null;
}

/** 列の上にある2匹を1組にして、1手前に戻す */
function rewind({ goal, cols, pairs }: Puzzle): Puzzle | null {
  const first = int(COLS);
  const second = random() < 0.4 ? first : first + 1;
  if (second >= COLS) return null;
  const next = [...cols];
  let pair = "";
  for (const col of [first, second]) {
    if (next[col] === "") return null;
    pair = next[col].at(-1) + pair;
    next[col] = next[col].slice(0, -1);
  }
  return joined(next).length > 0 ? null : { goal, cols: next, pairs: [pair, ...pairs] };
}

/** 左右の向き、猫の種類、組の中の並びを区別しない名前 */
function shapeOf({ goal, cols, pairs }: Puzzle): string {
  const names = [cols, cols.toReversed()].map((box) => {
    const seen: string[] = [];
    const rename = (text: string) =>
      [...text]
        .map((kind) => {
          if (!seen.includes(kind)) seen.push(kind);
          return seen.indexOf(kind);
        })
        .join("");
    const boxName = box.map(rename).join(".");
    return `${goal}_${boxName}_${pairs.map((pair) => [...rename(pair)].sort().join("")).join(".")}`;
  });
  return names.sort()[0];
}

/** 解き終えたあとに残る猫の数。解くのに関係のない猫が多すぎないかを見る */
const leftover = (puzzle: Puzzle, answer: string) => replay(puzzle, answer)!.cols.join("").length;
/** 動かさずに「落とす」を押すだけで解けるか */
const isTooEasy = (puzzle: Puzzle) =>
  replay(puzzle, moveToText({ col: START_COL, turn: 0 }).repeat(puzzle.pairs.length))?.solved;

type Chain = { board: string; chance: number };
const file = new URL("../src/data/chains.json", import.meta.url);
const chains: Chain[] = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : [];
const shapes = new Set(chains.map(({ board }) => shapeOf(parsePuzzle(board))));

for (const plan of PLAN) {
  const same = ({ board, chance }: Chain) => {
    const { goal, pairs } = parsePuzzle(board);
    return goal === plan.goal && pairs.length === plan.pairs && chainStars(chance) === plan.stars;
  };
  // 1問目だけは1連鎖で解けるので、同じ形の2連鎖の問題と分けて数える
  const count = PLAN.filter(
    ({ stars, goal, pairs }) => stars === plan.stars && goal === plan.goal && pairs === plan.pairs,
  ).reduce((sum, other) => sum + (PLAN.indexOf(other) <= PLAN.indexOf(plan) ? other.count : 0), 0);
  while (chains.filter(same).length < count) {
    seed = SEED + chains.length * 1009;
    for (let tried = 1; ; tried++) {
      let puzzle = lastStep(plan);
      for (let i = 1; puzzle && i < plan.pairs; i++) puzzle = rewind(puzzle);
      if (!puzzle) continue;
      const cats = puzzle.cols.join("").length;
      if (cats < plan.cats[0] || cats > plan.cats[1]) continue;
      if (puzzle.cols.some((column) => column.length > HEIGHT) || shapes.has(shapeOf(puzzle))) continue;
      // 入門は、いちばん簡単な1連鎖の問題が1問目に来るよう、解き方の多い問題を避ける
      const found = solve(puzzle, plan.stars === 0 ? 3 : 40);
      if (!found || found.fewest !== plan.pairs || chainStars(found.chance) !== plan.stars) continue;
      if (plan.chain === 1 ? found.chain !== 1 : found.chain < plan.chain) continue;
      if (leftover(puzzle, found.answer) > 4 || isTooEasy(puzzle)) continue;
      const board = puzzleToText(puzzle);
      shapes.add(shapeOf(puzzle));
      chains.push({ board, chance: found.chance });
      console.log(`追加 星${plan.stars} ${board} 解き方${found.ways} ${found.chain}連鎖 答え${found.answer}（${tried}回目）`);
      break;
    }
  }
}

// 順番に解いたとき、組の数が行ったり来たりしないよう、解ける割合は最後に比べる
const pairsOf = ({ board }: Chain) => parsePuzzle(board).pairs.length;
const sorted = chains.toSorted(
  (a, b) =>
    chainStars(a.chance) - chainStars(b.chance) || pairsOf(a) - pairsOf(b) || b.chance - a.chance,
);
writeFileSync(file, JSON.stringify(sorted, null, 2) + "\n");
console.log(`${sorted.length}問`);
