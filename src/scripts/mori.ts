// 「森のかくれんぼ」の盤面の動き
import forests from "../data/forests.json";
import { CATS, FOREST_SIZE, hintCells, search } from "../lib/forest";
import {
  isSolved,
  newForestProgress,
  parseForestProgress,
  type ForestProgress,
} from "../lib/forest-progress";
import { colOf, rowOf } from "../lib/puzzle";
import { startRanking } from "./ranking";
import { read, write } from "./storage";

const CURRENT_KEY = "mori:current";
/** 見つける順の、猫の毛の色 */
const FURS = ["#f4a340", "#fff", "#b9b6b4"];

const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const world = element("world");
const menu = element("menu");
const game = element("game");
const board = element("board");
const tabs = [...menu.querySelectorAll<HTMLButtonElement>(".tabs button")];
const puzzleButtons = [...menu.querySelectorAll<HTMLButtonElement>(".puzzle")];
const cells = [...board.querySelectorAll<HTMLButtonElement>(".cell")];
const foundCats = [...element("found").querySelectorAll("svg")];
const clearBand = element("clear");
const clearNextButton = element<HTMLButtonElement>("clear-next");
const message = element("message");
const prevButton = element<HTMLButtonElement>("prev");
const nextButton = element<HTMLButtonElement>("next");
const resetButton = element<HTMLButtonElement>("reset");
const menuButton = element<HTMLButtonElement>("to-menu");
const numberSelect = element<HTMLSelectElement>("number");

let index = 0;
let forest = "";
let progress = newForestProgress();
/** 矢印キーで選んでいるマス */
let focused = Math.floor(cells.length / 2);

const formatCount = (count: number) => `${count}回`;
const save = () => write(`mori:${forest}`, JSON.stringify(progress));
const load = (target: string) =>
  target === forest ? progress : parseForestProgress(read(`mori:${target}`), target);

const ranking = startRanking({
  id: "mori",
  format: formatCount,
  puzzles: forests,
  current: () => forest,
  load,
  markSent(puzzle) {
    const target = load(puzzle);
    target.sent = true;
    write(`mori:${puzzle}`, JSON.stringify(target));
  },
});

/** 選択欄とメニューで、一度でも見つけ終えた森には✓、途中の森には「途中」を付ける */
function labelForest(number: number, target: ForestProgress) {
  const { taps, fewest } = target;
  const playing = taps.length > 0 && !isSolved(forests[number], target);
  const state = playing ? "途中" : fewest === null ? "まだ" : formatCount(fewest);
  const text = `${number + 1}問目${fewest === null ? "" : `✓ 最少${formatCount(fewest)}`}${playing ? " 途中" : ""}`;
  numberSelect.options[number].text = text;

  const button = puzzleButtons[number];
  button.setAttribute("aria-label", text);
  button.toggleAttribute("data-paused", playing);
  button.toggleAttribute("data-solved", fewest !== null);
  button.querySelector(".puzzle-note")!.textContent = state;
}

function messageText(steps: number | undefined, hints: number, found: number): string {
  const { taps, fewest } = progress;
  if (found === CATS) return `最少 ${formatCount(fewest!)}`;
  if (steps !== undefined) return `ここから${steps}歩。黄色の${hints === 1 ? "所" : "どれか"}にいる！`;
  if (found > 0) return `見つけた！ 次の猫がかくれた。あと${CATS - found}匹`;
  return taps.length === 0 ? "猫が1匹かくれている。好きな草むらを押そう" : "";
}

