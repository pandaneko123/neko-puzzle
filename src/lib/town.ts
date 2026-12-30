// 選ぶ画面の町の絵（SVG）。ページを作るときに1回だけ描く。
import type { Plot } from "./games";

/** 町の座標。a は右下へ、b は左下へ、z は上へ伸びる。島の中央が 0、端が ±1 */
type Point = [a: number, b: number, z?: number];

const CENTER_X = 180;
const CENTER_Y = 296;

function toScreen([a, b, z = 0]: Point): [x: number, y: number] {
  return [CENTER_X + (a - b) * 83, CENTER_Y + (a + b) * 60 - z];
}

const pathOf = (points: Point[]) =>
  "M" + points.map((point) => toScreen(point).map((n) => n.toFixed(1)).join(" ")).join("L");

// 面のすき間が見えないよう、同じ色の細い線を付ける
const face = (fill: string, ...points: Point[]) =>
  `<path d="${pathOf(points)}Z" fill="${fill}" stroke="${fill}" stroke-width=".6" stroke-linejoin="round"/>`;

const line = (color: string, width: number, ...points: Point[]) =>
  `<path d="${pathOf(points)}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;

const dot = (point: Point, r: number, fill: string) => {
  const [x, y] = toScreen(point);
  return `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
};

type Range = [from: number, to: number];

/** 水平な面 */
const flat = (fill: string, [a0, a1]: Range, [b0, b1]: Range, z = 0) =>
  face(fill, [a0, b0, z], [a1, b0, z], [a1, b1, z], [a0, b1, z]);
/** 左を向いた壁（光が当たる側） */
const leftWall = (fill: string, b: number, [a0, a1]: Range, [z0, z1]: Range) =>
  face(fill, [a0, b, z0], [a1, b, z0], [a1, b, z1], [a0, b, z1]);
/** 右を向いた壁（影の側） */
const rightWall = (fill: string, a: number, [b0, b1]: Range, [z0, z1]: Range) =>
  face(fill, [a, b0, z0], [a, b1, z0], [a, b1, z1], [a, b0, z1]);

const box = (a: Range, b: Range, z: Range, [light, dark, top]: [string, string, string]) =>
  leftWall(light, b[1], a, z) + rightWall(dark, a[1], b, z) + flat(top, a, b, z[1]);

const shadow = (point: Point, size: number) => {
  const [x, y] = toScreen(point);
  return `<ellipse cx="${x + size / 4}" cy="${y}" rx="${size}" ry="${size / 2}" fill="#1d4a3c" opacity=".22"/>`;
};

const cat = (point: Point, width: number, fur: string) => {
  const [x, y] = toScreen(point);
  const height = width * 1.4;
  return `<use href="#town-cat" x="${x - width / 2}" y="${y - height}" width="${width}" height="${height}" style="--fur:${fur}"/>`;
};

const plant = (point: Point, scale: number, art: string) => {
  const [x, y] = toScreen(point);
  return `${shadow(point, 10 * scale)}<g transform="translate(${x} ${y}) scale(${scale})">${art}</g>`;
};
const tree = (point: Point, scale = 1) =>
  plant(
    point,
    scale,
    `<path d="M-1.500 0h3v-9h-3z" fill="#7b4a2d"/><circle cy="-17" r="10.500" fill="#3d7d58"/><path d="M-10.500-17a10.500 10.500 0 0 1 14-9.900A12 12 0 0 1-7.500-9.700 10.500 10.500 0 0 1-10.500-17Z" fill="#5a9b6b"/>`,
  );
const pine = (point: Point, scale = 1) =>
  plant(
    point,
    scale,
    `<path d="M-1.500 0h3v-6h-3z" fill="#7b4a2d"/><path d="M0-34 10-5H-10Z" fill="#2f6b5c"/><path d="M0-34 10-5H0Z" fill="#265a4e"/><path d="M0-34 4.500-21 1.500-23-1-20-4.500-21Z" fill="#fff"/>`,
  );
