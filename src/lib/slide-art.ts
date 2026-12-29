// 「すべる猫」の盤面の絵（SVG）。1マスを40×40で描く。猫は動くので、ここでは描かない。
import { colOf, rowOf, sizeOf } from "./puzzle";

export const CELL = 40;
const INK = "#3b2a22";

/** 家具。どれも同じ木の台に載せ、ひと目で通れないマスだとわかるようにする */
const FURNITURE = [
  // 段ボール箱
  `<path d="M9 12h22v18H9z" fill="#d9a766"/><path d="M9 12h22v5H9z" fill="#e9c08a"/><path d="M17.500 12h5v9h-5z" fill="#fff3dc"/>`,
  // 植木鉢
  `<path d="M20 22Q9 21 10 10q10 0 10 12Q20 9 30 9q1 12-10 13Z" fill="#5a9b6b"/><path d="M12 22h16l-2.500 10h-11Z" fill="#d9775c"/>`,
  // 引き出し
  `<path d="M9 9h22v22H9z" fill="#a8714a"/><path d="M12 12h16v7H12zM12 21.500h16v7H12z" fill="#d6a478"/><path d="M18 15.500h4M18 25h4"/>`,
];
const drawFurniture = (kind: number) =>
  `<rect x="2" y="2" width="36" height="36" rx="6" fill="#7b4a2d" stroke="${INK}" stroke-width="2"/>` +
  `<g stroke="${INK}" stroke-width="1.600" stroke-linejoin="round" stroke-linecap="round">${FURNITURE[kind]}</g>`;

const FISH =
  `<circle cx="20" cy="20" r="17" fill="#fff" fill-opacity=".65" stroke="#c4553b" stroke-width="2" stroke-dasharray="5 4"/>` +
  `<g fill="#f2b632" stroke="${INK}" stroke-width="1.600" stroke-linejoin="round"><path d="m26 20 8-6v12Z"/><ellipse cx="18" cy="20" rx="11" ry="7"/></g>` +
  `<circle cx="12" cy="18.500" r="1.500" fill="${INK}"/>`;

export function drawBoard(board: string): string {
  const size = sizeOf(board);
  return [...board]
    .map((mark, cell) => {
      const [row, col] = [rowOf(cell, size), colOf(cell, size)];
      const ice = `<path d="M0 0h40v40H0z" fill="${(row + col) % 2 ? "#c2e4f0" : "#d3edf6"}"/>`;
      const shine = (row * 3 + col * 5) % 7 === 0 ? `<path d="m9 17 8-8M13 21l5-5" stroke="#fff" stroke-width="2" stroke-linecap="round"/>` : "";
      const item = mark === "x" ? drawFurniture((row * 2 + col) % FURNITURE.length) : mark === "f" ? FISH : shine;
      return `<g transform="translate(${col * CELL} ${row * CELL})">${ice}${item}</g>`;
    })
    .join("");
}
