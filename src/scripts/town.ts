// 選ぶ画面の動き。建物を押すと、すぐには移らず、ズームして説明を見せる。
// JavaScriptが動かないときは、建物がそのままゲームへのリンクになる。
const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const scene = element("scene");
const map = element("map");
const island = document.querySelector<SVGGElement>("#island")!;
const playLink = element<HTMLAnchorElement>("play");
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
  playLink.focus({ preventScroll: true });
}

function zoomOut() {
  if (!chosen) return;
  island.style.transform = "";
  scene.removeAttribute("data-zoomed");
  map.inert = false;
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
