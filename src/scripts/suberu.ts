// 「すべる猫」の盤面の動き
import slideData from "../data/slides.json";
import { formatTime, suspend } from "../lib/progress";
import { colOf, rowOf, sizeOf, starLabel } from "../lib/puzzle";
import {
  MAX_SLIDE_STARS,
  follow,
  goalOf,
  hasFallen,
  slide,
  slideStars,
  type Direction,
} from "../lib/slide";
import { movesSinceStuck, solve } from "../lib/slide-solve";
import { CELL, drawBoard } from "../lib/slide-art";
import { newSlideProgress, parseSlideProgress, type SlideProgress } from "../lib/slide-progress";
import { startRanking } from "./ranking";
import { read, write } from "./storage";

const CURRENT_KEY = "suberu:current";
const KEYS: Record<string, Direction> = {
  ArrowUp: "u",
  ArrowDown: "d",
  ArrowLeft: "l",
  ArrowRight: "r",
};
/** もう解けない形になってから、これより多く動かしたら知らせる（手）。すぐだと、答えのヒントになる */
const STUCK_MOVES = 5;
/** 指がこれだけ動いたら、はらったとみなす（px） */
const SWIPE = 24;
/** 止まった猫が、最初の1マスをすべる時間（ms）。同じ割合で速くなるので、nマスなら√n倍 */
const FIRST_CELL = 160;
/** 進んだ割合が時間の2乗になる曲線（加速度が一定） */
const ACCELERATE = "cubic-bezier(.3333, 0, .6667, .3333)";
/** 猫が穴に落ちきるまでの時間（ms） */
const FALL = 1000;
/** 解けた猫が2回はねるまでの時間（ms）。1匹だけなので、帯に隠れる前に見せる */
const DANCE = 1200;

const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const world = element("world");
const menu = element("menu");
const game = element("game");
const tabs = [...menu.querySelectorAll<HTMLButtonElement>(".tabs button")];
const puzzleButtons = [...menu.querySelectorAll<HTMLButtonElement>(".puzzle")];
const menuButton = element<HTMLButtonElement>("to-menu");
const rink = element("board");
const picture = rink.querySelector("svg")!;
const tiles = document.querySelector<SVGGElement>("#tiles")!;
const skater = document.querySelector<SVGGElement>("#skater")!;
const cover = element("cover");
const startButton = element<HTMLButtonElement>("start");
const clearBand = element("clear");
const fallenBand = element("fallen");
const clearNextButton = element<HTMLButtonElement>("clear-next");
const message = element("message");
const prevButton = element<HTMLButtonElement>("prev");
const nextButton = element<HTMLButtonElement>("next");
const resetButton = element<HTMLButtonElement>("reset");
const padButtons = [...element("pad").querySelectorAll<HTMLButtonElement>("[data-direction]")];
const calm = matchMedia("(prefers-reduced-motion: reduce)");

const slides = slideData.map(({ board }) => board);
const starsOf = (puzzle: number) => slideStars(slideData[puzzle].chance);

let index = 0;
let board = "";
/** 開いている問題を解いた結果。最短の手数と、もう解けないかを見るのに使う */
let solution = solve(slides[0])!;
let progress = newSlideProgress();
/** 直前の1手で、魚を通り過ぎたか */
let missed = false;
let motion: Animation | undefined;

const save = () => write(`suberu:${board}`, JSON.stringify(progress));
// 途中のままページを閉じた問題も、中断した扱いにする
const readProgress = (target: string) =>
  suspend(parseSlideProgress(read(`suberu:${target}`), target));
const load = (target: string) => (target === board ? progress : readProgress(target));

const ranking = startRanking({
  id: "suberu",
  format: formatTime,
  puzzles: slides,
  current: () => board,
  load,
  markSent(puzzle) {
    const target = load(puzzle);
    target.sent = true;
    write(`suberu:${puzzle}`, JSON.stringify(target));
  },
});

/** 盤面を見せてよいか。スタートの前と中断中は隠す */
const isVisible = () => progress.started && !progress.paused;
const isPlaying = () => isVisible() && !progress.solved;
const place = () => follow(board, progress.path)!;

/** メニューで、一度でも解いた問題には✓、中断した問題には「中断」を付ける */
function labelPuzzle(puzzle: number, { best, paused }: SlideProgress) {
  const side = sizeOf(slides[puzzle]);
  const stars = starLabel(starsOf(puzzle));
  const text = `${puzzle + 1}問目${best === null ? "" : "✓"} ${side}×${side} ${stars}${paused ? " 中断" : ""}`;
  const button = puzzleButtons[puzzle];
  button.setAttribute("aria-label", text);
  button.toggleAttribute("data-paused", paused);
  button.toggleAttribute("data-solved", best !== null);
  button.querySelector(".puzzle-note")!.textContent = paused ? "中断" : `${side}×${side}`;
}

const placeName = (cell: number) =>
  `${rowOf(cell, sizeOf(board)) + 1}行${colOf(cell, sizeOf(board)) + 1}列`;

