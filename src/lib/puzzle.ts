// パズルのルール・解く処理。画面には依存しない。
// 盤面は一辺 size マス（4〜10）で、部屋と猫の数も size。マスは左上から右へ 0 から順の番号で表す。
// 部屋の配置（rooms）は、各マスの部屋番号（0 から size-1）を並べた文字列。

export const MAX_SIZE = 10;

export const sizeOf = (rooms: string) => Math.sqrt(rooms.length);
export const rowOf = (cell: number, size: number) => Math.floor(cell / size);
export const colOf = (cell: number, size: number) => cell % size;

/** 2つのマスに同時に猫を置けないとき true */
export function clashes(rooms: string, a: number, b: number): boolean {
  if (a === b) return false;
  const size = sizeOf(rooms);
  const rowGap = Math.abs(rowOf(a, size) - rowOf(b, size));
  const colGap = Math.abs(colOf(a, size) - colOf(b, size));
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

/** 自動で✕を付けるマス。猫の縦と横の全部と、斜めの隣。同じ部屋のマスは、自分で考えるところとして残す */
export function findAutoCrosses(size: number, cats: number[]): Set<number> {
  const cells = Array.from({ length: size * size }, (_, cell) => cell);
  return new Set(
    cells.filter(
      (cell) =>
        !cats.includes(cell) &&
        cats.some((cat) => {
          const rowGap = Math.abs(rowOf(cell, size) - rowOf(cat, size));
          const colGap = Math.abs(colOf(cell, size) - colOf(cat, size));
          return rowGap === 0 || colGap === 0 || (rowGap === 1 && colGap === 1);
        }),
    ),
  );
}

export function isSolved(rooms: string, cats: number[]): boolean {
  return cats.length === sizeOf(rooms) && findClashes(rooms, cats).size === 0;
}

/** 答えを limit 個まで探す。答えは行の順に並んだ猫のマス */
export function findSolutions(rooms: string, limit: number): number[][] {
  const size = sizeOf(rooms);
  const solutions: number[][] = [];
  const cats: number[] = [];

  const placeRow = (row: number) => {
    if (row === size) {
      solutions.push([...cats]);
      return;
    }
    for (let col = 0; col < size && solutions.length < limit; col++) {
      const cell = row * size + col;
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
  /** 猫が入れない行・列・部屋ができた。仮置きが間違っていたとわかる */
  contradiction: boolean;
  /** 考えを進めた回数 */
  steps: number;
  /** まだ猫がいない行・列・部屋ごとの、猫が入れるマス */
  candidates: number[][];
};

type Unit = { kind: "row" | "col" | "room"; id: number; cells: number[] };

function combinations<T>(items: T[], count: number): T[][] {
  if (count === 0) return [[]];
  return items.flatMap((item, i) =>
    combinations(items.slice(i + 1), count - 1).map((rest) => [item, ...rest]),
  );
}

type LogicOptions = {
  /** 1つの行・列・部屋だけを見る、基本の考え方しか使わない */
  basicOnly?: boolean;
  /** 最初に猫を仮置きするマス */
  guesses?: number[];
};

/** 人が使う考え方だけで解けるか調べる */
export function solveByLogic(
  rooms: string,
  { basicOnly = false, guesses = [] }: LogicOptions = {},
): LogicResult {
  const size = sizeOf(rooms);
  const cells = Array.from({ length: rooms.length }, (_, cell) => cell);
  const idOf = {
    row: (cell: number) => rowOf(cell, size),
    col: (cell: number) => colOf(cell, size),
    room: (cell: number) => Number(rooms[cell]),
  };
  const kinds = ["row", "col", "room"] as const;
  const units: Unit[] = kinds.flatMap((kind) =>
    Array.from({ length: size }, (_, id) => ({
      kind,
      id,
      cells: cells.filter((cell) => idOf[kind](cell) === id),
    })),
  );

  const possible = new Set(cells);
  const cats = new Set<number>();
  let steps = 0;

  const open = (unit: Unit) => unit.cells.filter((cell) => possible.has(cell));
  const unsolved = () =>
    units.filter((unit) => !unit.cells.some((cell) => cats.has(cell)));

  /** targets を候補から外す。1つでも外せたら true */
  const exclude = (targets: number[]) => {
    const removed = targets.filter((cell) => possible.delete(cell));
    return removed.length > 0;
  };

  const place = (cat: number) => {
    cats.add(cat);
    exclude(cells.filter((cell) => clashes(rooms, cat, cell)));
  };

  // 猫が入れるマスが1つしかない行・列・部屋に、猫を置く
  const placeSingle = () => {
    for (const unit of unsolved()) {
      const candidates = open(unit);
      if (candidates.length !== 1) continue;
      place(candidates[0]);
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

  const isStuck = () => unsolved().some((unit) => open(unit).length === 0);

  guesses.forEach(place);
  while (cats.size < size && !isStuck()) {
    // やさしい考え方から順に試し、進んだところで止める
    const moved =
      placeSingle() ||
      excludeBlockers() ||
      (!basicOnly && [2, 3, 4].some((count) => excludeByGroup(count)));
    if (!moved) break;
    steps++;
  }

  return {
    solved: isSolved(rooms, [...cats]),
    contradiction: isStuck(),
    steps,
    candidates: unsolved().map(open),
  };
}

/**
 * 解くのにかかる手間。基本の考え方で解けるなら、その手数。
 * 解けないなら、1か所を選んで候補を全部仮置きしたときの手数の合計（いちばん少なく済む場所で数える）。
 * 仮置きを depth か所まで重ねても解けなければ Infinity
 */
export function measureEffort(rooms: string, depth = 1, guesses: number[] = []): number {
  const { solved, contradiction, steps, candidates } = solveByLogic(rooms, {
    basicOnly: true,
    guesses,
  });
  if (solved || contradiction) return steps;
  if (guesses.length === depth) return Infinity;

  const efforts = candidates.map((cells) => {
    let sum = 0;
    for (const cell of cells) {
      sum += measureEffort(rooms, depth, [...guesses, cell]);
      if (sum === Infinity) break;
    }
    return sum;
  });
  // 仮置きしたあとに進めた手数も、やり直しになるので数える
  return (guesses.length > 0 ? steps : 0) + Math.min(...efforts);
}

export const MAX_STARS = 6;
/** 入門（星0）と星1〜4の、手間の上限 */
const STAR_LIMITS = [7, 11, 16, 22, 30];

/** 難しさの星（1〜6）。0は入門 */
export function countStars(effort: number): number {
  if (effort === Infinity) return MAX_STARS;
  const stars = STAR_LIMITS.findIndex((limit) => effort <= limit);
  return stars === -1 ? STAR_LIMITS.length : stars;
}

/** 一覧に出す難しさ */
export const starLabel = (stars: number) => (stars === 0 ? "入門" : "★".repeat(stars));
