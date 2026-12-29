// 「森のかくれんぼ」の途中経過と記録。ブラウザの中（localStorage）に保存する。
import { CATS, search } from "./forest";

export type ForestProgress = {
  /** 押したマスを順に並べたもの。長さが回数になる */
  taps: number[];
  /** いちばん少ない回数 */
  fewest: number | null;
  /** 初めて3匹見つけたときの回数。順位表にはこちらを載せる */
  first: number | null;
  /** 順位表に送り終えたか */
  sent: boolean;
};

export const newForestProgress = (): ForestProgress => ({
  taps: [],
  fewest: null,
  first: null,
  sent: false,
});

export const isSolved = (forest: string, { taps }: ForestProgress) =>
  search(forest, taps)?.found.length === CATS;

/** 保存された文字列を読む。壊れているか、森に合わなければ、新しい状態にする */
export function parseForestProgress(text: string | null, forest: string): ForestProgress {
  try {
    const { taps, fewest, first, sent } = JSON.parse(text ?? "");
    const isCount = (value: unknown) =>
      value === null || (Number.isInteger(value) && (value as number) >= CATS);
    if (Array.isArray(taps) && search(forest, taps) && isCount(fewest) && isCount(first)) {
      return { taps, fewest, first, sent: sent === true };
    }
  } catch {
    // 保存がないか、読めない形になっている
  }
  return newForestProgress();
}
