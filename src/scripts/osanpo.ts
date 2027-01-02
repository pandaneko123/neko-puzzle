// 「おさんぽ猫」の盤面の動き
import walks from "../data/walks.json";
import { formatTime, suspend } from "../lib/progress";
import { MAX_STARS, colOf, rowOf, sizeOf, starLabel } from "../lib/puzzle";
import {
  ahead,
  firstScene,
  isFlipping,
  parsePuzzle,
  remaining,
  walk,
  type End,
  type Scene,
} from "../lib/walk";
import {
  CELL,
  blockOf,
  centerOf,
  drawArrow,
  drawCat,
  drawCushion,
  drawCushions,
  drawFish,
  drawGround,
  drawTrails,
} from "../lib/walk-art";
import { emptyLayout, newWalkProgress, parseWalkProgress, type WalkProgress } from "../lib/walk-progress";
import { startRanking } from "./ranking";
import { read, write } from "./storage";

const CURRENT_KEY = "osanpo:current";
const KEYS: Record<string, [x: number, y: number]> = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
};
/** 1マス歩く時間（ms） */
const STEP = 260;
/** 座布団で曲がるところを見せる時間（ms） */
const TURN = 130;
/** 失敗してから、猫が出発の所へ戻るまでの時間（ms） */
const BACK = 1400;
/** 帰った猫が3回はねるまでの時間（ms）。帯に隠れる前に見せる */
const DANCE = 1800;

const CUSHION_NAMES: Record<string, string> = {
  R: "右の座布団",
  L: "左の座布団",
  r: "裏返る座布団（はじめは右）",
  l: "裏返る座布団（はじめは左）",
};
const DIRECTION_NAMES = ["上", "右", "下", "左"];
const CAT_NAMES = ["白猫", "黒猫"];

const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const shape = (id: string) => document.querySelector<SVGElement>(`#${id}`)!;
const world = element("world");
const menu = element("menu");
const game = element("game");
const tabs = [...menu.querySelectorAll<HTMLButtonElement>(".tabs button")];
const puzzleButtons = [...menu.querySelectorAll<HTMLButtonElement>(".puzzle")];
const menuButton = element<HTMLButtonElement>("to-menu");
const town = element("board");
const cover = element("cover");
const startButton = element<HTMLButtonElement>("start");
const clearBand = element("clear");
const clearNextButton = element<HTMLButtonElement>("clear-next");
const palette = element("palette");
const prevButton = element<HTMLButtonElement>("prev");
const nextButton = element<HTMLButtonElement>("next");
const resetButton = element<HTMLButtonElement>("reset");
const goButton = element<HTMLButtonElement>("go");
const calm = matchMedia("(prefers-reduced-motion: reduce)");

const texts = walks.map(({ board }) => board);
const puzzles = texts.map(parsePuzzle);
/** 初めて出るものを、その問題で知らせる */
const HINTS = new Map([
  [0, "座布団を選んで、道を押すと置けるよ"],
  [puzzles.findIndex(({ stock }) => [...stock].some(isFlipping)), "角のめくれた座布団は、ふむと裏返るよ"],
  [puzzles.findIndex(({ cats }) => cats.length > 1), "2匹が同時に歩くよ。ぶつからないでね"],
]);

let index = 0;
let text = texts[0];
let puzzle = puzzles[0];
let progress = newWalkProgress(text);
/** 選んでいる座布団 */
let chosen = puzzle.stock[0];
/** キーボードで選んでいるマス */
let cursor = 0;
/** 今見せている場面 */
let scene = firstScene(puzzle);
/** 足あとを付ける場面。失敗して戻ったあとも、座布団を直すまで残す */
let trail: Scene[] = [];
/** ready は出発の前、walking は歩いているあいだ、failed は失敗してから戻るまで */
let phase: "ready" | "walking" | "failed" = "ready";
let timer = 0;
/** 置けないわけや、失敗したわけ */
let notice = "";

const save = () => write(`osanpo:${text}`, JSON.stringify(progress));
// 途中のままページを閉じた問題も、中断した扱いにする
const readProgress = (target: string) =>
  suspend(parseWalkProgress(read(`osanpo:${target}`), target));

const load = (target: string) => (target === text ? progress : readProgress(target));

const ranking = startRanking({
  id: "osanpo",
  format: formatTime,
  puzzles: texts,
  current: () => text,
  load,
  markSent(target) {
    const sent = load(target);
    sent.sent = true;
    write(`osanpo:${target}`, JSON.stringify(sent));
  },
});

