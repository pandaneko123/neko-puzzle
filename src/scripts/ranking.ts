// 順位表の表示、ニックネームの入力、記録の送信
import puzzles from "../data/puzzles.json";
import { formatTime, type Progress } from "../lib/progress";
import { NAME_MAX, cleanName, type CrownEntry, type RankingEntry } from "../lib/record";
import { read, write } from "./storage";

const NAME_KEY = "neko:name";
const PLAYER_KEY = "neko:player";
const API = "/api/records";
const CROWNS_API = "/api/crowns";

const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const list = element("ranking");
const note = element("ranking-note");
const crownList = element("crowns");
const crownNote = element("crowns-note");
const form = element<HTMLFormElement>("name-form");
const nameInput = element<HTMLInputElement>("name");

type Game = {
  /** 今開いている問題 */
  current: () => string;
  load: (puzzle: string) => Progress;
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

function createItem(rank: number, name: string, value: string) {
  const item = document.createElement("li");
  const texts = { rank: `${rank}位`, name, value };
  for (const [className, text] of Object.entries(texts)) {
    const span = document.createElement("span");
    span.className = className;
    span.textContent = text;
    item.append(span);
  }
  return item;
}

function showEntries(entries: RankingEntry[]) {
  list.replaceChildren(
    ...entries.map(({ name, seconds }, i) => createItem(i + 1, name, formatTime(seconds))),
  );
  note.textContent = entries.length === 0 ? "まだ記録がありません" : "";
}

/** 総合順位を表示する */
async function showCrowns() {
  try {
    const response = await fetch(CROWNS_API);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const entries = (await response.json()) as CrownEntry[];
    crownList.replaceChildren(
      ...entries.map(({ name, crowns }) => {
        // 王冠の数が同じ人は、同じ順位にする
        const rank = entries.findIndex((entry) => entry.crowns === crowns) + 1;
        return createItem(rank, name, `👑 ${crowns}個`);
      }),
    );
    crownNote.textContent = entries.length === 0 ? "まだ記録がありません" : "";
  } catch (error) {
    console.error(error);
    crownNote.textContent = "総合順位を読み込めませんでした";
  }
}

export function startRanking(game: Game) {
  /** 開いている問題の順位を表示する */
  async function show() {
    const puzzle = game.current();
    element("ranking-title").textContent = `${puzzles.indexOf(puzzle) + 1}問目の順位`;
    list.replaceChildren();
    note.textContent = "読み込み中";
    try {
      const response = await fetch(`${API}?puzzle=${puzzle}`);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const entries = (await response.json()) as RankingEntry[];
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
    await Promise.all([show(), showCrowns()]);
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
  return { show, showCrowns, sendAndShow };
}
