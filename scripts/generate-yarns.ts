// 「毛糸つなぎ」の問題を、PLAN と BIG_PLAN に足りない分だけ作り、src/data/yarns.json に加えて、星、大きさ、組の数の順に並べ直す。
// 公開した問題は、遊んだ人の記録が使えなくなるので、作り直さない。
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { colOf, rowOf, sizeOf } from "../src/lib/puzzle.ts";
import { boardOf, neighbors, pairsOf, yarnStars, type Pair, type Yarn } from "../src/lib/yarn.ts";
import { countAnswers, measureEffort } from "../src/lib/yarn-solve.ts";

const SEED = 20261230;
// その大きさと星の問題を、全部で count 問にする。pairs は組の数の上限で、少ないほど遠回りが増える
const PLAN: { size: number; stars: number; count: number; pairs: number }[] = [
  { size: 5, stars: 0, count: 5, pairs: 5 },
  { size: 6, stars: 1, count: 5, pairs: 5 },
  { size: 6, stars: 2, count: 3, pairs: 4 },
  { size: 7, stars: 2, count: 2, pairs: 6 },
  { size: 7, stars: 3, count: 5, pairs: 6 },
  { size: 7, stars: 4, count: 3, pairs: 5 },
  { size: 8, stars: 4, count: 2, pairs: 7 },
  { size: 7, stars: 5, count: 1, pairs: 5 },
  { size: 8, stars: 5, count: 4, pairs: 7 },
  { size: 8, stars: 6, count: 5, pairs: 7 },
  { size: 8, stars: 7, count: 5, pairs: 6 },
];
// 9×9からは、大きさで星が決まる。組がちょうど pairs 組で、遠回りするマスが detour 以上の問題を、全部で count 問にする。
// 遠回りが少ないと、見た感じでつなげてしまう
const BIG_PLAN: { size: number; pairs: number; count: number; detour: number }[] = [
  { size: 9, pairs: 8, count: 2, detour: 32 },
  { size: 9, pairs: 7, count: 2, detour: 34 },
  { size: 9, pairs: 6, count: 1, detour: 36 },
  { size: 10, pairs: 9, count: 3, detour: 36 },
  { size: 10, pairs: 8, count: 2, detour: 40 },
];

