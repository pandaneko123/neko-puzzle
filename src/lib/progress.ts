// 問題ごとの途中経過と記録。ブラウザの中（localStorage）に保存する。

export type Progress = {
  /** スタートを押して、盤面を見たか */
  started: boolean;
  /** 中断して、盤面を隠しているか */
  paused: boolean;
  /** 各マスの状態を並べた文字列。0：空、1：✕、2：猫 */
  cells: string;
  seconds: number;
  solved: boolean;
  /** いちばん速く解けたときの秒数 */
  best: number | null;
  /** 初めて解いたときの秒数。順位表にはこちらを載せる */
  first: number | null;
  /** 順位表に送り終えたか */
  sent: boolean;
};

export const emptyCells = (cellCount: number) => "0".repeat(cellCount);

export const newProgress = (cellCount: number): Progress => ({
  started: false,
  paused: false,
  cells: emptyCells(cellCount),
  seconds: 0,
  solved: false,
  best: null,
  first: null,
  sent: false,
});

/** 解いている途中なら、中断した状態にする */
export const suspend = <T extends Pick<Progress, "started" | "paused" | "solved">>(progress: T): T => ({
  ...progress,
  paused: progress.started && !progress.solved,
});

export const isSeconds = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0;

/** 保存された文字列を読む。壊れているか、マスの数が違えば、新しい状態にする */
export function parseProgress(text: string | null, cellCount: number): Progress {
  try {
    const data = JSON.parse(text ?? "");
    if (
      /^[012]+$/.test(data.cells) &&
      data.cells.length === cellCount &&
      isSeconds(data.seconds) &&
      typeof data.solved === "boolean" &&
      (data.best === null || isSeconds(data.best))
    ) {
      const { cells, seconds, solved, best } = data;
      // 順位表ができる前の保存には first がない。残っている最速の時間で代える
      const first = isSeconds(data.first) ? data.first : best;
      // スタートボタンができる前の保存には started がない。手を付けていれば始めたとみなす
      const started =
        data.started === true || seconds > 0 || solved || cells !== emptyCells(cellCount);
      const paused = data.paused === true && started && !solved;
      return { started, paused, cells, seconds, solved, best, first, sent: data.sent === true };
    }
  } catch {
    // 保存がないか、読めない形になっている
  }
  return newProgress(cellCount);
}

export function formatTime(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
