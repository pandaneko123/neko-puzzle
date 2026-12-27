import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { unstable_startWorker } from "wrangler";
import puzzles from "../src/data/puzzles.json";
import { cleanName } from "../src/lib/record";

// 本番と同じWorkerを手元で動かして、外から呼び出す
let worker: Awaited<ReturnType<typeof unstable_startWorker>>;

beforeAll(async () => {
  worker = await unstable_startWorker({
    config: "./wrangler.jsonc",
    dev: { persist: false, server: { port: 0 }, inspector: false, logLevel: "error" },
  });
  await worker.ready;
}, 60_000);
afterAll(() => worker?.dispose());

const api = "http://example.com/api/records";
const ranking = async (puzzle: string) =>
  (await worker.fetch(`${api}?puzzle=${puzzle}`)).json();
const post = (body: unknown) =>
  worker.fetch(api, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

const player = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const record = { puzzle: puzzles[0], player: player(1), name: "たま", seconds: 60 };

describe("順位表", () => {
  it("速い順に並び、問題ごとに分かれる", async () => {
    await post(record);
    const response = await post({ ...record, player: player(2), name: "みけ", seconds: 40 });
    const expected = [
      { name: "みけ", seconds: 40 },
      { name: "たま", seconds: 60 },
    ];
    expect(await response.json()).toEqual(expected);
    expect(await ranking(puzzles[0])).toEqual(expected);
    expect(await ranking(puzzles[1])).toEqual([]);
  });

  it("同じ人が2回送っても、最初の記録のまま", async () => {
    const puzzle = puzzles[2];
    await post({ ...record, puzzle });
    await post({ ...record, puzzle, seconds: 5 });
    expect(await ranking(puzzle)).toEqual([{ name: "たま", seconds: 60 }]);
  });

  it("名前を変えると、その人の記録だけ全部の問題で変わる", async () => {
    const mine = { ...record, player: player(3), name: "くろ" };
    await post({ ...mine, puzzle: puzzles[3] });
    await post({ ...mine, puzzle: puzzles[4] });
    await post({ ...record, puzzle: puzzles[4], player: player(4), name: "とら", seconds: 70 });
    await post({ ...mine, puzzle: puzzles[3], name: "しろ" });
    expect(await ranking(puzzles[4])).toEqual([
      { name: "しろ", seconds: 60 },
      { name: "とら", seconds: 70 },
    ]);
  });

  it("上位10人だけを返す", async () => {
    const puzzle = puzzles[5];
    for (let n = 1; n <= 11; n++) {
      await post({ ...record, puzzle, player: player(n), seconds: 100 - n });
    }
    const entries = (await ranking(puzzle)) as { seconds: number }[];
    expect(entries).toHaveLength(10);
    expect(entries[0].seconds).toBe(89);
  });
});

describe("総合順位", () => {
  const crowns = async () =>
    (await (await worker.fetch("http://example.com/api/crowns")).json()) as {
      name: string;
      crowns: number;
    }[];
  const mike = { ...record, player: player(21), name: "王冠みけ" };
  const tora = { ...record, player: player(22), name: "王冠とら" };

  it("1位の問題が多い順に並び、抜かれると王冠が移る", async () => {
    for (const puzzle of puzzles.slice(10, 15)) await post({ ...mike, puzzle });
    for (const puzzle of puzzles.slice(15, 19)) await post({ ...tora, puzzle });
    expect((await crowns()).slice(0, 2)).toEqual([
      { name: "王冠みけ", crowns: 5 },
      { name: "王冠とら", crowns: 4 },
    ]);

    await post({ ...tora, puzzle: puzzles[10], seconds: 59 });
    expect((await crowns()).slice(0, 2)).toEqual([
      { name: "王冠とら", crowns: 5 },
      { name: "王冠みけ", crowns: 4 },
    ]);
  });

  it("同じ秒数なら、先に載った人の王冠のまま", async () => {
    const before = await crowns();
    await post({ ...tora, puzzle: puzzles[11] });
    expect(await crowns()).toEqual(before);
    expect(await ranking(puzzles[11])).toEqual([
      { name: "王冠みけ", seconds: 60 },
      { name: "王冠とら", seconds: 60 },
    ]);
  });

  it("名前を変えると、総合順位の名前も変わる", async () => {
    await post({ ...tora, puzzle: puzzles[15], name: "王冠しろ" });
    expect((await crowns())[0]).toEqual({ name: "王冠しろ", crowns: 5 });
  });

  it("上位5人だけを返し、ブラウザごとの番号は含まない", async () => {
    for (let n = 31; n <= 35; n++) {
      await post({ ...record, puzzle: puzzles[n], player: player(n) });
    }
    const entries = await crowns();
    expect(entries).toHaveLength(5);
    for (const entry of entries) expect(Object.keys(entry).sort()).toEqual(["crowns", "name"]);
  });
});

describe("受け付けないもの", () => {
  it.each([
    ["JSONではない", "{"],
    ["null", null],
    ["知らない問題", { ...record, puzzle: "0".repeat(64) }],
    ["番号の形が違う", { ...record, player: "1" }],
    ["名前が空", { ...record, name: "  " }],
    ["速すぎる", { ...record, seconds: 2 }],
    ["秒数が整数ではない", { ...record, seconds: 3.5 }],
    ["秒数が文字", { ...record, seconds: "60" }],
  ])("%s", async (_, body) => {
    expect((await post(body)).status).toBe(400);
  });

  it("知らない問題の順位、ほかのパス、ほかの操作", async () => {
    expect((await worker.fetch(`${api}?puzzle=x`)).status).toBe(400);
    expect((await worker.fetch("http://example.com/api/unknown")).status).toBe(404);
    expect((await worker.fetch(api, { method: "DELETE" })).status).toBe(405);
    const crowns = "http://example.com/api/crowns";
    expect((await worker.fetch(crowns, { method: "POST" })).status).toBe(405);
  });
});

it("名前は12文字まで。前後の空白は除き、表示を崩す文字は断る", () => {
  expect(cleanName(" たま ")).toBe("たま");
  expect(cleanName("🐈".repeat(12))).toBe("🐈".repeat(12));
  expect(cleanName("あ".repeat(13))).toBeNull();
  expect(cleanName("た\nま")).toBeNull();
  expect(cleanName("\u202eたま")).toBeNull();
});
