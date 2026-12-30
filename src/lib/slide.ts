// 「すべる猫」のルール・解く処理。画面には依存しない。
// 盤面（board）は、左上から右へマスを並べた文字列。. は氷、x は障害物、c は猫の始まり、f は魚。
import { colOf, rowOf, sizeOf } from "./puzzle.ts";

export type Direction = "u" | "d" | "l" | "r";
export const DIRECTIONS: readonly Direction[] = ["u", "d", "l", "r"];

export const startOf = (board: string) => board.indexOf("c");
export const goalOf = (board: string) => board.indexOf("f");

/** となりのマス。壁か障害物があれば null */
function nextCell(board: string, cell: number, direction: Direction): number | null {
  const size = sizeOf(board);
  const row = rowOf(cell, size) + { u: -1, d: 1, l: 0, r: 0 }[direction];
  const col = colOf(cell, size) + { u: 0, d: 0, l: -1, r: 1 }[direction];
  if (row < 0 || row >= size || col < 0 || col >= size) return null;
  const next = row * size + col;
  return board[next] === "x" ? null : next;
}

/** すべって通るマス。最後が止まるマスで、動けなければ空 */
export function slide(board: string, from: number, direction: Direction): number[] {
  const cells: number[] = [];
  let next = nextCell(board, from, direction);
  while (next !== null) {
    cells.push(next);
    next = nextCell(board, next, direction);
  }
  return cells;
}

/** path の順にすべったあとの猫のマス。動けない向きや、解けたあとの手が混ざっていれば null */
export function follow(board: string, path: string): number | null {
  let cell = startOf(board);
  for (const direction of path) {
    if (cell === goalOf(board) || !DIRECTIONS.includes(direction as Direction)) return null;
    const stop = slide(board, cell, direction as Direction).at(-1);
    if (stop === undefined) return null;
    cell = stop;
  }
  return cell;
}

/** 止まれるマスと、そこまでの最短の手数 */
export function findStops(board: string): Map<number, number> {
  const moves = new Map([[startOf(board), 0]]);
  // 回しているあいだに足したマスも、足した順に回る
  for (const [cell, count] of moves) {
    if (cell === goalOf(board)) continue;
    for (const direction of DIRECTIONS) {
      const stop = slide(board, cell, direction).at(-1);
      if (stop !== undefined && !moves.has(stop)) moves.set(stop, count + 1);
    }
  }
  return moves;
}

/** 最短の手数。解けなければ Infinity */
export const countMoves = (board: string) => findStops(board).get(goalOf(board)) ?? Infinity;

/** 入門（星0）と星1〜6の、最短の手数の上限 */
const STAR_LIMITS = [3, 5, 7, 9, 12, 13, 19];
export const MAX_SLIDE_STARS = STAR_LIMITS.length;

/** 難しさの星（1〜7）。0は入門 */
export function slideStars(moves: number): number {
  const stars = STAR_LIMITS.findIndex((limit) => moves <= limit);
  return stars === -1 ? MAX_SLIDE_STARS : stars;
}
