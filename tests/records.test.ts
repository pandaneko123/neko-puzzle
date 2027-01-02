import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { unstable_startWorker } from "wrangler";
import chains from "../src/data/chains.json";
import forests from "../src/data/forests.json";
import puzzles from "../src/data/puzzles.json";
import retired from "../src/data/retired-puzzles.json";
import slideData from "../src/data/slides.json";
import walks from "../src/data/walks.json";
import yarns from "../src/data/yarns.json";
import { cleanName } from "../src/lib/record";

const slides = slideData.map(({ board }) => board);

// 本番と同じWorkerを手元で動かして、外から呼び出す
let worker: Awaited<ReturnType<typeof unstable_startWorker>>;

const startWorker = async () => {
  worker = await unstable_startWorker({
    config: "./wrangler.jsonc",
    dev: { persist: false, server: { port: 0 }, inspector: false, logLevel: "error" },
  });
  await worker.ready;
};

beforeAll(startWorker, 60_000);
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
  // 上のテストの記録が混ざらないように、空の順位表から始める
  beforeAll(async () => {
    await worker.dispose();
    await startWorker();
  }, 60_000);

  const scores = async () =>
    (await (await worker.fetch("http://example.com/api/scores")).json()) as {
      name: string;
      points: number;
    }[];
  const mike = { ...record, player: player(21), name: "みけ" };
  const tora = { ...record, player: player(22), name: "とら" };
  const kuro = { ...record, player: player(23), name: "くろ" };

  it("解くと1点、勝つと＋1点。抜かれても点は減らない", async () => {
    for (const puzzle of puzzles.slice(10, 15)) await post({ ...mike, puzzle });
    for (const puzzle of puzzles.slice(15, 19)) await post({ ...tora, puzzle });
    expect(await scores()).toEqual([
      { name: "みけ", points: 5 },
      { name: "とら", points: 4 },
    ]);

    await post({ ...tora, puzzle: puzzles[10], seconds: 59 });
    expect(await scores()).toEqual([
      { name: "とら", points: 6 },
      { name: "みけ", points: 5 },
    ]);
  });

  it("同じ秒数なら、先に載った人の勝ち", async () => {
    await post({ ...tora, puzzle: puzzles[11] });
    expect(await scores()).toEqual([
      { name: "とら", points: 7 },
      { name: "みけ", points: 6 },
    ]);
    expect(await ranking(puzzles[11])).toEqual([
      { name: "みけ", seconds: 60 },
      { name: "とら", seconds: 60 },
    ]);
  });

  it("勝った人数だけ点が増える", async () => {
    await post({ ...kuro, puzzle: puzzles[10], seconds: 61 });
    expect(await scores()).toEqual([
      { name: "とら", points: 8 },
      { name: "みけ", points: 7 },
      { name: "くろ", points: 1 },
    ]);
  });

  it("名前を変えると、総合順位の名前も変わる", async () => {
    await post({ ...tora, puzzle: puzzles[15], name: "しろ" });
    expect((await scores())[0]).toEqual({ name: "しろ", points: 8 });
  });

  it("一覧から外した問題の記録も、受け付けて点数に入れる", async () => {
    expect((await post({ ...kuro, puzzle: retired[0] })).status).toBe(200);
    expect(await ranking(retired[0])).toEqual([{ name: "くろ", seconds: 60 }]);
    expect(await scores()).toContainEqual({ name: "くろ", points: 2 });
  });

  it("上位5人だけを返し、ブラウザごとの番号は含まない", async () => {
    for (let n = 31; n <= 35; n++) {
      await post({ ...record, puzzle: puzzles[n], player: player(n) });
    }
    const entries = await scores();
    expect(entries).toHaveLength(5);
    for (const entry of entries) expect(Object.keys(entry).sort()).toEqual(["name", "points"]);
  });
});

