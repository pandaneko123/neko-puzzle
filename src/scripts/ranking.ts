// 順位表の表示、ニックネームの入力、記録の送信
import { formatTime, type Progress } from "../lib/progress";
import {
  NAME_MAX,
  PLAYER_HEADER,
  RANKING_SIZE,
  SCORES_SIZE,
  cleanName,
  isPlayer,
  type GameId,
  type RankingEntry,
  type ScoreEntry,
} from "../lib/record";
import { read, write } from "./storage";

const NAME_KEY = "neko:name";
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
  load: (puzzle: string) => Pick<Progress, "first" | "sent">;
  markSent: (puzzle: string) => void;
};

function playerId(): string | null {
  const saved = read(PLAYER_KEY);
  if (saved) return saved;
  const id = crypto.randomUUID();
  // 保存できないと、開くたびに別の人として載ってしまうので、送らない
  return write(PLAYER_KEY, id) ? id : null;
}

function showPlayer() {
  const name = read(NAME_KEY);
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

function showEntries(entries: RankingEntry[]) {
  list.replaceChildren(
    ...entries
      .slice(0, RANKING_SIZE)
      .map(({ name, seconds, myRank }, i) =>
        createItem(i + 1, name, formatTime(seconds), myRank !== undefined),
      ),
  );
  const outside = entries.at(RANKING_SIZE);
  note.textContent = noteText(entries.length, outside, formatTime(outside?.seconds ?? 0));
}

/** 総合順位を表示する */
async function showScores(game: GameId) {
  try {
    const entries = await fetchEntries<ScoreEntry>(`${SCORES_API}?game=${game}`);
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
    scoreNote.textContent = "総合順位を読み込めませんでした";
  }
}

export function startRanking(game: Game) {
  const { puzzles } = game;
  /** 開いている問題の順位を表示する */
  async function show() {
    const puzzle = game.current();
    element("ranking-title").textContent = `${puzzles.indexOf(puzzle) + 1}問目の順位`;
    list.replaceChildren();
    note.textContent = "読み込み中";
    try {
      const entries = await fetchEntries<RankingEntry>(`${API}?puzzle=${puzzle}`);
      // 待っているあいだに別の問題へ移っていたら、表示しない
      if (puzzle === game.current()) showEntries(entries);
    } catch (error) {
      console.error(error);
      if (puzzle === game.current()) note.textContent = "順位を読み込めませんでした";
    }
  }

  /** まだ送っていない記録を送る。renamed なら、送り終えた記録も1つ送り直して名前を伝える */
  async function send(renamed = false) {
    const name = read(NAME_KEY);
    const player = name && playerId();
    if (!player) return;
    for (const puzzle of puzzles) {
      const { first, sent } = game.load(puzzle);
      if (first === null || (sent && !renamed)) continue;
      const response = await fetch(API, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ puzzle, player, name, seconds: first }),
      });
      // 400は送り直しても受け付けられない記録なので、送り終えたものとして扱う
      if (!response.ok && response.status !== 400) throw new Error(`HTTP ${response.status}`);
      game.markSent(puzzle);
      if (response.ok) renamed = false;
    }
  }

  async function sendAndShow(renamed = false) {
    // 送れなかった記録は、次に解いたときか開いたときに送り直す
    await send(renamed).catch(console.error);
    await Promise.all([show(), showScores(game.id)]);
  }

  element("rename").addEventListener("click", () => {
    nameInput.value = read(NAME_KEY) ?? "";
    form.hidden = false;
    nameInput.focus();
  });

  nameInput.addEventListener("input", () => nameInput.setCustomValidity(""));
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const name = cleanName(nameInput.value);
    if (name === null) {
      nameInput.setCustomValidity(`${NAME_MAX}文字までの名前を入れてください`);
      nameInput.reportValidity();
      return;
    }
    if (!write(NAME_KEY, name)) {
      element("name-note").textContent =
        "このブラウザでは名前を保存できないため、順位表に載せられません。";
      return;
    }
    showPlayer();
    void sendAndShow(true);
  });

  showPlayer();
  return { show, showScores: () => showScores(game.id), sendAndShow };
}
