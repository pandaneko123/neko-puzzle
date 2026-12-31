// 「ねこれんさ」のルール。画面、問題作り、テストで使うので、画面に依存させない。
//
// 問題は「お題_箱_組」の文字列。例：0_.cb.cbba..ac._aabc
// お題は、0なら全部消す、2以上ならその数だけ連鎖する。
// 箱は、列を「.」で区切り、下から上へ猫の種類を並べたもの。組は、2文字で1組。

export const COLS = 6;
export const ROWS = 8;
/** 組が、はじめに出てくる列 */
export const START_COL = 2;
export const KINDS = "abcd";
/** この数以上つながると消える */
export const JOIN = 4;

export type Puzzle = {
  /** 0なら全部消す、2以上ならその数だけ連鎖する */
  goal: number;
  cols: string[];
  pairs: string[];
};
export type Cell = [col: number, row: number];
/** 組の置き方。turn は2匹目の向きで、0:上 1:右 2:下 3:左 */
export type Move = { col: number; turn: number };

export type ChainState = {
  cols: string[];
  /** 落とし終えた組の数 */
  step: number;
  solved: boolean;
};

export function parsePuzzle(text: string): Puzzle {
  const [goal, box, pairs] = text.split("_");
  return { goal: Number(goal), cols: box.split("."), pairs: pairs.match(/../g)! };
}
export const puzzleToText = ({ goal, cols, pairs }: Puzzle) =>
  `${goal}_${cols.join(".")}_${pairs.join("")}`;

export const goalText = ({ goal, pairs }: Puzzle) =>
  `${pairs.length}組で、${goal === 0 ? "猫を全部消そう" : `${goal}連鎖しよう`}`;

// 置き方は a〜x の1文字にして、順に並べて残す
const FIRST_CODE = "a".charCodeAt(0);
export const moveToText = ({ col, turn }: Move) => String.fromCharCode(FIRST_CODE + col * 4 + turn);
export function textToMove(text: string): Move | null {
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
  const seen = new Uint8Array(COLS * ROWS);
  const found: Cell[] = [];
  for (let col = 0; col < COLS; col++) {
    for (let row = 0; row < cols[col].length; row++) {
      if (seen[col * ROWS + row]) continue;
      seen[col * ROWS + row] = 1;
      const kind = cols[col][row];
      const group: Cell[] = [[col, row]];
      for (const [c, r] of group) {
        for (const [x, y] of [[c + 1, r], [c - 1, r], [c, r + 1], [c, r - 1]]) {
          if (cols[x]?.[y] !== kind || seen[x * ROWS + y]) continue;
          seen[x * ROWS + y] = 1;
          group.push([x, y]);
        }
      }
      if (group.length >= JOIN) found.push(...group);
    }
  }
  return found;
}

/** 猫を消し、上の猫を落とす */
export const removeCells = (cols: string[], cells: Cell[]) =>
  cols.map((column, col) =>
    [...column].filter((_, row) => !cells.some(([c, r]) => c === col && r === row)).join(""),
  );

/** 消えるものがなくなるまで消す。waves は、連鎖の順に、消えた猫 */
export function settle(cols: string[]): { cols: string[]; waves: Cell[][] } {
  const waves: Cell[][] = [];
  for (let gone = joined(cols); gone.length > 0; gone = joined(cols)) {
    waves.push(gone);
    cols = removeCells(cols, gone);
  }
  return { cols, waves };
}

export const newState = ({ cols }: Puzzle): ChainState => ({ cols, step: 0, solved: false });

/** 1組落とす。解けたあとか、組がないか、置けない所なら null */
export function drop({ goal, pairs }: Puzzle, state: ChainState, move: Move) {
  if (state.solved || state.step >= pairs.length) return null;
  const land = landing(state.cols, pairs[state.step], move);
  if (!land) return null;
  const placed = [...state.cols];
  for (const [col, kind] of land) placed[col] += kind;
  const { cols, waves } = settle(placed);
  const solved = goal === 0 ? cols.every((column) => column === "") : waves.length >= goal;
  return { land, waves, next: { cols, step: state.step + 1, solved } };
}

/** 置き方を最初からやり直す。1つでも置けないものがあれば null */
export function replay(puzzle: Puzzle, moves: string): ChainState | null {
  let state = newState(puzzle);
  for (const text of moves) {
    const move = textToMove(text);
    const result = move && drop(puzzle, state, move);
    if (!result) return null;
    state = result.next;
  }
  return state;
}

/** 入門と星1〜6の、でたらめに置いて解ける割合の下限 */
const STAR_LIMITS = [0.04, 0.01, 0.004, 0.001, 0.0002, 0.00007, 0.000015];
export const MAX_CHAIN_STARS = STAR_LIMITS.length;

/** 難しさの星（1〜7）。0は入門。chance は chain-solve.ts の solve の値 */
export function chainStars(chance: number): number {
  const stars = STAR_LIMITS.findIndex((limit) => chance >= limit);
  return stars === -1 ? MAX_CHAIN_STARS : stars;
}
