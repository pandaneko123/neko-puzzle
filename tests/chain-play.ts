import { COLS, drop, moveToText, newState } from "../src/lib/chain";

/** ねこれんさを最後まで遊ぶ。seed を変えると、置き方が変わる */
export function playToEnd(order: string, seed = 0) {
  let state = newState();
  let moves = "";
  for (let n = seed; !state.over; n = (n * 31 + 7) % 1009) {
    const move = { col: n % COLS, turn: (n >> 3) % 4 };
    const result = drop(order, state, move);
    if (!result) continue;
    state = result.next;
    moves += moveToText(move);
  }
  return { moves, state };
}
