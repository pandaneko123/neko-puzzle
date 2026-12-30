// 「毛糸つなぎ」の盤面の動き
import yarns from "../data/yarns.json";
import { formatTime, suspend } from "../lib/progress";
import { colOf, rowOf, sizeOf, starLabel } from "../lib/puzzle";
import {
  MAX_YARN_STARS,
  cellAt,
  chase,
  countJoined,
  grab,
  isJoined,
  isSolved,
  newLines,
  pairsOf,
  pull,
  sweep,
  yarnStars,
  type Point,
} from "../lib/yarn";
import { CELL, YARNS, centerOf, drawEnds, drawGrid, drawLines } from "../lib/yarn-art";
import { newYarnProgress, parseYarnProgress, type YarnProgress } from "../lib/yarn-progress";
import { startRanking } from "./ranking";
import { read, write } from "./storage";

const CURRENT_KEY = "keito:current";
const KEYS: Record<string, Point> = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
};
/** 猫や毛糸玉から、これだけずれた所をさわっても、つかめる（マス） */
const GRAB_REACH = 0.95;
/** 覚えておく、指が通った点の数 */
const TRAIL_MAX = 60;

const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const shape = (id: string) => document.querySelector<SVGElement>(`#${id}`)!;
const world = element("world");
const menu = element("menu");
const game = element("game");
const tabs = [...menu.querySelectorAll<HTMLButtonElement>(".tabs button")];
const puzzleButtons = [...menu.querySelectorAll<HTMLButtonElement>(".puzzle")];
const menuButton = element<HTMLButtonElement>("to-menu");
const loom = element("board");
const cover = element("cover");
const startButton = element<HTMLButtonElement>("start");
const clearBand = element("clear");
const clearNextButton = element<HTMLButtonElement>("clear-next");
const prevButton = element<HTMLButtonElement>("prev");
const nextButton = element<HTMLButtonElement>("next");
const resetButton = element<HTMLButtonElement>("reset");

const boards = yarns.map(({ board }) => board);

let index = 0;
let board = boards[0];
let progress = newYarnProgress(board);
/** つかんでいる毛糸の番号。つかんでいなければ -1 */
let held = -1;
/** 指の位置。さわっていなければ null */
let finger: Point | null = null;
/** 毛糸が最後に進んでから、指が通った点 */
let trail: Point[] = [];
/** キーボードで選んでいるマス */
let cursor = 0;
/** 猫と毛糸玉の絵を描いたときの状態。変わったときだけ描き直す */
let drawnEnds = "";

const save = () => write(`keito:${board}`, JSON.stringify(progress));
// 途中のままページを閉じた問題も、中断した扱いにする
const readProgress = (target: string) =>
  suspend(parseYarnProgress(read(`keito:${target}`), target));
const load = (target: string) => (target === board ? progress : readProgress(target));

const ranking = startRanking({
  id: "keito",
  format: formatTime,
  puzzles: boards,
  current: () => board,
  load,
  markSent(puzzle) {
    const target = load(puzzle);
    target.sent = true;
    write(`keito:${puzzle}`, JSON.stringify(target));
  },
});

/** 盤面を見せてよいか。スタートの前と中断中は隠す */
const isVisible = () => progress.started && !progress.paused;
const isPlaying = () => isVisible() && !progress.solved;

/** メニューで、一度でも解いた問題には✓、中断した問題には「中断」を付ける */
function labelPuzzle(puzzle: number, { best, paused }: YarnProgress) {
  const side = sizeOf(boards[puzzle]);
  const stars = starLabel(yarnStars(yarns[puzzle].effort));
  const text = `${puzzle + 1}問目${best === null ? "" : "✓"} ${side}×${side} ${stars}${paused ? " 中断" : ""}`;
  const button = puzzleButtons[puzzle];
  button.setAttribute("aria-label", text);
  button.toggleAttribute("data-paused", paused);
  button.toggleAttribute("data-solved", best !== null);
  button.querySelector(".puzzle-note")!.textContent = paused ? "中断" : `${side}×${side}`;
}

