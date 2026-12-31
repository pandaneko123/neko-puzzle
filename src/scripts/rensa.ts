// 「ねこれんさ」の箱の動き
import chains from "../data/chains.json";
import {
  COLS,
  MAX_CHAIN_STARS,
  ROWS,
  START_COL,
  chainStars,
  drop,
  landing,
  moveToText,
  parsePuzzle,
  removeCells,
  replay,
} from "../lib/chain";
import { CATS, CELL, drawFace, drawLinks, placeOf } from "../lib/chain-art";
import { newChainProgress, parseChainProgress, type ChainProgress } from "../lib/chain-progress";
import { formatTime, suspend } from "../lib/progress";
import { starLabel } from "../lib/puzzle";
import { celebrate, pop, squash } from "./rensa-effects";
import { startRanking } from "./ranking";
import { read, write } from "./storage";

const CURRENT_KEY = "rensa:current";
/** 手に持った組の、箱の上での高さ。向きごとに、2匹とも見えるようにする */
const HAND_Y = [42, 22, 2, 22];
/** 猫が落ちるのを見せる時間（ミリ秒）。ページの transition に合わせる */
const FALL = 260;
/** 落ちた猫が、つぶれて戻るのを見せる時間（ミリ秒） */
const LAND = 180;

const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const shape = (id: string) => document.querySelector<SVGGraphicsElement>(`#${id}`)!;
const world = element("world");
const menu = element("menu");
const game = element("game");
const box = shape("board");
const cats = shape("cats");
const sparks = shape("sparks");
const cover = element("cover");
const startButton = element<HTMLButtonElement>("start");
const tabs = [...menu.querySelectorAll<HTMLButtonElement>(".tabs button")];
const puzzleButtons = [...menu.querySelectorAll<HTMLButtonElement>(".puzzle")];
const clearBand = element("clear");
const clearNextButton = element<HTMLButtonElement>("clear-next");
const message = element("message");
const prevButton = element<HTMLButtonElement>("prev");
const nextButton = element<HTMLButtonElement>("next");
const moveButtons = [...game.querySelectorAll<HTMLButtonElement>(".moves button")];
const dropButton = element<HTMLButtonElement>("drop");
const undoButton = element<HTMLButtonElement>("undo");
const resetButton = element<HTMLButtonElement>("reset");
const menuButton = element<HTMLButtonElement>("to-menu");
const top = Number(box.dataset.top);

const boards = chains.map(({ board }) => board);
const pairsOf = (index: number) => parsePuzzle(boards[index]).pairs.length;
const starsOf = (index: number) => chainStars(chains[index].chance);

let index = 0;
let board = boards[0];
let puzzle = parsePuzzle(board);
let progress = newChainProgress();
let state = replay(puzzle, "")!;
/** 今の組の置き方 */
let col = START_COL;
let turn = 0;
/** 箱の中の猫の絵。state.cols と同じ並び */
let boxed: SVGGElement[][] = [];
/** 手に持った2匹の絵 */
let hand: SVGGElement[] = [];
/** 落ちたり消えたりするのを見せているあいだ */
let busy = false;
/** 箱を作り直した回数。前の動きが残っていたら、止めるのに使う */
let opened = 0;

const save = () => write(`rensa:${board}`, JSON.stringify(progress));
// 途中のままページを閉じた問題も、中断した扱いにする
const readProgress = (target: string) =>
  suspend(parseChainProgress(read(`rensa:${target}`), target));
const load = (target: string) => (target === board ? progress : readProgress(target));

const ranking = startRanking({
  id: "rensa",
  format: formatTime,
  puzzles: boards,
  current: () => board,
  load,
  markSent(target) {
    const sent = load(target);
    sent.sent = true;
    write(`rensa:${target}`, JSON.stringify(sent));
  },
});

/** 箱を見せてよいか。スタートの前と中断中は隠す */
const isVisible = () => progress.started && !progress.paused;
const isPlaying = () => isVisible() && !progress.solved;
/** 今の組を動かせるか */
const canMove = () => isPlaying() && !busy && state.step < puzzle.pairs.length;
/** 組を使い切っても、猫が残ったか */
const isFailed = () => isPlaying() && !busy && state.step >= puzzle.pairs.length;

