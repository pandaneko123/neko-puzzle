// 「すべる猫」の途中経過と記録。ブラウザの中（localStorage）に保存する。
import { isSeconds, suspend } from "./progress";
import { follow, goalOf } from "./slide";

export type SlideProgress = {
  /** スタートを押して、盤面を見たか */
  started: boolean;
  /** 中断して、盤面を隠しているか */
  paused: boolean;
  /** すべった向きを順に並べた文字列。長さが手数になる */
  path: string;
  seconds: number;
  solved: boolean;
  /** いちばん速く解けたときの秒数 */
  best: number | null;
  /** いちばん少なく解けたときの手数 */
  fewest: number | null;
  /** 初めて解いたときの秒数。順位表にはこちらを載せる */
  first: number | null;
  /** 順位表に送り終えたか */
  sent: boolean;
};

export const newSlideProgress = (): SlideProgress => ({
  started: false,
  paused: false,
  path: "",
  seconds: 0,
  solved: false,
  best: null,
  fewest: null,
  first: null,
  sent: false,
});

/** 保存された文字列を読む。壊れているか、盤面に合わなければ、新しい状態にする */
export function parseSlideProgress(text: string | null, board: string): SlideProgress {
  try {
    const { started, path, seconds, best, fewest, first, sent, paused } = JSON.parse(text ?? "");
    const isRecord = (value: unknown) => value === null || isSeconds(value);
    const place = typeof path === "string" ? follow(board, path) : null;
    if (place !== null && isSeconds(seconds) && [best, fewest, first].every(isRecord)) {
      const progress = {
        started: started === true,
        paused: false,
        path,
        seconds,
        solved: place.cell === goalOf(board),
        best,
        fewest,
        first,
        sent: sent === true,
      };
      return paused === true ? suspend(progress) : progress;
    }
  } catch {
    // 保存がないか、読めない形になっている
  }
  return newSlideProgress();
}