describe("ゲームごとの順位表", () => {
  beforeAll(async () => {
    await worker.dispose();
    await startWorker();
  }, 60_000);

  const scores = async (query: string) =>
    (await worker.fetch(`http://example.com/api/scores${query}`)).json();

  it("問題の順位も総合順位も混ざらない", async () => {
    await post(record);
    await post({ ...record, player: player(2), name: "みけ", seconds: 40 });
    const [ranks, points] = [await ranking(puzzles[0]), await scores("?game=neko")];

    await post({ ...record, puzzle: slides[0], seconds: 9 });
    expect(await ranking(slides[0])).toEqual([{ name: "たま", seconds: 9 }]);
    expect(await scores("?game=suberu")).toEqual([{ name: "たま", points: 1 }]);
    // ねこの場所取りの記録は、すべる猫の記録が載っても変わらない
    expect(await ranking(puzzles[0])).toEqual(ranks);
    expect(await scores("?game=neko")).toEqual(points);
  });

  it("毛糸つなぎの記録が載っても、ほかのゲームの順位は変わらない", async () => {
    const others = () =>
      Promise.all([
        ranking(puzzles[0]),
        ranking(slides[0]),
        ...["neko", "suberu", "mori"].map((game) => scores(`?game=${game}`)),
      ]);
    const before = await others();

    await post({ ...record, puzzle: yarns[0].board, seconds: 12 });
    await post({ ...record, puzzle: yarns[0].board, player: player(2), name: "みけ", seconds: 8 });
    expect(await ranking(yarns[0].board)).toEqual([
      { name: "みけ", seconds: 8 },
      { name: "たま", seconds: 12 },
    ]);
    expect(await scores("?game=keito")).toEqual([
      { name: "みけ", points: 2 },
      { name: "たま", points: 1 },
    ]);
    expect(await others()).toEqual(before);
  });

  it("ねこれんさの記録が載っても、ほかのゲームの順位は変わらない", async () => {
    const others = () =>
      Promise.all([
        ...[puzzles[0], slides[0], yarns[0].board].map(ranking),
        ...["neko", "suberu", "mori", "keito"].map((game) => scores(`?game=${game}`)),
      ]);
    const before = await others();

    const { board } = chains[0];
    await post({ ...record, puzzle: board, seconds: 12 });
    await post({ ...record, puzzle: board, player: player(2), name: "みけ", seconds: 8 });
    expect(await ranking(board)).toEqual([
      { name: "みけ", seconds: 8 },
      { name: "たま", seconds: 12 },
    ]);
    expect(await scores("?game=rensa")).toEqual([
      { name: "みけ", points: 2 },
      { name: "たま", points: 1 },
    ]);
    expect(await others()).toEqual(before);
  });

  it("おさんぽ猫の記録が載っても、ほかのゲームの順位は変わらない", async () => {
    const others = () =>
      Promise.all([
        ...[puzzles[0], slides[0], yarns[0].board, chains[0].board].map(ranking),
        ...["neko", "suberu", "mori", "keito", "rensa"].map((game) => scores(`?game=${game}`)),
      ]);
    const before = await others();

    // 2匹の問題は、大文字も使う。どちらの問題も、URLにそのまま入れて読める
    for (const { board } of [walks[0], walks[39]]) {
      await post({ ...record, puzzle: board, seconds: 12 });
      await post({ ...record, puzzle: board, player: player(2), name: "みけ", seconds: 8 });
      expect(await ranking(board)).toEqual([
        { name: "みけ", seconds: 8 },
        { name: "たま", seconds: 12 },
      ]);
    }
    expect(await scores("?game=osanpo")).toEqual([
      { name: "みけ", points: 4 },
      { name: "たま", points: 2 },
    ]);
    expect(await others()).toEqual(before);
  });

  it("ゲームを付けずに読むと、ねこの場所取りの総合順位", async () => {
    expect(await scores("")).toEqual(await scores("?game=neko"));
  });

  it("名前を変えると、ほかのゲームでも変わる", async () => {
    await post({ ...record, puzzle: slides[1], name: "しろ" });
    expect(await ranking(puzzles[0])).toEqual([
      { name: "みけ", seconds: 40 },
      { name: "しろ", seconds: 60 },
    ]);
  });

  it("知らないゲームは断る", async () => {
    const response = await worker.fetch("http://example.com/api/scores?game=main");
    expect(response.status).toBe(400);
  });
});

describe("回数を比べる順位表（森のかくれんぼ）", () => {
  beforeAll(async () => {
    await worker.dispose();
    await startWorker();
    const counts = [9, 7, 9, 12];
    for (const [i, seconds] of counts.entries()) {
      await post({ puzzle: forests[0], player: player(i + 1), name: `猫${i + 1}`, seconds });
    }
  }, 60_000);

  const read = async (path: string, viewer: number) =>
    (
      await worker.fetch(`http://example.com/api/${path}`, {
        headers: { "x-player": player(viewer) },
      })
    ).json();

  it("回数が少ない順に並び、同じ回数なら同じ順位になる", async () => {
    const path = `records?puzzle=${forests[0]}`;
    expect(await read(path, 3)).toEqual([
      { name: "猫2", seconds: 7 },
      { name: "猫1", seconds: 9 },
      { name: "猫3", seconds: 9, myRank: 2 },
      { name: "猫4", seconds: 12 },
    ]);
    expect(await read(path, 4)).toContainEqual({ name: "猫4", seconds: 12, myRank: 4 });
  });

  it("同じ回数の人には、勝ったことにならない", async () => {
    expect(await read("scores?game=mori", 3)).toEqual([
      { name: "猫2", points: 4 },
      { name: "猫1", points: 2 },
      { name: "猫3", points: 2, myRank: 2 },
      { name: "猫4", points: 1 },
    ]);
  });

  it("ほかのゲームの順位は変わらない", async () => {
    for (const game of ["neko", "suberu"]) expect(await read(`scores?game=${game}`, 1)).toEqual([]);
  });

  it("同じ回数の人が多くても10人まで返し、圏外の本人は同じ順位で付く", async () => {
    for (let n = 1; n <= 12; n++) {
      await post({ puzzle: forests[1], player: player(n), name: `猫${n}`, seconds: 8 });
    }
    const entries = (await read(`records?puzzle=${forests[1]}`, 12)) as { myRank?: number }[];
    expect(entries).toHaveLength(11);
    expect(entries[10]).toEqual({ name: "猫12", seconds: 8, myRank: 1 });
  });

  it("ありえない回数は断る", async () => {
    const send = async (seconds: number) =>
      (await post({ ...record, puzzle: forests[2], seconds })).status;
    expect(await send(2)).toBe(400);
    expect(await send(145)).toBe(400);
    expect(await send(3)).toBe(200);
  });
});