/** メニューで、一度でも解いた問題には✓、中断した問題には「中断」を付ける */
function labelPuzzle(target: number, { best, paused }: ChainProgress) {
  const pairs = pairsOf(target);
  const text = `${target + 1}問目${best === null ? "" : "✓"} ${pairs}組 ${starLabel(starsOf(target))}${paused ? " 中断" : ""}`;
  const button = puzzleButtons[target];
  button.setAttribute("aria-label", text);
  button.toggleAttribute("data-paused", paused);
  button.toggleAttribute("data-solved", best !== null);
  button.querySelector(".puzzle-note")!.textContent = paused ? "中断" : `${pairs}組`;
}

// 同じ文を読み上げ直さないよう、変わったときだけ書き換える
function setMessage(text: string) {
  if (message.textContent !== text) message.textContent = text;
}

function moveCat(cat: SVGGElement, x: number, y: number) {
  cat.style.transform = `translate(${x}px, ${y}px)`;
}

function createCat(kind: string): SVGGElement {
  const cat = document.createElementNS("http://www.w3.org/2000/svg", "g");
  cat.dataset.id = "";
  cat.innerHTML = `<g class="body">${drawFace(kind)}</g>`;
  cats.append(cat);
  return cat;
}

function settleCats() {
  boxed.forEach((column, c) =>
    column.forEach((cat, row) => moveCat(cat, ...placeOf(c, row, ROWS, top))),
  );
}

/** 向きに合わせ、2匹とも箱の幅に入る列にする */
const fitCol = (target: number) =>
  Math.min(turn === 1 ? COLS - 2 : COLS - 1, Math.max(turn === 3 ? 1 : 0, target));

const pairName = (pair: string) => `下が${CATS[pair[0]].name}、上が${CATS[pair[1]].name}`;

/** 残りの組。最後まで全部見せる */
function drawRest(): string {
  const rest = puzzle.pairs.slice(state.step + 1);
  const count = `<p><small>残り</small><b>${puzzle.pairs.length - state.step}組</b></p>`;
  return (
    count +
    rest
      .map((pair, i) => {
        const label = ["次", "その次", "最後"][i];
        const picture = `${drawFace(pair[1])}<g transform="translate(0 ${CELL})">${drawFace(pair[0])}</g>`;
        return `<p><small>${label}</small><svg viewBox="0 0 ${CELL} ${CELL * 2}" role="img" aria-label="${pairName(pair)}">${picture}</svg></p>`;
      })
      .join("")
  );
}

/** 手に持った組と、落ちる場所を描く */
function renderHand() {
  const playable = canMove();
  const ghosts = shape("ghosts");
  ghosts.innerHTML = "";
  for (const button of moveButtons) button.disabled = !playable;
  dropButton.disabled = !playable;
  const stack = state.cols
    .map((column) => [...column].map((kind) => CATS[kind].name).join("・") || "空")
    .join("、");
  let place = "";
  if (playable) {
    col = fitCol(col);
    const pair = puzzle.pairs[state.step];
    const [dx, dy] = [[0, -1], [1, 0], [0, 1], [-1, 0]][turn];
    moveCat(hand[0], col * CELL, HAND_Y[turn]);
    moveCat(hand[1], (col + dx) * CELL, HAND_Y[turn] + dy * CELL);

    const land = landing(state.cols, pair, { col, turn });
    dropButton.disabled = !land;
    const filled = [...state.cols];
    for (const [c, kind] of land ?? []) {
      const [x, y] = placeOf(c, filled[c].length, ROWS, top);
      ghosts.innerHTML += `<g transform="translate(${x} ${y})">${drawFace(kind)}</g>`;
      filled[c] += kind;
    }
    const side = ["上", "右", "下", "左"][turn];
    place = `${col + 1}列目に${CATS[pair[0]].name}、その${side}に${CATS[pair[1]].name}${land ? "" : "。いっぱいで置けない"}。`;
  }
  box.setAttribute(
    "aria-label",
    isVisible()
      ? `箱。${place}積んである猫は、左の列から、下から順に、${stack}。左右の矢印キーで動かし、上で右回転、Zで左回転、下で落とす`
      : "箱",
  );
}

