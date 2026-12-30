// 選ぶ画面の動き。建物を押すと、すぐには移らず、ズームして説明を見せる。
// JavaScriptが動かないときは、建物がそのままゲームへのリンクになる。
import { readName, setUpNameForm } from "./name";

const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const scene = element("scene");
const map = element("map");
const island = document.querySelector<SVGGElement>("#island")!;
const playLink = element<HTMLAnchorElement>("play");
const entry = element("entry");
const form = element<HTMLFormElement>("name-form");
const note = element("name-note");
const spots = [...document.querySelectorAll<SVGAElement>(".spot")];

let chosen: SVGAElement | undefined;

function zoomTo(spot: SVGAElement) {
  const { name, note, center } = spot.dataset;
  const [x, y] = center!.split(" ").map(Number);
  chosen = spot;
  element("panel-name").textContent = name!;
  element("panel-note").textContent = note!;
  playLink.href = spot.getAttribute("href")!;
  // 建物の真ん中を、説明の札に隠れない高さへ持ってくる
  island.style.transform = `translate(180px, 250px) scale(2.3) translate(${-x}px, ${22 - y}px)`;
  scene.setAttribute("data-zoomed", "");
  map.inert = true;
  entry.inert = true;
  playLink.focus({ preventScroll: true });
}

function zoomOut() {
  if (!chosen) return;
  island.style.transform = "";
  scene.removeAttribute("data-zoomed");
  map.inert = false;
  entry.inert = false;
  chosen.focus({ preventScroll: true });
  chosen = undefined;
}

for (const spot of spots) {
  spot.addEventListener("click", (event) => {
    // 新しいタブで開く操作は、リンクのまま動かす
    if (event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    zoomTo(spot);
  });
  document
    .querySelector(`.label[data-plot="${spot.dataset.plot}"]`)!
    .addEventListener("click", () => zoomTo(spot));
}
element("back").addEventListener("click", zoomOut);
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") zoomOut();
});

/** 名前がある人には、道の真ん中に、その人の猫と名前を出す */
function showPlayer() {
  const name = readName();
  scene.toggleAttribute("data-named", name !== null);
  document.querySelector("#player-name")!.textContent = name;
}

// 名前がまだない人にだけ欄を出す。ゲームで名前を入れて戻ってきたときも、見直す
addEventListener("pageshow", () => {
  entry.hidden = readName() !== null;
  showPlayer();
});
setUpNameForm(form, note, () => {
  form.hidden = true;
  showPlayer();
  note.textContent = "登録しました。問題を解くと載ります";
  // 押したボタンが消えても、キーボードで続けられるようにする
  note.focus({ preventScroll: true });
});
