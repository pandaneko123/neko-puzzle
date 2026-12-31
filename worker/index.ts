import { DurableObject } from "cloudflare:workers";
import {
  GAME_IDS,
  PLAYER_HEADER,
  RANKING_SIZE,
  SCORES_SIZE,
  gameOf,
  isGameId,
  isPlayer,
  isScored,
  isTied,
  parseRecord,
  type GameId,
  type RankingEntry,
  type RecordInput,
  type ScoreEntry,
} from "../src/lib/record";

/** 本人の行だけに順位を残す。ほかの人の行からは、本人かどうかの印ごと除く */
const markMine = <T extends { rank: number; mine: number }>({ rank, mine, ...entry }: T) =>
  mine ? { ...entry, myRank: rank } : entry;

/**
 * 記録を上から並べる順。値が同じ人を同じ順位にするゲームでは値だけ、
 * ほかのゲームでは、先に載った人が上になるよう、載った順も使う
 */
const valueOrder = (game: GameId | undefined) => (isScored(game) ? "seconds DESC" : "seconds");
const placeOrder = (game: GameId | undefined) => `${valueOrder(game)}, created_at, rowid`;
const orderOf = (game: GameId | undefined) => (isTied(game) ? valueOrder(game) : placeOrder(game));

/** 1つのゲームの順位表。全問題の記録を1か所に保存する */
export class Leaderboard extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.storage.sql.exec(`
      CREATE TABLE IF NOT EXISTS records (
        puzzle TEXT NOT NULL,
        player TEXT NOT NULL,
        name TEXT NOT NULL,
        seconds INTEGER NOT NULL,
        created_at INTEGER NOT NULL DEFAULT (unixepoch()),
        PRIMARY KEY (puzzle, player)
      )
    `);
  }

  /**
   * 1人につき1問1つだけ残す。2回目からの記録は、名前の変更だけを反映する。
   * 点を比べるゲームでは、前より高い点なら入れ替える
   */
  add({ puzzle, player, name, seconds }: RecordInput): RankingEntry[] {
    const { sql } = this.ctx.storage;
    const onConflict = isScored(gameOf(puzzle))
      ? `(puzzle, player) DO UPDATE SET seconds = excluded.seconds, created_at = unixepoch()
         WHERE excluded.seconds > seconds`
      : "DO NOTHING";
    sql.exec(
      `INSERT INTO records (puzzle, player, name, seconds) VALUES (?, ?, ?, ?)
       ON CONFLICT ${onConflict}`,
      puzzle,
      player,
      name,
      seconds,
    );
    this.rename(player, name);
    return this.ranking(puzzle);
  }

  rename(player: string, name: string) {
    this.ctx.storage.sql.exec(
      "UPDATE records SET name = ? WHERE player = ? AND name <> ?",
      name,
      player,
      name,
    );
  }

  /** 記録がよい順。viewer（見ている本人）が圏外なら、最後に本人の行を足す */
  ranking(puzzle: string, viewer = ""): RankingEntry[] {
    const game = gameOf(puzzle);
    return this.ctx.storage.sql
      .exec<{ name: string; seconds: number; rank: number; mine: number }>(
        `SELECT name, seconds, rank, player = ? AS mine FROM (
           SELECT player, name, seconds,
             RANK() OVER (ORDER BY ${orderOf(game)}) AS rank,
             ROW_NUMBER() OVER (ORDER BY ${placeOrder(game)}) AS place
           FROM records WHERE puzzle = ?
         )
         WHERE place <= ? OR mine ORDER BY place`,
        viewer,
        puzzle,
        RANKING_SIZE,
      )
      .toArray()
      .map(markMine);
  }

  /**
   * 点数が多い順。1問解くと1点、勝った人数だけ足す。勝ち負けの決め方は ranking と同じ。
   * 点数が同じ人は同じ順位（rank）にするので、表に出す人は並び順（place）で選ぶ
   */
  scores(game: GameId, viewer = ""): ScoreEntry[] {
    return this.ctx.storage.sql
      .exec<{ name: string; points: number; rank: number; mine: number }>(
        `WITH totals AS (
           SELECT player, MAX(name) AS name, SUM(1 + beaten) AS points FROM (
             SELECT player, name, COUNT(*) OVER (PARTITION BY puzzle) - COUNT(*) OVER (
               PARTITION BY puzzle ORDER BY ${orderOf(game)}
             ) AS beaten FROM records
           )
           GROUP BY player
         ), places AS (
           SELECT player, name, points,
             RANK() OVER (ORDER BY points DESC) AS rank,
             ROW_NUMBER() OVER (ORDER BY points DESC, player) AS place
           FROM totals
         )
         SELECT name, points, rank, player = ? AS mine FROM places
         WHERE place <= ? OR mine ORDER BY place`,
        viewer,
        SCORES_SIZE,
      )
      .toArray()
      .map(markMine);
  }
}

/**
 * ゲームごとの保存場所の名前。変えると、それまでの記録が見えなくなる。
 * neko が main なのは、ゲームが1本だけのときに決めた名前のため。
 * suberu-2 なのは、問題を全部作り直したため。前の記録は suberu に残っている
 */
const STORAGE_NAMES: Record<GameId, string> = {
  neko: "main",
  suberu: "suberu-2",
  mori: "mori",
  keito: "keito",
  rensa: "rensa",
};

const fail = (status: number, error: string) => Response.json({ error }, { status });

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const boardOf = (game: GameId) => env.LEADERBOARD.getByName(STORAGE_NAMES[game]);

    // 順位を見るだけなら、番号はなくてよい
    const viewer = request.headers.get(PLAYER_HEADER) ?? undefined;
    if (viewer !== undefined && !isPlayer(viewer)) return fail(400, "Invalid player");

    if (url.pathname === "/api/scores") {
      if (request.method !== "GET") return fail(405, "Method Not Allowed");
      // ゲームが1本だけのときの画面は、game を付けずに読み込む
      const game = url.searchParams.get("game") ?? "neko";
      if (!isGameId(game)) return fail(400, "Unknown game");
      return Response.json(await boardOf(game).scores(game, viewer));
    }
    if (url.pathname !== "/api/records") return fail(404, "Not Found");

    if (request.method === "GET") {
      const puzzle = url.searchParams.get("puzzle");
      const game = gameOf(puzzle);
      if (!puzzle || !game) return fail(400, "Unknown puzzle");
      return Response.json(await boardOf(game).ranking(puzzle, viewer));
    }

    if (request.method === "POST") {
      const record = parseRecord(await request.json().catch(() => null));
      const game = gameOf(record?.puzzle);
      if (!record || !game) return fail(400, "Invalid record");
      const entries = await boardOf(game).add(record);
      // 名前は全ゲームで同じものを使うので、ほかのゲームの記録にも反映する
      const others = GAME_IDS.filter((id) => id !== game);
      await Promise.all(others.map((id) => boardOf(id).rename(record.player, record.name)));
      return Response.json(entries);
    }

    return fail(405, "Method Not Allowed");
  },
} satisfies ExportedHandler<Env>;
