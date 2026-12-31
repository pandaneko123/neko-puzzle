// 順位表に送る記録の形。画面とサーバーの両方で使う。
import chains from "../data/chains.json";
import forests from "../data/forests.json";
import puzzles from "../data/puzzles.json";
import retired from "../data/retired-puzzles.json";
import slides from "../data/slides.json";
import yarns from "../data/yarns.json";
import { replay } from "./chain";
import { TAPS_MAX, TAPS_MIN } from "./forest";

/** ねこれんさの順位表の名前。どの順番で遊んだ点も、1つの表で比べる */
export const CHAIN_BOARD = "rensa";

/** 順位表のあるゲームと、その問題。順位も総合順位も、ゲームごとに分ける */
const PUZZLES = {
  // 一覧から外した問題も、外す前に解いた記録を受け付ける
  neko: [...puzzles, ...retired],
  suberu: slides.map(({ board }) => board),
  mori: forests,
  keito: yarns.map(({ board }) => board),
  rensa: [CHAIN_BOARD],
};
export type GameId = keyof typeof PUZZLES;
export const GAME_IDS = Object.keys(PUZZLES) as GameId[];

export const isGameId = (value: unknown): value is GameId => GAME_IDS.includes(value as GameId);

/** 問題がどのゲームのものか。知らない問題なら undefined */
export const gameOf = (puzzle: unknown): GameId | undefined =>
  GAME_IDS.find((id) => PUZZLES[id].includes(puzzle as string));

export const NAME_MAX = 12;
// 人が解ける速さではない記録と、開いたまま忘れられた記録は受け付けない
const TIME_RANGE = [2, 24 * 60 * 60];
/** 記録の値（seconds）の、ありえる範囲 */
const RANGES: Record<GameId, number[]> = {
  neko: TIME_RANGE,
  suberu: TIME_RANGE,
  mori: [TAPS_MIN, TAPS_MAX],
  keito: TIME_RANGE,
  // 点は、置き方から計算し直して確かめる
  rensa: [0, Infinity],
};

/** 値が同じ人を、同じ順位にするゲーム。ほかのゲームでは、先に載った人を上にする */
export const isTied = (game: GameId | undefined) => game === "mori" || isScored(game);

/** 点を比べるゲーム。点が多いほど上で、前より高い点を出したら記録を入れ替える */
export const isScored = (game: GameId | undefined) => game === "rensa";

/** 順位表に出す人数。見ている本人がこれより下なら、最後に本人の行が1つ増える */
export const RANKING_SIZE = 10;
export const SCORES_SIZE = 5;

/** 見ている本人の番号を送るヘッダー。記録に残りやすいURLには載せない */
export const PLAYER_HEADER = "x-player";

/** 見ている本人の行にだけ、順位を付ける */
type Mine = { myRank?: number };

/**
 * seconds は記録の値。時間を比べるゲームでは秒数、森のかくれんぼでは押した回数で、少ないほど上。
 * ねこれんさでは点で、多いほど上
 */
export type RankingEntry = { name: string; seconds: number } & Mine;

/** 総合順位 */
export type ScoreEntry = { name: string; points: number } & Mine;

export type RecordInput = {
  /** 問題の盤面を表す文字列。ねこれんさでは CHAIN_BOARD */
  puzzle: string;
  /** ブラウザごとの番号。同じ人の記録を1つにするために使い、ほかの人には見せない */
  player: string;
  name: string;
  seconds: number;
};

export const isPlayer = (value: unknown): value is string =>
  typeof value === "string" && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value);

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
  const { puzzle, player, name: rawName, seconds, order, moves } = data as Record<string, unknown>;
  const name = cleanName(rawName);
  const game = gameOf(puzzle);
  if (
    game === undefined ||
    !isPlayer(player) ||
    name === null ||
    typeof seconds !== "number" ||
    !Number.isInteger(seconds) ||
    seconds < RANGES[game][0] ||
    seconds > RANGES[game][1]
  ) {
    return null;
  }
  if (isScored(game)) {
    // うその点を防ぐため、用意した順番で置き方をやり直し、最後まで遊んだ点と合うものだけを受け付ける
    if (!chains.includes(order as string) || typeof moves !== "string") return null;
    const played = replay(order as string, moves);
    if (!played?.over || played.score !== seconds) return null;
  }
  return { puzzle: puzzle as string, player, name, seconds };
}