/** 画面を見ずに遊ぶ人へ、選んでいるマスにあるものを伝える */
function describeCursor(): string {
  if (!isPlaying() || !loom.hasAttribute("data-keys")) return "";
  const size = sizeOf(board);
  const place = `${rowOf(cursor, size) + 1}行${colOf(cursor, size) + 1}列`;
  const pairs = pairsOf(board);
  const end = pairs.findIndex((pair) => pair.includes(cursor));
  const line = progress.lines.findIndex((cells) => cells.includes(cursor));
  const thing =
    end >= 0
      ? `${YARNS[end].name}の${pairs[end][0] === cursor ? "猫" : "毛糸玉"}`
      : line >= 0
        ? `${YARNS[line].name}の毛糸`
        : "空き";
  const holding = held >= 0 ? `、${YARNS[held].name}の毛糸をつかんでいる` : "";
  return `${place}、${thing}${holding}`;
}

function messageText(): string {
  const { solved, best } = progress;
  const record = best === null ? "" : `最速 ${formatTime(best)}`;
  return solved ? `ぜんぶつながった！ ${record}` : record;
}

// 同じ文を読み上げ直さないよう、変わったときだけ書き換える
function setText(target: HTMLElement, text: string) {
  if (target.textContent !== text) target.textContent = text;
}

/** 毛糸の先を、指の方へ少しのばした場所 */
function reachPoint(): Point | null {
  const line = progress.lines[held];
  if (!finger || !line || isJoined(line, pairsOf(board)[held])) return null;
  const [x, y] = centerOf(line.at(-1)!, sizeOf(board));
  const [dx, dy] = [finger[0] * CELL - x, finger[1] * CELL - y];
  const far = Math.hypot(dx, dy);
  if (far < 6) return null;
  const length = Math.min(far, CELL * 0.55);
  return [x + (dx / far) * length, y + (dy / far) * length];
}

/** なぞっているあいだに変わる所だけを描く */
function renderLines() {
  const { lines } = progress;
  const size = sizeOf(board);
  shape("lines").innerHTML = drawLines(size, lines, held, reachPoint());
  const joined = pairsOf(board).map((pair, i) => isJoined(lines[i], pair));
  const ends = `${board} ${joined}`;
  if (drawnEnds !== ends) {
    drawnEnds = ends;
    shape("ends").innerHTML = drawEnds(board, lines);
  }
  setText(element("count"), `${countJoined(board, lines)} / ${joined.length}組`);
}

function render() {
  const visible = isVisible();
  cover.hidden = visible;
  loom.inert = !visible;
  loom.toggleAttribute("data-held", held >= 0);
  startButton.textContent = progress.paused ? "つづきから" : "スタート";
  element("cover-note").textContent = progress.paused
    ? "中断中です。時間は止まっています"
    : "押すと盤面が見えて、時間が動きます";
  renderLines();
  if (!visible) {
    // 隠しているあいだは、問題がわからないよう何も描かない
    drawnEnds = "";
    shape("lines").replaceChildren();
    shape("ends").replaceChildren();
  }
  const size = sizeOf(board);
  shape("cursor").setAttribute(
    "transform",
    `translate(${colOf(cursor, size) * CELL} ${rowOf(cursor, size) * CELL})`,
  );

  element("number").textContent = `${index + 1}問目`;
  labelPuzzle(index, progress);
  element("time").textContent = formatTime(progress.seconds);
  world.toggleAttribute("data-solved", progress.solved);
  prevButton.disabled = index === 0;
  nextButton.disabled = index === boards.length - 1;
  nextButton.classList.toggle("ready", progress.solved);
  clearBand.hidden = !(visible && progress.solved);
  element("clear-time").textContent = formatTime(progress.seconds);
  clearNextButton.hidden = nextButton.disabled;
  resetButton.disabled = progress.paused || progress.lines.every(({ length }) => length < 2);
  setText(element("message"), messageText());
  setText(element("place"), describeCursor());
}

