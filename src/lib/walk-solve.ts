// 「おさんぽ猫」の置き方を全部試す処理と、難しさの決まり。問題作りとテストで使う。
import { sizeOf } from "./puzzle.ts";
import {
  advance,
  firstScene,
  isClear,
  isFlipping,
  parsePuzzle,
  sceneName,
  tread,
  walk,
  type Puzzle,
  type Scene,
} from "./walk.ts";

/**
 * 正解になる置き方を limit 個まで探す。猫が初めて通る道ごとに、どの座布団を置くか、置かないかを試す。
 * 猫がふまない座布団は答えに入れないので、座布団が余る解き方も見つかる
 */
export function findAnswers(puzzle: Puzzle, limit = 2): string[] {
  const answers: string[] = [];
  /** そのマスに置く座布団。「.」は、置かないと決めた所 */
  const placed: (string | undefined)[] = [];

  /** i 匹目から順に座布団をふみ、全員がふんだら次の1歩へ進む */
  const treadFrom = (i: number, scene: Scene, left: string, seen: Set<string>) => {
    if (answers.length >= limit) return;
    if (i === scene.cats.length) {
      if (isClear(scene)) {
        answers.push(Array.from(puzzle.board, (_, cell) => placed[cell] ?? ".").join(""));
        return;
      }
      const name = sceneName(scene);
      if (!seen.has(name)) go(scene, left, seen.add(name));
      return;
    }
    const { cell, isHome } = scene.cats[i];
    const kind = placed[cell];
    if (isHome || puzzle.board[cell] !== "." || kind === ".") {
      treadFrom(i + 1, scene, left, seen);
    } else if (kind) {
      treadFrom(i + 1, tread(scene, i, kind), left, seen);
    } else {
      // 置き方が変わると、前と同じ場面には戻らないので、seen は新しくする
      for (const choice of new Set(left)) {
        placed[cell] = choice;
        treadFrom(i + 1, tread(scene, i, choice), left.replace(choice, ""), new Set());
      }
      placed[cell] = ".";
      treadFrom(i + 1, scene, left, new Set());
      placed[cell] = undefined;
    }
  };
  const go = (scene: Scene, left: string, seen: Set<string>) => {
    const next = advance(puzzle, scene);
    if (typeof next !== "string") treadFrom(0, next, left, seen);
  };

  go(firstScene(puzzle), puzzle.stock, new Set());
  return answers;
}

/** 座布団を全部置く置き方が、何通りあるか */
export function countLayouts({ board, stock }: Puzzle): number {
  let roads = [...board].filter((mark) => mark === ".").length;
  let count = 1;
  const placed: Record<string, number> = {};
  for (const kind of stock) {
    placed[kind] = (placed[kind] ?? 0) + 1;
    // 同じ種類の座布団は入れかえても同じなので、その分を割る
    count = (count * roads--) / placed[kind];
  }
  return Math.round(count);
}

/** 座布団ごとの、ふんだ回数と、ふんだ猫の数 */
export function countTreads(puzzle: Puzzle, layout: string) {
  const treads = new Map<number, { kind: string; times: number; cats: Set<number> }>();
  for (const { cats } of walk(puzzle, layout).scenes.slice(1)) {
    cats.forEach(({ cell, isHome }, i) => {
      if (isHome || layout[cell] === ".") return;
      const tread = treads.get(cell) ?? { kind: layout[cell], times: 0, cats: new Set() };
      tread.times++;
      tread.cats.add(i);
      treads.set(cell, tread);
    });
  }
  return [...treads.values()];
}

/** 星ごとの決まり。docs/requirements.md の表と同じ。0は入門 */
const LEVELS = [
  { sizes: [5], cats: 1, cushions: [1, 2], again: false, flips: false },
  { sizes: [5], cats: 1, cushions: [2, 3], again: false, flips: false },
  { sizes: [5], cats: 1, cushions: [3, 4], again: false, flips: false },
  { sizes: [5], cats: 1, cushions: [4, 4], again: true, flips: false },
  { sizes: [6], cats: 1, cushions: [5, 6], again: true, flips: false },
  { sizes: [5, 6], cats: 1, cushions: [4, 5], again: true, flips: true },
  { sizes: [6], cats: 2, cushions: [3, 4], again: true, flips: false },
  { sizes: [6], cats: 2, cushions: [3, 5], again: true, flips: true },
];

/** その置き方で解いたとき、星の決まりのとおりの仕掛けを使うか */
export function fitsLevel(text: string, layout: string, stars: number): boolean {
  const puzzle = parsePuzzle(text);
  const { sizes, cats, cushions, again, flips } = LEVELS[stars];
  const treads = countTreads(puzzle, layout);
  const flipping = treads.filter(({ kind }) => isFlipping(kind));
  return (
    sizes.includes(sizeOf(puzzle.board)) &&
    puzzle.cats.length === cats &&
    puzzle.stock.length >= cushions[0] &&
    puzzle.stock.length <= cushions[1] &&
    treads.length === puzzle.stock.length &&
    treads.some(({ times }) => times > 1) === again &&
    flipping.length > 0 === flips &&
    flipping.every(({ times }) => times > 1) &&
    (cats === 1 || treads.some((tread) => tread.cats.size === 2))
  );
}