/** 盤面を見せてよいか。スタートの前と中断中は隠す */
const isVisible = () => progress.started && !progress.paused;
const isPlaying = () => isVisible() && !progress.solved;
const leftOf = (kind: string) => [...remaining(puzzle, progress.layout)!].filter((other) => other === kind).length;
const kindsOf = () => [...new Set(puzzle.stock)];

/** メニューで、一度でも解いた問題には✓、中断した問題には「中断」を付ける */
function labelPuzzle(target: number, { best, paused }: WalkProgress) {
  const side = sizeOf(puzzles[target].board);
  const stars = starLabel(walks[target].stars);
  const label = `${target + 1}問目${best === null ? "" : "✓"} ${side}×${side} ${stars}${paused ? " 中断" : ""}`;
  const button = puzzleButtons[target];
  button.setAttribute("aria-label", label);
  button.toggleAttribute("data-paused", paused);
  button.toggleAttribute("data-solved", best !== null);
  button.querySelector(".puzzle-note")!.textContent = paused ? "中断" : `${side}×${side}`;
}

/** そのマスに、はじめからあるもの。空いた道なら空の文字 */
function thingAt(cell: number): string {
  const ownerOf = (i: number) => (puzzle.cats.length > 1 ? CAT_NAMES[i] : "猫");
  for (const [i, { start, dir, home }] of puzzle.cats.entries()) {
    if (cell === start) return `${ownerOf(i)}（${DIRECTION_NAMES[dir]}向き）`;
    if (cell === home) return `${ownerOf(i)}の家`;
  }
  if (puzzle.fish.includes(cell)) return "魚";
  return puzzle.board[cell] === "x" ? blockOf(cell, sizeOf(puzzle.board)).name : "";
}

/** 画面を見ずに遊ぶ人へ、選んでいるマスにあるものを伝える */
function describeCursor(): string {
  if (!isPlaying() || !town.hasAttribute("data-keys")) return "";
  const size = sizeOf(puzzle.board);
  const thing = thingAt(cursor) || CUSHION_NAMES[progress.layout[cursor]] || "道";
  return `${rowOf(cursor, size) + 1}行${colOf(cursor, size) + 1}列、${thing}`;
}

function messageText(): string {
  if (!isVisible()) return "";
  if (progress.solved) return "ただいま！ おなかいっぱい";
  if (notice || phase !== "ready") return notice;
  const hint = HINTS.get(index);
  if (hint) return hint;
  return progress.best === null ? "" : `最速 ${formatTime(progress.best)}`;
}

// 同じ文を読み上げ直さないよう、変わったときだけ書き換える
function setText(target: HTMLElement, value: string) {
  if (target.textContent !== value) target.textContent = value;
}

const catShape = (i: number) => shape("cats").children[i] as SVGGElement;
const spotOf = (cell: number) => {
  const [x, y] = centerOf(cell, sizeOf(puzzle.board));
  return `translate(${x}px, ${y}px)`;
};

/** 猫の体。出発の前は、歩き出す向きの矢印も付ける */
function dressCat(i: number) {
  const { dir, isHome } = scene.cats[i];
  const arrow = phase === "ready" && !progress.solved ? drawArrow(dir) : "";
  catShape(i).innerHTML = `<g class="body">${drawCat(i, isHome ? 2 : dir, isHome)}</g>${arrow}`;
}

/** 今の場面を描く */
function renderScene() {
  const size = sizeOf(puzzle.board);
  shape("cushions").innerHTML = drawCushions(progress.layout, scene.flipped);
  shape("trails").innerHTML = drawTrails(size, trail);
  shape("fish").innerHTML = drawFish(puzzle, scene.fish);
  scene.cats.forEach(({ cell }, i) => {
    catShape(i).style.transform = spotOf(cell);
    dressCat(i);
  });
  setText(element("count"), `魚 ${puzzle.fish.length - scene.fish.length} / ${puzzle.fish.length}`);
}

