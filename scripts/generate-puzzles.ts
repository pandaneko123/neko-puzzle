// PLAN に足りない問題を作り、src/data/puzzles.json に加えて、やさしい順に並べ直す。
// PLAN にない大きさと星の問題は、一覧から外して src/data/retired-puzzles.json へ移す。
// 公開した問題は、遊んだ人の記録が使えなくなるので、作り直さない。
import { execFile } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { rate } from "../src/lib/effort.ts";
import { colOf, findSolutions, rowOf, sizeOf, solveByLogic } from "../src/lib/puzzle.ts";

const SEED = 20261227;
// その大きさと星の問題を、全部で count 問にする。tries は、作り比べていちばん難しいものを選ぶ回数
const PLAN: { size: number; stars: number; count: number; tries?: number }[] = [
  { size: 4, stars: 0, count: 2 },
  { size: 5, stars: 0, count: 3 },
  { size: 6, stars: 1, count: 5 },
  { size: 7, stars: 2, count: 5 },
  { size: 8, stars: 3, count: 5 },
  { size: 8, stars: 4, count: 5 },
  { size: 9, stars: 5, count: 5 },
  { size: 10, stars: 6, count: 5, tries: 10 },
  { size: 10, stars: 7, count: 5 },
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

/**
 * 部屋の境目を少しずつ動かし、手間がかかる方へ育てる。星が goal を超える変え方はしない。
 * patience 回続けて難しくならなければ、あきらめる
 */
function harden(start: string, goal: number, patience: number): string {
  let best = { rooms: start, ...rate(start) };
  let hardest = best;
  const isHarder = (a: typeof best, b: typeof best) =>
    a.stars > b.stars || (a.stars === b.stars && a.effort > b.effort);
  for (let i = 0; i < patience && !(goal >= 6 && best.stars === goal); i++) {
    const rooms = [...best.rooms].map(Number);
    // 1マスだけでは答えが1つのまま動かせないことがあるので、3マスまで同時に動かす
    for (let count = 1 + Math.floor(random() * 3); count > 0; count--) {
      const cell = Math.floor(random() * rooms.length);
      const from = rooms[cell];
      rooms[cell] = rooms[pick(neighbors(cell))];
      if (!isConnected(rooms, from)) rooms[cell] = from;
    }
    const text = rooms.join("");
    if (text === best.rooms || !hasOneSolution(text)) continue;
    const next = { rooms: text, ...rate(text) };
    if (next.stars > goal) continue;
    if (isHarder(best, next)) {
      // たまに少しだけやさしい方へも動き、行き止まりから抜ける
      const isClose = next.stars === best.stars && next.effort >= best.effort * 0.93;
      if (!isClose || random() >= 0.02) continue;
    }
    if (!solveByLogic(text).solved) continue;
    best = next;
    if (isHarder(best, hardest)) {
      hardest = best;
      i = 0;
    }
  }
  return hardest.rooms;
}

const hasOneSolution = (rooms: string) => findSolutions(rooms, 2).length === 1;

function makePuzzle(goal: number): string {
  for (;;) {
    const cats = randomCats();
    const start = makeUnique(cats, growRooms(cats));
    if (!start || !solveByLogic(start).solved || rate(start).stars > goal) continue;
    // 星3までは、そのまま作っても十分に出る。星7はなかなか出ないので、長くねばる
    const rooms = goal <= 3 ? start : harden(start, goal, goal === 7 ? 6000 : 800);
    if (rate(rooms).stars === goal) return rooms;
  }
}

// 星7は1問に何分もかかるので、自分自身を同時に動かして作る。引数は、大きさ・星・乱数の種
if (process.argv.length > 2) {
  const [side, stars, seed] = process.argv.slice(2).map(Number);
  size = side;
  state = seed;
  process.stdout.write(makePuzzle(stars));
  process.exit();
}
const makeInParallel = async (side: number, stars: number, seed: number) => {
  const args = [fileURLToPath(import.meta.url), side, stars, seed].map(String);
  const { stdout } = await promisify(execFile)(process.execPath, args);
  console.log(`追加 ${side}×${side} 星${stars} 手間${rate(stdout).effort}`);
  return stdout;
};

const file = new URL("../src/data/puzzles.json", import.meta.url);
const retiredFile = new URL("../src/data/retired-puzzles.json", import.meta.url);
const listed: string[] = JSON.parse(readFileSync(file, "utf8"));
const retired: string[] = JSON.parse(readFileSync(retiredFile, "utf8"));
const isPlanned = (rooms: string) =>
  PLAN.some(({ size: side, stars }) => sizeOf(rooms) === side && rate(rooms).stars === stars);
const puzzles = listed.filter(isPlanned);
retired.push(...listed.filter((rooms) => !isPlanned(rooms)));
const hardest: Promise<string>[] = [];

for (const { size: side, stars, count, tries = 1 } of PLAN) {
  const isSame = (rooms: string) => sizeOf(rooms) === side && rate(rooms).stars === stars;
  if (stars === 7) {
    for (let i = puzzles.filter(isSame).length; i < count; i++) {
      hardest.push(makeInParallel(side, stars, SEED + side * 100 + i));
    }
    continue;
  }
  while (puzzles.filter(isSame).length < count) {
    size = side;
    state = SEED + retired.length + puzzles.length;
    const made: string[] = [];
    while (made.length < tries) {
      const rooms = makePuzzle(stars);
      if (![...puzzles, ...retired, ...made].includes(rooms)) made.push(rooms);
    }
    made.sort((a, b) => rate(b).effort - rate(a).effort);
    puzzles.push(made[0]);
    console.log(`追加 ${side}×${side} 星${stars} 手間${rate(made[0]).effort}`);
  }
}

puzzles.push(...(await Promise.all(hardest)));

const sorted = puzzles
  .map((rooms) => ({ rooms, size: sizeOf(rooms), ...rate(rooms) }))
  .sort((a, b) => a.stars - b.stars || a.size - b.size || a.effort - b.effort)
  .map(({ rooms }) => rooms);
writeFileSync(file, JSON.stringify(sorted, null, 2) + "\n");
writeFileSync(retiredFile, JSON.stringify(retired, null, 2) + "\n");
console.log(`${sorted.length}問（外した問題 ${retired.length}問）`);
