// 「おさんぽ猫」の盤面の絵（SVG）。1マスを60×60で描く。物の絵は、どれもマスの真ん中を原点にする。
import { colOf, rowOf, sizeOf } from "./puzzle";
import { isFlipping, parsePuzzle, walk, type Puzzle, type Scene } from "./walk";

export const CELL = 60;
const INK = "#3b2a22";
const EDGE = `stroke="${INK}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"`;

type Look = { fur: string; mark: string; line: string; eye: string; roof: string; trail: string };
/** 白猫と黒猫。家の屋根と足あとの色も、猫ごとに変える */
const LOOKS: Look[] = [
  { fur: "#fff", mark: "#cfc4ba", line: INK, eye: INK, roof: "#c8473f", trail: "#b5652b" },
  { fur: "#625c59", mark: "#47423f", line: "#f3e9dc", eye: "#ffe08a", roof: "#40598f", trail: "#40598f" },
];

export const centerOf = (cell: number, size: number): [x: number, y: number] => [
  (colOf(cell, size) + 0.5) * CELL,
  (rowOf(cell, size) + 0.5) * CELL,
];
const at = (cell: number, size: number, art: string) =>
  `<g transform="translate(${centerOf(cell, size).join(" ")})">${art}</g>`;

/** 座布団。色だけでなく、矢印と「右」「左」の字でも見分ける。裏返る座布団は、角をめくって裏の色を見せる */
export function drawCushion(kind: string, isFlipped = false): string {
  const right = (kind.toUpperCase() === "R") !== isFlipped;
  const [color, back] = right ? ["#c9561d", "#2f6cb3"] : ["#2f6cb3", "#c9561d"];
  const fold = isFlipping(kind)
    ? `<path d="M3 21.500 21.500 3 24 24Z" fill="#fbf1de"/><path d="M3 20.500 20.500 3Q9 4 5 7T3 20.500Z" fill="${back}" ${EDGE}/>`
    : "";
  const shift = isFlipping(kind) ? "translate(-5 -5) scale(.86)" : "";
  return (
    `<path d="M-23-23Q0-18 23-23 18 0 23 23 0 18-23 23-18 0-23-23Z" fill="${color}" ${EDGE}/>` +
    `<g transform="${shift}"><g transform="scale(${right ? 1 : -1} 1)"><path d="M-10 9A13.500 13.500 0 1 1 10 9" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/><path d="M3.500 7.500 15 14 15.500 2Z" fill="#fff"/></g>` +
    `<text y="5" text-anchor="middle" font-size="14" font-weight="700" fill="#fff">${right ? "右" : "左"}</text></g>${fold}`
  );
}

const TREE =
  `<ellipse cy="20" rx="17" ry="5" fill="${INK}" opacity=".18"/><path d="M-4 6h8v14h-8z" fill="#8a5a3a" ${EDGE}/>` +
  `<path d="M0-25q13 0 13 11 8 4 5 13-3 8-18 8t-18-8q-3-9 5-13 0-11 13-11Z" fill="#3f8a55" ${EDGE}/>` +
  `<path d="M-7-10q3-5 8-5M4-1q5 0 7-4" stroke="#7fc08c" stroke-width="2.500" fill="none" stroke-linecap="round"/>`;
const WALL =
  `<path d="M-25-14h50v34h-50z" fill="#e9ddd0" ${EDGE}/>` +
  `<path d="M-25-3h50M-25 9h50M-9-14v11M10-14v11M-17-3V9M1-3V9M18-3V9M-9 9v11M10 9v11" stroke="#b5a08c" stroke-width="1.800"/>` +
  `<path d="M-28-21h56v8h-56z" fill="#6f7d86" ${EDGE}/>`;
const flower = (x: number, y: number, color: string) =>
  `<g transform="translate(${x} ${y})"><path d="M0 0v12" stroke="#3f8a55" stroke-width="3"/><circle r="6" fill="${color}" ${EDGE}/><circle r="2" fill="#fff6e6"/></g>`;
const FLOWERS =
  `<path d="M-24-4q24-9 48 0v10h-48z" fill="#4f9a62" ${EDGE}/>` +
  flower(-14, -11, "#e06a86") + flower(1, -15, "#f2b632") + flower(15, -11, "#e06a86") +
  `<path d="M-26 3h52l-4 18h-44z" fill="#b9693f" ${EDGE}/>`;
const BLOCKS = [
  { name: "木", art: TREE },
  { name: "塀", art: WALL },
  { name: "花壇", art: FLOWERS },
];
/** そのマスの障害物。となりと違う絵になるよう、場所で決める */
export const blockOf = (cell: number, size: number) => BLOCKS[(rowOf(cell, size) + colOf(cell, size) * 2) % 3];

const FISH = `<path d="m7 0 11-8v16z" fill="#7cc4e0" ${EDGE}/><ellipse cx="-3" rx="14" ry="9" fill="#7cc4e0" ${EDGE}/><circle cx="-10" cy="-2" r="1.800" fill="${INK}"/>`;

const head = ({ fur }: Look, features: string) =>
  `<path d="M-14-16-4-10h8l10-6V1a14 13 0 0 1-28 0Z" fill="${fur}" ${EDGE}/>${features}`;
