// PLAN のうち、まだない問題を作り、src/data/puzzles.json の後ろに足す。
// 公開した問題は、遊んだ人の記録が使えなくなるので、作り直さない。
import { readFileSync, writeFileSync } from "node:fs";
import {
  MAX_STARS,
  colOf,
  countStars,
  findSolutions,
  measureEffort,
  rowOf,
  solveByLogic,
} from "../src/lib/puzzle.ts";

const SEED = 20261227;
/** PLAN より前からある問題の数。前の版のこのファイルで作った */
const EARLIER_COUNT = 40;
// 41問目からの、大きさと星。増やすときは後ろに書き足す
const PLAN: { size: number; stars: number[] }[] = [
  { size: 6, stars: [1, 1, 2] },
  { size: 7, stars: [2, 3, 4] },
  { size: 8, stars: [5, 5, 5, 6, 6] },
  { size: 9, stars: [5, 5, 6, 6, 6] },
  { size: 10, stars: [5, 5, 6, 6] },
  // 大きくてもやさしい問題
  { size: 9, stars: [1, 1, 2, 2, 3] },
  { size: 10, stars: [1, 1, 2, 2, 3] },
];

let size = 0;
let state = 0;
/** 0以上1未満の乱数（mulberry32） */
function random(): number {
  state = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const pick = <T>(items: T[]): T => items[Math.floor(random() * items.length)];

function neighbors(cell: number): number[] {
  const result: number[] = [];
  if (rowOf(cell, size) > 0) result.push(cell - size);
  if (rowOf(cell, size) < size - 1) result.push(cell + size);
  if (colOf(cell, size) > 0) result.push(cell - 1);
  if (colOf(cell, size) < size - 1) result.push(cell + 1);
  return result;
}

/** 行・列・隣接のルールだけを満たす猫の配置 */
function randomCats(): number[] {
  for (;;) {
    const cols: number[] = [];
    while (cols.length < size) {
      const options = Array.from({ length: size }, (_, col) => col).filter(
        (col) =>
          !cols.includes(col) &&
          (cols.length === 0 || Math.abs(cols[cols.length - 1] - col) > 1),
      );
      if (options.length === 0) break;
      cols.push(pick(options));
    }
    if (cols.length === size) return cols.map((col, row) => row * size + col);
  }
}

/** 猫のいるマスから部屋を広げ、盤面を埋める */
function growRooms(cats: number[]): number[] {
  const rooms: number[] = Array(size * size).fill(-1);
  cats.forEach((cell, room) => (rooms[cell] = room));
  // 部屋の大きさに差が出るよう、広がりやすさを変える
  const weights = cats.map(() => 0.1 + random());
  while (rooms.includes(-1)) {
    const cell = pick(rooms.flatMap((room, i) => (room === -1 ? [i] : [])));
    const near = neighbors(cell).filter((next) => rooms[next] !== -1);
    if (near.length === 0) continue;
    const room = rooms[pick(near)];
    if (random() < weights[room]) rooms[cell] = room;
  }
  return rooms;
}

function isConnected(rooms: number[], room: number): boolean {
  const cells = rooms.flatMap((value, i) => (value === room ? [i] : []));
  const seen = new Set(cells.slice(0, 1));
  for (const cell of seen) {
    for (const next of neighbors(cell)) {
      if (rooms[next] === room) seen.add(next);
    }
  }
  return cells.length > 0 && seen.size === cells.length;
}

/** 別の答えが消えるように部屋の境目を動かし、答えを1つにする */
function makeUnique(cats: number[], rooms: number[]): string | null {
  for (let i = 0; i < 100; i++) {
    const other = findSolutions(rooms.join(""), 2).find((solution) =>
      solution.some((cell) => !cats.includes(cell)),
    );
    if (!other) return rooms.join("");

    const moves = other
      .filter((cell) => !cats.includes(cell))
      .flatMap((cell) =>
        neighbors(cell)
          .filter((next) => rooms[next] !== rooms[cell])
          .map((next) => ({ cell, from: rooms[cell], to: rooms[next] })),
      )
      .filter(({ cell, from, to }) => {
        rooms[cell] = to;
        const connected = isConnected(rooms, from);
        rooms[cell] = from;
        return connected;
      });
    if (moves.length === 0) return null;
    const move = pick(moves);
    rooms[move.cell] = move.to;
  }
  return null;
}

/** 部屋の境目を少しずつ動かし、手間がかかる方へ育てる。星が goal を超える変え方はしない */
function harden(start: string, goal: number): string {
  let best = start;
  let bestEffort = measureEffort(start);
  for (let i = 0; i < 800 && countStars(bestEffort) < MAX_STARS; i++) {
    const rooms = [...best].map(Number);
    // 1マスだけでは答えが1つのまま動かせないことがあるので、2マスまで同時に動かす
    for (let count = random() < 0.5 ? 1 : 2; count > 0; count--) {
      const cell = Math.floor(random() * rooms.length);
      const from = rooms[cell];
      rooms[cell] = rooms[pick(neighbors(cell))];
      if (!isConnected(rooms, from)) rooms[cell] = from;
    }
    const next = rooms.join("");
    if (next === best || !isFair(next)) continue;
    const effort = measureEffort(next);
    if (effort < bestEffort || countStars(effort) > goal) continue;
    best = next;
    bestEffort = effort;
  }
  return best;
}

/** 答えが1つだけで、論理だけで解ける */
const isFair = (rooms: string) =>
  findSolutions(rooms, 2).length === 1 && solveByLogic(rooms).solved;

function makePuzzle(goal: number): string {
  for (;;) {
    const cats = randomCats();
    const start = makeUnique(cats, growRooms(cats));
    if (!start || !isFair(start) || countStars(measureEffort(start)) > goal) continue;
    // 星3までは、そのまま作っても十分に出る
    const rooms = goal <= 3 ? start : harden(start, goal);
    if (countStars(measureEffort(rooms)) === goal) return rooms;
  }
}

const file = new URL("../src/data/puzzles.json", import.meta.url);
const puzzles: string[] = JSON.parse(readFileSync(file, "utf8"));
const goals = PLAN.flatMap(({ size, stars }) => stars.map((goal) => ({ size, goal })));

for (const { size: side, goal } of goals.slice(puzzles.length - EARLIER_COUNT)) {
  size = side;
  // 問題ごとに乱数を始め直し、あとから足しても同じ問題ができるようにする
  state = SEED + puzzles.length;
  let rooms = makePuzzle(goal);
  while (puzzles.includes(rooms)) rooms = makePuzzle(goal);
  puzzles.push(rooms);
  console.log(`${puzzles.length}問目 ${side}×${side} 星${goal} 手間${measureEffort(rooms)}`);
}

writeFileSync(file, JSON.stringify(puzzles, null, 2) + "\n");