/** 全部つながっていたら、記録を残す */
function finish() {
  if (!isSolved(board, progress.lines)) return;
  progress.solved = true;
  progress.best = Math.min(progress.best ?? Infinity, progress.seconds);
  progress.first ??= progress.seconds;
  release();
  if (!progress.sent) void ranking.sendAndShow();
}

/** 毛糸をはなす */
function release() {
  held = -1;
  finger = null;
  save();
  render();
}

/** 解いている途中なら、時間を止めて盤面を隠す */
function pause() {
  if (!isPlaying()) return;
  progress = suspend(progress);
  release();
}

function open(nextIndex: number) {
  pause();
  index = nextIndex;
  board = boards[index];
  progress = readProgress(board);
  cursor = pairsOf(board)[0][0];
  loom.removeAttribute("data-keys");
  // 番号は問題を足すと変わるので、盤面で覚える
  write(CURRENT_KEY, board);

  const size = sizeOf(board);
  loom.querySelector("svg")!.setAttribute("viewBox", `0 0 ${size * CELL} ${size * CELL}`);
  shape("grid").innerHTML = drawGrid(size);
  loom.setAttribute(
    "aria-label",
    `${size}行${size}列の盤面。矢印キーで動き、スペースキーで毛糸をつかむ、はなす`,
  );
  const stars = yarnStars(yarns[index].effort);
  element("stars").textContent = `${size}×${size} ${starLabel(stars)}`;
  element("stars").setAttribute(
    "aria-label",
    `${size}×${size}、難しさは${stars === 0 ? starLabel(stars) : `${MAX_YARN_STARS}段階で${stars}`}`,
  );
  render();
}

/** 指が盤面のどこにあるか */
function fingerOf(event: PointerEvent): Point {
  const box = loom.getBoundingClientRect();
  const size = sizeOf(board);
  return [
    ((event.clientX - box.left - loom.clientLeft) / loom.clientWidth) * size,
    ((event.clientY - box.top - loom.clientTop) / loom.clientHeight) * size,
  ];
}

/** さわった所のマス。何もないマスなら、すぐ近くの猫、毛糸玉、毛糸の先を選ぶ */
function cellToGrab(point: Point): number {
  const size = sizeOf(board);
  const [x, y] = point.map((value) => Math.max(0, Math.min(size - 1, Math.floor(value))));
  const cell = y * size + x;
  const ends = pairsOf(board).flat();
  if (ends.includes(cell) || progress.lines.some((line) => line.includes(cell))) return cell;
  const farOf = (target: number) =>
    Math.hypot(point[0] - colOf(target, size) - 0.5, point[1] - rowOf(target, size) - 0.5);
  const [nearest] = [...ends, ...progress.lines.flatMap((line) => line.slice(-1))].sort(
    (a, b) => farOf(a) - farOf(b),
  );
  return farOf(nearest) < GRAB_REACH ? nearest : cell;
}

/** つかめたら true */
function take(cell: number): boolean {
  const taken = grab(board, progress.lines, cell);
  if (!taken) return false;
  progress.lines = taken.lines;
  held = taken.held;
  trail = [];
  return true;
}

loom.addEventListener("pointerdown", (event) => {
  if (!event.isPrimary || !isPlaying()) return;
  // 盤面の外まで指が出ても、最後まで追う
  loom.setPointerCapture(event.pointerId);
  loom.removeAttribute("data-keys");
  held = -1;
  finger = fingerOf(event);
  take(cellToGrab(finger));
  render();
});
loom.addEventListener("pointermove", (event) => {
  if (!event.isPrimary || !finger || held < 0) return;
  const size = sizeOf(board);
  const to = fingerOf(event);
  for (const point of sweep(size, finger, to)) {
    trail = [...trail, point].slice(-TRAIL_MAX);
    const cell = cellAt(size, point);
    const head = progress.lines[held].at(-1);
    if (cell === null || cell === head) continue;
    progress.lines = chase(board, progress.lines, held, cell, trail);
    if (progress.lines[held].at(-1) !== head) trail = [];
  }
  finger = to;
  renderLines();
  finish();
});
for (const type of ["pointerup", "pointercancel"]) {
  loom.addEventListener(type, () => {
    if (finger) release();
  });
}

