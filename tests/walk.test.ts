import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import walks from "../src/data/walks.json";
import { sizeOf } from "../src/lib/puzzle";
import { parsePuzzle, remaining, walk, type Puzzle } from "../src/lib/walk";
import { newWalkProgress, parseWalkProgress } from "../src/lib/walk-progress";
import { countLayouts, countTreads, findAnswers, fitsLevel } from "../src/lib/walk-solve";

/** 行ごとに書いた盤面から、問題を作る */
const puzzleOf = (rows: string, stock = "") => parsePuzzle(`${rows.replace(/\s/g, "")}_${stock}`);
const layoutOf = (rows: string) => rows.replace(/\s/g, "");
const NONE = ".".repeat(16);
const endOf = (rows: string, layout = NONE) => walk(puzzleOf(rows), layoutOf(layout)).end;
/** i 匹目が通ったマス。出発の所から順に並べる */
const routeOf = (puzzle: Puzzle, layout: string, i = 0) =>
  walk(puzzle, layoutOf(layout)).scenes.map(({ cats }) => cats[i].cell);

describe("問題の読み方", () => {
  it("猫の出発の所と向き、家、魚、座布団を読む", () => {
    expect(puzzleOf("r.fh .... LxfH ....", "RRl")).toMatchObject({
      cats: [
        { start: 0, dir: 1, home: 3 },
        { start: 8, dir: 3, home: 11 },
      ],
      fish: [2, 10],
      stock: "RRl",
    });
    expect(puzzleOf("d..h .... .... ....").cats).toEqual([{ start: 0, dir: 2, home: 3 }]);
  });

  it("まだ置いていない座布団がわかる。置けない所や、多すぎる座布団は断る", () => {
    const puzzle = puzzleOf("r.fh .x.. .... ....", "RRl");
    expect(remaining(puzzle, NONE)).toBe("RRl");
    expect(remaining(puzzle, layoutOf(".R.. .... l... ...."))).toBe("R");
    expect(remaining(puzzle, layoutOf(".R.. R... l... ...."))).toBe("");
    for (const layout of ["R... .... .... ....", "..R. .... .... ....", "...R .... .... ....", ".... .R.. .... ...."]) {
      expect(remaining(puzzle, layoutOf(layout))).toBeNull();
    }
    expect(remaining(puzzle, layoutOf(".L.. .... .... ...."))).toBeNull();
    expect(remaining(puzzle, layoutOf(".l.. l... .... ...."))).toBeNull();
    expect(remaining(puzzle, "...")).toBeNull();
  });
});

describe("1匹の散歩", () => {
  it("まっすぐ歩き、魚を全部とって家に着けば正解", () => {
    const { scenes, end } = walk(puzzleOf("r.fh .... .... ...."), NONE);
    expect(end).toBe("clear");
    expect(scenes.map(({ fish }) => fish.length)).toEqual([1, 1, 0, 0]);
  });

  it("座布団をふむと、猫から見て右か左へ曲がる", () => {
    const down = puzzleOf("r... .... .... .h..");
    expect(routeOf(down, ".R.. .... .... ....")).toEqual([0, 1, 5, 9, 13]);
    const up = puzzleOf(".h.. .... .... r...");
    expect(routeOf(up, ".... .... .... .L..")).toEqual([12, 13, 9, 5, 1]);
    // 下を向いた猫の右は、画面では左
    const back = puzzleOf(".d.. .... h... ....");
    expect(routeOf(back, ".... .... .R.. ....")).toEqual([1, 5, 9, 8]);
  });

  it("障害物か町のはしにぶつかると失敗", () => {
    expect(endOf("r.x. ...h .... ....")).toBe("bump");
    expect(endOf("r... ...h .... ....")).toBe("bump");
    expect(endOf("...r h... .... ....")).toBe("bump");
  });

  it("魚を残して家に着くと失敗", () => {
    expect(endOf("r..h f... .... ....")).toBe("fish-left");
  });

  it("同じ所を回り続けると失敗", () => {
    expect(endOf("..r. .... .... ...h", ".R.R .... .R.R ....")).toBe("loop");
  });
});

describe("裏返る座布団", () => {
  it("ふむたびに右と左が入れかわり、出発し直すと戻る", () => {
    // 1回目は右へ曲がって下へ、回ってきた2回目は左へ曲がって家へ
    const puzzle = puzzleOf(".... .r.h .... ....", "RRRRr");
    const layout = ".RR. ..r. .RR. ....";
    for (let i = 0; i < 2; i++) {
      expect(routeOf(puzzle, layout)).toEqual([5, 6, 10, 9, 5, 1, 2, 6, 7]);
    }
    const { scenes, end } = walk(puzzle, layoutOf(layout));
    expect(end).toBe("clear");
    expect(scenes[1].flipped).toEqual([6]);
    expect(scenes[7].flipped).toEqual([]);
  });

  it("2匹が続けてふむと、2匹目は逆へ曲がる", () => {
    // 白猫が先に左（上）へ、あとから来た黒猫は右へ曲がる
    const { scenes } = walk(puzzleOf(".... r... .... .U..", "l"), layoutOf(".... .l.. .... ...."));
    expect(scenes[1].cats[0].dir).toBe(0);
    expect(scenes[2].cats[1].dir).toBe(1);
    expect(scenes[2].flipped).toEqual([]);
  });
});

