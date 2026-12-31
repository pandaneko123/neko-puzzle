// 「すべる猫」の盤面の絵（SVG）。1マスを40×40で描く。猫は動くので、ここでは描かない。
import { colOf, rowOf, sizeOf } from "./puzzle";

export const CELL = 40;
const INK = "#3b2a22";

const SHADOW = `<ellipse cx="20" cy="35" rx="17" ry="3.500" fill="#8fbfd0"/>`;
const outlined = (shapes: string) =>
  `<g stroke="${INK}" stroke-width="1.800" stroke-linejoin="round" stroke-linecap="round">${shapes}</g>`;

const TREE =
  SHADOW +
  outlined(
    `<path d="M17 29h6v7h-6z" fill="#7b4a2d"/><path d="M20 14 36 31H4Z" fill="#2f6b5c"/><path d="M20 2 32 19H8Z" fill="#3b8270"/>` +
      `<path d="m20 2 7 10-4-1-3 3-3-3-4 1Z" fill="#fff"/>`,
  );
/** 解けたら踊るので、影と分けておく */
const SNOWMAN =
  SHADOW +
  `<g class="snowman">` +
  outlined(
    `<circle cx="20" cy="26" r="10.500" fill="#fff"/><circle cx="20" cy="13" r="8" fill="#fff"/>` +
      `<path d="M12 18q8 5 16 0v4q-8 4-16 0ZM24 22l4 8 3-2-3-7Z" fill="#d9483b"/>` +
      `<path d="M13 7 15 1h10l2 6Z" fill="#3f6fa8"/><path d="m20 13 7 1.500-7 1Z" fill="#f08a32"/>`,
  ) +
  `<g fill="${INK}"><circle cx="16.500" cy="11.500" r="1.300"/><circle cx="23.500" cy="11.500" r="1.300"/><circle cx="19" cy="27" r="1.300"/><circle cx="19" cy="32" r="1.300"/></g></g>`;
const ROCK =
  SHADOW +
  outlined(
    `<path d="M3 34 5 18 14 7l13-2 9 11 1 18Z" fill="#7f8c99"/><path d="m27 20 9-4 1 18H25Z" fill="#66727f"/>` +
      `<path d="M5 18 14 7l13-2 9 11-5 3-5-3-5 5-6-4-5 4Z" fill="#fff"/>`,
  );

/** 障害物。1つの問題には1種類だけ使い、難しさで変える */
const obstacleOf = (stars: number) => (stars <= 2 ? TREE : stars <= 5 ? SNOWMAN : ROCK);

const FISH =
  `<circle cx="20" cy="20" r="17" fill="#fff" fill-opacity=".65" stroke="#c4553b" stroke-width="2" stroke-dasharray="5 4"/>` +
  `<g fill="#f2b632" stroke="${INK}" stroke-width="1.600" stroke-linejoin="round"><path d="m26 20 8-6v12Z"/><ellipse cx="18" cy="20" rx="11" ry="7"/></g>` +
  `<circle cx="12" cy="18.500" r="1.500" fill="${INK}"/>`;

/** ひびの入った氷。色だけでなく、ひびの線でも見分けられるようにする */
const THIN =
  `<g class="thin"><path d="M0 0h40v40H0z" fill="#f1fafd"/><path d="M20 19 12 9 13 2M20 19l11-7 7 1M20 19l4 11-3 8M20 19 9 24 2 22M12 9 5 8M31 12l1-8M24 30l9 4M9 24l-3 9" fill="none" stroke="#3f7f99" stroke-width="1.800" stroke-linecap="round" stroke-linejoin="round"/></g>`;
const HOLE =
  `<g class="hole"><path d="M0 0h40v40H0z" fill="#eef8fb"/><path d="M5 8l8-4 7 3 9-4 7 7-2 9 3 8-6 9-9-2-8 3-9-5 1-8-3-7Z" fill="#1f5f7d" stroke="#8cc3d6" stroke-width="2" stroke-linejoin="round"/>` +
  `<path d="M12 17q4-3 8 0t8 0M14 26q3-3 6 0t6 0" fill="none" stroke="#6fb0c8" stroke-width="2" stroke-linecap="round"/></g>`;

/** stars は難しさの星（0は入門）。ひびの氷には穴の絵も重ねておき、割れたら data-broken で切り替える */
export function drawBoard(board: string, stars: number, holes: readonly number[] = []): string {
  const size = sizeOf(board);
  const obstacle = obstacleOf(stars);
  return [...board]
    .map((mark, cell) => {
      const [row, col] = [rowOf(cell, size), colOf(cell, size)];
      const ice = `<path d="M0 0h40v40H0z" fill="${(row + col) % 2 ? "#c2e4f0" : "#d3edf6"}"/>`;
      const shine = (row * 3 + col * 5) % 7 === 0 ? `<path d="m9 17 8-8M13 21l5-5" stroke="#fff" stroke-width="2" stroke-linecap="round"/>` : "";
      const item = mark === "x" ? obstacle : mark === "f" ? FISH : mark === "t" ? HOLE + THIN : shine;
      const crack = mark === "t" ? ` data-crack="${cell}"${holes.includes(cell) ? " data-broken" : ""}` : "";
      return `<g${crack} transform="translate(${col * CELL} ${row * CELL})">${ice}${item}</g>`;
    })
    .join("");
}
