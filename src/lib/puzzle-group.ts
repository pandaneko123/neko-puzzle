import { starLabel } from "./puzzle";

type Level = { size: number; stars: number };

/** 一覧で、同じ星の問題をまとめたもの。value は0から始まる問題の番号 */
export type PuzzleGroup = { label: string; options: (Level & { value: number })[] };

export function groupByStars(levels: Level[]): PuzzleGroup[] {
  const options = levels.map((level, value) => ({ value, ...level }));
  return [...new Set(levels.map(({ stars }) => stars))].map((stars) => ({
    label: starLabel(stars),
    options: options.filter((option) => option.stars === stars),
  }));
}