const flowers = (color: string, ...points: Point[]) =>
  points.map(([a, b]) => dot([a, b, 2], 1.7, color)).join("");
const lamp = (a: number, b: number) =>
  line("#2c4145", 1.8, [a, b], [a, b, 22]) +
  `<g opacity=".25">${dot([a, b, 25], 9, "#ffd98a")}</g>` +
  dot([a, b, 25], 3.5, "#ffe7ad");

const LAWN = "#78b277";
const GROVE = "#6daa70";
const PATH = "#ecdfbd";
const WOOD = "#8a5a3a";
const LIGHT = "#ffd98a";
const PINK = "#f6a5b0";
const NEAR: Range = [0.14, 0.9];
const FAR: Range = [-0.9, -0.14];

/** 瓦の家 */
function drawHouse(): string {
  const a: Range = [-0.75, -0.27];
  const b: Range = [0.27, 0.75];
  const wall = 40;
  const ridge = 72;
  const middle = 0.51;

  const ground =
    flat(LAWN, FAR, NEAR) +
    tree([-0.83, 0.22], 0.85) +
    flat("#e9d9b4", [-0.27, -0.08], [0.47, 0.57]) +
    face("#4f8c5d", [a[0], b[1]], [a[1], b[1]], [a[1], b[0]], [-0.17, 0.34], [-0.17, 0.82], [-0.65, 0.82]);
  const walls =
    leftWall("#fff3dc", b[1], a, [0, wall]) +
    face("#ead8bb", [a[1], b[0]], [a[1], b[1]], [a[1], b[1], wall], [a[1], middle, ridge - 3], [a[1], b[0], wall]) +
    leftWall("#d9b98f", b[1], a, [0, 4]) +
    rightWall("#c4a27a", a[1], b, [0, 4]);
  const windows = [-0.69, -0.46]
    .map(
      (left) =>
        leftWall(WOOD, b[1], [left - 0.015, left + 0.145], [10, 25]) +
        leftWall(LIGHT, b[1], [left, left + 0.13], [11.5, 23.5]) +
        line(WOOD, 1, [left + 0.065, b[1], 11.5], [left + 0.065, b[1], 23.5]) +
        leftWall("#fffaf0", b[1], [left - 0.03, left + 0.16], [8, 10]),
    )
    .join("");
  const door =
    rightWall(WOOD, a[1], [0.44, 0.6], [0, 23]) +
    rightWall("#a87048", a[1], [0.46, 0.58], [0, 21]) +
    dot([a[1], 0.56, 10], 1, LIGHT) +
    dot([a[1], middle, 41], 5, WOOD) +
    dot([a[1], middle, 41], 3.7, LIGHT);

  // 屋根。軒（t = 0）から棟（t = 1）まで、瓦を6段並べる
  const [left, right] = [a[0] - 0.05, a[1] + 0.05];
  const eaves = b[1] + 0.06;
  const slope = (x: number, t: number): Point => [
    x,
    eaves + (middle - eaves) * t,
    wall - 6 + (ridge - wall + 6) * t,
  ];
  let roof = face("#c9573f", slope(left, 0), slope(right, 0), slope(right, 1), slope(left, 1));
  for (let row = 0; row < 6; row++) {
    if (row > 0) roof += line("#a9432f", 1, slope(left, row / 6), slope(right, row / 6));
    for (let tile = row % 2 ? 1 : 0.5; tile < 9; tile++) {
      const x = left + ((right - left) * tile) / 9;
      roof += line("#b64a35", 0.8, slope(x, row / 6), slope(x, (row + 1) / 6));
    }
  }
  roof +=
    line("#8f3727", 3.2, slope(right, 0), slope(right, 1), [right, b[0] - 0.06, wall - 6]) +
    line("#dd7257", 3, slope(left, 1), slope(right, 1));

  const garden =
    flowers("#fff", [-0.7, 0.84], [-0.62, 0.82], [-0.5, 0.84], [-0.42, 0.82]) +
    flowers(PINK, [-0.66, 0.81], [-0.46, 0.81], [-0.36, 0.84]);
  return ground + walls + windows + door + roof + cat([-0.54, middle, ridge - 1], 21, "#f4a340") + garden;
}