/** 箱のまわりを描く */
function render() {
  const visible = isVisible();
  cover.hidden = visible;
  box.toggleAttribute("inert", !visible);
  startButton.textContent = progress.paused ? "つづきから" : "スタート";
  element("cover-note").textContent = progress.paused
    ? "中断中です。時間は止まっています"
    : "押すと箱が見えて、時間が動きます";
  // 隠しているあいだは、問題がわからないよう何も描かない
  element("side").innerHTML = visible ? drawRest() : "";
  element("side").toggleAttribute("data-many", puzzle.pairs.length > 3);

  element("number").textContent = `${index + 1}問目`;
  labelPuzzle(index, progress);
  element("time").textContent = formatTime(progress.seconds);
  const cleared = progress.solved && !busy;
  world.toggleAttribute("data-solved", cleared);
  prevButton.disabled = index === 0;
  nextButton.disabled = index === boards.length - 1;
  nextButton.classList.toggle("ready", cleared);
  clearBand.hidden = !(visible && cleared);
  element("clear-time").textContent = formatTime(progress.seconds);
  clearNextButton.hidden = nextButton.disabled;
  const moved = visible && !busy && progress.moves !== "";
  undoButton.disabled = !moved || progress.solved;
  resetButton.disabled = !moved;
  for (const button of [undoButton, resetButton]) button.classList.toggle("ready", isFailed());
  renderHand();
}

/** 次の組を手に持つ */
function takePair() {
  col = START_COL;
  turn = 0;
  hand = canMove() ? [...puzzle.pairs[state.step]].map(createCat) : [];
  for (const cat of hand) cat.dataset.hand = "";
  shape("links").innerHTML = isVisible() ? drawLinks(state.cols, ROWS, top) : "";
  render();
}

/** 保存した置き方から、箱を作り直す */
function rebuild() {
  opened++;
  busy = false;
  state = replay(puzzle, progress.moves)!;
  cats.replaceChildren();
  sparks.replaceChildren();
  boxed = isVisible() ? state.cols.map((column) => [...column].map(createCat)) : [];
  settleCats();
  takePair();
  setMessage(restingText());
}

/** 動かしていないときに出す文 */
function restingText(): string {
  if (isFailed()) return "おしい！ 1手戻すか、はじめからやってみよう";
  if (progress.best !== null) return `最速 ${formatTime(progress.best)}`;
  if (!isPlaying() || state.step > 0) return "";
  return puzzle.pairs.length > 1 ? "次に来る猫も見て、先に考えよう" : "置く所を決めて「落とす」";
}

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

async function dropPair() {
  if (!canMove()) return;
  const move = { col, turn };
  const result = drop(puzzle, state, move);
  if (!result) return;
  const { land, waves, next } = result;
  let cols = [...state.cols];

  // 途中で閉じても続きから遊べるよう、動きを見せる前に保存する
  state = next;
  progress.moves += moveToText(move);
  if (state.solved) {
    progress.solved = true;
    progress.best = Math.min(progress.best ?? Infinity, progress.seconds);
    progress.first ??= progress.seconds;
  }
  save();
  if (progress.solved && !progress.sent) void ranking.sendAndShow();

  const mine = opened;
  busy = true;
  setMessage("");
  const falling = turn === 2 ? [hand[1], hand[0]] : hand;
  land.forEach(([c, kind], i) => {
    delete falling[i].dataset.hand;
    boxed[c].push(falling[i]);
    cols[c] += kind;
  });
  render();
  settleCats();
  await wait(FALL);
  squash(falling);
  if (waves.length > 0) await wait(LAND);

  for (const [i, gone] of waves.entries()) {
    if (mine !== opened) return;
    shape("links").innerHTML = "";
    const popping = gone.map(([c, row]) => {
      const cat = boxed[c][row];
      const kind = cols[c][row];
      cat.querySelector(".body")!.innerHTML = drawFace(kind, true);
      return { cat, kind, spot: placeOf(c, row, ROWS, top) };
    });
    await pop(box, sparks, popping, i + 1, COLS * CELL);
    if (mine !== opened) return;
    const vanished = new Set(popping.map(({ cat }) => cat));
    // 消えた猫より上にいた猫は、このあと落ちる
    const dropping = boxed.flatMap((column) =>
      column.filter((cat, row) => !vanished.has(cat) && column.slice(0, row).some((below) => vanished.has(below))),
    );
    boxed = boxed.map((column) => column.filter((cat) => !vanished.has(cat)));
    for (const cat of vanished) cat.remove();
    cols = removeCells(cols, gone);
    settleCats();
    if (dropping.length === 0) continue;
    await wait(FALL);
    squash(dropping);
    await wait(LAND);
  }
  if (mine !== opened) return;

  busy = false;
  takePair();
  if (progress.solved) celebrate(sparks, COLS * CELL, top);
  const chain = waves.length > 0 ? `${waves.length}連鎖` : "";
  if (progress.solved) setMessage(`ぜんぶ消えた！ 最速 ${formatTime(progress.best!)}`);
  else setMessage(isFailed() ? restingText() : chain);
}