function renderPalette() {
  const kinds = kindsOf();
  // 押したボタンからキーボードの位置が外れないよう、作り直すのは種類が変わったときだけにする
  if (palette.dataset.kinds !== kinds.join("")) {
    palette.dataset.kinds = kinds.join("");
    palette.innerHTML = kinds
      .map(
        (kind) =>
          `<button type="button" data-kind="${kind}"><svg viewBox="-26 -26 52 52" aria-hidden="true">${drawCushion(kind)}</svg><span></span></button>`,
      )
      .join("");
  }
  for (const button of palette.querySelectorAll<HTMLButtonElement>("button")) {
    const kind = button.dataset.kind!;
    const left = leftOf(kind);
    button.setAttribute("aria-pressed", String(kind === chosen));
    button.setAttribute("aria-label", `${CUSHION_NAMES[kind]}、のこり${left}枚`);
    button.toggleAttribute("data-empty", left === 0);
    button.disabled = !isPlaying();
    button.querySelector("span")!.textContent = `×${left}`;
  }
  // 始める前は、使える座布団も隠す。高さは変えない
  palette.style.visibility = isVisible() ? "" : "hidden";
}

function render() {
  const visible = isVisible();
  const size = sizeOf(puzzle.board);
  cover.hidden = visible;
  town.inert = !visible;
  startButton.textContent = progress.paused ? "つづきから" : "スタート";
  element("cover-note").textContent = progress.paused
    ? "中断中です。時間は止まっています"
    : "押すと盤面が見えて、時間が動きます";
  // 隠しているあいだは、問題がわからないよう何も描かない
  if (!visible) {
    for (const id of ["ground", "cushions", "trails", "fish", "cats"]) shape(id).replaceChildren();
    element("count").textContent = "";
  } else {
    if (!shape("ground").hasChildNodes()) {
      shape("ground").innerHTML = drawGround(puzzle);
      shape("cats").innerHTML = puzzle.cats.map(() => `<g class="cat"></g>`).join("");
    }
    renderScene();
  }
  renderPalette();
  shape("cursor").setAttribute(
    "transform",
    `translate(${colOf(cursor, size) * CELL} ${rowOf(cursor, size) * CELL})`,
  );

  element("number").textContent = `${index + 1}問目`;
  labelPuzzle(index, progress);
  element("time").textContent = formatTime(progress.seconds);
  world.toggleAttribute("data-solved", progress.solved);
  prevButton.disabled = index === 0;
  nextButton.disabled = index === texts.length - 1;
  nextButton.classList.toggle("ready", progress.solved);
  clearBand.hidden = !(visible && progress.solved);
  clearNextButton.hidden = nextButton.disabled;
  resetButton.disabled = progress.paused || progress.layout === emptyLayout(text);
  goButton.disabled = !isPlaying();
  goButton.textContent = { ready: "出発！", walking: "とめる", failed: "もどる" }[phase];
  setText(element("message"), messageText());
  setText(element("place"), describeCursor());
}

/** 猫を出発の所へ戻す。描くのは、このあとの render に任せる */
function standBy() {
  clearTimeout(timer);
  phase = "ready";
  scene = firstScene(puzzle);
  for (const cat of shape("cats").children) {
    cat.removeAttribute("data-walking");
    cat.removeAttribute("data-bump");
  }
}

/** 進めなかった猫の番号と、そのわけ */
function explain(end: End): { bumped: number[]; reason: string } {
  const size = sizeOf(puzzle.board);
  const all = scene.cats.map((_, i) => i);
  const walking = all.filter((i) => !scene.cats[i].isHome);
  const nextOf = (i: number) => ahead(puzzle.board, scene.cats[i].cell, scene.cats[i].dir);
  if (end === "bump") {
    const bumped = walking.filter((i) => nextOf(i) === null);
    const { cell, dir } = scene.cats[bumped[0]];
    // 障害物を道に変えれば進めるなら、ぶつかったのは町のはしではない
    const block = ahead(puzzle.board.replaceAll("x", "."), cell, dir);
    const reason = block === null ? "町のはしで、止まっちゃった" : `${blockOf(block, size).name}にぶつかっちゃった`;
    return { bumped, reason };
  }
  if (end === "wrong-home") {
    const bumped = walking.filter((i) => puzzle.cats.some(({ home }, j) => i !== j && home === nextOf(i)));
    return { bumped, reason: "そこは、ちがう子の家だよ" };
  }
  if (end === "collide") return { bumped: all, reason: "2匹が、ごっつんこ！" };
  return { bumped: [], reason: "ぐるぐる回って、帰れないよ" };
}

function fail(bumped: number[], reason: string) {
  phase = "failed";
  notice = reason;
  for (const cat of shape("cats").children) cat.removeAttribute("data-walking");
  for (const i of bumped) {
    const { dir } = scene.cats[i];
    const cat = catShape(i);
    cat.style.setProperty("--bump", ["0, -14px", "14px, 0", "0, 14px", "-14px, 0"][dir]);
    cat.setAttribute("data-bump", "");
  }
  goButton.textContent = "もどる";
  setText(element("message"), messageText());
  timer = window.setTimeout(() => {
    standBy();
    render();
  }, BACK);
}