/** 氷のスケート場 */
function drawRink(): string {
  const a: Range = [0.22, 0.82];
  const b: Range = [-0.82, -0.22];
  const inside = ([from, to]: Range): Range => [from + 0.04, to - 0.04];

  const ice =
    flat("#e4eff0", NEAR, FAR) +
    pine([0.2, -0.86], 0.9) +
    pine([0.36, -0.88], 0.7) +
    box(a, b, [0, 7], ["#f7fbfc", "#c5d8de", "#fff"]) +
    leftWall("#e08a72", b[1], a, [2, 4]) +
    rightWall("#bf6f5a", a[1], b, [2, 4]) +
    flat("#a9d9e8", inside(a), inside(b), 7) +
    face("#bfe5f0", [0.26, -0.6, 7], [0.26, -0.42, 7], [0.6, -0.78, 7], [0.44, -0.78, 7]) +
    line("#fff", 1.2, [0.34, -0.34, 7], [0.68, -0.34, 7]) +
    line("#fff", 1.2, [0.42, -0.3, 7], [0.62, -0.3, 7]) +
    line("#e5f6fa", 1, [0.5, -0.7, 7], [0.7, -0.7, 7]);

  const [fishX, fishY] = toScreen([0.33, -0.5, 9]);
  const fish =
    `<g transform="translate(${fishX} ${fishY})"><g fill="#f2b632" stroke="#3b2a22" stroke-linejoin="round">` +
    `<path d="m6 0 6-4v8z"/><ellipse rx="7.500" ry="4.500"/></g><circle cx="-4" cy="-1" r=".9" fill="#3b2a22"/></g>`;
  const spot: Point = [0.66, -0.5, 7];
  const [catX, catY] = toScreen(spot);
  const skater = `<g class="skater"><ellipse cx="${catX}" cy="${catY - 1}" rx="11" ry="4" fill="#5d9bb0" opacity=".45"/>${cat(spot, 24, "#c9c6c4")}</g>`;

  // 奥の3本の柱に、たるませた電線を渡して電球を付ける
  const poles: Range[] = [
    [a[0], b[1]],
    [a[0], b[0]],
    [a[1], b[0]],
  ];
  const wire = ([a0, b0]: Range, [a1, b1]: Range) => {
    const points = Array.from({ length: 9 }, (_, i): [number, number, number] => {
      const t = i / 8;
      return [a0 + (a1 - a0) * t, b0 + (b1 - b0) * t, 38 - 32 * t * (1 - t)];
    });
    const bulbs = points
      .slice(1, -1)
      .map(([x, y, z], i) => dot([x, y, z - 1.5], 1.9, [LIGHT, PINK, "#fff"][i % 3]));
    return line("#54737a", 0.8, ...points) + bulbs.join("");
  };
  return (
    ice +
    fish +
    skater +
    poles.map(([x, y]) => line("#54737a", 2, [x, y, 4], [x, y, 39])).join("") +
    wire(poles[0], poles[1]) +
    wire(poles[1], poles[2])
  );
}

