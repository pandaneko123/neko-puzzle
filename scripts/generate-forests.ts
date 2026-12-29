// 「森のかくれんぼ」の森を、COUNT に足りない分だけ作り、src/data/forests.json の後ろに加える。
// 公開した森は、遊んだ人の記録が使えなくなるので、作り直さず、並びも変えない。
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { CATS, CELLS, toForest } from "../src/lib/forest.ts";

const SEED = 20261230;
const COUNT = 30;

const file = new URL("../src/data/forests.json", import.meta.url);
const forests: string[] = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : [];

let state = SEED + forests.length;
/** 0以上1未満の乱数（mulberry32） */
function random(): number {
  state = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

while (forests.length < COUNT) {
  const places = new Set<number>();
  while (places.size < CATS) places.add(Math.floor(random() * CELLS));
  const forest = toForest([...places]);
  if (!forests.includes(forest)) forests.push(forest);
}
writeFileSync(file, JSON.stringify(forests, null, 2) + "\n");
console.log(`${forests.length}の森`);
