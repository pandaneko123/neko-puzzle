// 「ねこれんさ」の猫が来る順番を、COUNT に足りない分だけ作り、src/data/chains.json の後ろに加える。
// 公開した順番は、遊んだ人の記録が使えなくなるので、作り直さず、並びも変えない。
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { KINDS, PAIRS } from "../src/lib/chain.ts";

const SEED = 20270101;
const COUNT = 100;

const file = new URL("../src/data/chains.json", import.meta.url);
const orders: string[] = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : [];

let state = SEED + orders.length;
/** 0以上1未満の乱数（mulberry32） */
function random(): number {
  state = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

while (orders.length < COUNT) {
  // どの種類も同じ数だけ入れて混ぜる。かたよると、順番ごとの点の出やすさが大きく変わるため
  const cats = [...KINDS.repeat((PAIRS * 2) / KINDS.length)];
  for (let i = cats.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [cats[i], cats[j]] = [cats[j], cats[i]];
  }
  const order = cats.join("");
  // 出だしの2組が4種類ともちがうと、組み始めにくいので使わない
  const easyStart = new Set(cats.slice(0, 4)).size < KINDS.length;
  if (easyStart && !orders.includes(order)) orders.push(order);
}
writeFileSync(file, JSON.stringify(orders, null, 2) + "\n");
console.log(`${orders.length}通り`);
