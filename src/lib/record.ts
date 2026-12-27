// 順位表に送る記録の形。画面とサーバーの両方で使う。
import puzzles from "../data/puzzles.json";

export const NAME_MAX = 12;
// 人が解ける速さではない記録と、開いたまま忘れられた記録は受け付けない
const SECONDS_MIN = 2;
const SECONDS_MAX = 24 * 60 * 60;

export type RankingEntry = { name: string; seconds: number };

/** 総合順位。crowns は1位を取っている問題の数 */
export type CrownEntry = { name: string; crowns: number };

export type RecordInput = {
  /** 問題の部屋の配置 */
  puzzle: string;
  /** ブラウザごとの番号。同じ人の記録を1つにするために使い、ほかの人には見せない */
  player: string;
  name: string;
  seconds: number;
};

export const isPuzzle = (value: unknown): value is string =>
  typeof value === "string" && puzzles.includes(value);

/** 前後の空白を除いた名前。使えない名前なら null */
export function cleanName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const name = value.trim();
  const length = [...name].length;
  // 改行などの制御文字と、文字の並びを逆にする文字は、順位表の表示を崩すので断る
  const breaksLayout = /[\p{Cc}\p{Zl}\p{Zp}\u202a-\u202e\u2066-\u2069]/u.test(name);
  return length >= 1 && length <= NAME_MAX && !breaksLayout ? name : null;
}

/** 外から届いたデータを確かめる。正しくなければ null */
export function parseRecord(data: unknown): RecordInput | null {
  if (typeof data !== "object" || data === null) return null;
  const { puzzle, player, name: rawName, seconds } = data as Record<string, unknown>;
  const name = cleanName(rawName);
  if (
    !isPuzzle(puzzle) ||
    typeof player !== "string" ||
    !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(player) ||
    name === null ||
    typeof seconds !== "number" ||
    !Number.isInteger(seconds) ||
    seconds < SECONDS_MIN ||
    seconds > SECONDS_MAX
  ) {
    return null;
  }
  return { puzzle, player, name, seconds };
}
