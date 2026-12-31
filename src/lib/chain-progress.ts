// 「ねこれんさ」の途中経過と記録。ブラウザの中（localStorage）に保存する。
import { parsePuzzle, replay } from "./chain";
import { isSeconds, suspend } from "./progress";

export type ChainProgress = {
  /** スタートを押して、箱を見たか */
  started: boolean;
  /** 中断して、箱を隠しているか */
  paused: boolean;
  /** 置き方を順に並べた文字列。長さが、落とした組の数になる */
  moves: string;
  seconds: number;
  solved: boolean;
  /** いちばん速く解けたときの秒数 */
  best: number | null;
  /** 初めて解いたときの秒数。順位表にはこちらを載せる */
  first: number | null;
  /** 順位表に送り終えたか */
  sent: boolean;
};

export const newChainProgress = (): ChainProgress => ({
  started: false,
  paused: false,
  moves: "",
  seconds: 0,
  solved: false,
  best: null,
  first: null,
  sent: false,
});

/** 保存された文字列を読む。壊れているか、問題（board）に合わなければ、新しい状態にする */
export function parseChainProgress(text: string | null, board: string): ChainProgress {
  try {
    const { started, paused, moves, seconds, best, first, sent } = JSON.parse(text ?? "");
    const isRecord = (value: unknown) => value === null || isSeconds(value);
    const state = typeof moves === "string" ? replay(parsePuzzle(board), moves) : null;
    if (state !== null && isSeconds(seconds) && [best, first].every(isRecord)) {
      const progress = {
        started: started === true,
        paused: false,
        moves,
        seconds,
        solved: state.solved,
        best,
        first,
        sent: sent === true,
      };
      return paused === true ? suspend(progress) : progress;
    }
  } catch {
    // 保存がないか、読めない形になっている
  }
  return newChainProgress();
}
