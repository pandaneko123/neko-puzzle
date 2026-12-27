// 問題ごとの途中経過と記録。ブラウザの中（localStorage）にだけ保存する。
import { CELL_COUNT } from "./puzzle";

export type Progress = {
  /** 各マスの状態を並べた64文字。0：空、1：✕、2：猫 */
  cells: string;
  seconds: number;
  solved: boolean;
  /** いちばん速く解けたときの秒数 */
  best: number | null;
};

export const EMPTY_CELLS = "0".repeat(CELL_COUNT);

export const newProgress = (): Progress => ({
  cells: EMPTY_CELLS,
  seconds: 0,
  solved: false,
  best: null,
});

const isSeconds = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0;

/** 保存された文字列を読む。壊れていたら新しい状態にする */
export function parseProgress(text: string | null): Progress {
  try {
    const data = JSON.parse(text ?? "");
    if (
      /^[012]{64}$/.test(data.cells) &&
      isSeconds(data.seconds) &&
      typeof data.solved === "boolean" &&
      (data.best === null || isSeconds(data.best))
    ) {
      const { cells, seconds, solved, best } = data;
      return { cells, seconds, solved, best };
    }
  } catch {
    // 保存がないか、読めない形になっている
  }
  return newProgress();
}

export function formatTime(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
