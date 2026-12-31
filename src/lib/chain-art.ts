// 「ねこれんさ」の絵（SVG）。1マスを40×40で描く。

export const CELL = 40;
const INK = "#3b2a22";

/** 猫の種類ごとの色と印。色がわからなくても、おでこの印の形で見分けられるようにする */
export const CATS: Record<string, { name: string; fur: string; ink: string; mark: string }> = {
  a: { name: "オレンジ", fur: "#f4a340", ink: INK, mark: "M20 9a3.700 3.700 0 1 0 .01 0Z" },
  b: { name: "白", fur: "#fff", ink: INK, mark: "M20 8.500 24 16H16Z" },
  c: { name: "黒", fur: "#5b5552", ink: "#fff", mark: "M16.500 9h7v7h-7Z" },
  d: { name: "青", fur: "#7fb2dc", ink: INK, mark: "M20 8 24.500 12.500 20 17 15.500 12.500Z" },
};

/** 猫の顔。happy は、消えるときの顔 */
export function drawFace(kind: string, happy = false): string {
  const { fur, ink, mark } = CATS[kind];
  const eyes = happy
    ? `<path d="M10.500 23q3-4 6 0M23.500 23q3-4 6 0" fill="none" stroke="${ink}" stroke-width="1.800" stroke-linecap="round"/>`
    : `<g fill="${ink}"><ellipse cx="13.500" cy="22" rx="2" ry="2.700"/><ellipse cx="26.500" cy="22" rx="2" ry="2.700"/></g>`;
  return (
    `<path d="M4 3 14 8h12L36 3v19a16 15 0 0 1-32 0Z" fill="${fur}" stroke="${INK}" stroke-width="1.800" stroke-linejoin="round"/>` +
    `<path d="${mark}" fill="${ink}"/>${eyes}<path d="M17.800 26.500h4.400L20 29Z" fill="#d9626b"/>` +
    `<path d="M20 29q-2.500 3-5 .8M20 29q2.500 3 5 .8" fill="none" stroke="${ink}" stroke-width="1.200" stroke-linecap="round"/>`
  );
}

/** 列と段から、マスの左上の位置。段は下から数える */
export const placeOf = (col: number, row: number, rows: number, top = 0): [x: number, y: number] => [
  col * CELL,
  top + (rows - 1 - row) * CELL,
];

/** となり合う同じ猫をつなぐ帯 */
export function drawLinks(cols: string[], rows: number, top = 0): string {
  return cols
    .flatMap((column, col) =>
      [...column].map((kind, row) => {
        const [x, y] = placeOf(col, row, rows, top);
        const bar = (left: number, up: number, width: number, height: number) =>
          `<rect x="${x + left}" y="${y + up}" width="${width}" height="${height}" fill="${CATS[kind].fur}" stroke="${INK}" stroke-width="1.800"/>`;
        return (
          (cols[col + 1]?.[row] === kind ? bar(28, 15, 24, 12) : "") +
          (column[row + 1] === kind ? bar(13, -10, 14, 24) : "")
        );
      }),
    )
    .join("");
}

/** 箱の床と壁。左右の壁の太さの分だけ、外へはみ出す */
export function drawBox(cols: number, rows: number, top = 0): string {
  const height = rows * CELL;
  const stripes = Array.from(
    { length: cols },
    (_, col) =>
      `<rect x="${col * CELL}" y="${top}" width="${CELL}" height="${height}" fill="${col % 2 ? "#ecd3a8" : "#f3e3c6"}"/>`,
  );
  return (
    stripes.join("") +
    `<path d="M0 ${top}V${top + height}H${cols * CELL}V${top}" fill="none" stroke="${INK}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>`
  );
}

/** 遊び方の図。happy に書いた種類の猫は、消えるときの顔にする */
export function drawExample(cols: string[], rows: number, happy = ""): string {
  const cats = cols.flatMap((column, col) =>
    [...column].map((kind, row) => {
      const [x, y] = placeOf(col, row, rows);
      return `<g transform="translate(${x} ${y})">${drawFace(kind, happy.includes(kind))}</g>`;
    }),
  );
  return drawBox(cols.length, rows) + drawLinks(cols, rows) + cats.join("");
}
