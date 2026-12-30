// 「すべる猫」の盤面の動き
import slides from "../data/slides.json";
import { formatTime, suspend } from "../lib/progress";
import { colOf, rowOf, sizeOf, starLabel } from "../lib/puzzle";
import {
  MAX_SLIDE_STARS,
  countMoves,
  follow,
  goalOf,
  slide,
  slideStars,
  type Direction,
} from "../lib/slide";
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
/** 指がこれだけ動いたら、はらったとみなす（px） */
const SWIPE = 24;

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
const clearNextButton = element<HTMLButtonElement>("clear-next");
const message = element("message");
const prevButton = element<HTMLButtonElement>("prev");
const nextButton = element<HTMLButtonElement>("next");
const undoButton = element<HTMLButtonElement>("undo");
const resetButton = element<HTMLButtonElement>("reset");
const numberSelect = element<HTMLSelectElement>("number");
const padButtons = [...element("pad").querySelectorAll<HTMLButtonElement>("button")];
const calm = matchMedia("(prefers-reduced-motion: reduce)");

let index = 0;
let board = "";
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
const catCell = () => follow(board, progress.path)!;

/** 選択欄とメニューで、一度でも解いた問題には✓、中断した問題には「中断」を付ける */
function labelPuzzle(puzzle: number, { best, paused }: SlideProgress) {
  const side = sizeOf(slides[puzzle]);
  const stars = starLabel(slideStars(countMoves(slides[puzzle])));
  const text = `${puzzle + 1}問目${best === null ? "" : "✓"} ${side}×${side} ${stars}${paused ? " 中断" : ""}`;
  numberSelect.options[puzzle].text = text;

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
  const cat = catCell();
  const reach = (direction: Direction) => slide(board, cat, direction).length;
  return `猫は${placeName(cat)}、魚は${placeName(goalOf(board))}。すべるマスの数は、上${reach("u")}、下${reach("d")}、左${reach("l")}、右${reach("r")}`;
}

function messageText(): string {
  const { solved, best, fewest, path } = progress;
  const record = best === null ? "" : `最速 ${formatTime(best)}・最少 ${fewest}手`;
  if (solved) {
    return `つかまえた！ ${path.length === countMoves(board) ? "最短！ " : ""}${record}`;
  }
  return missed ? "魚を通り過ぎてしまった" : record;
}

// 同じ文を読み上げ直さないよう、変わったときだけ書き換える
function setText(target: HTMLElement, text: string) {
  if (target.textContent !== text) target.textContent = text;
}

const spotOf = (cell: number) =>
  `translate(${colOf(cell, sizeOf(board)) * CELL}px, ${rowOf(cell, sizeOf(board)) * CELL}px)`;

function render() {
  const visible = isVisible();
  cover.hidden = visible;
  rink.inert = !visible;
  startButton.textContent = progress.paused ? "つづきから" : "スタート";
  element("cover-note").textContent = progress.paused
    ? "中断中です。時間は止まっています"
    : "押すと盤面が見えて、時間が動きます";
  // 隠しているあいだは、問題がわからないよう何も描かない
  if (!visible) tiles.replaceChildren();
  else if (!tiles.hasChildNodes()) tiles.innerHTML = drawBoard(board, slideStars(countMoves(board)));
  skater.style.display = visible ? "" : "none";
  if (visible) skater.style.transform = spotOf(catCell());
  // 最後にすべった向きを向く。すべる前は正面
  skater.querySelector("use")!.setAttribute("href", `#cat-${progress.path.at(-1) ?? "d"}`);

  numberSelect.value = String(index);
  element("number-label").textContent = `${index + 1}問目`;
  labelPuzzle(index, progress);
  element("count").textContent = `${progress.path.length}手 / 最短${countMoves(board)}`;
  element("time").textContent = formatTime(progress.seconds);
  world.toggleAttribute("data-solved", progress.solved);
  prevButton.disabled = index === 0;
  nextButton.disabled = index === slides.length - 1;
  nextButton.classList.toggle("ready", progress.solved);
  clearBand.hidden = !(visible && progress.solved);
  element("clear-time").textContent = formatTime(progress.seconds);
  clearNextButton.hidden = nextButton.disabled;
  for (const button of padButtons) button.disabled = !isPlaying();
  undoButton.disabled = !isPlaying() || progress.path === "";
  resetButton.disabled = progress.paused || progress.path === "";
  setText(message, messageText());
  setText(element("place"), describePlace());
}

function move(direction: Direction) {
  if (!isPlaying()) return;
  const from = catCell();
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
  render();
  // 続けて動かしたときは、前の動きを終わらせてから次を見せる
  motion?.finish();
  if (!calm.matches) {
    motion = skater.animate([{ transform: spotOf(from) }, { transform: spotOf(cells.at(-1)!) }], {
      duration: 90 + cells.length * 35,
      easing: "cubic-bezier(.3, .1, .4, 1)",
    });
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
  progress = readProgress(board);
  missed = false;
  // 番号は問題を足すと変わるので、盤面で覚える
  write(CURRENT_KEY, board);

  const size = sizeOf(board);
  picture.setAttribute("viewBox", `0 0 ${size * CELL} ${size * CELL}`);
  tiles.replaceChildren();
  rink.setAttribute("aria-label", `${size}行${size}列の氷。矢印キーで猫がすべる`);
  const stars = slideStars(countMoves(board));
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
  // 問題の選択欄と名前の入力欄では、矢印キーを本来の動きのままにする
  if ((event.target as Element).matches("select, input")) return;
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

undoButton.addEventListener("click", () => {
  motion?.finish();
  progress.path = progress.path.slice(0, -1);
  missed = false;
  save();
  render();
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
numberSelect.addEventListener("change", () => moveTo(Number(numberSelect.value)));

menuButton.addEventListener("click", () => {
  pause();
  game.hidden = true;
  world.removeAttribute("data-game");
  menu.hidden = false;
  scrollTo(0, 0);
  puzzleButtons[index].focus({ preventScroll: true });
  void ranking.showScores();
});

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

slides.forEach((target, puzzle) => labelPuzzle(puzzle, readProgress(target)));
open(Math.max(0, slides.indexOf(read(CURRENT_KEY) ?? "")));
void ranking.sendAndShow();
