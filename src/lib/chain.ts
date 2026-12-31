// 「ねこれんさ」のルール。画面とサーバーの両方で使うので、画面に依存させない。
//
// 問題（order）は、来る猫の種類を順に並べた文字列。2文字で1組。
// 箱（cols）は、列ごとに、下から上へ猫の種類を並べた文字列。

export const COLS = 6;
export const ROWS = 10;
export const PAIRS = 30;
export const KINDS = "abcd";
/** この数以上つながると消える */
export const JOIN = 4;

export type Cell = [col: number, row: number];
/** 組の置き方。turn は2匹目の向きで、0:上 1:右 2:下 3:左 */
export type Move = { col: number; turn: number };
/** 1回の連鎖で消える猫と、増える点 */
export type Wave = { gone: Cell[]; points: number };

export type ChainState = {
  cols: string[];
  /** 落とし終えた組の数 */
  step: number;
  score: number;
  /** いちばん長い連鎖 */
  longest: number;
  over: boolean;
};

export const pairAt = (order: string, step: number) => order.slice(step * 2, step * 2 + 2);

// 置き方は a〜x の1文字にして、順に並べて残す
const FIRST_CODE = "a".charCodeAt(0);
export const moveToText = ({ col, turn }: Move) => String.fromCharCode(FIRST_CODE + col * 4 + turn);
function textToMove(text: string): Move | null {
  const code = text.charCodeAt(0) - FIRST_CODE;
  return code >= 0 && code < COLS * 4 ? { col: code >> 2, turn: code % 4 } : null;
}

/** 猫が入る [列, 種類] を、先に落ちる方から順に返す。箱からはみ出すなら null */
export function landing(
  cols: string[],
  pair: string,
  { col, turn }: Move,
): [col: number, kind: string][] | null {
  const [first, second] = pair;
  const other = col + [0, 1, 0, -1][turn];
  if (Math.min(col, other) < 0 || Math.max(col, other) >= COLS) return null;
  const room = other === col ? 2 : 1;
  if (cols[col].length + room > ROWS || cols[other].length + room > ROWS) return null;
  return turn === 2
    ? [[other, second], [col, first]]
    : [[col, first], [other, second]];
}

/** 4匹以上つながっている猫を全部返す */
export function joined(cols: string[]): Cell[] {
  const seen = new Set<string>();
  const found: Cell[] = [];
  cols.forEach((column, col) =>
    [...column].forEach((kind, row) => {
      if (seen.has(`${col},${row}`)) return;
      seen.add(`${col},${row}`);
      const group: Cell[] = [[col, row]];
      for (const [c, r] of group) {
        for (const [x, y] of [[c + 1, r], [c - 1, r], [c, r + 1], [c, r - 1]]) {
          if (cols[x]?.[y] !== kind || seen.has(`${x},${y}`)) continue;
          seen.add(`${x},${y}`);
          group.push([x, y]);
        }
      }
      if (group.length >= JOIN) found.push(...group);
    }),
  );
  return found;
}

/** 猫を消し、上の猫を落とす */
export const removeCells = (cols: string[], cells: Cell[]) =>
  cols.map((column, col) =>
    [...column].filter((_, row) => !cells.some(([c, r]) => c === col && r === row)).join(""),
  );

/** 消えるものがなくなるまで消す。waves は、連鎖の順 */
export function settle(cols: string[]): { cols: string[]; waves: Wave[] } {
  const waves: Wave[] = [];
  for (let gone = joined(cols); gone.length > 0; gone = joined(cols)) {
    const chain = waves.length + 1;
    waves.push({ gone, points: gone.length * 10 * chain * chain });
    cols = removeCells(cols, gone);
  }
  return { cols, waves };
}

const canPlace = (cols: string[], pair: string) =>
  cols.some((_, col) => [0, 1, 2, 3].some((turn) => landing(cols, pair, { col, turn })));

export const newState = (): ChainState => ({
  cols: Array(COLS).fill(""),
  step: 0,
  score: 0,
  longest: 0,
  over: false,
});

/** 1組落とす。終わったあとか、置けない所なら null */
export function drop(order: string, state: ChainState, move: Move) {
  const land = state.over ? null : landing(state.cols, pairAt(order, state.step), move);
  if (!land) return null;
  const placed = [...state.cols];
  for (const [col, kind] of land) placed[col] += kind;
  const { cols, waves } = settle(placed);
  const step = state.step + 1;
  const next: ChainState = {
    cols,
    step,
    score: waves.reduce((sum, { points }) => sum + points, state.score),
    longest: Math.max(state.longest, waves.length),
    over: step >= PAIRS || !canPlace(cols, pairAt(order, step)),
  };
  return { land, waves, next };
}

/** 置き方を最初からやり直す。1つでも置けないものがあれば null */
export function replay(order: string, moves: string): ChainState | null {
  let state = newState();
  for (const text of moves) {
    const move = textToMove(text);
    const result = move && drop(order, state, move);
    if (!result) return null;
    state = result.next;
  }
  return state;
}
