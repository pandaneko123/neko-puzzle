// 「森のかくれんぼ」のルール。画面には依存しない。
// 森（forest）は、猫が順番にかくれるマスの番号を、2けたずつ並べた文字列。マスは左上から右へ 0 から数える。
import { colOf, rowOf } from "./puzzle.ts";

export const FOREST_SIZE = 7;
export const CATS = 3;
export const CELLS = FOREST_SIZE * FOREST_SIZE;

/** 押す回数の、ありえる範囲。1匹目は全マス、2匹目からは見つけた猫のマスを除いて探す */
export const TAPS_MIN = CATS;
export const TAPS_MAX = Array.from({ length: CATS }, (_, found) => CELLS - found).reduce((a, b) => a + b);

export const toForest = (places: number[]) =>
  places.map((cell) => String(cell).padStart(2, "0")).join("");

/** 猫がかくれるマス。かくれる順に並ぶ */
export const placesOf = (forest: string) => (forest.match(/../g) ?? []).map(Number);

/** 縦横に歩いたときの歩数 */
export const stepsBetween = (a: number, b: number) =>
  Math.abs(rowOf(a, FOREST_SIZE) - rowOf(b, FOREST_SIZE)) +
  Math.abs(colOf(a, FOREST_SIZE) - colOf(b, FOREST_SIZE));

export type Search = {
  /** 見つけた猫のマス。見つけた順に並ぶ */
  found: number[];
  /** 今の猫を探して押したマスと、猫までの歩数 */
  opened: Map<number, number>;
  /** 今の猫を探して、最後に押したマス */
  last: number | null;
};

/** taps の順に押したあとの様子。押せないマスが混ざっていれば null */
export function search(forest: string, taps: number[]): Search | null {
  const places = placesOf(forest);
  const found: number[] = [];
  let opened = new Map<number, number>();
  let last: number | null = null;
  for (const cell of taps) {
    const isCell = Number.isInteger(cell) && cell >= 0 && cell < CELLS;
    if (!isCell || found.length === places.length || found.includes(cell) || opened.has(cell)) {
      return null;
    }
    const cat = places[found.length];
    if (cell === cat) {
      // 次の猫がかくれるので、草むらを元に戻す
      found.push(cell);
      opened = new Map();
      last = null;
    } else {
      opened.set(cell, stepsBetween(cell, cat));
      last = cell;
    }
  }
  return { found, opened, last };
}

/** 猫がいるかもしれないと知らせるマス。最後に押したマスから、ちょうどその歩数にある */
export function hintCells({ found, opened, last }: Search): number[] {
  if (last === null) return [];
  return Array.from({ length: CELLS }, (_, cell) => cell).filter(
    (cell) =>
      stepsBetween(last, cell) === opened.get(last) && !found.includes(cell) && !opened.has(cell),
  );
}