describe("2匹の散歩", () => {
  it("同時に歩き、先に着いた猫は家で待つ。魚はどちらがとってもよい", () => {
    const { scenes, end } = walk(puzzleOf("rh.. .... Rf.H ...."), NONE);
    expect(end).toBe("clear");
    expect(scenes.map(({ cats }) => cats.map(({ cell }) => cell))).toEqual([[0, 8], [1, 9], [1, 10], [1, 11]]);
  });

  it("同じマスに入るか、すれ違うと失敗", () => {
    expect(endOf("r.L. .... h..H ....")).toBe("collide");
    expect(endOf("rL.. .... h..H ....")).toBe("collide");
    expect(endOf("r..L .... h..H ....")).toBe("collide");
  });

  it("ちがう子の家に入ると失敗", () => {
    expect(endOf("r.H. .... R..h ....")).toBe("wrong-home");
    expect(endOf("r..h .... R.fx ...H")).toBe("bump");
  });
});

/** 座布団の置き方を、猫の通り道に関係なく全部試して、正解を数える。findAnswers は使わない */
function slowAnswers({ board, ...rest }: Puzzle): string[] {
  const puzzle = { board, ...rest };
  const answers: string[] = [];
  const cells = Array<string>(board.length).fill(".");
  const go = (cell: number, left: string) => {
    if (left === "") {
      if (walk(puzzle, cells.join("")).end === "clear") answers.push(cells.join(""));
      return;
    }
    if (cell === board.length) return;
    go(cell + 1, left);
    if (board[cell] !== ".") return;
    for (const kind of new Set(left)) {
      cells[cell] = kind;
      go(cell + 1, left.replace(kind, ""));
    }
    cells[cell] = ".";
  };
  go(0, puzzle.stock);
  return answers;
}

describe("置き方を全部試す処理", () => {
  it("答えが2つ以上あることも、座布団が余ることも、解けないこともわかる", () => {
    expect(findAnswers(puzzleOf("r..x .... h..x ....", "RR"), 9).sort()).toEqual(
      ["..R. .... ..R. ....", ".R.. .... .R.. ...."].map(layoutOf),
    );
    expect(findAnswers(puzzleOf("r..h .... .... ....", "R"), 9)).toEqual([NONE]);
    expect(findAnswers(puzzleOf("rx.h .... .... ....", "RL"))).toEqual([]);
  });

  it("置き方の数は、同じ種類の座布団を区別しない", () => {
    expect(countLayouts(puzzleOf("r..h xxxx xxxx xxxx", "RL"))).toBe(2);
    expect(countLayouts(puzzleOf("r..h xxxx xxxx xxxx", "RR"))).toBe(1);
    expect(countLayouts(puzzleOf("r..h .xxx xxxx xxxx", "RRL"))).toBe(3);
  });
});

describe("途中経過の読み込み", () => {
  const text = "r..x....h..x...._RR";
  const layout = ".R.......R......";
  const saved = {
    started: true,
    paused: true,
    layout,
    seconds: 12,
    solved: false,
    best: 9,
    first: 20,
    sent: true,
  };
  it("保存した状態をそのまま読める。正しく置いてあっても、出発するまでは解けていない", () => {
    expect(parseWalkProgress(JSON.stringify(saved), text)).toEqual(saved);
  });

  it("解けた状態を読める。置き方が正解でなければ、解けていないことにする", () => {
    const solved = { ...saved, solved: true };
    expect(parseWalkProgress(JSON.stringify(solved), text)).toMatchObject({ solved: true, paused: false });
    const wrong = JSON.stringify({ ...solved, layout: ".R.............." });
    expect(parseWalkProgress(wrong, text)).toMatchObject({ solved: false, paused: true });
  });

  it.each([
    ["保存がない", null],
    ["JSONではない", "{"],
    ["道ではない所に置いてある", JSON.stringify({ ...saved, layout: "R..............." })],
    ["座布団が多すぎる", JSON.stringify({ ...saved, layout: ".RR......R......" })],
    ["知らない座布団がある", JSON.stringify({ ...saved, layout: ".X.............." })],
    ["マスの数が違う", JSON.stringify({ ...saved, layout: "." })],
    ["置き方が文字ではない", JSON.stringify({ ...saved, layout: 1 })],
    ["秒数が負", JSON.stringify({ ...saved, seconds: -1 })],
    ["記録が文字", JSON.stringify({ ...saved, best: "4" })],
  ])("%sなら新しい状態にする", (_, broken) => {
    expect(parseWalkProgress(broken, text)).toEqual(newWalkProgress(text));
  });
});

