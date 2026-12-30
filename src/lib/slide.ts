// 「すべる猫」のルール。画面には依存しない。
// 盤面（board）は、左上から右へマスを並べた文字列。
// . は氷、x は障害物、t はひびの入った氷、c は猫の始まり、f は魚。
import { colOf, rowOf, sizeOf } from "./puzzle.ts";

export type Direction = "u" | "d" | "l" | "r";
export const DIRECTIONS: readonly Direction[] = ["u", "d", "l", "r"];

/** 猫のマスと、割れて穴になったマス。猫のマスが穴なら、落ちている */
export type Place = { cell: number; holes: readonly number[] };

export const startOf = (board: string): Place => ({ cell: board.indexOf("c"), holes: [] });
export const goalOf = (board: string) => board.indexOf("f");
export const hasFallen = ({ cell, holes }: Place) => holes.includes(cell);

/** となりのマス。壁か障害物があれば null */
function nextCell(board: string, cell: number, direction: Direction): number | null {
  const size = sizeOf(board);
  const row = rowOf(cell, size) + { u: -1, d: 1, l: 0, r: 0 }[direction];
  const col = colOf(cell, size) + { u: 0, d: 0, l: -1, r: 1 }[direction];
  if (row < 0 || row >= size || col < 0 || col >= size) return null;
  const next = row * size + col;
  return board[next] === "x" ? null : next;
}

/** すべって通るマス。最後が止まるマスか、落ちる穴。動けなければ空 */
export function slide(board: string, { cell, holes }: Place, direction: Direction): number[] {
  const cells: number[] = [];
  let next = nextCell(board, cell, direction);
  while (next !== null) {
    cells.push(next);
    if (holes.includes(next)) break;
    next = nextCell(board, next, direction);
  }
  return cells;
}

/** 1手すべったあと。猫が離れた、ひびの入った氷は穴になる。動けなければ null */
export function step(board: string, place: Place, direction: Direction): Place | null {
  const cells = slide(board, place, direction);
  if (cells.length === 0) return null;
  const broken = [place.cell, ...cells.slice(0, -1)].filter((cell) => board[cell] === "t");
  return { cell: cells.at(-1)!, holes: [...place.holes, ...broken] };
}

/** path の順にすべったあと。動けない向きや、解けたか落ちたあとの手が混ざっていれば null */
export function follow(board: string, path: string): Place | null {
  let place = startOf(board);
  for (const direction of path) {
    if (place.cell === goalOf(board) || hasFallen(place)) return null;
    if (!DIRECTIONS.includes(direction as Direction)) return null;
    const next = step(board, place, direction as Direction);
    if (next === null) return null;
    place = next;
  }
  return place;
}

/** 入門（星0）と星1〜6の、でたらめに動かして解ける割合の下限 */
const STAR_LIMITS = [0.4, 0.2, 0.1, 0.05, 0.02, 0.008, 0.002];
export const MAX_SLIDE_STARS = STAR_LIMITS.length;

/** 難しさの星（1〜7）。0は入門。chance は slide-solve.ts の chanceOf の値 */
export function slideStars(chance: number): number {
  const stars = STAR_LIMITS.findIndex((limit) => chance >= limit);
  return stars === -1 ? MAX_SLIDE_STARS : stars;
}
