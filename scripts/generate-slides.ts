// 「すべる猫」の問題を、PLAN に足りない分だけ作り、src/data/slides.json に加えて、やさしい順に並べ直す。
// 公開した問題は、遊んだ人の記録が使えなくなるので、作り直さない。
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { sizeOf } from "../src/lib/puzzle.ts";
import { slideStars } from "../src/lib/slide.ts";
import { CRACKS_MAX, chanceOf, solve, type Solution } from "../src/lib/slide-solve.ts";

const SEED = 20261230;
/** 1問を選ぶために作り比べる数 */
const TRIES = 8;
/** 小さい盤面では、違う解き方がそれほど見つからないので、この回数であきらめる */
const GROWS_MAX = 1500;
/** 場面がこれより多い盤面は、調べるのに時間がかかるので使わない */
const SCENES_MAX = 5000;
/** 星（0は入門）ごとの、育てるときに目指す chance */
const AIMS = [0.55, 0.28, 0.14, 0.07, 0.032, 0.013, 0.004, 0.001];
type Plan = { size: number; stars: number; count: number; moves: [number, number] };
// その大きさと星の問題を、全部で count 問にする。moves は最短の手数の範囲
const PLAN: Plan[] = [
  { size: 5, stars: 0, count: 5, moves: [3, 6] },
  { size: 5, stars: 1, count: 5, moves: [4, 8] },
  { size: 5, stars: 2, count: 2, moves: [5, 9] },
  { size: 6, stars: 2, count: 3, moves: [5, 9] },
  { size: 6, stars: 3, count: 5, moves: [6, 11] },
  { size: 6, stars: 4, count: 3, moves: [7, 13] },
  { size: 7, stars: 4, count: 2, moves: [7, 13] },
  { size: 7, stars: 5, count: 5, moves: [8, 15] },
  { size: 7, stars: 6, count: 3, moves: [9, 17] },
  { size: 8, stars: 6, count: 2, moves: [9, 17] },
  { size: 8, stars: 7, count: 5, moves: [10, 20] },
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
const countMarks = (board: string, marks: string) => [...board].filter((mark) => marks.includes(mark)).length;
const replace = (board: string, cell: number, mark: string) =>
  board.slice(0, cell) + mark + board.slice(cell + 1);

type Study = {
  board: string;
  solution: Solution;
  chance: number;
  /** 氷が割れるせいで増える手数 */
  detour: number;
  /** 最短の道の途中で、選ぶ向きを間違えると解けなくなる所の数 */
  forks: number;
  value: number;
};

/** 盤面の面白さを value で表す。回り道と、取り返しのつかない分かれ道が多く、物が少ないほど高い */
function study(board: string, { stars, moves: [least, most] }: Plan): Study | null {
  if (countMarks(board, "t") > CRACKS_MAX) return null;
  const solution = solve(board, SCENES_MAX);
  if (!solution || solution.moves > most) return null;
  const { moves, path, start, exits, falls, rest } = solution;
  const detour = moves - solve(board.replaceAll("t", "."))!.moves;
  let [forks, edges, plains] = [0, 0, 0];
  let scene = start;
  for (const direction of path) {
    const out = exits.get(scene)!;
    const next = out.find((exit) => exit.direction === direction)!.scene;
    const isFork = out.some((exit) => !rest.has(exit.scene));
    if (isFork) forks++;
    if (falls.has(scene)) edges++;
    if (!isFork && !falls.has(scene)) plains++;
    scene = next;
  }
  const chance = chanceOf(solution);
  const value =
    2 * Math.min(detour, 6) + 1.5 * forks + 0.5 * edges - 1.5 * plains -
    0.4 * countMarks(board, "xt") - 0.005 * exits.size + 3 * Math.min(moves - least, 0) + (detour > 0 ? 3 : 0) -
    2 * Math.abs(Math.log2(Math.max(chance, 1e-5) / AIMS[stars]));
  return { board, solution, chance, detour, forks, value };
}

/** なくても、手数も難しさもほとんど変わらない物を、1つ取りのぞく。そういう物がなければ null */
function trim({ board, solution, chance }: Study, plan: Plan): Study | null {
  for (let cell = 0; cell < board.length; cell++) {
    if (!"xt".includes(board[cell])) continue;
    const next = study(replace(board, cell, "."), plan);
    if (next?.solution.moves === solution.moves && next.chance < chance * 1.25 + 0.001) return next;
  }
  return null;
}

/** でたらめな盤面を、1か所ずつ変えながら面白くしていく。初めのうちは、つまらなくなる変え方も受け入れる */
function grow(plan: Plan): Study | null {
  const { size, stars, moves } = plan;
  let best: Study | null = null;
  while (!best) {
    const cells = Array<string>(size * size).fill(".");
    const marks = "x".repeat(2 + int(size)) + "t".repeat(1 + int(size - 1)) + "cf";
    for (const mark of marks) {
      let cell = int(cells.length);
      while (cells[cell] !== ".") cell = int(cells.length);
      cells[cell] = mark;
    }
    best = study(cells.join(""), plan);
  }
  let now = best;
  const steps = size * size * 60;
  for (let left = steps; left > 0; left--) {
    const cells = [...now.board];
    const [a, b] = [int(cells.length), int(cells.length)];
    if (random() < 0.5) [cells[a], cells[b]] = [cells[b], cells[a]];
    else if (".xt".includes(cells[a])) cells[a] = ".xt"[int(3)];
    const board = cells.join("");
    if (board === now.board) continue;
    const next = study(board, plan);
    if (!next || random() >= Math.exp((next.value - now.value) / ((2 * left) / steps))) continue;
    now = next;
    if (now.value > best.value) best = now;
  }
  for (let next: Study | null = best; next; next = trim(best, plan)) best = next;
  const isGood =
    slideStars(best.chance) === stars && best.solution.moves >= moves[0] && best.detour >= 1;
  return isGood ? best : null;
}

/** 最短の解き方の名前。回したり裏返したりすると同じになる解き方は、区別しない */
function wayOf(path: string): string {
  const names: string[] = [];
  let way = path;
  const remap = (to: Record<string, string>) => [...way].map((direction) => to[direction]).join("");
  for (let i = 0; i < 8; i++) {
    names.push(way);
    way = remap(i === 3 ? { u: "u", d: "d", l: "r", r: "l" } : { u: "r", r: "d", d: "l", l: "u" });
  }
  return names.sort()[0];
}

type Slide = { board: string; chance: number };
const file = new URL("../src/data/slides.json", import.meta.url);
const slides: Slide[] = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : [];
const ways = new Set(slides.map(({ board }) => wayOf(solve(board)!.path)));

for (const plan of PLAN) {
  const { size, stars, count } = plan;
  const isSame = ({ board, chance }: Slide) => sizeOf(board) === size && slideStars(chance) === stars;
  const lacking = count - slides.filter(isSame).length;
  if (lacking <= 0) continue;
  state = SEED + slides.length * 1009;
  const pool = new Map<string, Study>();
  let tried = 0;
  while (pool.size < lacking || (pool.size < lacking * TRIES && tried < GROWS_MAX)) {
    tried++;
    const made = grow(plan);
    if (!made) continue;
    const way = wayOf(made.solution.path);
    if (!ways.has(way) && made.value > (pool.get(way)?.value ?? -Infinity)) pool.set(way, made);
  }
  const picked = [...pool].sort(([, a], [, b]) => b.value - a.value).slice(0, lacking);
  for (const [way, { board, chance, solution, detour, forks }] of picked) {
    ways.add(way);
    slides.push({ board, chance });
    console.log(
      `追加 ${size}×${size} 星${stars} 割合${(chance * 100).toFixed(2)}% 最短${solution.moves}手 回り道${detour} 分かれ道${forks}（${tried}回試した）`,
    );
  }
}

const sorted = slides.toSorted(
  (a, b) =>
    slideStars(a.chance) - slideStars(b.chance) ||
    sizeOf(a.board) - sizeOf(b.board) ||
    b.chance - a.chance,
);
writeFileSync(file, JSON.stringify(sorted, null, 2) + "\n");
console.log(`${sorted.length}問`);
