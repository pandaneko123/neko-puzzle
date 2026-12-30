// 「毛糸つなぎ」の途中経過と記録。ブラウザの中（localStorage）に保存する。
import { isSeconds, suspend } from "./progress";
import { grab, isSolved, newLines, pairsOf, pull, type Lines } from "./yarn";

export type YarnProgress = {
  /** スタートを押して、盤面を見たか */
  started: boolean;
  /** 中断して、盤面を隠しているか */
  paused: boolean;
  /** 引いた毛糸 */
  lines: Lines;
  seconds: number;
  solved: boolean;
  /** いちばん速く解けたときの秒数 */
  best: number | null;
  /** 初めて解いたときの秒数。順位表にはこちらを載せる */
  first: number | null;
  /** 順位表に送り終えたか */
  sent: boolean;
};

export const newYarnProgress = (board: string): YarnProgress => ({
  started: false,
  paused: false,
  lines: newLines(board),
  seconds: 0,
  solved: false,
  best: null,
  first: null,
  sent: false,
});

/** 保存された毛糸を引き直す。ルールどおりに引けなければ null */
function replay(board: string, saved: unknown): Lines | null {
  const pairs = pairsOf(board);
  if (!Array.isArray(saved) || saved.length !== pairs.length) return null;
  let lines = newLines(board);
  for (const [i, line] of saved.entries()) {
    if (!Array.isArray(line)) return null;
    if (line.length === 0) continue;
    if (!pairs[i].includes(line[0])) return null;
    lines = grab(board, lines, line[0])!.lines;
    for (const cell of line.slice(1)) {
      const next = pull(board, lines, i, cell);
      if (next === null) return null;
      lines = next;
    }
  }
  // 重なっていて切れた毛糸や、戻った毛糸があれば、元と同じにならない
  return JSON.stringify(lines) === JSON.stringify(saved) ? lines : null;
}

/** 保存された文字列を読む。壊れているか、盤面に合わなければ、新しい状態にする */
export function parseYarnProgress(text: string | null, board: string): YarnProgress {
  try {
    const { started, paused, lines: saved, seconds, best, first, sent } = JSON.parse(text ?? "");
    const isRecord = (value: unknown) => value === null || isSeconds(value);
    const lines = replay(board, saved);
    if (lines !== null && isSeconds(seconds) && [best, first].every(isRecord)) {
      const progress = {
        started: started === true,
        paused: false,
        lines,
        seconds,
        solved: isSolved(board, lines),
        best,
        first,
        sent: sent === true,
      };
      return paused === true ? suspend(progress) : progress;
    }
  } catch {
    // 保存がないか、読めない形になっている
  }
  return newYarnProgress(board);
}
