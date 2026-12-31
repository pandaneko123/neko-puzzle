// 「ねこれんさ」の途中経過と記録。ブラウザの中（localStorage）に保存する。
import { replay } from "./chain";

/** 1回分の遊び。猫の来る順番と、置き方 */
type Play = { order: string; moves: string };

export type ChainProgress = Play & {
  /** 最高点を出した回。順位表には、これも送って確かめてもらう */
  bestPlay: Play | null;
  /** 最高点。保存せず、bestPlay から計算する */
  best: number | null;
  /** 最高点を順位表に送り終えたか */
  sent: boolean;
};

export const newChainProgress = (order: string): ChainProgress => ({
  order,
  moves: "",
  bestPlay: null,
  best: null,
  sent: false,
});

/** 猫の来る順番を1つ選ぶ。last（前の回の順番）は選ばない */
export function pickOrder(orders: string[], last?: string): string {
  const others = orders.filter((order) => order !== last);
  return others[Math.floor(Math.random() * others.length)];
}

export const toText = ({ order, moves, bestPlay, sent }: ChainProgress) =>
  JSON.stringify({ order, moves, bestPlay, sent });

/** 終わった回の点が最高点なら、残す */
export function keepBest(progress: ChainProgress, score: number): ChainProgress {
  if (progress.best !== null && score <= progress.best) return progress;
  const { order, moves } = progress;
  return { ...progress, bestPlay: { order, moves }, best: score, sent: false };
}

/** 保存された文字列を読む。壊れているか、用意した順番（orders）になければ null */
export function parseChainProgress(text: string | null, orders: string[]): ChainProgress | null {
  const play = ({ order, moves }: Play) =>
    orders.includes(order) && typeof moves === "string" ? replay(order, moves) : null;
  try {
    const { order, moves, bestPlay, sent } = JSON.parse(text ?? "");
    if (!play({ order, moves })) return null;
    if (bestPlay === null) return { ...newChainProgress(order), moves };
    const best = play(bestPlay);
    if (!best?.over) return null;
    return {
      order,
      moves,
      bestPlay: { order: bestPlay.order, moves: bestPlay.moves },
      best: best.score,
      sent: sent === true,
    };
  } catch {
    // 保存がないか、読めない形になっている
    return null;
  }
}
