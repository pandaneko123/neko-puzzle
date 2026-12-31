// 「ねこれんさ」の、猫が着地するときと消えるときの動き。動きを減らす設定のブラウザでは、何も動かさない。
import { ROWS } from "../lib/chain";
import { CATS, CELL } from "../lib/chain-art";

type Spot = [x: number, y: number];
/** 消える猫1匹。spot は、マスの左上の位置 */
export type Popping = { cat: SVGGElement; kind: string; spot: Spot };

/** そろった猫が、うれしくてはねる時間（ミリ秒） */
const HOP = 420;
/** 1匹がはじけてから、次の1匹がはじけるまで */
const NEXT = 55;
/** 1匹がふくらんで、はじけるまで */
const SWELL = 150;

const calm = matchMedia("(prefers-reduced-motion: reduce)");
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
const bodyOf = (cat: SVGGElement) => cat.querySelector<SVGGElement>(".body")!;

/** 肉球。真ん中が原点 */
const PAW =
  '<ellipse cx="0" cy="3" rx="5" ry="4"/><circle cx="-5.500" cy="-1.500" r="2"/><circle cx="-2" cy="-4.500" r="2.200"/><circle cx="2" cy="-4.500" r="2.200"/><circle cx="5.500" cy="-1.500" r="2"/>';
const STAR = '<path d="M0-7 2-2 7 0 2 2 0 7-2 2-7 0-2-2Z"/>';

function add(sparks: SVGGraphicsElement, art: string): SVGGElement {
  const spark = document.createElementNS("http://www.w3.org/2000/svg", "g");
  spark.innerHTML = art;
  sparks.append(spark);
  return spark;
}
/** 順番が来るまで隠しておき、動かし終えたら消す */
function play(spark: SVGGElement, frames: Keyframe[], options: KeyframeAnimationOptions) {
  spark.style.opacity = "0";
  spark.animate(frames, options).onfinish = () => spark.remove();
}
const at = (x: number, y: number, scale = 1, turn = 0) =>
  `translate(${x}px, ${y}px) rotate(${turn}deg) scale(${scale})`;

/** 落ちた猫が、ぷにっとつぶれて戻る */
export function squash(cats: SVGGElement[]) {
  if (calm.matches) return;
  for (const cat of cats) {
    bodyOf(cat).animate(
      [
        { transform: "scale(1, 1)" },
        { transform: "scale(1.18, 0.76)", offset: 0.3 },
        { transform: "scale(0.93, 1.08)", offset: 0.65 },
        { transform: "scale(1, 1)" },
      ],
      { duration: 240, easing: "ease-out" },
    );
  }
}

/** 1匹がはじけて、輪と、毛の色の肉球や星が飛び散る */
function burst(sparks: SVGGraphicsElement, { kind, spot }: Popping, chain: number, delay: number) {
  const [x, y] = [spot[0] + CELL / 2, spot[1] + CELL / 2];
  const { fur } = CATS[kind];
  const ring = add(sparks, `<circle r="16" fill="none" stroke="${fur}" stroke-width="5"/>`);
  play(ring, [{ transform: at(x, y, 0.5), opacity: 1 }, { transform: at(x, y, 1.7), opacity: 0 }], {
    delay,
    duration: 320,
    easing: "ease-out",
  });
  // 連鎖が続くほど、たくさん、遠くまで飛ぶ
  const count = 4 + Math.min(chain, 4);
  const start = Math.random() * 360;
  for (let i = 0; i < count; i++) {
    const angle = ((start + (360 / count) * i) * Math.PI) / 180;
    const far = 24 + chain * 4 + Math.random() * 14;
    const [dx, dy] = [Math.cos(angle) * far, Math.sin(angle) * far];
    const spin = (Math.random() - 0.5) * 240;
    const color = i % 2 ? "#ffd84d" : fur;
    const spark = add(
      sparks,
      `<g fill="${color}" stroke="#3b2a22" stroke-width="1">${i % 2 ? STAR : PAW}</g>`,
    );
    play(
      spark,
      [
        { transform: at(x, y, 0.3), opacity: 1, easing: "cubic-bezier(0.1, 0.7, 0.4, 1)" },
        { transform: at(x + dx, y + dy, 1.6, spin / 2), opacity: 1, offset: 0.5, easing: "ease-in" },
        { transform: at(x + dx * 1.15, y + dy + 26, 1, spin), opacity: 0 },
      ],
      { delay, duration: 560 },
    );
  }
}

