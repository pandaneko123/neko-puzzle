// 「おさんぽ猫」のルール。画面、問題作り、テストで使うので、画面に依存させない。
//
// 問題は「盤面_座布団」の文字列。例：r....x..f.........h......_RL
// 盤面は、左上から右へマスを並べたもの。. は道、x は障害物、f は魚、h は白猫の家、H は黒猫の家。
// 白猫の出発の所は、歩き出す向きの u（上）r（右）d（下）l（左）で、黒猫は大文字で表す。
// 座布団は、R が右、L が左へ曲がるもの。小文字は、ふむたびに裏返るもので、はじめの向きを表す。
import { colOf, rowOf, sizeOf } from "./puzzle.ts";

/** 向き。0:上 1:右 2:下 3:左 */
const DIRECTIONS = "urdl";
export const KINDS = "RLrl";

export type Cat = { start: number; dir: number; home: number };
export type Puzzle = {
  board: string;
  /** 白猫、黒猫の順。1匹の問題では白猫だけ */
  cats: Cat[];
  fish: number[];
  /** 使える座布団。1文字で1枚 */
  stock: string;
};

export function parsePuzzle(text: string): Puzzle {
  const [board, stock] = text.split("_");
  const cats = [DIRECTIONS, DIRECTIONS.toUpperCase()].flatMap((marks, i) => {
    const start = [...board].findIndex((mark) => marks.includes(mark));
    return start === -1 ? [] : [{ start, dir: marks.indexOf(board[start]), home: board.indexOf("hH"[i]) }];
  });
  const fish = [...board].flatMap((mark, cell) => (mark === "f" ? [cell] : []));
  return { board, cats, fish, stock };
}

/** ふむと裏返る座布団か */
export const isFlipping = (kind: string) => kind === "r" || kind === "l";

/**
 * まだ置いていない座布団。layout は、盤面と同じ並びの文字列で、座布団がない所は「.」。
 * 道ではない所に置いてあるか、使える枚数より多ければ null
 */
export function remaining({ board, stock }: Puzzle, layout: string): string | null {
  if (layout.length !== board.length) return null;
  let left = stock;
  for (let cell = 0; cell < layout.length; cell++) {
    const kind = layout[cell];
    if (kind === ".") continue;
    if (board[cell] !== "." || !left.includes(kind)) return null;
    left = left.replace(kind, "");
  }
  return left;
}

/** 歩いている途中の1コマ */
export type Scene = {
  cats: readonly { cell: number; dir: number; isHome: boolean }[];
  /** 残っている魚のマス */
  fish: readonly number[];
  /** はじめと逆の向きになっている、裏返る座布団のマス */
  flipped: readonly number[];
};

/** 散歩の終わり方。clear のほかは失敗 */
export type End =
  | "clear"
  /** 障害物か町のはしにぶつかった */
  | "bump"
  /** ちがう子の家に入った */
  | "wrong-home"
  /** 猫どうしがぶつかった */
  | "collide"
  /** 魚を残して家に着いた */
  | "fish-left"
  /** 同じ所を回り続ける */
  | "loop";

export const firstScene = ({ cats, fish }: Puzzle): Scene => ({
  cats: cats.map(({ start, dir }) => ({ cell: start, dir, isHome: false })),
  fish,
  flipped: [],
});

/** 1マス先。町の外か障害物なら null */
export function ahead(board: string, cell: number, dir: number): number | null {
  const size = sizeOf(board);
  const row = rowOf(cell, size) + [-1, 0, 1, 0][dir];
  const col = colOf(cell, size) + [0, 1, 0, -1][dir];
  if (row < 0 || row >= size || col < 0 || col >= size) return null;
  const next = row * size + col;
  return board[next] === "x" ? null : next;
}

/** 全部の猫が1マス進む。座布団で曲がるのは、このあとの tread で行う。失敗したら、その理由を返す */
export function advance(puzzle: Puzzle, { cats, fish, flipped }: Scene): Scene | Exclude<End, "clear" | "loop"> {
  const next: { cell: number; dir: number; isHome: boolean }[] = [];
  for (let i = 0; i < cats.length; i++) {
    const cat = cats[i];
    if (cat.isHome) {
      next.push(cat);
      continue;
    }
    const cell = ahead(puzzle.board, cat.cell, cat.dir);
    if (cell === null) return "bump";
    next.push({ cell, dir: cat.dir, isHome: cell === puzzle.cats[i].home });
  }
  if (next.some(({ cell }, i) => puzzle.cats.some(({ home }, j) => i !== j && home === cell))) {
    return "wrong-home";
  }
  if (next.length === 2) {
    const passed = next[0].cell === cats[1].cell && next[1].cell === cats[0].cell;
    if (next[0].cell === next[1].cell || passed) return "collide";
  }
  const isTaken = (cell: number) => next.some((cat) => cat.cell === cell);
  const left = fish.some(isTaken) ? fish.filter((cell) => !isTaken(cell)) : fish;
  if (left.length > 0 && next.every(({ isHome }) => isHome)) return "fish-left";
  return { cats: next, fish: left, flipped };
}

/** i 匹目の猫が、いるマスの座布団をふんで曲がる */
export function tread(scene: Scene, i: number, kind: string): Scene {
  const { cell } = scene.cats[i];
  const isFlipped = scene.flipped.includes(cell);
  const turn = (kind.toUpperCase() === "R") !== isFlipped ? 1 : 3;
  const cats = scene.cats.map((cat, j) => (i === j ? { ...cat, dir: (cat.dir + turn) % 4 } : cat));
  if (!isFlipping(kind)) return { ...scene, cats };
  const flipped = isFlipped ? scene.flipped.filter((other) => other !== cell) : [...scene.flipped, cell];
  return { ...scene, cats, flipped };
}

export const isClear = ({ cats }: Scene) => cats.every(({ isHome }) => isHome);

/** 場面の名前。座布団が同じなら、同じ名前の場面に戻ったときは回り続ける */
export const sceneName = ({ cats, fish, flipped }: Scene) =>
  `${cats.map(({ cell, dir }) => cell * 4 + dir).join()} ${fish.length} ${[...flipped].sort().join()}`;

/** 出発してから終わるまで。scenes は出発の所から順に並べた場面で、失敗した1歩は入らない */
export function walk(puzzle: Puzzle, layout: string): { scenes: Scene[]; end: End } {
  let scene = firstScene(puzzle);
  const scenes = [scene];
  const seen = new Set([sceneName(scene)]);
  for (;;) {
    const next = advance(puzzle, scene);
    if (typeof next === "string") return { scenes, end: next };
    scene = next;
    for (let i = 0; i < scene.cats.length; i++) {
      const { cell, isHome } = scene.cats[i];
      if (!isHome && layout[cell] !== ".") scene = tread(scene, i, layout[cell]);
    }
    scenes.push(scene);
    if (isClear(scene)) return { scenes, end: "clear" };
    const name = sceneName(scene);
    if (seen.has(name)) return { scenes, end: "loop" };
    seen.add(name);
  }
}
