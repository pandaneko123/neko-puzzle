// 「おさんぽ猫」の問題を、PLAN に足りない分だけ作り、src/data/walks.json に加えて、星、置き方の数の順に並べ直す。
// 公開した問題は、遊んだ人の記録が使えなくなるので、作り直さない。
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { sizeOf } from "../src/lib/puzzle.ts";
import { KINDS, parsePuzzle, walk, type Puzzle } from "../src/lib/walk.ts";
import { countLayouts, countTreads, findAnswers, fitsLevel } from "../src/lib/walk-solve.ts";

const SEED = 20270102;
/** 1問を選ぶために作り比べる数 */
const TRIES = 12;
/** 座布団が少ないと、違う歩き方がそれほどないので、この回数であきらめる */
const DRAFTS_MAX = 2_000_000;
/** 見ていて長すぎない歩数 */
const STEPS_MAX = 32;
// その星、広さ、座布団の枚数の問題を、全部で count 問にする。flips は、裏返る座布団の枚数の範囲
type Plan = { stars: number; size: number; cushions: number; count: number; flips?: [number, number] };
const PLAN: Plan[] = [
  { stars: 0, size: 5, cushions: 1, count: 2 },
  { stars: 0, size: 5, cushions: 2, count: 3 },
  { stars: 1, size: 5, cushions: 2, count: 2 },
  { stars: 1, size: 5, cushions: 3, count: 3 },
  { stars: 2, size: 5, cushions: 3, count: 2 },
  { stars: 2, size: 5, cushions: 4, count: 3 },
  { stars: 3, size: 5, cushions: 4, count: 5 },
  { stars: 4, size: 6, cushions: 5, count: 3 },
  { stars: 4, size: 6, cushions: 6, count: 2 },
  { stars: 5, size: 5, cushions: 4, count: 2, flips: [1, 2] },
  { stars: 5, size: 6, cushions: 4, count: 1, flips: [1, 2] },
  { stars: 5, size: 6, cushions: 5, count: 2, flips: [1, 2] },
  { stars: 6, size: 6, cushions: 3, count: 2 },
  { stars: 6, size: 6, cushions: 4, count: 3 },
  { stars: 7, size: 6, cushions: 3, count: 1, flips: [1, 1] },
  { stars: 7, size: 6, cushions: 4, count: 2, flips: [1, 2] },
  { stars: 7, size: 6, cushions: 5, count: 2, flips: [1, 2] },
];

