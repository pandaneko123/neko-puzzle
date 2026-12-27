// パズルのルール・解く処理。画面には依存しない。
// マスは左上から右へ 0〜63 の番号で表す。部屋の配置（rooms）は、各マスの部屋番号 0〜7 を並べた64文字。

export const SIZE = 8;
export const CELL_COUNT = SIZE * SIZE;

export const rowOf = (cell: number) => Math.floor(cell / SIZE);
export const colOf = (cell: number) => cell % SIZE;

/** 2つのマスに同時に猫を置けないとき true */
export function clashes(rooms: string, a: number, b: number): boolean {
  if (a === b) return false;
  const rowGap = Math.abs(rowOf(a) - rowOf(b));
  const colGap = Math.abs(colOf(a) - colOf(b));
  return (
    rowGap === 0 ||
    colGap === 0 ||
    (rowGap === 1 && colGap === 1) ||
    rooms[a] === rooms[b]
  );
}

/** ルールに反している猫のマス */
export function findClashes(rooms: string, cats: number[]): Set<number> {
  return new Set(cats.filter((a) => cats.some((b) => clashes(rooms, a, b))));
}

export function isSolved(rooms: string, cats: number[]): boolean {
  return cats.length === SIZE && findClashes(rooms, cats).size === 0;
}

/** 答えを limit 個まで探す。答えは行の順に並んだ猫のマス */
export function findSolutions(rooms: string, limit: number): number[][] {
  const solutions: number[][] = [];
  const cats: number[] = [];

  const placeRow = (row: number) => {
    if (row === SIZE) {
      solutions.push([...cats]);
      return;
    }
    for (let col = 0; col < SIZE && solutions.length < limit; col++) {
      const cell = row * SIZE + col;
      if (cats.some((cat) => clashes(rooms, cat, cell))) continue;
      cats.push(cell);
      placeRow(row + 1);
      cats.pop();
    }
  };

  placeRow(0);
  return solutions;
}

export type LogicResult = {
  solved: boolean;
  /** 使った中でいちばん難しい考え方。1：1つの列や部屋だけを見る、2〜4：2つ〜4つを組で見る */
  level: number;
  /** 考えを進めた回数 */
  steps: number;
  /** そのうち、1匹目の場所が決まるまでの回数 */
  opening: number;
};

type Unit = { kind: "row" | "col" | "room"; id: number; cells: number[] };

function combinations<T>(items: T[], count: number): T[][] {
  if (count === 0) return [[]];
  return items.flatMap((item, i) =>
    combinations(items.slice(i + 1), count - 1).map((rest) => [item, ...rest]),
  );
}

/** 仮置きをせず、人が使う考え方だけで解けるか調べる。maxLevel より難しい考え方は使わない */
export function solveByLogic(rooms: string, maxLevel = 4): LogicResult {
  const cells = Array.from({ length: CELL_COUNT }, (_, cell) => cell);
  const idOf = {
    row: rowOf,
    col: colOf,
    room: (cell: number) => Number(rooms[cell]),
  };
  const kinds = ["row", "col", "room"] as const;
  const units: Unit[] = kinds.flatMap((kind) =>
    Array.from({ length: SIZE }, (_, id) => ({
      kind,
      id,
      cells: cells.filter((cell) => idOf[kind](cell) === id),
    })),
  );

  const possible = new Set(cells);
  const cats = new Set<number>();
  let level = 1;
  let steps = 0;
  let opening = 0;

  const open = (unit: Unit) => unit.cells.filter((cell) => possible.has(cell));
  const unsolved = () =>
    units.filter((unit) => !unit.cells.some((cell) => cats.has(cell)));

  /** targets を候補から外す。1つでも外せたら true */
  const exclude = (targets: number[]) => {
    const removed = targets.filter((cell) => possible.delete(cell));
    return removed.length > 0;
  };

  // 猫が入れるマスが1つしかない行・列・部屋に、猫を置く
  const placeSingle = () => {
    for (const unit of unsolved()) {
      const candidates = open(unit);
      if (candidates.length !== 1) continue;
      const cat = candidates[0];
      cats.add(cat);
      exclude(cells.filter((cell) => clashes(rooms, cat, cell)));
      return true;
    }
    return false;
  };

  // 置くと、ある行・列・部屋に猫が入れなくなるマスを外す
  const excludeBlockers = () => {
    for (const unit of unsolved()) {
      const candidates = open(unit);
      if (candidates.length === 0) continue;
      const blockers = [...possible].filter(
        (cell) =>
          !candidates.includes(cell) &&
          candidates.every((other) => clashes(rooms, cell, other)),
      );
      if (exclude(blockers)) return true;
    }
    return false;
  };

  // 「2部屋の候補が2行に収まるなら、その2行にほかの部屋の猫は入らない」という考え方
  const excludeByGroup = (count: number) => {
    for (const from of kinds) {
      const sources = unsolved().filter((unit) => unit.kind === from);
      for (const to of kinds) {
        if (from === to) continue;
        for (const group of combinations(sources, count)) {
          const inside = new Set(group.flatMap(open));
          const targets = new Set([...inside].map(idOf[to]));
          if (targets.size !== count) continue;
          const outside = [...possible].filter(
            (cell) => targets.has(idOf[to](cell)) && !inside.has(cell),
          );
          if (exclude(outside)) return true;
        }
      }
    }
    return false;
  };

  while (cats.size < SIZE) {
    if (unsolved().some((unit) => open(unit).length === 0)) break;
    if (placeSingle() || excludeBlockers()) {
      steps++;
    } else {
      // やさしい考え方から順に試し、進んだところで止める
      const used = [2, 3, 4].find((count) => count <= maxLevel && excludeByGroup(count));
      if (used === undefined) break;
      steps++;
      level = Math.max(level, used);
    }
    if (cats.size === 0) opening = steps;
  }

  return { solved: isSolved(rooms, [...cats]), level, steps, opening };
}

export const MAX_STARS = 6;

/** 難しさの星（1〜6）。使う考え方の難しさに、1匹目がなかなか決まらない分を足す */
export function countStars({ level, opening }: LogicResult): number {
  return level + (opening >= 6 ? 1 : 0) + (opening >= 15 ? 1 : 0);
}