function frontFace({ mark, line, eye }: Look, happy = false): string {
  const eyes = happy
    ? `<path d="M-9 0q3-4 6 0M3 0q3-4 6 0" fill="none" stroke="${eye}" stroke-width="1.900" stroke-linecap="round"/>`
    : `<ellipse cx="-6" rx="2.200" ry="3" fill="${eye}"/><ellipse cx="6" rx="2.200" ry="3" fill="${eye}"/>`;
  return (
    `<path d="M-3-9v4M0-9v5M3-9v4" stroke="${mark}" stroke-width="1.800" stroke-linecap="round"/>${eyes}` +
    `<path d="M-2.200 4h4.400L0 6.500Z" fill="#e0727a"/>` +
    `<path d="M0 6.500q-2.500 3-5 .8M0 6.500q2.500 3 5 .8" fill="none" stroke="${line}" stroke-width="1.300" stroke-linecap="round"/>`
  );
}

/** 家。2匹のときは、どちらの家かわかるよう、戸口に猫の顔を出す */
function drawHome(look: Look, named: boolean): string {
  const door = named
    ? `<g transform="translate(0 10) scale(.62)">${head(look, frontFace(look))}</g>`
    : `<path d="M-7 21V9a7 7 0 0 1 14 0v12Z" fill="${INK}"/>`;
  return `<path d="M-19-3v24h38V-3" fill="#fff6e6" ${EDGE}/><path d="M-25-1 0-24 25-1Z" fill="${look.roof}" ${EDGE}/>${door}`;
}

/** i 匹目の猫。向いている方へ体を描き分ける。上は後ろ姿、下は正面、左右は横向き */
export function drawCat(i: number, dir: number, happy = false): string {
  const look = LOOKS[i];
  const { fur } = look;
  const thick = (d: string, outer: number, inner: number) =>
    `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${outer}" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${fur}" stroke-width="${inner}" stroke-linecap="round"/>`;
  const tail = (d: string) => thick(d, 8, 4.5);
  if (dir % 2 === 1) {
    return (
      `<g transform="scale(${dir === 1 ? 1 : -1} 1)">${tail("M-17 8q-10-4-6-16")}${thick("M-12 14v8M-6 14v8M6 14v8M12 14v8", 7, 3.5)}` +
      `<rect x="-20" width="38" height="18" rx="9" fill="${fur}" ${EDGE}/><g transform="translate(11 -5) scale(.92)">${head(look, frontFace(look, happy))}</g></g>`
    );
  }
  const body = `<path d="M-10 0h20q5 12 2 22h-24q-3-10 2-22Z" fill="${fur}" ${EDGE}/>`;
  return dir === 2
    ? `${tail("M10 18q12 0 9-12")}${body}<path d="M-3 22v-6M3 22v-6" ${EDGE}/><g transform="translate(0 -7)">${head(look, frontFace(look, happy))}</g>`
    : `${body}<g transform="translate(0 -7)">${head(look, "")}</g>${tail("M0 18q-2-10 7-12")}`;
}

/** 出発する前の猫に付ける、歩き出す向きの矢印 */
export const drawArrow = (dir: number) =>
  `<path transform="rotate(${dir * 90})" d="M-9-28 0-40 9-28Z" fill="#c8473f" stroke="#fff" stroke-width="2"/>`;

/** 動かない物。石畳、家、障害物 */
export function drawGround({ board, cats }: Puzzle): string {
  const size = sizeOf(board);
  const stones = [...board].map((mark, cell) => {
    const [row, col] = [rowOf(cell, size), colOf(cell, size)];
    const color = mark === "x" ? "#b9d79b" : (row + col) % 2 ? "#f1e4ca" : "#f7ecd6";
    return `<rect x="${col * CELL + 1.5}" y="${row * CELL + 1.5}" width="${CELL - 3}" height="${CELL - 3}" rx="7" fill="${color}"/>`;
  });
  const homes = cats.map(({ home }, i) => (home < 0 ? "" : at(home, size, drawHome(LOOKS[i], cats.length > 1))));
  const blocks = [...board].map((mark, cell) => (mark === "x" ? at(cell, size, blockOf(cell, size).art) : ""));
  return stones.concat(homes, blocks).join("");
}

export const drawFish = ({ board }: Puzzle, fish: readonly number[]) =>
  fish.map((cell) => at(cell, sizeOf(board), FISH)).join("");

export const drawCushions = (layout: string, flipped: readonly number[] = []) =>
  [...layout]
    .map((kind, cell) =>
      kind === "."
        ? ""
        : at(cell, sizeOf(layout), `<g class="cushion" data-cell="${cell}">${drawCushion(kind, flipped.includes(cell))}</g>`),
    )
    .join("");

/** 足あと。2匹のときは、重ならないよう少しずらし、色のほか、点と線でも見分ける */
export function drawTrails(size: number, scenes: readonly Scene[]): string {
  if (scenes.length < 2) return "";
  const two = scenes[0].cats.length > 1;
  return scenes[0].cats
    .map((_, i) => {
      const shift = two ? (i === 0 ? -4 : 4) : 0;
      const points = scenes.map(({ cats }) => centerOf(cats[i].cell, size).map((n) => n + shift).join(" "));
      return `<path d="M${points.join("L")}" fill="none" stroke="${LOOKS[i].trail}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="${i === 0 ? ".1 11" : "9 9"}"/>`;
    })
    .join("");
}

/** 遊び方の図。猫は出発の所に描き、家に着くか、ぶつかるまでの足あとを付ける */
export function drawExample(text: string, layout: string): { size: number; art: string } {
  const puzzle = parsePuzzle(text);
  const size = sizeOf(puzzle.board);
  const { scenes } = walk(puzzle, layout);
  const cats = puzzle.cats.map(({ start, dir }, i) => at(start, size, drawCat(i, dir) + drawArrow(dir)));
  const art =
    drawGround(puzzle) + drawTrails(size, scenes) + drawCushions(layout) + drawFish(puzzle, puzzle.fish) + cats.join("");
  return { size: size * CELL, art };
}
