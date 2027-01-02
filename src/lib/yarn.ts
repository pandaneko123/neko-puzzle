// 「毛糸つなぎ」のルールと、なぞる処理。画面には依存しない。
// 盤面（board）は、左上から右へマスを並べた文字列。. は空き、大文字は猫、同じ文字の小文字は、その猫の毛糸玉。
import { colOf, rowOf, sizeOf } from "./puzzle.ts";

/** 猫のマスと、毛糸玉のマス */
export type Pair = [cat: number, ball: number];
/** 組ごとの毛糸。通ったマスを、引き始めた端から順に並べる。まだ引いていなければ空 */
export type Lines = number[][];
/** 指の位置。1マスを1とする */
export type Point = [x: number, y: number];

const CAT = "A".charCodeAt(0);
export const MAX_PAIRS = 9;

export function pairsOf(board: string): Pair[] {
  const count = [...board].filter((mark) => /[A-Z]/.test(mark)).length;
  return Array.from({ length: count }, (_, i) => {
    const mark = String.fromCharCode(CAT + i);
    return [board.indexOf(mark), board.indexOf(mark.toLowerCase())];
  });
}

export function boardOf(size: number, pairs: Pair[]): string {
  const cells = Array<string>(size * size).fill(".");
  pairs.forEach(([cat, ball], i) => {
    const mark = String.fromCharCode(CAT + i);
    cells[cat] = mark;
    cells[ball] = mark.toLowerCase();
  });
  return cells.join("");
}

/** 縦横のとなりのマス */
export function neighbors(size: number, cell: number): number[] {
  const near: number[] = [];
  if (cell >= size) near.push(cell - size);
  if (cell < size * (size - 1)) near.push(cell + size);
  if (colOf(cell, size) > 0) near.push(cell - 1);
  if (colOf(cell, size) < size - 1) near.push(cell + 1);
  return near;
}

export const newLines = (board: string): Lines => pairsOf(board).map(() => []);

/** 猫と毛糸玉がつながったか */
export const isJoined = (line: number[], pair: Pair) => pair.every((end) => line.includes(end));

export const countJoined = (board: string, lines: Lines) =>
  pairsOf(board).filter((pair, i) => isJoined(lines[i], pair)).length;

export const isSolved = (board: string, lines: Lines) =>
  countJoined(board, lines) === pairsOf(board).length;

const replaceLine = (lines: Lines, held: number, line: number[]): Lines =>
  lines.map((other, i) => (i === held ? line : other));

/** そのマスから始まる毛糸をつかむ。端なら引き直し、途中ならそこまで戻す。何もなければ null */
export function grab(board: string, lines: Lines, cell: number): { lines: Lines; held: number } | null {
  const end = pairsOf(board).findIndex((pair) => pair.includes(cell));
  const held = end >= 0 ? end : lines.findIndex((line) => line.includes(cell));
  if (held < 0) return null;
  const line = end >= 0 ? [cell] : lines[held].slice(0, lines[held].indexOf(cell) + 1);
  return { lines: replaceLine(lines, held, line), held };
}

/** つかんだ毛糸を、となりのマスへ1つ進める。来た道へは戻る。進めなければ null */
export function pull(board: string, lines: Lines, held: number, cell: number): Lines | null {
  const line = lines[held];
  const back = line.indexOf(cell);
  if (back >= 0) return replaceLine(lines, held, line.slice(0, back + 1));

  const pairs = pairsOf(board);
  const owner = pairs.findIndex((pair) => pair.includes(cell));
  const isNext = neighbors(sizeOf(board), line.at(-1)!).includes(cell);
  if (!isNext || isJoined(line, pairs[held]) || (owner >= 0 && owner !== held)) return null;
  // ほかの毛糸にぶつかったら、相手の毛糸をそこで切る
  return lines.map((other, i) => {
    if (i === held) return [...line, cell];
    return other.includes(cell) ? other.slice(0, other.indexOf(cell)) : other;
  });
}

/** 指が先に行っても追いつくマスの数 */
const REACH = 3;

/** つかんだ毛糸を、指のあるマスまで進める。マスを飛ばしていたら、指が通った所（trail）に近い道を選ぶ */
export function chase(board: string, lines: Lines, held: number, goal: number, trail: Point[]): Lines {
  const line = lines[held];
  const pair = pairsOf(board)[held];
  const size = sizeOf(board);
  if (line.includes(goal)) return pull(board, lines, held, goal)!;
  if (isJoined(line, pair)) return lines;

  const costOf = (cell: number): number => {
    const isGoalEnd = cell === goal && pair.includes(cell);
    if (line.includes(cell) || (board[cell] !== "." && !isGoalEnd)) return Infinity;
    const off = trail.map(([x, y]) => Math.hypot(x - colOf(cell, size) - 0.5, y - rowOf(cell, size) - 0.5));
    // 空いたマスを先に選ぶ。ほかの毛糸を切るのは、ほかに道がないとき
    return (lines.some((other) => other.includes(cell)) ? 3 : 1) + Math.min(1, ...off) / 2;
  };
  let best: number[] = [];
  let least = Infinity;
  const walk = (path: number[], cost: number) => {
    const last = path.at(-1) ?? line.at(-1)!;
    if (last === goal) {
      if (cost < least) [best, least] = [path, cost];
      return;
    }
    if (path.length === REACH) return;
    for (const next of neighbors(size, last)) {
      if (path.includes(next)) continue;
      const more = costOf(next);
      if (more < Infinity) walk([...path, next], cost + more);
    }
  };
  walk([], 0);
  return best.reduce((now, cell) => pull(board, now, held, cell) ?? now, lines);
}

/** 指が動いた線の上の点を、間を飛ばさずに並べる。盤面の外へはみ出したら、ふちのマスの上にいることにする */
export function sweep(size: number, from: Point, to: Point): Point[] {
  const steps = Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / 0.1) || 1;
  const inside = (value: number) => Math.max(0.5, Math.min(size - 0.5, value));
  return Array.from({ length: steps }, (_, i) => {
    const t = (i + 1) / steps;
    return [inside(from[0] + (to[0] - from[0]) * t), inside(from[1] + (to[1] - from[1]) * t)];
  });
}

/** 指のあるマス。となりのマスの端をかすっただけなら null */
export function cellAt(size: number, [x, y]: Point): number | null {
  const isEdge = [x, y].some((value) => Math.abs((value % 1) - 0.5) > 0.42);
  return isEdge ? null : Math.floor(y) * size + Math.floor(x);
}

/** 入門（星0）と星1〜6の、手間の上限 */
const STAR_LIMITS = [40, 200, 1000, 4000, 15_000, 50_000, 200_000];
export const MAX_YARN_STARS = 9;

/** 問題。effort は yarn-solve.ts の measureEffort の値で、8×8までの問題にだけ付ける */
export type Yarn = { board: string; effort?: number };

/** 難しさの星（1〜9）。0は入門。9×9は星8、10×10は星9。手間では、人が解く時間の差を測れないため */
export function yarnStars({ board, effort = Infinity }: Yarn): number {
  const size = sizeOf(board);
  if (size > 8) return size - 1;
  const stars = STAR_LIMITS.findIndex((limit) => effort <= limit);
  return stars === -1 ? STAR_LIMITS.length : stars;
}
