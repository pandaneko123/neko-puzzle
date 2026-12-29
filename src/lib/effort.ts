// 解くのにかかる手間を測る処理。仮置きを重ねると調べる数が一気に増えるので、
// マスの集まりをビット（32マスずつの整数4つ）で持ち、solveByLogic の basicOnly と同じ順で速く解く。
import { clashes, countStars, sizeOf } from "./puzzle.ts";

const WORDS = 4;

type Board = {
  size: number;
  /** マスごとの、同時に猫を置けないマス */
  clash: Int32Array;
  /** 行・列・部屋ごとの、中のマス */
  units: Int32Array;
  /** マスごとの、行・列・部屋の番号 */
  unitsOf: number[][];
};

const addCell = (sets: Int32Array, index: number, cell: number) => {
  sets[index * WORDS + (cell >> 5)] |= 1 << (cell & 31);
};

function countBits(word: number): number {
  let count = 0;
  for (let rest = word; rest !== 0; rest &= rest - 1) count++;
  return count;
}

function prepare(rooms: string): Board {
  const size = sizeOf(rooms);
  const clash = new Int32Array(rooms.length * WORDS);
  const units = new Int32Array(size * 3 * WORDS);
  const unitsOf = [...rooms].map((room, cell) => [
    Math.floor(cell / size),
    size + (cell % size),
    size * 2 + Number(room),
  ]);
  for (let cell = 0; cell < rooms.length; cell++) {
    for (const unit of unitsOf[cell]) addCell(units, unit, cell);
    for (let other = 0; other < rooms.length; other++) {
      if (clashes(rooms, cell, other)) addCell(clash, cell, other);
    }
  }
  return { size, clash, units, unitsOf };
}

/** 仮置きしたあと、基本の考え方だけで進めるところまで進める */
function solveBasic({ size, clash, units, unitsOf }: Board, guesses: number[]) {
  const possible = new Int32Array(WORDS);
  unitsOf.forEach((_, cell) => addCell(possible, 0, cell));
  const filled = new Uint8Array(size * 3);
  let cats = 0;
  let steps = 0;

  const place = (cat: number) => {
    cats++;
    for (const unit of unitsOf[cat]) filled[unit] = 1;
    for (let w = 0; w < WORDS; w++) possible[w] &= ~clash[cat * WORDS + w];
  };
  const countOpen = (unit: number) => {
    let count = 0;
    for (let w = 0; w < WORDS; w++) count += countBits(possible[w] & units[unit * WORDS + w]);
    return count;
  };
  const open = (unit: number) => {
    const cells: number[] = [];
    for (let w = 0; w < WORDS; w++) {
      for (let rest = possible[w] & units[unit * WORDS + w]; rest !== 0; rest &= rest - 1) {
        cells.push(w * 32 + 31 - Math.clz32(rest & -rest));
      }
    }
    return cells;
  };

  /** 置くと、ある行・列・部屋に猫が入れなくなるマスを外す。1つでも外せたら true */
  const excludeBlockers = () => {
    for (let unit = 0; unit < filled.length; unit++) {
      if (filled[unit]) continue;
      const blockers = possible.slice();
      for (const cell of open(unit)) {
        for (let w = 0; w < WORDS; w++) blockers[w] &= clash[cell * WORDS + w];
      }
      if (blockers.every((word) => word === 0)) continue;
      for (let w = 0; w < WORDS; w++) possible[w] &= ~blockers[w];
      return true;
    }
    return false;
  };

  guesses.forEach(place);
  for (;;) {
    let single = -1;
    let stuck = false;
    for (let unit = 0; unit < filled.length && !stuck; unit++) {
      if (filled[unit]) continue;
      const count = countOpen(unit);
      if (count === 0) stuck = true;
      if (count === 1 && single === -1) single = unit;
    }
    if (stuck || cats === size) return { finished: true, steps, candidates: [] };
    if (single !== -1) place(open(single)[0]);
    else if (!excludeBlockers()) break;
    steps++;
  }
  const candidates = [...filled.keys()].filter((unit) => !filled[unit]).map(open);
  return { finished: false, steps, candidates };
}

/** 手間が limit 以上とわかったら、途中でやめて Infinity を返す */
function measure(board: Board, depth: number, guesses: number[], limit: number): number {
  const { finished, steps, candidates } = solveBasic(board, guesses);
  if (finished) return steps;
  if (guesses.length === depth) return Infinity;

  // 仮置きしたあとに進めた手数も、やり直しになるので数える
  const own = guesses.length > 0 ? steps : 0;
  // 同じマスは行・列・部屋の3回出てくるので、最後まで測れた手間を使い回す
  const known = new Map<number, number>();
  let best = Infinity;
  for (const cells of candidates.sort((a, b) => a.length - b.length)) {
    const max = Math.min(best, limit - own);
    let sum = 0;
    for (const cell of cells) {
      let effort = known.get(cell);
      if (effort === undefined) {
        effort = measure(board, depth, [...guesses, cell], max - sum);
        if (effort < max - sum) known.set(cell, effort);
      }
      sum += effort;
      if (sum >= max) break;
    }
    if (sum < max) best = sum;
  }
  return own + best;
}

/**
 * 解くのにかかる手間。基本の考え方で解けるなら、その手数。
 * 解けないなら、1か所を選んで候補を全部仮置きしたときの手数の合計（いちばん少なく済む場所で数える）。
 * 仮置きを depth か所まで重ねても解けなければ Infinity
 */
export const measureEffort = (rooms: string, depth = 1): number =>
  measure(prepare(rooms), depth, [], Infinity);

/** 難しさの星と、同じ星の中で比べるための手間。星6は仮置きを2か所、星7は3か所まで重ねて数える */
export function rate(rooms: string): { stars: number; effort: number } {
  const single = measureEffort(rooms);
  if (single < Infinity) return { stars: countStars(single), effort: single };
  const double = measureEffort(rooms, 2);
  return {
    stars: countStars(single, double),
    effort: double < Infinity ? double : measureEffort(rooms, 3),
  };
}
