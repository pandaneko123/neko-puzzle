import puzzles from "../data/puzzles.json";
import { FLOORS, FURS } from "../lib/colors";
import {
  emptyCells,
  formatTime,
  newProgress,
  parseProgress,
  suspend,
  type Progress,
} from "../lib/progress";
import {
  MAX_STARS,
  colOf,
  findAutoCrosses,
  findClashes,
  isSolved,
  rowOf,
  sizeOf,
  starLabel,
} from "../lib/puzzle";
import { startRanking } from "./ranking";
import { read, write } from "./storage";

const MARK_NAMES = ["空", "✕", "猫"];
const CURRENT_KEY = "neko:current";
const AUTO_KEY = "neko:auto-cross";

const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const world = element("world");
const menu = element("menu");
const game = element("game");
const tabs = [...menu.querySelectorAll<HTMLButtonElement>(".tabs button")];
const puzzleButtons = [...menu.querySelectorAll<HTMLButtonElement>(".puzzle")];
const menuButton = element<HTMLButtonElement>("to-menu");
const board = element("board");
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
const autoCheck = element<HTMLInputElement>("auto-cross");
// ページにはいちばん大きい盤面の分のマスがある。小さい盤面では、余りを隠す
const allButtons = [...board.querySelectorAll<HTMLButtonElement>(".cell")];

let index = 0;
let rooms = "";
let size = 0;
let cellButtons: HTMLButtonElement[] = [];
let progress: Progress = newProgress(0);
let history: string[] = [];

// 問題を差し替えたときに古い記録が混ざらないよう、部屋の配置を保存の名前にする
const save = () => write(`neko:${rooms}`, JSON.stringify(progress));

// 途中のままページを閉じた問題も、中断した扱いにする
const readProgress = (puzzle: string) =>
  suspend(parseProgress(read(`neko:${puzzle}`), puzzle.length));

const load = (puzzle: string) => (puzzle === rooms ? progress : readProgress(puzzle));

const ranking = startRanking({
  id: "neko",
  format: formatTime,
  puzzles,
  current: () => rooms,
  load,
  markSent(puzzle) {
    const target = load(puzzle);
    target.sent = true;
    write(`neko:${puzzle}`, JSON.stringify(target));
  },
});

/** 難しさの星。ページを作るときに数えて、選択欄に入れてある */
const starsOf = (puzzle: number) => Number(numberSelect.options[puzzle].dataset.stars);

/** 盤面を見せてよいか。スタートの前と中断中は隠す */
const isVisible = () => progress.started && !progress.paused;

/** 選択欄とメニューで、一度でも解いた問題には✓、中断した問題には「中断」を付ける */
function labelPuzzle(puzzle: number, { best, paused }: Progress) {
  const side = sizeOf(puzzles[puzzle]);
  const check = best === null ? "" : "✓";
  const text = `${puzzle + 1}問目${check} ${side}×${side} ${starLabel(starsOf(puzzle))}${paused ? " 中断" : ""}`;
  numberSelect.options[puzzle].text = text;

  const button = puzzleButtons[puzzle];
  button.setAttribute("aria-label", text);
  button.toggleAttribute("data-paused", paused);
  button.toggleAttribute("data-solved", best !== null);
  button.querySelector(".puzzle-note")!.textContent = paused ? "中断" : `${side}×${side}`;
}

/** 部屋の色と壁を描く。隠しているあいだは、問題がわからないよう何も描かない */
function drawRooms() {
  const visible = isVisible();
  cover.hidden = visible;
  board.inert = !visible;
  startButton.textContent = progress.paused ? "つづきから" : "スタート";
  element("cover-note").textContent = progress.paused
    ? "中断中です。時間は止まっています"
    : "押すと盤面が見えて、時間が動きます";
  cellButtons.forEach((button, cell) => {
    const room = Number(rooms[cell]);
    const wallTop = rowOf(cell, size) > 0 && rooms[cell - size] !== rooms[cell];
    const wallLeft = colOf(cell, size) > 0 && rooms[cell - 1] !== rooms[cell];
    button.style.setProperty("--floor", visible ? FLOORS[room] : null);
    button.style.setProperty("--fur", visible ? FURS[room] : null);
    button.toggleAttribute("data-wall-top", visible && wallTop);
    button.toggleAttribute("data-wall-left", visible && wallLeft);
  });
}

const findCats = () =>
  [...progress.cells].flatMap((mark, cell) => (mark === "2" ? [cell] : []));

/** 画面に出すマスの状態。自動の✕は保存せず、猫の場所から毎回決める */
function shownMarks(): number[] {
  const crosses = autoCheck.checked ? findAutoCrosses(size, findCats()) : new Set<number>();
  return [...progress.cells].map((mark, cell) => (crosses.has(cell) ? 1 : Number(mark)));
}

