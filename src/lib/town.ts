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

/** キャットタワー。猫が段ごとに積み重なる */
function drawTower(): string {
  const [a, b] = [-0.52, -0.52];
  const rope = "#e6cfa4";
  /** 柱。左が明るく、右が暗い。縄の巻き目を付ける */
  const post = (x: number, y: number, [z0, z1]: Range) => {
    const turns = Array.from({ length: Math.floor((z1 - z0) / 4) }, (_, i) => {
      const z = z0 + 2 + i * 4;
      return line("#b8925f", 0.8, [x - 0.018, y + 0.018, z], [x + 0.018, y - 0.018, z + 1.5]);
    });
    return (
      line("#c9a673", 5, [x, y, z0], [x, y, z1]) +
      line(rope, 2.4, [x - 0.007, y + 0.007, z0], [x - 0.007, y + 0.007, z1]) +
      turns.join("")
    );
  };
  const board = (x: Range, y: Range, z: number, top: string) =>
    box(x, y, [z, z + 4], ["#f3e6cd", "#c9b390", top]);

  return (
    flat(GROVE, FAR, FAR) +
    tree([-0.8, -0.8], 1) +
    tree([-0.82, -0.3], 0.9) +
    tree([-0.3, -0.82], 0.9) +
    shadow([a + 0.03, b + 0.05], 34) +
    board([a - 0.2, a + 0.24], [b - 0.2, b + 0.24], 0, "#d98a7a") +
    post(a - 0.1, b - 0.02, [4, 46]) +
    post(a + 0.1, b - 0.1, [4, 24]) +
    board([a - 0.02, a + 0.22], [b - 0.2, b + 0.04], 24, "#8cb8c9") +
    cat([a + 0.11, b - 0.07, 28], 17, "#b9b6b4") +
    post(a - 0.04, b + 0.14, [4, 14]) +
    board([a - 0.16, a + 0.1], [b + 0.04, b + 0.24], 14, "#f2c46a") +
    cat([a - 0.02, b + 0.15, 18], 17, "#f4a340") +
    board([a - 0.2, a + 0.02], [b - 0.14, b + 0.08], 46, "#e6a3ad") +
    cat([a - 0.09, b - 0.03, 50], 17, "#fff") +
    flowers("#fff", [-0.7, -0.2], [-0.24, -0.62], [-0.2, -0.3]) +
    flowers(PINK, [-0.62, -0.18], [-0.2, -0.5])
  );
}

const yarnBall = (point: Point, r: number, color: string) => {
  const [x, y] = toScreen(point);
  return (
    `<g transform="translate(${x} ${y - r}) scale(${r / 23})"><circle r="23" fill="${color}"/>` +
    `<path d="M-19-9Q0-22 14-16M-22 2Q-4-16 20-8M-17 13Q-10-4 5-10M-6 21Q-6 6 6-2" fill="none" stroke="#fff" stroke-opacity=".65" stroke-width="3" stroke-linecap="round"/></g>`
  );
};

