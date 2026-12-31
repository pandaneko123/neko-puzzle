// 「ねこれんさ」の箱の動き
import chains from "../data/chains.json";
import {
  COLS,
  PAIRS,
  ROWS,
  drop,
  landing,
  moveToText,
  newState,
  pairAt,
  removeCells,
  replay,
  type Wave,
} from "../lib/chain";
import { CATS, CELL, drawFace, drawLinks, placeOf } from "../lib/chain-art";
import {
  keepBest,
  newChainProgress,
  parseChainProgress,
  pickOrder,
  toText,
} from "../lib/chain-progress";
import { CHAIN_BOARD } from "../lib/record";
import { startRanking } from "./ranking";
import { read, write } from "./storage";

const PROGRESS_KEY = "rensa:progress";
const START_COL = 2;
/** 手に持った組の、箱の上での高さ。向きごとに、2匹とも見えるようにする */
const HAND_Y = [42, 22, 2, 22];
/** 猫が落ちるのを見せる時間（ミリ秒）。ページの transition に合わせる */
const FALL = 260;

const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const shape = (id: string) => document.querySelector<SVGGraphicsElement>(`#${id}`)!;
const world = element("world");
const menu = element("menu");
const game = element("game");
const board = shape("board");
const cats = shape("cats");
const tabs = [...menu.querySelectorAll<HTMLButtonElement>(".tabs button")];
const playButton = element<HTMLButtonElement>("first");
const chainText = element("chain");
const clearBand = element("clear");
const clearNextButton = element<HTMLButtonElement>("clear-next");
const message = element("message");
const moveButtons = [...game.querySelectorAll<HTMLButtonElement>(".moves button")];
const dropButton = element<HTMLButtonElement>("drop");
const resetButton = element<HTMLButtonElement>("reset");
const menuButton = element<HTMLButtonElement>("to-menu");
const top = Number(board.dataset.top);

let progress =
  parseChainProgress(read(PROGRESS_KEY), chains) ?? newChainProgress(pickOrder(chains));
let state = newState();
/** 今の組の置き方 */
let col = START_COL;
let turn = 0;
/** 箱の中の猫の絵。state.cols と同じ並び */
let boxed: SVGGElement[][] = [];
/** 手に持った2匹の絵 */
let hand: SVGGElement[] = [];
/** 落ちたり消えたりするのを見せているあいだ */
let busy = false;
/** 箱を作り直した回数。前の回の動きが残っていたら、止めるのに使う */
let opened = 0;

const formatPoints = (points: number) => `${points.toLocaleString("ja-JP")}点`;
const save = () => write(PROGRESS_KEY, toText(progress));

const ranking = startRanking({
  id: "rensa",
  format: formatPoints,
  puzzles: [CHAIN_BOARD],
  current: () => CHAIN_BOARD,
  load: () => ({ ...progress.bestPlay, first: progress.best, sent: progress.sent }),
  markSent(_, value) {
    // 送っているあいだに、もっと高い点を出していたら、そちらはまだ送っていない
    if (progress.best !== value) return;
    progress.sent = true;
    save();
  },
});

function moveCat(cat: SVGGElement, x: number, y: number) {
  cat.style.transform = `translate(${x}px, ${y}px)`;
}