/** 画面を見ずに遊ぶ人へ、猫の場所と、それぞれの向きへ何マスすべるかを伝える */
function describePlace(): string {
  if (!isVisible()) return "";
  const now = place();
  if (hasFallen(now)) return `猫は${placeName(now.cell)}の穴に落ちた`;
  const reach = (direction: Direction) => {
    const cells = slide(board, now, direction);
    if (now.holes.includes(cells.at(-1)!)) return `${cells.length}で穴に落ちる`;
    const cracks = cells.filter((cell) => board[cell] === "t").length;
    return `${cells.length}${cracks ? `（ひび${cracks}つ）` : ""}`;
  };
  return `猫は${placeName(now.cell)}${board[now.cell] === "t" ? "のひびの上" : ""}、魚は${placeName(goalOf(board))}。すべるマスの数は、上${reach("u")}、下${reach("d")}、左${reach("l")}、右${reach("r")}`;
}

function messageText(): string {
  const { solved, best, fewest, path } = progress;
  const record = best === null ? "" : `最速 ${formatTime(best)}・最少 ${fewest}手`;
  if (solved) {
    return `つかまえた！${path.length === solution.moves ? " 最短！" : ""}`;
  }
  if (hasFallen(place())) return "";
  if (movesSinceStuck(board, path, solution) > STUCK_MOVES) {
    return "もう解けない。「はじめから」でやり直そう";
  }
  return missed ? "魚を通り過ぎてしまった" : record;
}

// 同じ文を読み上げ直さないよう、変わったときだけ書き換える
function setText(target: HTMLElement, text: string) {
  if (target.textContent !== text) target.textContent = text;
}

const spotOf = (cell: number) =>
  `translate(${colOf(cell, sizeOf(board)) * CELL}px, ${rowOf(cell, sizeOf(board)) * CELL}px)`;

/** 割れた氷を穴の絵にする。すべる動き（ms）に合わせ、猫が通ったところから割る */
function showHoles(holes: readonly number[], cells: number[], time: number) {
  for (const tile of tiles.querySelectorAll<SVGGElement>("[data-crack]")) {
    const cell = Number(tile.dataset.crack);
    tile.toggleAttribute("data-broken", holes.includes(cell));
    // だんだん速くなるので、着く時間は進んだ割合の平方根になる
    const passed = Math.sqrt((cells.indexOf(cell) + 1) / cells.length || 0);
    tile.style.setProperty("--wait", `${Math.round(passed * time)}ms`);
  }
}

/** 最後にすべった向きを向く。すべる前と、魚の所で止まったあとは正面 */
function face(sliding: boolean) {
  const direction = progress.solved && !sliding ? "d" : (progress.path.at(-1) ?? "d");
  skater.querySelector("use")!.setAttribute("href", `#cat-${direction}`);
}

/** cells は今すべったマス、time はすべる動きの長さ（ms） */
function render(cells: number[] = [], time = 0) {
  const visible = isVisible();
  const now = place();
  const fallen = hasFallen(now);
  cover.hidden = visible;
  rink.inert = !visible;
  startButton.textContent = progress.paused ? "つづきから" : "スタート";
  element("cover-note").textContent = progress.paused
    ? "中断中です。時間は止まっています"
    : "押すと盤面が見えて、時間が動きます";
  // 隠しているあいだは、問題がわからないよう何も描かない
  if (!visible) tiles.replaceChildren();
  else if (!tiles.hasChildNodes()) tiles.innerHTML = drawBoard(board, starsOf(index));
  showHoles(now.holes, cells, time);
  skater.style.display = visible ? "" : "none";
  if (visible) skater.style.transform = spotOf(now.cell);
  skater.toggleAttribute("data-fallen", fallen);
  skater.style.setProperty("--wait", `${time}ms`);
  tiles.style.setProperty("--wait", `${time}ms`);
  skater.style.setProperty("--fall", `${FALL}ms`);
  // 落ちきるのを見せてから、帯を出す。動きがないときは、すぐに出す
  fallenBand.style.setProperty("--wait", `${time > 0 ? time + FALL : 0}ms`);
  clearBand.style.setProperty("--wait", `${time > 0 ? time + DANCE : 0}ms`);
  face(time > 0);

  element("number").textContent = `${index + 1}問目`;
  labelPuzzle(index, progress);
  element("count").textContent = `${progress.path.length}手 / 最短${solution.moves}`;
  element("time").textContent = formatTime(progress.seconds);
  world.toggleAttribute("data-solved", progress.solved);
  prevButton.disabled = index === 0;
  nextButton.disabled = index === slides.length - 1;
  nextButton.classList.toggle("ready", progress.solved);
  clearBand.hidden = !(visible && progress.solved);
  fallenBand.hidden = !(visible && fallen);
  clearNextButton.hidden = nextButton.disabled;
  for (const button of padButtons) button.disabled = !isPlaying() || fallen;
  resetButton.disabled = progress.paused || progress.path === "";
  setText(message, messageText());
  setText(element("place"), describePlace());
}

