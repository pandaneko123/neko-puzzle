// 問題を作り、src/data/puzzles.json に書き出す。
// 同じ SEED なら毎回同じ問題ができる。書き直すと、遊んだ人の記録は元の問題と一緒に使われなくなる。
import { writeFileSync } from "node:fs";
import {
  CELL_COUNT,
  SIZE,
  MAX_STARS,
  colOf,
  countStars,
  findSolutions,
  rowOf,
  solveByLogic,
} from "../src/lib/puzzle.ts";

const SEED = 20261227;
// 考え方の難しさ（level）ごとの問題数。やさしい順に並べる
const COUNTS: Record<number, number> = { 1: 14, 2: 10, 3: 6 };
// そのあとに足す、星がいちばん多い問題の数
const EXTRA_COUNT = 5;

let state = SEED;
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
  if (rowOf(cell) > 0) result.push(cell - SIZE);
  if (rowOf(cell) < SIZE - 1) result.push(cell + SIZE);
  if (colOf(cell) > 0) result.push(cell - 1);
  if (colOf(cell) < SIZE - 1) result.push(cell + 1);
  return result;
}

/** 行・列・隣接のルールだけを満たす猫の配置 */
function randomCats(): number[] {
  for (;;) {
    const cols: number[] = [];
    while (cols.length < SIZE) {
      const options = Array.from({ length: SIZE }, (_, col) => col).filter(
        (col) =>
          !cols.includes(col) &&
          (cols.length === 0 || Math.abs(cols[cols.length - 1] - col) > 1),
      );
      if (options.length === 0) break;
      cols.push(pick(options));
    }
    if (cols.length === SIZE) return cols.map((col, row) => row * SIZE + col);
  }
}

/** 猫のいるマスから部屋を広げ、盤面を埋める */
function growRooms(cats: number[]): number[] {
  const rooms: number[] = Array(CELL_COUNT).fill(-1);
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

/** 部屋の境目を少しずつ動かし、難しい方へ育てる。難しくなりきらなければ null */
function harden(start: string): string | null {
  // 考え方の難しさを優先し、同じなら1匹目が決まりにくい方を選ぶ
  const scoreOf = (rooms: string) => {
    const { solved, level, opening } = solveByLogic(rooms);
    return solved ? level * 4 + opening : -1;
  };
  let best = start;
  let bestScore = scoreOf(start);
  if (bestScore < 0) return null;

  for (let i = 0; i < 1500; i++) {
    const rooms = [...best].map(Number);
    // 1マスだけでは答えが1つのまま動かせないことがあるので、2マスまで同時に動かす
    for (let count = random() < 0.5 ? 1 : 2; count > 0; count--) {
      const cell = Math.floor(random() * CELL_COUNT);
      const from = rooms[cell];
      rooms[cell] = rooms[pick(neighbors(cell))];
      if (!isConnected(rooms, from)) rooms[cell] = from;
    }
    const next = rooms.join("");
    if (next === best || findSolutions(next, 2).length !== 1) continue;
    const score = scoreOf(next);
    if (score < bestScore) continue;
    best = next;
    bestScore = score;
  }
  return countStars(solveByLogic(best)) === MAX_STARS ? best : null;
}

const found = new Map<string, { level: number; steps: number }>();
const remaining = { ...COUNTS };

while (Object.values(remaining).some((count) => count > 0)) {
  const cats = randomCats();
  const rooms = makeUnique(cats, growRooms(cats));
  if (!rooms || found.has(rooms)) continue;
  const { solved, level, steps } = solveByLogic(rooms);
  if (!solved || !remaining[level]) continue;
  remaining[level]--;
  found.set(rooms, { level, steps });
}

const puzzles = [...found]
  .sort(([, a], [, b]) => a.level - b.level || a.steps - b.steps)
  .map(([rooms]) => rooms);

const extras: string[] = [];
while (extras.length < EXTRA_COUNT) {
  const cats = randomCats();
  const rooms = makeUnique(cats, growRooms(cats));
  const hard = rooms && harden(rooms);
  if (hard && !extras.includes(hard)) extras.push(hard);
}
extras.sort((a, b) => solveByLogic(a).opening - solveByLogic(b).opening);
puzzles.push(...extras);

const output = new URL("../src/data/puzzles.json", import.meta.url);
writeFileSync(output, JSON.stringify(puzzles, null, 2) + "\n");
console.log(`${puzzles.length}問を書き出しました`);