function render() {
  drawRooms();
  const cats = findCats();
  const marks = shownMarks();
  const visible = isVisible();
  const clashing = findClashes(rooms, visible ? cats : []);

  cellButtons.forEach((button, cell) => {
    const mark = marks[cell];
    const clash = clashing.has(cell);
    const place = `${rowOf(cell, size) + 1}行${colOf(cell, size) + 1}列`;
    button.dataset.mark = String(mark);
    button.toggleAttribute("data-clash", clash);
    button.setAttribute(
      "aria-label",
      visible
        ? `${place}、部屋${Number(rooms[cell]) + 1}、${MARK_NAMES[mark]}${clash ? "、けんか中" : ""}`
        : place,
    );
  });

  numberSelect.value = String(index);
  element("number-label").textContent = `${index + 1}問目`;
  labelPuzzle(index, progress);
  element("count").textContent = `${cats.length}/${size}匹`;
  element("time").textContent = formatTime(progress.seconds);
  board.classList.toggle("solved", progress.solved);
  world.toggleAttribute("data-solved", progress.solved);
  prevButton.disabled = index === 0;
  nextButton.disabled = index === puzzles.length - 1;
  nextButton.classList.toggle("ready", progress.solved);
  clearBand.hidden = !(visible && progress.solved);
  element("clear-time").textContent = formatTime(progress.seconds);
  clearNextButton.hidden = nextButton.disabled;
  undoButton.disabled = history.length === 0 || progress.solved;
  resetButton.disabled = progress.paused || progress.cells === emptyCells(rooms.length);

  const best = progress.best === null ? "" : `最速 ${formatTime(progress.best)}`;
  const text = progress.solved
    ? `クリア！ ${best}`
    : clashing.size > 0
      ? "場所を取り合っている猫がいます"
      : best;
  // 同じ文を読み上げ直さないよう、変わったときだけ書き換える
  if (message.textContent !== text) message.textContent = text;
}

/** 解いている途中なら、時間を止めて盤面を隠す */
function pause() {
  if (!isVisible() || progress.solved) return;
  progress = suspend(progress);
  history = [];
  save();
  render();
}

function open(nextIndex: number) {
  pause();
  index = nextIndex;
  rooms = puzzles[index];
  progress = readProgress(rooms);
  history = [];
  // 番号は問題を足すと変わるので、部屋の配置で覚える
  write(CURRENT_KEY, rooms);

  size = sizeOf(rooms);
  cellButtons = allButtons.slice(0, rooms.length);
  allButtons.forEach((button, cell) => {
    button.hidden = cell >= rooms.length;
    button.tabIndex = cell === 0 ? 0 : -1;
  });
  board.style.setProperty("--size", String(size));
  board.setAttribute(
    "aria-label",
    `${size}行${size}列の盤面。矢印キーで移動、Enterで切り替え`,
  );

  const stars = starsOf(index);
  element("tap-hint").hidden = stars > 0;
  element("stars").textContent =
    `${size}×${size} ${starLabel(stars)}`;
  element("stars").setAttribute(
    "aria-label",
    `${size}×${size}、難しさは${stars === 0 ? starLabel(stars) : `${MAX_STARS}段階で${stars}`}`,
  );

  render();
}

function press(cell: number) {
  if (!isVisible() || progress.solved) return;
  history.push(progress.cells);
  const marks = [...progress.cells];
  marks[cell] = String((shownMarks()[cell] + 1) % MARK_NAMES.length);
  progress.cells = marks.join("");

  if (isSolved(rooms, findCats())) {
    progress.solved = true;
    progress.best = Math.min(progress.best ?? Infinity, progress.seconds);
    progress.first ??= progress.seconds;
  }
  save();
  render();
  if (progress.solved && !progress.sent) void ranking.sendAndShow();
}

function focusCell(cell: number) {
  cellButtons.forEach((button, i) => (button.tabIndex = i === cell ? 0 : -1));
  cellButtons[cell].focus();
}

allButtons.forEach((button, cell) => {
  button.addEventListener("click", () => {
    focusCell(cell);
    press(cell);
  });
});

board.addEventListener("keydown", (event) => {
  const cell = cellButtons.indexOf(document.activeElement as HTMLButtonElement);
  if (cell === -1) return;
  let target: number;
  if (event.key === "ArrowUp") target = cell - size;
  else if (event.key === "ArrowDown") target = cell + size;
  else if (event.key === "ArrowLeft") target = colOf(cell, size) > 0 ? cell - 1 : -1;
  else if (event.key === "ArrowRight") target = colOf(cell, size) < size - 1 ? cell + 1 : -1;
  else return;
  event.preventDefault();
  if (cellButtons[target]) focusCell(target);
});

startButton.addEventListener("click", () => {
  progress.started = true;
  progress.paused = false;
  save();
  render();
  focusCell(0);
});

autoCheck.checked = read(AUTO_KEY) === "1";
autoCheck.addEventListener("change", () => {
  write(AUTO_KEY, autoCheck.checked ? "1" : "0");
  render();
});

undoButton.addEventListener("click", () => {
  const previous = history.pop();
  if (previous === undefined) return;
  progress.cells = previous;
  save();
  render();
});

resetButton.addEventListener("click", () => {
  if (progress.solved) {
    // 解き終えた問題は、時間も0に戻し、スタートを押すところから解き直す
    const { best, first, sent } = progress;
    progress = { ...newProgress(rooms.length), best, first, sent };
    history = [];
  } else {
    history.push(progress.cells);
    progress.cells = emptyCells(rooms.length);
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

tabs.forEach((tab) => {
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
});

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
  if (!isVisible() || progress.solved || document.hidden) return;
  progress.seconds++;
  element("time").textContent = formatTime(progress.seconds);
  save();
}, 1000);

puzzles.forEach((id, puzzle) => labelPuzzle(puzzle, readProgress(id)));
open(Math.max(0, puzzles.indexOf(read(CURRENT_KEY) ?? "")));
void ranking.sendAndShow();