describe("見ている本人の順位", () => {
  beforeAll(async () => {
    await worker.dispose();
    await startWorker();
    // 1番の人がいちばん速く、12番の人がいちばん遅い
    for (let n = 1; n <= 12; n++) {
      await post({ ...record, player: player(n), name: `猫${n}`, seconds: 10 + n });
    }
  }, 60_000);

  type Entry = { name: string; myRank?: number };
  const view = async (path: string, viewer: string) =>
    (await (
      await worker.fetch(`http://example.com${path}`, { headers: { "x-player": viewer } })
    ).json()) as Entry[];
  const path = `/api/records?puzzle=${puzzles[0]}`;

  it("表の中にいれば、本人の行だけに順位が付く", async () => {
    const entries = await view(path, player(3));
    expect(entries).toHaveLength(10);
    expect(entries[2]).toEqual({ name: "猫3", seconds: 13, myRank: 3 });
    expect(entries.filter((entry) => "myRank" in entry)).toHaveLength(1);
  });

  it("圏外なら、最後に本人の行が増える", async () => {
    const entries = await view(path, player(12));
    expect(entries).toHaveLength(11);
    expect(entries[10]).toEqual({ name: "猫12", seconds: 22, myRank: 12 });
  });

  it("総合順位も同じ。圏外で点数が同じ人は、同じ順位にする", async () => {
    expect((await view("/api/scores", player(1)))[0]).toEqual({
      name: "猫1",
      points: 12,
      myRank: 1,
    });
    // 12番の人が別の問題も解き、11番の人と同じ2点になる
    await post({ ...record, puzzle: puzzles[1], player: player(12), name: "猫12" });
    for (const n of [11, 12]) {
      const entries = await view("/api/scores", player(n));
      expect(entries).toHaveLength(6);
      expect(entries[5]).toEqual({ name: `猫${n}`, points: 2, myRank: 11 });
    }
  });

  it("記録のない人には何も足さず、番号はどこにも返さない", async () => {
    for (const target of [path, "/api/scores"]) {
      const entries = await view(target, player(99));
      expect(entries.some((entry) => "myRank" in entry)).toBe(false);
      expect(JSON.stringify(await view(target, player(12)))).not.toContain("00000000-");
    }
  });

  it("番号の形が違えば断る", async () => {
    for (const target of [path, "/api/scores"]) {
      const response = await worker.fetch(`http://example.com${target}`, {
        headers: { "x-player": "1" },
      });
      expect(response.status).toBe(400);
    }
  });
});

describe("受け付けないもの", () => {
  it.each([
    ["JSONではない", "{"],
    ["null", null],
    ["知らない問題", { ...record, puzzle: "0".repeat(64) }],
    ["作り直す前のねこれんさの記録", { ...record, puzzle: "rensa", order: "ab".repeat(30), moves: "a" }],
    ["番号の形が違う", { ...record, player: "1" }],
    ["名前が空", { ...record, name: "  " }],
    ["速すぎる", { ...record, seconds: 1 }],
    ["秒数が整数ではない", { ...record, seconds: 3.5 }],
    ["秒数が文字", { ...record, seconds: "60" }],
  ])("%s", async (_, body) => {
    expect((await post(body)).status).toBe(400);
  });

  it("知らない問題の順位、ほかのパス、ほかの操作", async () => {
    expect((await worker.fetch(`${api}?puzzle=x`)).status).toBe(400);
    expect((await worker.fetch("http://example.com/api/unknown")).status).toBe(404);
    expect((await worker.fetch(api, { method: "DELETE" })).status).toBe(405);
    const scores = "http://example.com/api/scores";
    expect((await worker.fetch(scores, { method: "POST" })).status).toBe(405);
  });
});

it("名前は12文字まで。前後の空白は除き、表示を崩す文字は断る", () => {
  expect(cleanName(" たま ")).toBe("たま");
  expect(cleanName("🐈".repeat(12))).toBe("🐈".repeat(12));
  expect(cleanName("あ".repeat(13))).toBeNull();
  expect(cleanName("た\nま")).toBeNull();
  expect(cleanName("\u202eたま")).toBeNull();
});