function move(direction: Direction) {
  const from = place();
  if (!isPlaying() || hasFallen(from)) return;
  const cells = slide(board, from, direction);
  if (cells.length === 0) return;

  progress.path += direction;
  const goal = goalOf(board);
  progress.solved = cells.at(-1) === goal;
  missed = !progress.solved && cells.includes(goal);
  if (progress.solved) {
    progress.best = Math.min(progress.best ?? Infinity, progress.seconds);
    progress.fewest = Math.min(progress.fewest ?? Infinity, progress.path.length);
    progress.first ??= progress.seconds;
  }
  save();
  const time = calm.matches ? 0 : FIRST_CELL * Math.sqrt(cells.length);
  render(cells, time);
  // 続けて動かしたときは、前の動きを終わらせてから次を見せる
  motion?.finish();
  if (time > 0) {
    motion = skater.animate([{ transform: spotOf(from.cell) }, { transform: spotOf(cells.at(-1)!) }], {
      duration: time,
      easing: ACCELERATE,
    });
    motion.onfinish = () => face(false);
  }
  if (progress.solved && !progress.sent) void ranking.sendAndShow();
}

/** 解いている途中なら、時間を止めて盤面を隠す */
function pause() {
  if (!isPlaying()) return;
  progress = suspend(progress);
  missed = false;
  save();
  render();
}

function open(nextIndex: number) {
  pause();
  motion?.finish();
  index = nextIndex;
  board = slides[index];
  solution = solve(board)!;
  progress = readProgress(board);
  missed = false;
  // 番号は問題を足すと変わるので、盤面で覚える
  write(CURRENT_KEY, board);

  const size = sizeOf(board);
  picture.setAttribute("viewBox", `0 0 ${size * CELL} ${size * CELL}`);
  tiles.replaceChildren();
  rink.setAttribute("aria-label", `${size}行${size}列の氷。矢印キーで猫がすべる`);
  const stars = starsOf(index);
  element("stars").textContent = `${size}×${size} ${starLabel(stars)}`;
  element("stars").setAttribute(
    "aria-label",
    `${size}×${size}、難しさは${stars === 0 ? starLabel(stars) : `${MAX_SLIDE_STARS}段階で${stars}`}`,
  );
  render();
}

for (const button of padButtons) {
  button.addEventListener("click", () => move(button.dataset.direction as Direction));
}

document.addEventListener("keydown", (event) => {
  const direction = KEYS[event.key];
  if (!direction || game.hidden || !isPlaying()) return;
  if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
  // 名前の入力欄では、矢印キーを本来の動きのままにする
  if ((event.target as Element).matches("input")) return;
  event.preventDefault();
  move(direction);
});

let swipeFrom: { x: number; y: number } | null = null;
rink.addEventListener("pointerdown", (event) => {
  if (!event.isPrimary) return;
  swipeFrom = { x: event.clientX, y: event.clientY };
  // 盤面の外まで指が出ても、最後まで追う
  rink.setPointerCapture(event.pointerId);
});
rink.addEventListener("pointermove", (event) => {
  if (!swipeFrom || !event.isPrimary) return;
  const x = event.clientX - swipeFrom.x;
  const y = event.clientY - swipeFrom.y;
  if (Math.max(Math.abs(x), Math.abs(y)) < SWIPE) return;
  // 1回はらうごとに1手
  swipeFrom = null;
  if (Math.abs(x) > Math.abs(y)) move(x > 0 ? "r" : "l");
  else move(y > 0 ? "d" : "u");
});
for (const type of ["pointerup", "pointercancel"]) {
  rink.addEventListener(type, () => (swipeFrom = null));
}

startButton.addEventListener("click", () => {
  progress.started = true;
  progress.paused = false;
  save();
  render();
  rink.focus({ preventScroll: true });
});

element("fallen-reset").addEventListener("click", () => {
  resetButton.click();
  // 押したボタンが消えても、キーボードで続けられるようにする
  rink.focus({ preventScroll: true });
});

resetButton.addEventListener("click", () => {
  motion?.finish();
  missed = false;
  if (progress.solved) {
    // 解き終えた問題は、時間も0に戻し、スタートを押すところから解き直す
    const { best, fewest, first, sent } = progress;
    progress = { ...newSlideProgress(), best, fewest, first, sent };
  } else {
    progress.path = "";
  }
  save();
  render();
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

// スタートを押したときから数え始め、中断中、穴に落ちてからやり直すまで、ほかのタブを見ているあいだは止める
setInterval(() => {
  if (!isPlaying() || hasFallen(place()) || document.hidden) return;
  progress.seconds++;
  element("time").textContent = formatTime(progress.seconds);
  save();
}, 1000);

slides.forEach((target, puzzle) => labelPuzzle(puzzle, readProgress(target)));
open(Math.max(0, slides.indexOf(read(CURRENT_KEY) ?? "")));
void ranking.sendAndShow();