function drawGrove(): string {
  // 茂みから顔だけ出した猫
  const [x, y] = toScreen([-0.57, -0.31]);
  const peeking =
    `<use href="#town-face" x="${x - 11}" y="${y - 15}" width="22" height="22" style="--fur:#fff"/>` +
    `<g transform="translate(${x} ${y + 6})" fill="#3f7a45"><ellipse cx="-9" rx="10" ry="6"/><ellipse cx="9" rx="10" ry="6"/><ellipse cy="1" rx="10" ry="5.500" fill="#4b8b50"/></g>`;
  return (
    flat(GROVE, FAR, FAR) +
    tree([-0.76, -0.76], 1.1) +
    tree([-0.76, -0.42]) +
    tree([-0.42, -0.76]) +
    tree([-0.55, -0.55], 1.2) +
    box([-0.4, -0.2], [-0.36, -0.3], [5, 7], [WOOD, "#74492e", "#b57d52"]) +
    flowers("#fff", [-0.7, -0.2], [-0.6, -0.25], [-0.24, -0.62], [-0.3, -0.55]) +
    flowers(PINK, [-0.65, -0.22], [-0.22, -0.5]) +
    peeking
  );
}

function drawPond(): string {
  const [x, y] = toScreen([0.52, 0.52]);
  const water =
    `<g transform="translate(${x} ${y})"><ellipse rx="42" ry="27" fill="#d9caa2"/><ellipse cy="1" rx="37" ry="22.500" fill="#4d9bb0"/><ellipse cx="-5" cy="-2" rx="26" ry="14" fill="#67b2c4"/>` +
    `<path d="M-20-3h13M4 9h14" stroke="#d3eef2" stroke-width="1.600" stroke-linecap="round"/><g fill="#5a9b6b"><ellipse cx="17" cy="-7" rx="6" ry="3.600"/><ellipse cx="8" cy="-12" rx="4" ry="2.400"/></g><circle cx="17" cy="-9" r="2" fill="${PINK}"/></g>`;
  return flat(GROVE, NEAR, NEAR) + water + tree([0.85, 0.85], 0.8);
}

/** 建物より奥にあるもの。月と星、島、道 */
export function drawBack(): string {
  const stars = [[38, 40], [70, 128], [322, 46], [24, 190], [340, 200], [262, 24], [110, 22], [30, 470], [334, 455]]
    .map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${i % 2 ? 1 : 1.5}"/>`)
    .join("");
  const all: Range = [-1, 1];
  const road = (color: string, half: number) =>
    flat(color, [-half, half], all) + flat(color, all, [-half, half]);
  return (
    `<g fill="#cfe3df">${stars}</g><circle cx="306" cy="122" r="13" fill="#ffe9a8"/>` +
    `<ellipse cx="${CENTER_X}" cy="${CENTER_Y + 78}" rx="150" ry="84" fill="#174a51"/>` +
    box(all, all, [-24, -7], ["#9a6a45", "#7d5337", "#9a6a45"]) +
    box(all, all, [-8, 0], ["#4f8c5d", "#417750", "#62a068"]) +
    road("#cdb98c", 0.115) +
    road(PATH, 0.095) +
    lamp(-0.15, -0.62)
  );
}

/** 遊ぶ人の猫。道の真ん中に立つ */
const PLAYER: Point = [0.02, 0.06];
export const playerSpot = toScreen(PLAYER);
export const drawPlayer = () => cat(PLAYER, 17, "#fff");

/** 建物と、遊ぶ人の猫より手前にあるもの */
export const drawFront = () => drawPond() + lamp(0.62, 0.15);

// 奥にあるものから順に描く
export const plots: Record<Plot, { draw: () => string; center: Point }> = {
  back: { draw: drawGrove, center: [-0.5, -0.5] },
  left: { draw: drawHouse, center: [-0.5, 0.5] },
  right: { draw: drawRink, center: [0.5, -0.5] },
};

/** 区画の真ん中が、画面のどこにあるか */
export const centerOf = (plot: Plot) => toScreen(plots[plot].center);

/** 区画の形。押せる範囲と、キーボードで選んだときの枠に使う */
export const outlineOf = (plot: Plot) => {
  const [a, b] = plots[plot].center;
  return `${pathOf([[a - 0.4, b - 0.4], [a + 0.4, b - 0.4], [a + 0.4, b + 0.4], [a - 0.4, b + 0.4]])}Z`;
};