let state = 0;
/** 0以上1未満の乱数（mulberry32） */
function random(): number {
  state = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const shuffle = <T>(items: T[]): T[] =>
  items
    .map((item) => ({ item, key: random() }))
    .sort((a, b) => a.key - b.key)
    .map(({ item }) => item);

/** 端どうしがとなり合う道を、でたらめな順につなぐ。遠回りにならないよう、ほかの所でも触れ合う道はつながない */
function joinPaths(size: number, paths: number[][]): number[][] {
  const joined = paths.map((path) => [...path]);
  const ownerOf: number[][] = [];
  for (const path of joined) for (const cell of path) ownerOf[cell] = path;
  const isEnd = (path: number[], cell: number) => path[0] === cell || path.at(-1) === cell;
  const borders = ownerOf.flatMap((_, a) =>
    neighbors(size, a).flatMap((b) => (a < b ? [[a, b]] : [])),
  );
  for (const [a, b] of shuffle(borders)) {
    const [from, to] = [ownerOf[a], ownerOf[b]];
    if (from === to || !isEnd(from, a) || !isEnd(to, b)) continue;
    const touches = from.flatMap((cell) => neighbors(size, cell)).filter((cell) => ownerOf[cell] === to);
    if (touches.length !== 1) continue;
    if (from.at(-1) !== a) from.reverse();
    if (to[0] !== b) to.reverse();
    from.push(...to);
    for (const cell of to) ownerOf[cell] = from;
    to.length = 0;
  }
  return joined.filter((path) => path.length > 0);
}

/** 全部のマスを、短すぎない道に分ける。一部を崩してつなぎ直すことを、道が少なくなるまで繰り返す */
function* splitBoard(size: number, maxPairs: number): Generator<number[][]> {
  const shortest = size === 5 ? 3 : size <= 8 ? 4 : 5;
  const costOf = (paths: number[][]) =>
    paths.reduce((sum, { length }) => sum + (length < shortest ? 10 - 2 * length : 1), 0);
  let paths = joinPaths(size, Array.from({ length: size * size }, (_, cell) => [cell]));
  for (;;) {
    const center = Math.floor(random() * size * size);
    const area = [center, ...neighbors(size, center)];
    const next = joinPaths(
      size,
      paths.flatMap((path) => {
        if (!path.some((cell) => area.includes(cell))) return [path];
        if (random() < 0.5) return path.map((cell) => [cell]);
        const half = path.length >> 1;
        return [path.slice(0, half), path.slice(half)].filter(({ length }) => length > 0);
      }),
    );
    const worse = costOf(next) - costOf(paths);
    if (worse > 0 && random() >= Math.exp(-worse / 0.8)) continue;
    paths = next;
    if (paths.length <= maxPairs && paths.every(({ length }) => length >= shortest)) yield paths;
  }
}

/** 回した形と裏返した形、組の順番と向きを区別しない名前 */
function shapeOf(board: string): string {
  const size = sizeOf(board);
  const turn = (cell: number) => (cell % size) * size + (size - 1 - Math.floor(cell / size));
  const flip = (cell: number) => Math.floor(cell / size) * size + (size - 1 - (cell % size));
  const names: string[] = [];
  let pairs: number[][] = pairsOf(board);
  for (let i = 0; i < 8; i++) {
    names.push(pairs.map((pair) => pair.toSorted((a, b) => a - b).join("-")).sort().join());
    pairs = pairs.map((pair) => pair.map(i === 3 ? flip : turn));
  }
  return names.sort()[0];
}

/** 猫と毛糸玉を最短でつなぐより、余分に通るマスの数。全部のマスが埋まるので、答えを見なくてもわかる */
function detourOf(board: string): number {
  const size = sizeOf(board);
  return pairsOf(board).reduce(
    (rest, [a, b]) =>
      rest - 1 - Math.abs(rowOf(a, size) - rowOf(b, size)) - Math.abs(colOf(a, size) - colOf(b, size)),
    size * size,
  );
}

const file = new URL("../src/data/yarns.json", import.meta.url);
const yarns: Yarn[] = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : [];
const shapes = new Set(yarns.map(({ board }) => shapeOf(board)));

/** 答えが1つだけで、check を通る問題を1問作って加える */
function addYarn(size: number, maxPairs: number, check: (board: string) => Yarn | null) {
  state = SEED + yarns.length * 1009;
  for (const paths of splitBoard(size, maxPairs)) {
    // 猫と毛糸玉のどちらが先かを、でたらめに決める
    const pairs = shuffle(paths).map((path): Pair => {
      const ends: Pair = [path[0], path.at(-1)!];
      return random() < 0.5 ? ends : [ends[1], ends[0]];
    });
    const board = boardOf(size, pairs);
    if (shapes.has(shapeOf(board))) continue;
    const yarn = check(board);
    if (!yarn) continue;
    shapes.add(shapeOf(board));
    yarns.push(yarn);
    console.log(`追加 ${size}×${size} 星${yarnStars(yarn)} ${pairs.length}組 手間${yarn.effort ?? "なし"} 遠回り${detourOf(board)}`);
    return;
  }
}

for (const { size, stars, count, pairs } of PLAN) {
  const lacking = () =>
    count - yarns.filter((yarn) => sizeOf(yarn.board) === size && yarnStars(yarn) === stars).length;
  while (lacking() > 0) {
    addYarn(size, pairs, (board) => {
      if (countAnswers(board) !== 1) return null;
      const yarn = { board, effort: measureEffort(board) };
      return yarnStars(yarn) === stars ? yarn : null;
    });
  }
}
for (const { size, pairs, count, detour } of BIG_PLAN) {
  const lacking = () =>
    count - yarns.filter(({ board }) => sizeOf(board) === size && pairsOf(board).length === pairs).length;
  while (lacking() > 0) {
    addYarn(size, pairs, (board) =>
      pairsOf(board).length === pairs && detourOf(board) >= detour && countAnswers(board) === 1
        ? { board }
        : null,
    );
  }
}

// 順番に解いたとき、大きさや組の数が行ったり来たりしないよう、手間は最後に比べる。
// 9×9からは、組が少ないほど1本が長くて難しいので、組が多い順にする
const sorted = yarns.toSorted((a, b) => {
  const pairs = pairsOf(a.board).length - pairsOf(b.board).length;
  return (
    yarnStars(a) - yarnStars(b) ||
    sizeOf(a.board) - sizeOf(b.board) ||
    (sizeOf(a.board) > 8 ? -pairs : pairs) ||
    (a.effort ?? 0) - (b.effort ?? 0)
  );
});
writeFileSync(file, JSON.stringify(sorted, null, 2) + "\n");
console.log(`${sorted.length}問`);