function createCat(kind: string): SVGGElement {
  const cat = document.createElementNS("http://www.w3.org/2000/svg", "g");
  cat.dataset.id = "";
  cat.innerHTML = drawFace(kind);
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

function showPair(id: string, step: number) {
  const pair = step < PAIRS ? pairAt(progress.order, step) : "";
  element(id).innerHTML = pair
    ? `<svg viewBox="0 0 40 80" role="img" aria-label="下が${CATS[pair[0]].name}、上が${CATS[pair[1]].name}">${drawFace(pair[1])}<g transform="translate(0 40)">${drawFace(pair[0])}</g></svg>`
    : "なし";
}

/** 手に持った組と、落ちる場所を描く */
function renderHand() {
  const playable = !busy && !state.over;
  const ghosts = shape("ghosts");
  ghosts.innerHTML = "";
  for (const button of moveButtons) button.disabled = !playable;
  dropButton.disabled = !playable;
  if (!playable) return;

  col = fitCol(col);
  const pair = pairAt(progress.order, state.step);
  const [dx, dy] = [[0, -1], [1, 0], [0, 1], [-1, 0]][turn];
  moveCat(hand[0], col * CELL, HAND_Y[turn]);
  moveCat(hand[1], (col + dx) * CELL, HAND_Y[turn] + dy * CELL);

  const land = landing(state.cols, pair, { col, turn });
  dropButton.disabled = !land;
  if (land) {
    const filled = [...state.cols];
    for (const [c, kind] of land) {
      const [x, y] = placeOf(c, filled[c].length, ROWS, top);
      ghosts.innerHTML += `<g transform="translate(${x} ${y})">${drawFace(kind)}</g>`;
      filled[c] += kind;
    }
  }
  const side = ["上", "右", "下", "左"][turn];
  board.setAttribute(
    "aria-label",
    `箱。${col + 1}列目に${CATS[pair[0]].name}、その${side}に${CATS[pair[1]].name}${land ? "" : "。いっぱいで置けない"}。` +
      `積んだ高さは、左から${state.cols.map((column) => column.length).join("、")}。` +
      "左右の矢印キーで動かし、上で右回転、Zで左回転、下で落とす",
  );
}

/** 点や次の組など、箱のまわりを描く */
function renderAround() {
  const { score, step, over, longest } = state;
  element("score").textContent = score.toLocaleString("ja-JP");
  element("best").textContent = progress.best?.toLocaleString("ja-JP") ?? "ー";
  element("left").textContent = `${PAIRS - step}組`;
  showPair("next-pair", step + 1);
  showPair("after-pair", step + 2);

  playButton.textContent = step > 0 && !over ? "続きから遊ぶ" : "遊ぶ";
  resetButton.disabled = step === 0;
  resetButton.textContent = over ? "もう一度遊ぶ" : "はじめから";
  clearBand.hidden = !over;
  element("clear-time").textContent = formatPoints(score);
  element("clear-note").textContent =
    `最大${longest}連鎖${score > 0 && progress.best === score ? "・最高点！" : ""}`;
}

/** 次の組を手に持つ */
function takePair() {
  col = START_COL;
  turn = 0;
  hand = state.over ? [] : [...pairAt(progress.order, state.step)].map(createCat);
  for (const cat of hand) cat.dataset.hand = "";
  shape("links").innerHTML = drawLinks(state.cols, ROWS, top);
  renderAround();
  renderHand();
}

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** 1回の連鎖を見せる */
async function showWave({ gone, points }: Wave, chain: number, cols: string[]) {
  shape("links").innerHTML = "";
  for (const [c, row] of gone) {
    boxed[c][row].innerHTML = drawFace(cols[c][row], true);
    boxed[c][row].dataset.gone = "";
  }
  chainText.innerHTML = `${chain > 1 ? `${chain}連鎖！` : ""}<small>+${formatPoints(points)}</small>`;
  chainText.hidden = false;
  await wait(chain > 1 ? 650 : 500);
}

async function dropPair() {
  if (busy || state.over) return;
  const move = { col, turn };
  const result = drop(progress.order, state, move);
  if (!result) return;
  const { land, waves, next } = result;
  const mine = opened;
  let cols = [...state.cols];
  let { score } = state;

  // 途中で閉じても続きから遊べるよう、動きを見せる前に保存する
  state = next;
  progress.moves += moveToText(move);
  if (state.over) progress = keepBest(progress, state.score);
  save();
  if (state.over) void ranking.sendAndShow();

  busy = true;
  message.textContent = "";
  const falling = turn === 2 ? [hand[1], hand[0]] : hand;
  land.forEach(([c, kind], i) => {
    delete falling[i].dataset.hand;
    boxed[c].push(falling[i]);
    cols[c] += kind;
  });
  renderHand();
  settleCats();
  await wait(FALL);

  for (const [i, wave] of waves.entries()) {
    if (mine !== opened) return;
    score += wave.points;
    element("score").textContent = score.toLocaleString("ja-JP");
    await showWave(wave, i + 1, cols);
    if (mine !== opened) return;
    const gone = new Set(wave.gone.map(([c, row]) => boxed[c][row]));
    boxed = boxed.map((column) => column.filter((cat) => !gone.has(cat)));
    for (const cat of gone) cat.remove();
    cols = removeCells(cols, wave.gone);
    chainText.hidden = true;
    settleCats();
    await wait(FALL);
  }
  if (mine !== opened) return;

  busy = false;
  takePair();
  const points = waves.reduce((sum, wave) => sum + wave.points, 0);
  if (state.over && state.step < PAIRS) message.textContent = "もう置く所がない";
  else if (points > 0) {
    message.textContent = `${waves.length > 1 ? `${waves.length}連鎖！ ` : ""}+${formatPoints(points)}`;
  }
}

function aim(target: number) {
  if (busy || state.over || fitCol(target) === col) return;
  col = target;
  renderHand();
  message.textContent = dropButton.disabled ? "ここはいっぱい。ほかの列へ" : "";
}
/** 右に回すなら1、左に回すなら-1 */
function rotate(step: 1 | -1) {
  if (busy || state.over) return;
  turn = (turn + step + 4) % 4;
  renderHand();
  message.textContent = dropButton.disabled ? "ここはいっぱい。ほかの列へ" : "";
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
  const { x } = point.matrixTransform(board.getScreenCTM()!.inverse());
  return Math.min(COLS - 1, Math.max(0, Math.floor(x / CELL)));
}
board.addEventListener("pointerdown", (event) => {
  if (!event.isPrimary || event.button !== 0) return;
  dragging = true;
  board.setPointerCapture(event.pointerId);
  aim(colAt(event));
});
board.addEventListener("pointermove", (event) => {
  if (dragging && event.isPrimary) aim(colAt(event));
});
for (const type of ["pointerup", "pointercancel"] as const) {
  board.addEventListener(type, () => (dragging = false));
}

board.addEventListener("keydown", (event) => {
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

/** 保存した置き方から、箱を作り直す */
function rebuild() {
  opened++;
  busy = false;
  state = replay(progress.order, progress.moves)!;
  cats.replaceChildren();
  chainText.hidden = true;
  boxed = state.cols.map((column) => [...column].map(createCat));
  settleCats();
  takePair();
  message.textContent = state.step === 0 ? "置く所を決めて「落とす」" : "";
}

/** ちがう順番で、新しく始める。最高点は残す */
function restart() {
  progress = { ...progress, order: pickOrder(chains, progress.order), moves: "" };
  save();
  rebuild();
  // 押したボタンが消えても、キーボードで続けられるようにする
  board.focus({ preventScroll: true });
}
resetButton.addEventListener("click", restart);
clearNextButton.addEventListener("click", restart);

menuButton.addEventListener("click", () => {
  // 動きの途中で戻っても、続きを開いたときに箱が合うようにする
  rebuild();
  game.hidden = true;
  world.removeAttribute("data-game");
  menu.hidden = false;
  scrollTo(0, 0);
  playButton.focus({ preventScroll: true });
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

playButton.addEventListener("click", () => {
  menu.hidden = true;
  game.hidden = false;
  world.setAttribute("data-game", "");
  scrollTo(0, 0);
  // 終わった回の結果を見たあとは、新しく始める
  if (state.over) restart();
  void ranking.show();
  board.focus({ preventScroll: true });
});

// 閉じて開き直しても同じ順番になるよう、選んだ順番を残す
save();
rebuild();
void ranking.sendAndShow();