function render() {
  const state = search(forest, progress.taps)!;
  const { found, opened, last } = state;
  const solved = found.length === CATS;
  const hints = hintCells(state);

  cells.forEach((button, cell) => {
    const cat = found.indexOf(cell);
    const steps = opened.get(cell);
    const kind =
      cat >= 0 ? "found" : steps !== undefined ? "open" : hints.includes(cell) ? "maybe" : "";
    const names: Record<string, string> = {
      found: "見つけた猫",
      open: `猫まで${steps}歩`,
      maybe: "草むら、ここかも",
      "": "草むら",
    };
    button.dataset.state = kind;
    button.toggleAttribute("data-last", cell === last);
    button.tabIndex = cell === focused ? 0 : -1;
    button.style.setProperty("--fur", FURS[cat] ?? "");
    button.querySelector(".value")!.textContent = steps === undefined ? "" : String(steps);
    button.setAttribute(
      "aria-label",
      `${rowOf(cell, FOREST_SIZE) + 1}行${colOf(cell, FOREST_SIZE) + 1}列 ${names[kind]}`,
    );
  });

  foundCats.forEach((cat, i) => {
    cat.toggleAttribute("data-on", i < found.length);
    cat.style.setProperty("--fur", FURS[i]);
  });
  element("found").setAttribute("aria-label", `${CATS}匹のうち${found.length}匹見つけた`);
  element("count").textContent = formatCount(progress.taps.length);
  message.textContent = messageText(last === null ? undefined : opened.get(last), hints.length, found.length);

  numberSelect.value = String(index);
  element("number-label").textContent = `${index + 1}問目`;
  labelForest(index, progress);
  world.toggleAttribute("data-solved", solved);
  prevButton.disabled = index === 0;
  nextButton.disabled = index === forests.length - 1;
  nextButton.classList.toggle("ready", solved);
  resetButton.disabled = !solved;
  clearBand.hidden = !solved;
  element("clear-time").textContent = formatCount(progress.taps.length);
  clearNextButton.hidden = nextButton.disabled;
}

function press(cell: number) {
  focused = cell;
  const taps = [...progress.taps, cell];
  // もう開いた草むら、見つけた猫、見つけ終えたあとは、押しても何も起きない
  if (search(forest, taps)) {
    progress.taps = taps;
    if (isSolved(forest, progress)) {
      progress.fewest = Math.min(progress.fewest ?? Infinity, taps.length);
      progress.first ??= taps.length;
    }
    save();
  }
  render();
  if (isSolved(forest, progress) && !progress.sent) void ranking.sendAndShow();
}

cells.forEach((button, cell) => button.addEventListener("click", () => press(cell)));

board.addEventListener("keydown", (event) => {
  const row = rowOf(focused, FOREST_SIZE);
  const col = colOf(focused, FOREST_SIZE);
  const moves: Record<string, [row: number, col: number]> = {
    ArrowUp: [row - 1, col],
    ArrowDown: [row + 1, col],
    ArrowLeft: [row, col - 1],
    ArrowRight: [row, col + 1],
  };
  const next = moves[event.key];
  if (!next || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
  event.preventDefault();
  if (next.some((n) => n < 0 || n >= FOREST_SIZE)) return;
  cells[focused].tabIndex = -1;
  focused = next[0] * FOREST_SIZE + next[1];
  cells[focused].tabIndex = 0;
  cells[focused].focus();
});

function open(nextIndex: number) {
  index = nextIndex;
  const next = forests[index];
  progress = load(next);
  forest = next;
  write(CURRENT_KEY, forest);
  render();
}

function moveTo(nextIndex: number) {
  open(nextIndex);
  void ranking.show();
}
prevButton.addEventListener("click", () => moveTo(index - 1));
nextButton.addEventListener("click", () => moveTo(index + 1));
clearNextButton.addEventListener("click", () => {
  moveTo(index + 1);
  // 押したボタンが消えても、キーボードで続けられるようにする
  cells[focused].focus({ preventScroll: true });
});
numberSelect.addEventListener("change", () => moveTo(Number(numberSelect.value)));

resetButton.addEventListener("click", () => {
  progress.taps = [];
  save();
  render();
  cells[focused].focus({ preventScroll: true });
});

menuButton.addEventListener("click", () => {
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

puzzleButtons.forEach((button, number) => {
  button.addEventListener("click", () => {
    menu.hidden = true;
    game.hidden = false;
    world.setAttribute("data-game", "");
    scrollTo(0, 0);
    moveTo(number);
    cells[focused].focus({ preventScroll: true });
  });
});

// 遊び方を読んだら、すぐ1問目を遊べるようにする。メニューへ戻ったときは「問題」を見せる
element("first").addEventListener("click", () => {
  tabs[1].click();
  puzzleButtons[0].click();
});

forests.forEach((target, number) => labelForest(number, load(target)));
open(Math.max(0, forests.indexOf(read(CURRENT_KEY) ?? "")));
void ranking.sendAndShow();
