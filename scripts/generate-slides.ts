// 「すべる猫」の問題を、PLAN に足りない分だけ作り、src/data/slides.json に加えて、やさしい順に並べ直す。
// 公開した問題は、遊んだ人の記録が使えなくなるので、作り直さない。
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { sizeOf } from "../src/lib/puzzle.ts";
import { DIRECTIONS, countMoves, findStops, goalOf, slide, slideStars, startOf } from "../src/lib/slide.ts";

const SEED = 20261229;
/** 作り比べる数。この中から、行き先の多い（迷いやすい）ものを選ぶ */
const TRIES = 300;
/** moves のある問題で、作り比べる数。この中から、迷い込みやすいものを選ぶ */
const LONG_TRIES = 60;
// その大きさと星（moves があれば、最短がその手数）の問題を、全部で count 問にする
const PLAN: { size: number; stars: number; count: number; moves?: number }[] = [
  { size: 6, stars: 0, count: 3 },
  { size: 7, stars: 0, count: 2 },
  { size: 7, stars: 1, count: 3 },
  { size: 8, stars: 1, count: 2 },
  { size: 8, stars: 2, count: 3 },
  { size: 9, stars: 2, count: 2 },
  { size: 8, stars: 3, count: 2 },
  { size: 9, stars: 3, count: 3 },
  { size: 9, stars: 4, count: 2 },
  { size: 10, stars: 4, count: 3 },
  { size: 10, stars: 5, count: 5 },
  { size: 10, stars: 6, moves: 14, count: 2 },
  { size: 10, stars: 6, moves: 15, count: 2 },
  { size: 10, stars: 6, moves: 16, count: 2 },
  { size: 10, stars: 6, moves: 17, count: 2 },
  { size: 10, stars: 6, moves: 18, count: 2 },
  { size: 10, stars: 7, moves: 20, count: 2 },
  { size: 10, stars: 7, moves: 22, count: 2 },
  { size: 10, stars: 7, moves: 24, count: 2 },
  { size: 10, stars: 7, moves: 27, count: 2 },
  { size: 10, stars: 7, moves: 30, count: 2 },
];

let state = 0;
/** 0以上1未満の乱数（mulberry32） */
function random(): number {
  state = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const pick = <T>(items: T[]): T => items[Math.floor(random() * items.length)];

/** 障害物と猫をでたらめに置き、星が合うマスに魚を置く */
function makeBoard(size: number, stars: number): string {
  for (;;) {
    const density = 0.08 + random() * 0.12;
    const cells: string[] = Array.from({ length: size * size }, () => (random() < density ? "x" : "."));
    const start = Math.floor(random() * cells.length);
    cells[start] = "c";
    const goals = [...findStops(cells.join(""))].filter(
      ([, moves]) => moves >= 3 && slideStars(moves) === stars,
    );
    if (goals.length === 0) continue;
    cells[pick(goals)[0]] = "f";
    return cells.join("");
  }
}

/** 障害物を1つずつ動かして最短の手数を伸ばし、ちょうど moves 手の所に魚を置く */
function makeLongBoard(size: number, moves: number): string {
  for (;;) {
    const density = 0.1 + random() * 0.12;
    let cells: string[] = Array.from({ length: size * size }, () => (random() < density ? "x" : "."));
    cells[Math.floor(random() * cells.length)] = "c";
    let longest = 0;
    for (let stale = 0; stale < 600; stale++) {
      const next = [...cells];
      const [a, b] = [Math.floor(random() * next.length), Math.floor(random() * next.length)];
      if (random() < 0.5) [next[a], next[b]] = [next[b], next[a]];
      else if (next[a] !== "c") next[a] = next[a] === "x" ? "." : "x";
      const stops = [...findStops(next.join(""))];
      const reach = stops.at(-1)![1];
      if (reach < longest) continue;
      if (reach > longest) stale = 0;
      [cells, longest] = [next, reach];
      if (reach < moves) continue;
      cells[pick(stops.filter(([, count]) => count === moves))[0]] = "f";
      return cells.join("");
    }
  }
}

/**
 * 迷いやすさ。まだ止まっていない所をでたらめに選び、行き止まりなら1手戻す人が、
 * 魚に着くまでに動かす回数の平均
 */
function wander(board: string): number {
  const stops = [...findStops(board).keys()];
  const exits = new Map(
    stops.map((cell) => [
      cell,
      DIRECTIONS.flatMap((direction) => slide(board, cell, direction).at(-1) ?? []),
    ]),
  );
  const runs = 200;
  let total = 0;
  for (let run = 0; run < runs; run++) {
    const path = [startOf(board)];
    const seen = new Set(path);
    while (path.at(-1) !== goalOf(board)) {
      const fresh = exits.get(path.at(-1)!)!.filter((cell) => !seen.has(cell));
      if (fresh.length === 0) path.pop();
      else {
        path.push(pick(fresh));
        seen.add(path.at(-1)!);
      }
      total++;
    }
  }
  return total / runs;
}

const file = new URL("../src/data/slides.json", import.meta.url);
const boards: string[] = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : [];
const describe = (board: string) => {
  const moves = countMoves(board);
  return { board, size: sizeOf(board), moves, stars: slideStars(moves), stops: findStops(board).size };
};

for (const { size, stars, count, moves } of PLAN) {
  const isSame = (board: string) =>
    sizeOf(board) === size &&
    describe(board).stars === stars &&
    (moves === undefined || countMoves(board) === moves);
  while (boards.filter(isSame).length < count) {
    state = SEED + boards.length;
    if (moves !== undefined) {
      const made = Array.from({ length: LONG_TRIES }, () => makeLongBoard(size, moves))
        .map((board) => ({ board, lost: wander(board) }))
        .sort((a, b) => b.lost - a.lost);
      boards.push(made[0].board);
      console.log(`追加 ${size}×${size} 星${stars} 最短${moves}手 迷う手数${Math.round(made[0].lost)}`);
      continue;
    }
    const made = Array.from({ length: TRIES }, () => makeBoard(size, stars))
      .filter((board) => !boards.includes(board))
      .map(describe)
      .sort((a, b) => b.stops - a.stops);
    boards.push(made[0].board);
    console.log(`追加 ${size}×${size} 星${stars} 最短${made[0].moves}手 止まれるマス${made[0].stops}`);
  }
}

const sorted = boards
  .map(describe)
  .sort((a, b) => a.stars - b.stars || a.size - b.size || a.moves - b.moves)
  .map(({ board }) => board);
writeFileSync(file, JSON.stringify(sorted, null, 2) + "\n");
console.log(`${sorted.length}問`);