let state = 0;
/** 0以上1未満の乱数（mulberry32） */
function random(): number {
  state = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const int = (count: number) => Math.floor(random() * count);
const between = (min: number, max: number) => min + int(max - min + 1);
const pick = <T>(items: readonly T[]): T => items[int(items.length)];
function shuffle<T>(items: Iterable<T>): T[] {
  const list = [...items];
  for (let i = list.length - 1; i > 0; i--) {
    const j = int(i + 1);
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

type Made = { text: string; answer: string };

/** 座布団をでたらめに置いて猫を歩かせ、通った道の途中を家にする。answer は、そのときの置き方 */
function draft({ stars, size, cushions, flips = [0, 0] }: Plan): Made | null {
  const flipCount = between(...flips);
  const kinds = Array.from({ length: cushions }, (_, i) => pick(i < flipCount ? "rl".split("") : ["R", "L"]));
  const cells = shuffle(Array(size * size).keys());
  const layout = Array<string>(size * size).fill(".");
  for (const kind of kinds) layout[cells.pop()!] = kind;
  const starts = Array.from({ length: stars >= 6 ? 2 : 1 }, () => ({ start: cells.pop()!, dir: int(4) }));

  // 家がない町を、町のはしにぶつかるまで歩かせる
  const empty: Puzzle = {
    board: ".".repeat(size * size),
    cats: starts.map((cat) => ({ ...cat, home: -1 })),
    fish: [-1],
    stock: "",
  };
  const { scenes } = walk(empty, layout.join(""));
  const routes = starts.map((_, i) => scenes.slice(1).map(({ cats }) => cats[i].cell));
  const homes: number[] = [];
  for (const [i, route] of routes.entries()) {
    const spots = [...new Set(route)].filter(
      (cell) =>
        layout[cell] === "." &&
        !starts.some(({ start }) => start === cell) &&
        !routes.some((other, j) => i !== j && other.includes(cell)),
    );
    if (spots.length === 0) return null;
    // 短い散歩ばかりにならないよう、後ろの方から選ぶ
    homes.push(pick(spots.slice(-4)));
  }

  const passed = new Set(routes.flatMap((route, i) => route.slice(0, route.indexOf(homes[i]))));
  const isFree = (cell: number) =>
    layout[cell] === "." && !homes.includes(cell) && !starts.some(({ start }) => start === cell);
  const roads = shuffle(passed).filter(isFree);
  const others = shuffle(Array(size * size).keys()).filter((cell) => isFree(cell) && !passed.has(cell));
  const fishCount = size === 5 ? between(stars === 0 ? 1 : 2, 3) : between(2, 4);
  if (roads.length < fishCount) return null;

  const board = Array<string>(size * size).fill(".");
  for (const cell of roads.slice(0, fishCount)) board[cell] = "f";
  for (const cell of others.slice(0, size === 5 ? between(2, 5) : between(3, 8))) board[cell] = "x";
  for (const [i, { start, dir }] of starts.entries()) {
    board[start] = ["urdl", "URDL"][i][dir];
    board[homes[i]] = "hH"[i];
  }
  const stock = kinds.toSorted((a, b) => KINDS.indexOf(a) - KINDS.indexOf(b)).join("");
  return { text: `${board.join("")}_${stock}`, answer: layout.join("") };
}

/** 右回りに90度回す。turn が false なら、左右を裏返す */
function remap(text: string, turn: boolean): string {
  const [board, stock] = text.split("_");
  const size = sizeOf(board);
  const marks = turn ? { u: "r", r: "d", d: "l", l: "u" } : { u: "u", d: "d", r: "l", l: "r" };
  const swap = (mark: string) => {
    const next = marks[mark.toLowerCase() as keyof typeof marks];
    return !next ? mark : mark === mark.toLowerCase() ? next : next.toUpperCase();
  };
  const cells = Array.from(board, (_, cell) => {
    const [row, col] = [Math.floor(cell / size), cell % size];
    return swap(board[turn ? (size - 1 - col) * size + row : row * size + size - 1 - col]);
  });
  const kinds = turn ? [...stock] : [...stock].map(swap);
  return `${cells.join("")}_${kinds.sort((a, b) => KINDS.indexOf(a) - KINDS.indexOf(b)).join("")}`;
}

/** 回した形と裏返した形、白猫と黒猫を入れかえた形を区別しない名前 */
function shapeOf(text: string): string {
  const names: string[] = [];
  for (let i = 0; i < 8; i++) {
    const [board, stock] = text.split("_");
    const swapped = board.replace(/[urdlh]/gi, (mark) =>
      mark === mark.toLowerCase() ? mark.toUpperCase() : mark.toLowerCase(),
    );
    names.push(text, `${swapped}_${stock}`);
    text = remap(text, i !== 3);
  }
  return names.sort()[0];
}

/** 猫の歩き方の名前。木や魚の場所だけが違う問題を、何度も出さないために使う */
function wayOf({ text, answer }: Made): string {
  const routes = walk(parsePuzzle(text), answer).scenes;
  const names = routes[0].cats.map((_, i) => {
    const turns = routes.slice(1).map(({ cats }, step) => (cats[i].dir - routes[step].cats[i].dir + 4) % 4);
    return [turns, turns.map((turn) => (4 - turn) % 4)].map((list) => list.join(""));
  });
  return [0, 1].map((side) => names.map((name) => name[side]).sort().join()).sort()[0];
}

type Walk = { board: string; stars: number };
const file = new URL("../src/data/walks.json", import.meta.url);
const walks: Walk[] = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : [];
const shapes = new Set(walks.map(({ board }) => shapeOf(board)));
const ways = new Set(
  walks.map(({ board }) => wayOf({ text: board, answer: findAnswers(parsePuzzle(board))[0] })),
);

for (const plan of PLAN) {
  const { stars, size, cushions, count } = plan;
  const lacking =
    count -
    walks.filter((other) => {
      const { board, stock } = parsePuzzle(other.board);
      return other.stars === stars && sizeOf(board) === size && stock.length === cushions;
    }).length;
  if (lacking <= 0) continue;
  state = SEED + walks.length * 1009;

  const pool = new Map<string, Made & { value: number }>();
  let tried = 0;
  while (pool.size < lacking || (pool.size < lacking * TRIES && tried < DRAFTS_MAX)) {
    tried++;
    const made = draft(plan);
    if (!made || !fitsLevel(made.text, made.answer, stars)) continue;
    const puzzle = parsePuzzle(made.text);
    const { scenes, end } = walk(puzzle, made.answer);
    if (end !== "clear" || scenes.length - 1 > STEPS_MAX) continue;
    const way = wayOf(made);
    if (ways.has(way) || pool.has(way) || shapes.has(shapeOf(made.text))) continue;
    // ほかの解き方があると、座布団が余ることもあるので、答えが1つだけのものを使う
    if (findAnswers(puzzle).length !== 1) continue;
    // 同じ座布団を何度もふみ、2匹でふみ合い、よく歩く問題ほどよい。入門は短いほどよい
    const treads = countTreads(puzzle, made.answer);
    const again = treads.reduce((sum, { times }) => sum + times - 1, 0);
    const shared = treads.filter(({ cats }) => cats.size === 2).length;
    const steps = scenes.length - 1;
    pool.set(way, { ...made, value: stars === 0 ? -steps : 4 * again + 4 * shared + steps });
  }

  // 座布団の組み合わせが偏らないよう、まだ選んでいない組み合わせを先に選ぶ
  const rest = [...pool].sort(([, a], [, b]) => b.value - a.value);
  const used: Record<string, number> = {};
  for (let i = 0; i < lacking; i++) {
    const usedOf = ([, { text }]: (typeof rest)[number]) => used[parsePuzzle(text).stock] ?? 0;
    const fewest = Math.min(...rest.map(usedOf));
    const [[way, { text, answer }]] = rest.splice(rest.findIndex((item) => usedOf(item) === fewest), 1);
    const puzzle = parsePuzzle(text);
    used[puzzle.stock] = (used[puzzle.stock] ?? 0) + 1;
    ways.add(way);
    shapes.add(shapeOf(text));
    walks.push({ board: text, stars });
    console.log(
      `追加 星${stars} ${text} 答え${answer} ${walk(puzzle, answer).scenes.length - 1}歩 置き方${countLayouts(puzzle)}通り（${tried}回試した）`,
    );
  }
}

const sorted = walks
  .map((item) => ({ item, layouts: countLayouts(parsePuzzle(item.board)) }))
  .sort((a, b) => a.item.stars - b.item.stars || a.layouts - b.layouts)
  .map(({ item }) => item);
writeFileSync(file, JSON.stringify(sorted, null, 2) + "\n");
console.log(`${sorted.length}問`);