function finish() {
  phase = "ready";
  progress.solved = true;
  progress.best = Math.min(progress.best ?? Infinity, progress.seconds);
  progress.first ??= progress.seconds;
  save();
  for (const cat of shape("cats").children) cat.removeAttribute("data-walking");
  world.toggleAttribute("data-joy", !calm.matches);
  clearBand.style.setProperty("--wait", `${calm.matches ? 0 : DANCE}ms`);
  render();
  if (!progress.sent) void ranking.sendAndShow();
}

/** 出発して、終わるまで1歩ずつ見せる */
function depart() {
  const { scenes, end } = walk(puzzle, progress.layout);
  // 魚を残して家に着いた1歩は、場面に入っていないので足す
  if (end === "fish-left") {
    const last = scenes.at(-1)!;
    const cats = last.cats.map((cat, i) => ({ ...cat, cell: puzzle.cats[i].home, isHome: true }));
    scenes.push({ ...last, cats, fish: last.fish.filter((cell) => !cats.some((cat) => cat.cell === cell)) });
  }
  standBy();
  phase = "walking";
  notice = "";
  trail = scenes.slice(0, 1);
  render();

  const stepTo = (number: number) => {
    const next = scenes[number];
    if (!next) {
      if (end === "clear") finish();
      else if (end === "fish-left") fail([], `魚が${scene.fish.length}匹のこってる！`);
      else {
        const { bumped, reason } = explain(end);
        fail(bumped, reason);
      }
      return;
    }
    // 先にとなりのマスへ動かし、着いてから、魚、足あと、向きを変える
    next.cats.forEach(({ cell }, i) => {
      const cat = catShape(i);
      cat.toggleAttribute("data-walking", !scene.cats[i].isHome);
      cat.style.setProperty("--step", `${STEP}ms`);
      cat.style.transform = spotOf(cell);
    });
    timer = window.setTimeout(() => {
      const before = scene;
      scene = next;
      trail = scenes.slice(0, number + 1);
      renderScene();
      const trod = next.cats.filter(({ cell, isHome }) => !isHome && progress.layout[cell] !== ".");
      for (const { cell } of trod) shape("cushions").querySelector(`[data-cell="${cell}"]`)!.setAttribute("data-trod", "");
      next.cats.forEach(({ isHome }, i) => {
        if (isHome && !before.cats[i].isHome) catShape(i).removeAttribute("data-walking");
      });
      timer = window.setTimeout(() => stepTo(number + 1), trod.length > 0 ? TURN : 0);
    }, STEP);
  };
  timer = window.setTimeout(() => stepTo(1), TURN);
}

/** 空いた道なら、選んだ座布団を置く。置いてある座布団なら外し、すぐ置き直せるように、その座布団を選ぶ */
function press(cell: number) {
  if (!isPlaying()) return;
  if (phase !== "ready") standBy();
  notice = "";
  const thing = thingAt(cell);
  const placed = progress.layout[cell];
  const put = (kind: string) => {
    progress.layout = progress.layout.slice(0, cell) + kind + progress.layout.slice(cell + 1);
    trail = [];
    save();
  };
  if (thing) notice = `${thing.replace(/（.*/, "")}の所には、置けないよ`;
  else if (placed !== ".") {
    chosen = placed;
    put(".");
  } else if (leftOf(chosen) === 0) notice = "もうないよ。置いた座布団を押すと外せる";
  else {
    put(chosen);
    // 使い切ったら、残っている座布団を選ぶ
    if (leftOf(chosen) === 0) chosen = kindsOf().find((kind) => leftOf(kind) > 0) ?? chosen;
  }
  render();
}

/** 解いている途中なら、時間を止めて盤面を隠す。歩いている猫は、出発の所へ戻す */
function pause() {
  if (!isPlaying()) return;
  standBy();
  notice = "";
  trail = [];
  progress = suspend(progress);
  save();
  render();
}