/** 連鎖の数を、消えた所に大きく出す */
function showChain(sparks: SVGGraphicsElement, chain: number, popping: Popping[], right: number) {
  const middle = popping.reduce((sum, { spot }) => sum + spot[0], 0) / popping.length + CELL / 2;
  const size = 26 + Math.min(chain, 6) * 5;
  // 箱の左右からはみ出さないようにする
  const half = size * 2;
  const x = Math.min(right - half, Math.max(half, middle));
  // 消える猫に重ならないよう、すぐ上に出す
  const y = Math.min(...popping.map(({ spot }) => spot[1])) - size / 3;
  const text = add(
    sparks,
    `<text text-anchor="middle" dominant-baseline="central" font-size="${size}" font-weight="700" fill="#b8341f" stroke="#fff" stroke-width="7" stroke-linejoin="round" paint-order="stroke">${chain}連鎖！</text>`,
  );
  if (calm.matches) {
    text.style.transform = at(x, y);
    setTimeout(() => text.remove(), 700);
    return;
  }
  play(
    text,
    [
      { transform: at(x, y, 0.2, -8), opacity: 0 },
      { transform: at(x, y, 1.25, 4), opacity: 1, offset: 0.16 },
      { transform: at(x, y, 1), opacity: 1, offset: 0.28 },
      { transform: at(x, y - 6, 1), opacity: 1, offset: 0.8 },
      { transform: at(x, y - 22, 0.9), opacity: 0 },
    ],
    { duration: 1000 },
  );
}

/** そろった猫がはねてから、つながった順にはじけて消える */
export async function pop(
  box: SVGGraphicsElement,
  sparks: SVGGraphicsElement,
  popping: Popping[],
  chain: number,
  width: number,
) {
  if (calm.matches) {
    if (chain > 1) showChain(sparks, chain, popping, width);
    await wait(500);
    return;
  }
  for (const { cat } of popping) {
    bodyOf(cat).animate(
      [
        { transform: "translateY(0) scale(1, 1)" },
        { transform: "translateY(0) scale(1.15, 0.8)", offset: 0.25 },
        { transform: "translateY(-9px) scale(0.94, 1.1)", offset: 0.6 },
        { transform: "translateY(0) scale(1, 1)" },
      ],
      { duration: HOP, easing: "ease-in-out" },
    );
  }
  await wait(HOP);
  // 待っているあいだに、箱を作り直していたら、はじけさせない
  if (!popping[0].cat.isConnected) return;

  if (chain > 1) {
    showChain(sparks, chain, popping, width);
    const shake = Math.min(chain, 5) * 1.5;
    box.animate(
      [0, -1, 1, -0.6, 0.4, 0].map((side) => ({ transform: `translate(${side * shake}px, ${Math.abs(side) * shake * 0.5}px)` })),
      { duration: 300 },
    );
  }
  popping.forEach((one, i) => {
    const delay = i * NEXT;
    bodyOf(one.cat).animate(
      [
        { transform: "scale(1)", opacity: 1 },
        { transform: "scale(1.35)", opacity: 1, offset: 0.75 },
        { transform: "scale(1.5)", opacity: 0 },
      ],
      { delay, duration: SWELL, easing: "ease-out", fill: "forwards" },
    );
    burst(sparks, one, chain, delay + SWELL * 0.7);
  });
  await wait(popping.length * NEXT + SWELL + 60);
}

/** 全部消えたら、箱の底から肉球と星が舞い上がる */
export function celebrate(sparks: SVGGraphicsElement, width: number, top: number) {
  if (calm.matches) return;
  const colors = Object.values(CATS).map(({ fur }) => fur);
  const bottom = top + ROWS * CELL;
  for (let i = 0; i < 22; i++) {
    const x = Math.random() * width;
    const high = bottom - (0.45 + Math.random() * 0.55) * ROWS * CELL;
    const drift = (Math.random() - 0.5) * 70;
    const spin = (Math.random() - 0.5) * 500;
    const color = i % 3 === 0 ? "#ffd84d" : colors[i % colors.length];
    const spark = add(
      sparks,
      `<g fill="${color}" stroke="#3b2a22" stroke-width=".8" transform="scale(1.500)">${i % 3 === 0 ? STAR : PAW}</g>`,
    );
    play(
      spark,
      [
        { transform: at(x, bottom, 0.4), opacity: 1, easing: "cubic-bezier(0.1, 0.7, 0.4, 1)" },
        { transform: at(x + drift, high, 1, spin / 2), opacity: 1, offset: 0.45, easing: "ease-in" },
        { transform: at(x + drift * 1.3, high + 130, 0.9, spin), opacity: 0 },
      ],
      { delay: Math.random() * 250, duration: 1500 },
    );
  }
}
