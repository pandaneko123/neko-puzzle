import { DurableObject } from "cloudflare:workers";
import {
  isPuzzle,
  parseRecord,
  type RankingEntry,
  type RecordInput,
  type ScoreEntry,
} from "../src/lib/record";

const RANKING_SIZE = 10;
const SCORES_SIZE = 5;

/** 順位表。全問題の記録を1か所に保存する */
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

  /** 1人につき1問1つだけ残す。2回目からの記録は、名前の変更だけを反映する */
  add({ puzzle, player, name, seconds }: RecordInput): RankingEntry[] {
    const { sql } = this.ctx.storage;
    sql.exec(
      `INSERT INTO records (puzzle, player, name, seconds) VALUES (?, ?, ?, ?)
       ON CONFLICT DO NOTHING`,
      puzzle,
      player,
      name,
      seconds,
    );
    sql.exec("UPDATE records SET name = ? WHERE player = ? AND name <> ?", name, player, name);
    return this.ranking(puzzle);
  }

  ranking(puzzle: string): RankingEntry[] {
    return this.ctx.storage.sql
      .exec<RankingEntry>(
        `SELECT name, seconds FROM records WHERE puzzle = ?
         ORDER BY seconds, created_at, rowid LIMIT ?`,
        puzzle,
        RANKING_SIZE,
      )
      .toArray();
  }

  /** 点数が多い順。1問解くと1点、勝った人数だけ足す。勝ち負けの決め方は ranking と同じ */
  scores(): ScoreEntry[] {
    return this.ctx.storage.sql
      .exec<ScoreEntry>(
        `SELECT MAX(name) AS name, SUM(1 + beaten) AS points FROM (
           SELECT player, name, COUNT(*) OVER (PARTITION BY puzzle) - ROW_NUMBER() OVER (
             PARTITION BY puzzle ORDER BY seconds, created_at, rowid
           ) AS beaten FROM records
         )
         GROUP BY player ORDER BY points DESC, player LIMIT ?`,
        SCORES_SIZE,
      )
      .toArray();
  }
}

const fail = (status: number, error: string) => Response.json({ error }, { status });

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const leaderboard = env.LEADERBOARD.getByName("main");

    if (url.pathname === "/api/scores") {
      if (request.method !== "GET") return fail(405, "Method Not Allowed");
      return Response.json(await leaderboard.scores());
    }
    if (url.pathname !== "/api/records") return fail(404, "Not Found");

    if (request.method === "GET") {
      const puzzle = url.searchParams.get("puzzle");
      if (!isPuzzle(puzzle)) return fail(400, "Unknown puzzle");
      return Response.json(await leaderboard.ranking(puzzle));
    }

    if (request.method === "POST") {
      const record = parseRecord(await request.json().catch(() => null));
      if (!record) return fail(400, "Invalid record");
      return Response.json(await leaderboard.add(record));
    }

    return fail(405, "Method Not Allowed");
  },
} satisfies ExportedHandler<Env>;
