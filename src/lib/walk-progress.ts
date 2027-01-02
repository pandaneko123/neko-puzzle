// 「おさんぽ猫」の途中経過と記録。ブラウザの中（localStorage）に保存する。
import { isSeconds, suspend } from "./progress";
import { parsePuzzle, remaining, walk } from "./walk";

export type WalkProgress = {
  /** スタートを押して、盤面を見たか */
  started: boolean;
  /** 中断して、盤面を隠しているか */
  paused: boolean;
  /** 置いた座布団。盤面と同じ並びで、ない所は「.」。歩いている途中かどうかは残さない */
  layout: string;
  seconds: number;
  solved: boolean;
  /** いちばん速く解けたときの秒数 */
  best: number | null;
  /** 初めて解いたときの秒数。順位表にはこちらを載せる */
  first: number | null;
  /** 順位表に送り終えたか */
  sent: boolean;
};

export const emptyLayout = (text: string) => ".".repeat(parsePuzzle(text).board.length);

export const newWalkProgress = (text: string): WalkProgress => ({
  started: false,
  paused: false,
  layout: emptyLayout(text),
  seconds: 0,
  solved: false,
  best: null,
  first: null,
  sent: false,
});

/** 保存された文字列を読む。壊れているか、問題に合わなければ、新しい状態にする */
export function parseWalkProgress(saved: string | null, text: string): WalkProgress {
  try {
    const { started, paused, layout, seconds, solved, best, first, sent } = JSON.parse(saved ?? "");
    const puzzle = parsePuzzle(text);
    const isRecord = (value: unknown) => value === null || isSeconds(value);
    const fits = typeof layout === "string" && remaining(puzzle, layout) !== null;
    if (fits && isSeconds(seconds) && isRecord(best) && isRecord(first)) {
      const progress = {
        started: started === true,
        paused: false,
        layout,
        seconds,
        // 正しく置いただけで、まだ出発していないこともあるので、置き方だけでは決めない
        solved: solved === true && walk(puzzle, layout).end === "clear",
        best,
        first,
        sent: sent === true,
      };
      return paused === true ? suspend(progress) : progress;
    }
  } catch {
    // 保存がないか、読めない形になっている
  }
  return newWalkProgress(text);
}
