// 順位表の表示、ニックネームの入力、記録の送信
import type { Progress } from "../lib/progress";
import {
  PLAYER_HEADER,
  RANKING_SIZE,
  SCORES_SIZE,
  isPlayer,
  isScored,
  isTied,
  type GameId,
  type RankingEntry,
  type ScoreEntry,
} from "../lib/record";
import { readName, setUpNameForm } from "./name";
import { read, write } from "./storage";

const PLAYER_KEY = "neko:player";
const API = "/api/records";
const SCORES_API = "/api/scores";

const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const list = element("ranking");
const note = element("ranking-note");
const scoreList = element("scores");
const scoreNote = element("scores-note");
const form = element<HTMLFormElement>("name-form");
const nameInput = element<HTMLInputElement>("name");

type Game = {
  id: GameId;
  puzzles: string[];
  /** 今開いている問題 */
  current: () => string;
  /** first は順位表に載せる値。order と moves は、点を確かめてもらうための順番と置き方（ねこれんさだけ） */
  load: (puzzle: string) => Pick<Progress, "first" | "sent"> & { order?: string; moves?: string };
  /** value は、送り終えた値 */
  markSent: (puzzle: string, value: number) => void;
  /** 記録の値を、画面に出す文字にする */
  format: (value: number) => string;
};

function playerId(): string | null {
  const saved = read(PLAYER_KEY);
  if (saved) return saved;
  const id = crypto.randomUUID();
  // 保存できないと、開くたびに別の人として載ってしまうので、送らない
  return write(PLAYER_KEY, id) ? id : null;
}

function showPlayer() {
  const name = readName();
  element("player").hidden = name === null;
  element("player-name").textContent = name;
  form.hidden = name !== null;
}

/** 順位を読み込む。自分の行がわかるよう、番号があれば一緒に送る */
async function fetchEntries<T>(url: string): Promise<T[]> {
  const player = read(PLAYER_KEY);
  const response = await fetch(url, {
    headers: isPlayer(player) ? { [PLAYER_HEADER]: player } : {},
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

function createItem(rank: number, name: string, value: string, mine: boolean) {
  const item = document.createElement("li");
  const texts = { rank: `${rank}位`, name, ...(mine && { you: "あなた" }), value };
  for (const [className, text] of Object.entries(texts)) {
    const span = document.createElement("span");
    span.className = className;
    span.textContent = text;
    item.append(span);
  }
  return item;
}

/** 表の下の1行。outside は、自分が圏外のときだけある */
function noteText(count: number, outside: { myRank?: number } | undefined, value: string) {
  if (count === 0) return "まだ記録がありません";
  return outside ? `あなたは${outside.myRank}位（${value}）` : "";
}

function showEntries(
  entries: RankingEntry[],
  { id, format }: Game,
  [target, targetNote] = [list, note],
) {
  target.replaceChildren(
    ...entries
      .slice(0, RANKING_SIZE)
      .map(({ name, seconds, myRank }, i) => {
        const place = isTied(id) ? entries.findIndex((entry) => entry.seconds === seconds) : i;
        return createItem(place + 1, name, format(seconds), myRank !== undefined);
      }),
  );
  const outside = entries.at(RANKING_SIZE);
  targetNote.textContent = noteText(entries.length, outside, format(outside?.seconds ?? 0));
}

const fetchRanking = (puzzle: string) => fetchEntries<RankingEntry>(`${API}?puzzle=${puzzle}`);

/** メニューの順位を表示する。順位表が1つのゲームでは同じ表、ほかのゲームでは総合順位 */
async function showScores(game: Game) {
  try {
    if (isScored(game.id)) {
      showEntries(await fetchRanking(game.current()), game, [scoreList, scoreNote]);
      return;
    }
    const entries = await fetchEntries<ScoreEntry>(`${SCORES_API}?game=${game.id}`);
    scoreList.replaceChildren(
      ...entries.slice(0, SCORES_SIZE).map(({ name, points, myRank }) => {
        // 点数が同じ人は、同じ順位にする
        const rank = entries.findIndex((entry) => entry.points === points) + 1;
        return createItem(rank, name, `${points}点`, myRank !== undefined);
      }),
    );
    const outside = entries.at(SCORES_SIZE);
    scoreNote.textContent = noteText(entries.length, outside, `${outside?.points}点`);
  } catch (error) {
    console.error(error);
    scoreNote.textContent = "順位を読み込めませんでした";
  }
}

export function startRanking(game: Game) {
  const { puzzles } = game;
  /** 開いている問題の順位を表示する */
  async function show() {
    const puzzle = game.current();
    element("ranking-title").textContent = isScored(game.id)
      ? "順位"
      : `${puzzles.indexOf(puzzle) + 1}問目の順位`;
    list.replaceChildren();
    note.textContent = "読み込み中";
    try {
      const entries = await fetchRanking(puzzle);
      // 待っているあいだに別の問題へ移っていたら、表示しない
      if (puzzle === game.current()) showEntries(entries, game);
    } catch (error) {
      console.error(error);
      if (puzzle === game.current()) note.textContent = "順位を読み込めませんでした";
    }
  }

  /** まだ送っていない記録を送る。renamed なら、送り終えた記録も1つ送り直して名前を伝える */
  async function send(renamed = false) {
    const name = readName();
    const player = name && playerId();
    if (!player) return;
    for (const puzzle of puzzles) {
      const { first, sent, order, moves } = game.load(puzzle);
      if (first === null || (sent && !renamed)) continue;
      const response = await fetch(API, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ puzzle, player, name, seconds: first, order, moves }),
      });
      // 400は送り直しても受け付けられない記録なので、送り終えたものとして扱う
      if (!response.ok && response.status !== 400) throw new Error(`HTTP ${response.status}`);
      game.markSent(puzzle, first);
      if (response.ok) renamed = false;
    }
  }

  async function sendAndShow(renamed = false) {
    // 送れなかった記録は、次に解いたときか開いたときに送り直す
    await send(renamed).catch(console.error);
    await Promise.all([show(), showScores(game)]);
  }

  element("rename").addEventListener("click", () => {
    nameInput.value = readName() ?? "";
    form.hidden = false;
    nameInput.focus();
  });

  setUpNameForm(form, element("name-note"), () => {
    showPlayer();
    void sendAndShow(true);
  });

  showPlayer();
  return { show, showScores: () => showScores(game), sendAndShow };
}