loom.addEventListener("keydown", (event) => {
  if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey || !isPlaying()) return;
  const step = KEYS[event.key];
  if (!step && event.key !== " ") return;
  event.preventDefault();
  finger = null;
  loom.setAttribute("data-keys", "");

  if (!step) {
    if (held >= 0) release();
    else take(cursor);
  } else {
    const size = sizeOf(board);
    const [x, y] = [colOf(cursor, size) + step[0], rowOf(cursor, size) + step[1]];
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    const next = y * size + x;
    if (held >= 0) {
      const lines = pull(board, progress.lines, held, next);
      if (!lines) return;
      progress.lines = lines;
      save();
    }
    cursor = next;
  }
  render();
  finish();
});

startButton.addEventListener("click", () => {
  progress.started = true;
  progress.paused = false;
  save();
  render();
  loom.focus({ preventScroll: true });
});

resetButton.addEventListener("click", () => {
  if (progress.solved) {
    // 解き終えた問題は、時間も0に戻し、スタートを押すところから解き直す
    const { best, first, sent } = progress;
    progress = { ...newYarnProgress(board), best, first, sent };
  } else {
    progress.lines = newLines(board);
  }
  release();
  if (!progress.started) startButton.focus();
});

function moveTo(nextIndex: number) {
  open(nextIndex);
  void ranking.show();
}
prevButton.addEventListener("click", () => moveTo(index - 1));
nextButton.addEventListener("click", () => moveTo(index + 1));
clearNextButton.addEventListener("click", () => {
  moveTo(index + 1);
  // 押したボタンが消えても、キーボードで続けられるようにする
  if (!cover.hidden) startButton.focus({ preventScroll: true });
});

function showMenu() {
  pause();
  game.hidden = true;
  world.removeAttribute("data-game");
  menu.hidden = false;
  scrollTo(0, 0);
  puzzleButtons[index].focus({ preventScroll: true });
  void ranking.showScores();
}
menuButton.addEventListener("click", showMenu);

for (const tab of tabs) {
  tab.addEventListener("click", () => {
    for (const other of tabs) {
      const selected = other === tab;
      if (selected) other.setAttribute("aria-current", "true");
      else other.removeAttribute("aria-current");
      element(other.getAttribute("aria-controls")!).hidden = !selected;
    }
    // 下まで見ていたときは、切り替えた先の始まりへ戻す
    if (scrollY > menu.offsetTop) scrollTo(0, menu.offsetTop);
    void ranking.showScores();
  });
}

puzzleButtons.forEach((button, puzzle) => {
  button.addEventListener("click", () => {
    menu.hidden = true;
    game.hidden = false;
    world.setAttribute("data-game", "");
    scrollTo(0, 0);
    moveTo(puzzle);
    (cover.hidden ? menuButton : startButton).focus({ preventScroll: true });
  });
});

// 遊び方を読んだら、すぐ1問目を遊べるようにする。メニューへ戻ったときは「問題」を見せる
element("first").addEventListener("click", () => {
  tabs[1].click();
  puzzleButtons[0].click();
});

// スタートを押したときから数え始め、中断中と、ほかのタブを見ているあいだは止める
setInterval(() => {
  if (!isPlaying() || document.hidden) return;
  progress.seconds++;
  element("time").textContent = formatTime(progress.seconds);
  save();
}, 1000);

boards.forEach((target, puzzle) => labelPuzzle(puzzle, readProgress(target)));
open(Math.max(0, boards.indexOf(read(CURRENT_KEY) ?? "")));
void ranking.sendAndShow();
