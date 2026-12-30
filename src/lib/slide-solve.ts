// 「すべる猫」を解く処理。最短の手数、もう解けない形、難しさを調べる。
// 問題作りで何万回も呼ぶので、場面（猫のマスと、割れた氷の組み合わせ）を1つの数で表す。
import { sizeOf } from "./puzzle.ts";
import { follow, goalOf, type Direction, type Place } from "./slide.ts";

/** ひびの入った氷の数の上限 */
export const CRACKS_MAX = 10;
const HOLE_SETS = 1 << CRACKS_MAX;

const cracksOf = (board: string) => [...board].flatMap((mark, cell) => (mark === "t" ? [cell] : []));

const sceneOf = (board: string, { cell, holes }: Place) =>
  cracksOf(board).reduce((sum, crack, i) => sum + (holes.includes(crack) ? 1 << i : 0), cell * HOLE_SETS);

export type Exit = { direction: Direction; scene: number };
export type Solution = {
  /** 最短の手数 */
  moves: number;
  /** 最短の解き方の1つ */
  path: string;
  start: number;
  /** 行ける場面ごとの、落ちない手。落ちる手の数は falls */
  exits: Map<number, Exit[]>;
  falls: Map<number, number>;
  /** まだ解ける場面と、そこからの最短の手数 */
  rest: Map<number, number>;
};

/** 行ける場面を全部調べる。解けないか、場面が limit より多ければ null */
export function solve(board: string, limit = Infinity): Solution | null {
  const size = sizeOf(board);
  const goal = goalOf(board);
  const bits = Array<number>(board.length).fill(0);
  cracksOf(board).forEach((cell, i) => (bits[cell] = 1 << i));
  const start = board.indexOf("c") * HOLE_SETS;

  const exits = new Map<number, Exit[]>([[start, []]]);
  const falls = new Map<number, number>();
  const before = new Map<number, number[]>();
  const goals: number[] = [];
  // 回しているあいだに足した場面も、足した順に回る
  for (const [scene, out] of exits) {
    const from = Math.floor(scene / HOLE_SETS);
    const holes = scene % HOLE_SETS;
    if (from === goal) {
      goals.push(scene);
      continue;
    }
    if (exits.size > limit) return null;
    for (const [direction, stride, room] of [
      ["u", -size, Math.floor(from / size)],
      ["d", size, size - 1 - Math.floor(from / size)],
      ["l", -1, from % size],
      ["r", 1, size - 1 - (from % size)],
    ] as const) {
      let cell = from;
      let broken = holes;
      let fell = false;
      for (let left = room; left > 0 && board[cell + stride] !== "x"; left--) {
        broken |= bits[cell];
        cell += stride;
        if (holes & bits[cell]) {
          fell = true;
          break;
        }
      }
      if (fell) falls.set(scene, (falls.get(scene) ?? 0) + 1);
      if (fell || cell === from) continue;
      const next = cell * HOLE_SETS + broken;
      out.push({ direction, scene: next });
      if (!exits.has(next)) exits.set(next, []);
      const list = before.get(next);
      if (list) list.push(scene);
      else before.set(next, [scene]);
    }
  }

  const rest = new Map(goals.map((scene) => [scene, 0]));
  for (const [scene, count] of rest) {
    for (const previous of before.get(scene) ?? []) {
      if (!rest.has(previous)) rest.set(previous, count + 1);
    }
  }
  const moves = rest.get(start);
  if (moves === undefined) return null;

  let path = "";
  for (let scene = start; path.length < moves; ) {
    const exit = exits.get(scene)!.find((next) => rest.get(next.scene) === moves - path.length - 1)!;
    path += exit.direction;
    scene = exit.scene;
  }
  return { moves, path, start, exits, falls, rest };
}

/** 難しさのもと。落ちる手だけを避けてでたらめに動かす人が、やり直さずに解ける割合 */
export function chanceOf({ start, exits, rest }: Solution): number {
  const chances = new Map([...rest].map(([scene, count]) => [scene, count === 0 ? 1 : 0]));
  for (let change = 1; change > 1e-9; ) {
    change = 0;
    // 魚に近い場面から順に、行き先の平均に直していく
    for (const [scene, count] of rest) {
      if (count === 0) continue;
      const out = exits.get(scene)!;
      const chance = out.reduce((sum, next) => sum + (chances.get(next.scene) ?? 0), 0) / out.length;
      change = Math.max(change, chance - chances.get(scene)!);
      chances.set(scene, chance);
    }
  }
  return Math.round(chances.get(start)! * 1e5) / 1e5;
}

/** もう解けない形になってから、何手動かしたか。まだ解けるなら0 */
export function movesSinceStuck(board: string, path: string, { rest }: Solution): number {
  for (let count = 0; count <= path.length; count++) {
    const place = follow(board, path.slice(0, count));
    if (place && !rest.has(sceneOf(board, place))) return path.length - count + 1;
  }
  return 0;
}
