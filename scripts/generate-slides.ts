// 「すべる猫」の問題を、PLAN に足りない分だけ作り、src/data/slides.json に加えて、やさしい順に並べ直す。
// 公開した問題は、遊んだ人の記録が使えなくなるので、作り直さない。
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { sizeOf } from "../src/lib/puzzle.ts";
import { countMoves, findStops, slideStars } from "../src/lib/slide.ts";

const SEED = 20261229;
/** 作り比べる数。この中から、行き先の多い（迷いやすい）ものを選ぶ */
const TRIES = 300;
// その大きさと星の問題を、全部で count 問にする
const PLAN = [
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

/** 家具と猫をでたらめに置き、星が合うマスに魚を置く */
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

const file = new URL("../src/data/slides.json", import.meta.url);
const boards: string[] = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : [];
const describe = (board: string) => {
  const moves = countMoves(board);
  return { board, size: sizeOf(board), moves, stars: slideStars(moves), stops: findStops(board).size };
};

for (const { size, stars, count } of PLAN) {
  const isSame = (board: string) => sizeOf(board) === size && describe(board).stars === stars;
  while (boards.filter(isSame).length < count) {
    state = SEED + boards.length;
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