function aim(target: number) {
  if (!canMove() || fitCol(target) === col) return;
  col = target;
  renderHand();
  setMessage(dropButton.disabled ? "ここはいっぱい。ほかの列へ" : "");
}
/** 右に回すなら1、左に回すなら-1 */
function rotate(step: 1 | -1) {
  if (!canMove()) return;
  turn = (turn + step + 4) % 4;
  renderHand();
  setMessage(dropButton.disabled ? "ここはいっぱい。ほかの列へ" : "");
}
element("left-button").addEventListener("click", () => aim(col - 1));
element("right-button").addEventListener("click", () => aim(col + 1));
element("turn-left").addEventListener("click", () => rotate(-1));
element("turn-right").addEventListener("click", () => rotate(1));
dropButton.addEventListener("click", () => void dropPair());

// 列を押すか、指を横に動かして選ぶ。はなしても落とさない
let dragging = false;
function colAt(event: PointerEvent): number {
  const point = new DOMPoint(event.clientX, event.clientY);
  const { x } = point.matrixTransform(box.getScreenCTM()!.inverse());
  return Math.min(COLS - 1, Math.max(0, Math.floor(x / CELL)));
}
box.addEventListener("pointerdown", (event) => {
  if (!event.isPrimary || event.button !== 0) return;
  dragging = true;
  box.setPointerCapture(event.pointerId);
  aim(colAt(event));
});
box.addEventListener("pointermove", (event) => {
  if (dragging && event.isPrimary) aim(colAt(event));
});
for (const type of ["pointerup", "pointercancel"] as const) {
  box.addEventListener(type, () => (dragging = false));
}

box.addEventListener("keydown", (event) => {
  const actions: Record<string, () => void> = {
    ArrowLeft: () => aim(col - 1),
    ArrowRight: () => aim(col + 1),
    ArrowUp: () => rotate(1),
    z: () => rotate(-1),
    ArrowDown: () => void dropPair(),
  };
  const action = actions[event.key];
  if (!action || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
  event.preventDefault();
  // 押しっぱなしで、続けて落とさないようにする
  if (!event.repeat || event.key === "ArrowLeft" || event.key === "ArrowRight") action();
});

/** 解いている途中なら、時間を止めて箱を隠す */
function pause() {
  if (!isPlaying()) return;
  progress = suspend(progress);
  save();
  rebuild();
}

function open(nextIndex: number) {
  pause();
  index = nextIndex;
  board = boards[index];
  puzzle = parsePuzzle(board);
  progress = readProgress(board);
  // 番号は問題を足すと変わるので、問題そのもので覚える
  write(CURRENT_KEY, board);

  const stars = starsOf(index);
  element("goal").textContent = `${puzzle.pairs.length}組で、猫を全部消そう`;
  element("stars").textContent = starLabel(stars);
  element("stars").setAttribute(
    "aria-label",
    `難しさは${stars === 0 ? starLabel(stars) : `${MAX_CHAIN_STARS}段階で${stars}`}`,
  );
  rebuild();
}

startButton.addEventListener("click", () => {
  progress.started = true;
  progress.paused = false;
  save();
  rebuild();
  box.focus({ preventScroll: true });
});

undoButton.addEventListener("click", () => {
  progress.moves = progress.moves.slice(0, -1);
  save();
  rebuild();
  // 押したボタンが使えなくなっても、キーボードで続けられるようにする
  if (undoButton.disabled) box.focus({ preventScroll: true });
});

resetButton.addEventListener("click", () => {
  if (progress.solved) {
    // 解き終えた問題は、時間も0に戻し、スタートを押すところから解き直す
    const { best, first, sent } = progress;
    progress = { ...newChainProgress(), best, first, sent };
  } else {
    progress.moves = "";
  }
  save();
  rebuild();
  (progress.started ? box : startButton).focus({ preventScroll: true });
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

puzzleButtons.forEach((button, target) => {
  button.addEventListener("click", () => {
    menu.hidden = true;
    game.hidden = false;
    world.setAttribute("data-game", "");
    scrollTo(0, 0);
    moveTo(target);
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

boards.forEach((target, i) => labelPuzzle(i, readProgress(target)));
open(Math.max(0, boards.indexOf(read(CURRENT_KEY) ?? "")));
void ranking.sendAndShow();