/** 90度回すか、左右を裏返す */
function remap(text: string, turn: boolean): string {
  const [board, stock] = text.split("_");
  const size = sizeOf(board);
  const from = turn ? "urdlURDL" : "rlRL";
  const to = turn ? "rdluRDLU" : "lrLR";
  const swap = (mark: string) => to[from.indexOf(mark)] ?? mark;
  const cells = Array.from(board, (_, cell) => {
    const [row, col] = [Math.floor(cell / size), cell % size];
    return swap(board[turn ? (size - 1 - col) * size + row : row * size + size - 1 - col]);
  });
  const kinds = turn ? [...stock] : [...stock].map(swap);
  return `${cells.join("")}_${kinds.sort().join("")}`;
}

/** 問題の印（SHA-256の先頭8文字）。問題を足したら書き足す。公開した問題の印は消さない */
const PUBLISHED = `
  9fa8353c fdf6339c bd0f31b6 73825d31 d840cbce 655e3305
  adb6e3f8 7ddadace 68e3fcd1 c85a9b2c 0958f6e0 ad1855c2
  7da109da 981df218 44e88b54 43823bcf 13f742fe 92895534
  9b4378a9 ded64e85 63cfd3e5 c7c132cf aea409b9 cdfcb233
  be65656d c2a5983b 46e8ff71 ae9d700e c853d805 f43fd068
  82112102 d56f5b6a 0cf4faff ba4f7200 daf1a52e 62607b52
  9982d19a 0eb81141 ae40111b 3ad56178
`.trim().split(/\s+/);

describe("収録した問題", () => {
  const boards = walks.map(({ board }) => board);

  it("入門と星1〜7が5問ずつあり、星、置き方の数の順に並んでいる", () => {
    const counts = [0, 1, 2, 3, 4, 5, 6, 7].map((stars) => walks.filter((item) => item.stars === stars).length);
    expect(counts).toEqual([5, 5, 5, 5, 5, 5, 5, 5]);
    const levels = walks.map(({ board, stars }) => ({ stars, layouts: countLayouts(parsePuzzle(board)) }));
    expect(levels).toEqual(levels.toSorted((a, b) => a.stars - b.stars || a.layouts - b.layouts));
  });

  it("公開した問題が残っていて、1文字も変わっていない", () => {
    const marks = boards.map((text) => createHash("sha256").update(text).digest("hex").slice(0, 8));
    expect(marks).toEqual(expect.arrayContaining(PUBLISHED));
  });

  it("回したり裏返したり、白猫と黒猫を入れかえたりして同じになる問題はない", () => {
    const shapes = boards.map((text) => {
      const names: string[] = [];
      for (let i = 0; i < 8; i++) {
        text = remap(text, i !== 4);
        const [board, stock] = text.split("_");
        const swapped = board.replace(/[urdlh]/gi, (mark) =>
          mark === mark.toLowerCase() ? mark.toUpperCase() : mark.toLowerCase(),
        );
        names.push(text, `${swapped}_${stock}`);
      }
      return names.sort()[0];
    });
    expect(new Set(shapes).size).toBe(boards.length);
  });

  it.each(walks.map(({ board, stars }, i) => [i + 1, board, stars] as const))(
    "%i問目は形が正しく、答えが1つだけで、座布団を全部使い、星の決まりのとおり",
    (_, text, stars) => {
      // 順位を読むURLに、そのまま入れられる文字だけを使う
      expect(text).toMatch(/^([.xfhHurdlURDL]{25}|[.xfhHurdlURDL]{36})_R*L*r*l*$/);
      const [board] = text.split("_");
      const marks = [/[urdl]/g, /h/g, /[URDL]/g, /H/g].map((mark) => board.match(mark)?.length ?? 0);
      expect(marks).toEqual(stars >= 6 ? [1, 1, 1, 1] : [1, 1, 0, 0]);

      const puzzle = parsePuzzle(text);
      expect(puzzle.fish.length).toBeGreaterThan(0);
      const answers = findAnswers(puzzle);
      expect(answers).toHaveLength(1);
      expect(remaining(puzzle, answers[0])).toBe("");
      expect(walk(puzzle, answers[0]).end).toBe("clear");
      expect(countTreads(puzzle, answers[0])).toHaveLength(puzzle.stock.length);
      expect(fitsLevel(text, answers[0], stars)).toBe(true);
    },
  );

  it("置き方が少ない問題は、猫の通り道に関係なく全部試しても、同じ答えだけが見つかる", () => {
    const small = boards.map(parsePuzzle).filter((puzzle) => countLayouts(puzzle) <= 20_000);
    expect(small.length).toBeGreaterThan(20);
    for (const puzzle of small) expect(slowAnswers(puzzle)).toEqual(findAnswers(puzzle));
  }, 60_000);
});
