import puzzles from "../data/puzzles.json";
import {
  EMPTY_CELLS,
  formatTime,
  newProgress,
  parseProgress,
  type Progress,
} from "../lib/progress";
import { MAX_STARS, SIZE, colOf, findClashes, isSolved, rowOf } from "../lib/puzzle";
import { startRanking } from "./ranking";
import { read, write } from "./storage";

const FLOORS = ["#f6cf65", "#93c47d", "#86bce8", "#f0907a", "#bd9be0", "#f7bfd0", "#d3ab7c", "#93ddd0"];
const FURS = ["#fff", "#f4a340", "#fbe3bd", "#8d8f98", "#fff", "#c98a55", "#fff4dc", "#f4a340"];
const MARK_NAMES = ["空", "✕", "猫"];
const CURRENT_KEY = "neko:current";

const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const board = element("board");
const cover = element("cover");
const startButton = element<HTMLButtonElement>("start");
const message = element("message");
const prevButton = element<HTMLButtonElement>("prev");
const nextButton = element<HTMLButtonElement>("next");
const undoButton = element<HTMLButtonElement>("undo");
const resetButton = element<HTMLButtonElement>("reset");
const numberSelect = element<HTMLSelectElement>("number");
const cellButtons = [...board.querySelectorAll<HTMLButtonElement>(".cell")];

let index = 0;
let rooms = "";
let progress: Progress = newProgress();
let history: string[] = [];

// 問題を差し替えたときに古い記録が混ざらないよう、部屋の配置を保存の名前にする
const save = () => write(`neko:${rooms}`, JSON.stringify(progress));

const load = (puzzle: string) =>
  puzzle === rooms ? progress : parseProgress(read(`neko:${puzzle}`));

const ranking = startRanking({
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

/** 選択欄に星を出し、一度でも解いた問題には✓を付ける */
function labelOption(puzzle: number, { best }: Progress) {
  numberSelect.options[puzzle].text = `${puzzle + 1}問目${best === null ? "" : "✓"} ${"★".repeat(starsOf(puzzle))}`;
}

/** 部屋の色と壁を描く。始めるまでは、問題がわからないよう何も描かない */
function drawRooms() {
  const { started } = progress;
  cover.hidden = started;
  board.inert = !started;
  cellButtons.forEach((button, cell) => {
    const room = Number(rooms[cell]);
    const wallTop = rowOf(cell) > 0 && rooms[cell - SIZE] !== rooms[cell];
    const wallLeft = colOf(cell) > 0 && rooms[cell - 1] !== rooms[cell];
    button.style.setProperty("--floor", started ? FLOORS[room] : null);
    button.style.setProperty("--fur", started ? FURS[room] : null);
    button.toggleAttribute("data-wall-top", started && wallTop);
    button.toggleAttribute("data-wall-left", started && wallLeft);
  });
}

function render() {
  drawRooms();
  const cats = [...progress.cells].flatMap((mark, cell) => (mark === "2" ? [cell] : []));
  const clashing = findClashes(rooms, cats);

  cellButtons.forEach((button, cell) => {
    const mark = Number(progress.cells[cell]);
    const clash = clashing.has(cell);
    button.dataset.mark = String(mark);
    button.toggleAttribute("data-clash", clash);
    button.setAttribute(
      "aria-label",
      progress.started
        ? `${rowOf(cell) + 1}行${colOf(cell) + 1}列、部屋${Number(rooms[cell]) + 1}、${MARK_NAMES[mark]}${clash ? "、けんか中" : ""}`
        : `${rowOf(cell) + 1}行${colOf(cell) + 1}列`,
    );
  });

  numberSelect.value = String(index);
  labelOption(index, progress);
  element("count").textContent = `${cats.length}/${SIZE}匹`;
  element("time").textContent = formatTime(progress.seconds);
  board.classList.toggle("solved", progress.solved);
  prevButton.disabled = index === 0;
  nextButton.disabled = index === puzzles.length - 1;
  nextButton.classList.toggle("ready", progress.solved);
  undoButton.disabled = history.length === 0 || progress.solved;
  resetButton.disabled = progress.cells === EMPTY_CELLS;

  const best = progress.best === null ? "" : `最速 ${formatTime(progress.best)}`;
  const text = progress.solved
    ? `みんな落ち着きました！ ${best}`
    : clashing.size > 0
      ? "場所を取り合っている猫がいます"
      : best;
  // 同じ文を読み上げ直さないよう、変わったときだけ書き換える
  if (message.textContent !== text) message.textContent = text;
}

function open(nextIndex: number) {
  index = nextIndex;
  rooms = puzzles[index];
  progress = parseProgress(read(`neko:${rooms}`));
  history = [];
  write(CURRENT_KEY, String(index));

  const stars = starsOf(index);
  element("stars").textContent = "★".repeat(stars) + "☆".repeat(MAX_STARS - stars);
  element("stars").setAttribute("aria-label", `${MAX_STARS}段階で${stars}`);

  render();
}

function press(cell: number) {
  if (!progress.started || progress.solved) return;
  history.push(progress.cells);
  const marks = [...progress.cells];
  marks[cell] = String((Number(marks[cell]) + 1) % MARK_NAMES.length);
  progress.cells = marks.join("");

  const cats = marks.flatMap((mark, i) => (mark === "2" ? [i] : []));
  if (isSolved(rooms, cats)) {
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

cellButtons.forEach((button, cell) => {
  button.addEventListener("click", () => {
    focusCell(cell);
    press(cell);
  });
});

board.addEventListener("keydown", (event) => {
  const cell = cellButtons.indexOf(document.activeElement as HTMLButtonElement);
  if (cell === -1) return;
  let target: number;
  if (event.key === "ArrowUp") target = cell - SIZE;
  else if (event.key === "ArrowDown") target = cell + SIZE;
  else if (event.key === "ArrowLeft") target = colOf(cell) > 0 ? cell - 1 : -1;
  else if (event.key === "ArrowRight") target = colOf(cell) < SIZE - 1 ? cell + 1 : -1;
  else return;
  event.preventDefault();
  if (cellButtons[target]) focusCell(target);
});

startButton.addEventListener("click", () => {
  progress.started = true;
  save();
  render();
  focusCell(0);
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
    progress = { ...newProgress(), best, first, sent };
    history = [];
  } else {
    history.push(progress.cells);
    progress.cells = EMPTY_CELLS;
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
numberSelect.addEventListener("change", () => moveTo(Number(numberSelect.value)));

// スタートを押したときから数え始め、ほかのタブを見ているあいだは止める
setInterval(() => {
  if (!progress.started || progress.solved || document.hidden) return;
  progress.seconds++;
  element("time").textContent = formatTime(progress.seconds);
  save();
}, 1000);

puzzles.forEach((id, puzzle) => labelOption(puzzle, parseProgress(read(`neko:${id}`))));
const saved = Number(read(CURRENT_KEY));
open(Number.isInteger(saved) && saved >= 0 && saved < puzzles.length ? saved : 0);
void ranking.sendAndShow();