/** 毛糸の店。道の真ん中の猫を隠さないよう、低くして、手前に寄せる */
function drawShop(): string {
  const a: Range = [0.4, 0.8];
  const b: Range = [0.4, 0.8];
  const wall = 27;
  const ridge = 45;
  const middle = 0.6;
  const [front, side] = [b[1], a[1]];
  const colors = ["#e4572e", "#2f7fc1", "#d99a00", "#d6508c"];

  const ground =
    flat(LAWN, NEAR, NEAR) +
    flat("#e9d9b4", [0.14, 0.4], [0.72, 0.84]) +
    face("#4f8c5d", [a[0], front], [side, front], [side, b[0]], [0.88, 0.46], [0.88, 0.87], [0.48, 0.87]);
  const walls =
    leftWall("#fff0e4", front, a, [0, wall]) +
    face("#ead0bf", [side, b[0]], [side, front], [side, front, wall], [side, middle, ridge - 3], [side, b[0], wall]) +
    leftWall("#d9a98f", front, a, [0, 3]) +
    rightWall("#c08f78", side, b, [0, 3]);
  // 棚に毛糸玉を並べた窓
  const shelf =
    leftWall(WOOD, front, [0.57, 0.78], [5, 18]) +
    leftWall(LIGHT, front, [0.585, 0.765], [6.5, 17]) +
    [0.615, 0.675, 0.735].map((x, i) => yarnBall([x, front, 6.5], 3.2, colors[i])).join("");
  const door = leftWall(WOOD, front, [0.43, 0.54], [0, 17]) + dot([0.525, front, 8], 0.9, LIGHT);
  const sideWindow =
    rightWall(WOOD, side, [0.5, 0.7], [7, 19]) + rightWall(LIGHT, side, [0.515, 0.685], [8.5, 17.5]);

  // 屋根と、しま模様の日よけ
  const [left, right] = [a[0] - 0.04, a[1] + 0.04];
  const eaves = front + 0.05;
  const roof =
    face("#8f4f70", [left, eaves, wall - 4], [right, eaves, wall - 4], [right, middle, ridge], [left, middle, ridge]) +
    line("#6f3b56", 2.6, [right, eaves, wall - 4], [right, middle, ridge], [right, b[0] - 0.05, wall - 4]) +
    line("#a9688a", 2.6, [left, middle, ridge], [right, middle, ridge]);
  const awning = Array.from({ length: 8 }, (_, i) => {
    const from = left + ((right - left) * i) / 8;
    const to = left + ((right - left) * (i + 1)) / 8;
    return face(
      i % 2 ? "#fff6ec" : PINK,
      [from, eaves, wall - 4],
      [to, eaves, wall - 4],
      [to, eaves + 0.05, wall - 10],
      [from, eaves + 0.05, wall - 10],
    );
  }).join("");

  // 大きな毛糸玉が看板。道の真ん中の猫の名前に重ならないよう、屋根の手前側に置く
  const sign = yarnBall([0.62, 0.78, 26], 8.5, "#e4572e");
  // 店の前で遊ぶ猫。となりの家の名札に隠れない所に置く
  const spot: Point = [0.61, 0.94];
  const [x, y] = toScreen(spot);
  const playing =
    `<path d="M${x + 6} ${y - 2}q6 6 13 3" fill="none" stroke="${colors[1]}" stroke-width="1.600" stroke-linecap="round"/>` +
    cat(spot, 17, "#f4a340") +
    yarnBall([0.79, 0.93], 4.5, colors[1]);
  return (
    ground + walls + shelf + door + sideWindow + roof + awning + sign + playing +
    flowers("#fff", [0.86, 0.2], [0.78, 0.24]) +
    flowers(PINK, [0.82, 0.18])
  );
}

/** 小さな島の真ん中と、真ん中から端までの長さ */
const ISLET: Point = [2.02, 0.88];
const ISLET_HALF = 0.42;

