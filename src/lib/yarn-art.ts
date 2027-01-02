// 「毛糸つなぎ」の盤面の絵（SVG）。1マスを60×60で描く。
import { colOf, rowOf, sizeOf } from "./puzzle";
import { isJoined, pairsOf, type Lines, type Point } from "./yarn";

export const CELL = 60;
const INK = "#3b2a22";

/** 組ごとの色と印。色がわからなくても、印の形で見分けられるようにする */
export const YARNS = [
  { color: "#e4572e", name: "まる", mark: "M0-6a6 6 0 1 0 .01 0Z" },
  { color: "#2f7fc1", name: "さんかく", mark: "M0-7 7 6H-7Z" },
  { color: "#2f9e5b", name: "しかく", mark: "M-6-6H6V6H-6Z" },
  { color: "#9a56b8", name: "ほし", mark: "M0-8 2.200-2.500 8-2.300 3.500 1.500 5 7.500 0 4-5 7.500-3.500 1.500-8-2.300-2.200-2.500Z" },
  { color: "#d99a00", name: "ハート", mark: "M0 7C-13-2-5-9 0-3 5-9 13-2 0 7Z" },
  { color: "#4a4a55", name: "じゅうじ", mark: "M-2.500-7h5v4.500H7v5H2.500V7h-5V2.500H-7v-5h4.500Z" },
  { color: "#d6508c", name: "ひしがた", mark: "M0-8 7 0 0 8-7 0Z" },
  { color: "#14a3a8", name: "つき", mark: "M3-8A8 8 0 1 0 7.500 4 7 7 0 0 1 3-8Z" },
  { color: "#8a5a2b", name: "しま", mark: "M-7-6H7V-1.500H-7ZM-7 1.500H7V6H-7Z" },
];

export const centerOf = (cell: number, size: number): Point => [
  (colOf(cell, size) + 0.5) * CELL,
  (rowOf(cell, size) + 0.5) * CELL,
];

export function drawGrid(size: number): string {
  const side = size * CELL;
  const lines = Array.from({ length: size - 1 }, (_, i) => {
    const at = (i + 1) * CELL;
    return `M${at} 0V${side}M0 ${at}H${side}`;
  });
  return `<path d="M0 0h${side}v${side}H0z" fill="#fffaf0"/><path d="${lines.join("")}" stroke="#e3cba9" stroke-width="2"/>`;
}

/** 毛糸。reach があれば、つかんでいる毛糸の先を、その場所へのばす */
export function drawLines(size: number, lines: Lines, held = -1, reach: Point | null = null): string {
  return lines
    .map((line, i) => {
      const points = line.map((cell) => centerOf(cell, size));
      if (i === held && reach) points.push(reach);
      if (points.length < 2) return "";
      const path = `M${points.map((point) => point.map((n) => n.toFixed(1)).join(" ")).join("L")}`;
      return (
        `<path d="${path}" fill="none" stroke="${YARNS[i].color}" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/>` +
        `<path d="${path}" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="3" stroke-dasharray="4 7"/>`
      );
    })
    .join("");
}

/** 猫と毛糸玉。つながった組の猫は眠る */
export function drawEnds(board: string, lines: Lines): string {
  const size = sizeOf(board);
  const at = (cell: number, art: string) =>
    `<g transform="translate(${centerOf(cell, size).join(" ")})">${art}</g>`;
  return pairsOf(board)
    .map((pair, i) => {
      const { color, mark } = YARNS[i];
      const badge = `<g transform="translate(15 16)"><circle r="12" fill="#fff" stroke="${INK}" stroke-width="1.500"/><path d="${mark}" fill="${color}"/></g>`;
      const face = isJoined(lines[i], pair) ? "#cat-asleep" : "#cat";
      const cat = `<use href="${face}" x="-26" y="-28" width="50" height="50"/>`;
      const ball =
        `<circle r="23" fill="${color}" stroke="${INK}" stroke-width="2"/>` +
        `<path d="M-19-9Q0-22 14-16M-22 2Q-4-16 20-8M-17 13Q-10-4 5-10M-6 21Q-6 6 6-2" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="2" stroke-linecap="round"/>`;
      return at(pair[0], cat + badge) + at(pair[1], ball + badge);
    })
    .join("");
}