function open(nextIndex: number) {
  pause();
  index = nextIndex;
  text = texts[index];
  puzzle = puzzles[index];
  progress = readProgress(text);
  cursor = puzzle.cats[0].start;
  chosen = kindsOf().find((kind) => leftOf(kind) > 0) ?? puzzle.stock[0];
  notice = "";
  town.removeAttribute("data-keys");
  // 番号は問題を足すと変わるので、盤面で覚える
  write(CURRENT_KEY, text);

  const size = sizeOf(puzzle.board);
  shape("ground").replaceChildren();
  town.querySelector("svg")!.setAttribute("viewBox", `0 0 ${size * CELL} ${size * CELL}`);
  town.setAttribute(
    "aria-label",
    `${size}行${size}列の町。矢印キーでマスを選び、Enterキーで座布団を置く、外す`,
  );
  const { stars } = walks[index];
  element("stars").textContent = `${size}×${size} ${starLabel(stars)}`;
  element("stars").setAttribute(
    "aria-label",
    `${size}×${size}、難しさは${stars === 0 ? starLabel(stars) : `${MAX_STARS}段階で${stars}`}`,
  );
  world.removeAttribute("data-joy");
  clearBand.style.setProperty("--wait", "0ms");
  standBy();
  trail = [];
  // 解き終えた問題は、帰ったところを見せる
  if (progress.solved) {
    trail = walk(puzzle, progress.layout).scenes;
    scene = trail.at(-1)!;
  }
  render();
}

palette.addEventListener("click", (event) => {
  const kind = (event.target as Element).closest<HTMLElement>("[data-kind]")?.dataset.kind;
  if (!kind || !isPlaying()) return;
  // 歩いている途中なら、猫を戻して直せるようにする
  if (phase !== "ready") standBy();
  chosen = kind;
  notice = leftOf(kind) > 0 ? "" : "もうないよ。置いた座布団を押すと外せる";
  render();
});

town.addEventListener("click", (event) => {
  const box = town.getBoundingClientRect();
  const size = sizeOf(puzzle.board);
  const placeOf = (offset: number, length: number) =>
    Math.max(0, Math.min(size - 1, Math.floor((offset / length) * size)));
  const col = placeOf(event.clientX - box.left - town.clientLeft, town.clientWidth);
  const row = placeOf(event.clientY - box.top - town.clientTop, town.clientHeight);
  town.removeAttribute("data-keys");
  cursor = row * size + col;
  press(cursor);
});

town.addEventListener("keydown", (event) => {
  if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey || !isPlaying()) return;
  const step = KEYS[event.key];
  if (!step && event.key !== "Enter" && event.key !== " ") return;
  event.preventDefault();
  town.setAttribute("data-keys", "");
  if (!step) {
    // 押し続けて、置く、外すを繰り返さないようにする
    if (!event.repeat) press(cursor);
    return;
  }
  const size = sizeOf(puzzle.board);
  const [x, y] = [colOf(cursor, size) + step[0], rowOf(cursor, size) + step[1]];
  if (x >= 0 && y >= 0 && x < size && y < size) cursor = y * size + x;
  // 歩いている猫の動きを止めないよう、選んでいるマスだけを描き直す
  shape("cursor").setAttribute("transform", `translate(${colOf(cursor, size) * CELL} ${rowOf(cursor, size) * CELL})`);
  setText(element("place"), describeCursor());
});

goButton.addEventListener("click", () => {
  if (!isPlaying()) return;
  if (phase === "ready") {
    depart();
    return;
  }
  standBy();
  notice = "";
  render();
});

startButton.addEventListener("click", () => {
  progress.started = true;
  progress.paused = false;
  save();
  render();
  town.focus({ preventScroll: true });
});

resetButton.addEventListener("click", () => {
  standBy();
  notice = "";
  trail = [];
  world.removeAttribute("data-joy");
  if (progress.solved) {
    // 解き終えた問題は、時間も0に戻し、スタートを押すところから解き直す
    const { best, first, sent } = progress;
    progress = { ...newWalkProgress(text), best, first, sent };
  } else {
    progress.layout = emptyLayout(text);
  }
  chosen = puzzle.stock[0];
  save();
  render();
  if (!progress.started) startButton.focus();
  else town.focus({ preventScroll: true });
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

// スタートを押したときから数え始め、中断中と、ほかのタブを見ているあいだは止める。歩いているあいだも進む
setInterval(() => {
  if (!isPlaying() || document.hidden) return;
  progress.seconds++;
  element("time").textContent = formatTime(progress.seconds);
  save();
}, 1000);

texts.forEach((target, number) => labelPuzzle(number, readProgress(target)));
open(Math.max(0, texts.indexOf(read(CURRENT_KEY) ?? "")));
void ranking.sendAndShow();