/** 橋でつないだ小さな島。石畳の広場に、青い屋根の低い家、座布団、散歩する猫 */
function drawIslet(): string {
  const [centerA, centerB] = ISLET;
  const a: Range = [centerA - ISLET_HALF, centerA + ISLET_HALF];
  const b: Range = [centerB - ISLET_HALF, centerB + ISLET_HALF];
  const [x, y] = toScreen(ISLET);

  // 今の島の道から、ふちを通って橋へ出る
  const bridge: Range = [0.49, 0.63];
  const path = flat(PATH, [0.91, 1], [-0.095, bridge[1]]);
  const planks = Array.from({ length: 9 }, (_, i) => {
    const from = 1 + ((a[0] - 1) * i) / 9;
    return line("#8a5a3a", 0.8, [from, bridge[0]], [from, bridge[1]]);
  }).join("");
  const rail = (side: number) =>
    line("#6b4329", 2, [1, side, 9], [a[0], side, 9]) +
    [1, (1 + a[0]) / 2, a[0]].map((post) => line("#6b4329", 2, [post, side], [post, side, 10])).join("");
  const crossing =
    rail(bridge[0]) + box([1, a[0]], bridge, [-5, 0], ["#9a6a45", "#7d5337", "#c89562"]) + planks + rail(bridge[1]);

  const ground =
    `<ellipse cx="${x}" cy="${y + 38}" rx="62" ry="34" fill="#174a51"/>` +
    box(a, b, [-20, -6], ["#9a6a45", "#7d5337", "#9a6a45"]) +
    box(a, b, [-7, 0], ["#b9ab8e", "#9c8e72", "#d9c6a5"]);
  /** 石畳の (列, 行) の、島の中での場所。5×5に分ける */
  const tile = (ISLET_HALF * 2) / 5;
  const at = (col: number, row: number): Point => [a[0] + tile * (col + 0.5), b[0] + tile * (row + 0.5)];
  const stones = Array.from({ length: 25 }, (_, i) => {
    const [stoneA, stoneB] = at(i % 5, Math.floor(i / 5));
    const half = tile / 2 - 0.008;
    return flat(i % 2 ? "#f1e4ca" : "#f9efda", [stoneA - half, stoneA + half], [stoneB - half, stoneB + half]);
  }).join("");

  const cushion = ([pointA, pointB]: Point, light: string, dark: string) => {
    const half = tile * 0.4;
    const range = (center: number): Range => [center - half, center + half];
    return (
      box(range(pointA), range(pointB), [0, 3], [light, dark, light]) +
      dot([pointA, pointB, 3], 1.8, "#fff")
    );
  };
  // 家の戸口から、座布団で曲がって猫までの足あと
  const steps = [at(1.9, 1), at(2.5, 1), at(4, 1.7), at(4, 2.4), at(3.3, 3), at(2.7, 3)]
    .map((point) => dot(point, 1.4, "#b5652b"))
    .join("");

  const houseA: Range = [a[0] + tile * 0.25, a[0] + tile * 1.75];
  const houseB: Range = [b[0] + tile * 0.25, b[0] + tile * 1.75];
  const [wall, ridge, middle] = [17, 32, (houseB[0] + houseB[1]) / 2];
  const [side, front] = [houseA[1], houseB[1]];
  const [left, right, eaves] = [houseA[0] - 0.03, side + 0.03, front + 0.04];
  const house =
    leftWall("#fff6e6", front, houseA, [0, wall]) +
    face("#e6d6bd", [side, houseB[0]], [side, front], [side, front, wall], [side, middle, ridge - 2], [side, houseB[0], wall]) +
    leftWall(WOOD, front, [houseA[0] + 0.05, houseA[0] + 0.19], [5, 14]) +
    leftWall(LIGHT, front, [houseA[0] + 0.06, houseA[0] + 0.18], [6, 13]) +
    rightWall(WOOD, side, [middle - 0.05, middle + 0.05], [0, 14]) +
    face("#4a67a5", [left, eaves, wall - 3], [right, eaves, wall - 3], [right, middle, ridge], [left, middle, ridge]) +
    line("#33497a", 2.4, [right, eaves, wall - 3], [right, middle, ridge], [right, houseB[0] - 0.04, wall - 3]) +
    line("#7088bf", 2.2, [left, middle, ridge], [right, middle, ridge]);

  return (
    path + ground + crossing + stones + steps + house +
    tree(at(4, 0), 0.7) +
    cushion(at(4, 1), "#e07a3c", "#b9561f") +
    cushion(at(4, 3), "#4a86cc", "#2f629f") +
    cat(at(2, 3), 20, "#fff")
  );
}

/** 建物より奥にあるもの。月と星、島、道 */
export function drawBack(): string {
  const stars = [[38, 40], [70, 128], [322, 46], [24, 190], [340, 200], [262, 24], [110, 22], [30, 470], [340, 404]]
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
export const drawPlayer = () => cat(PLAYER, 17, "#fff");

/** 遊ぶ人の猫より手前にあるもの */
export const drawFront = () => lamp(0.62, 0.15);

// 奥にあるものから順に描く
export const plots: Record<Plot, { draw: () => string; center: Point }> = {
  back: { draw: drawTower, center: [-0.5, -0.5] },
  left: { draw: drawHouse, center: [-0.5, 0.5] },
  right: { draw: drawRink, center: [0.5, -0.5] },
  front: { draw: drawShop, center: [0.5, 0.5] },
  islet: { draw: drawIslet, center: ISLET },
};

/** 区画の真ん中が、画面のどこにあるか */
export const centerOf = (plot: Plot) => toScreen(plots[plot].center);

/** 区画の形。押せる範囲と、キーボードで選んだときの枠に使う */
export const outlineOf = (plot: Plot) => {
  const [a, b] = plots[plot].center;
  return `${pathOf([[a - 0.4, b - 0.4], [a + 0.4, b - 0.4], [a + 0.4, b + 0.4], [a - 0.4, b + 0.4]])}Z`;
};
