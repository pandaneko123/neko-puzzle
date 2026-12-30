// 「毛糸つなぎ」の答えを数え、手間を測る。問題を作るときとテストで使い、画面では使わない。
import { colOf, rowOf, sizeOf } from "./puzzle.ts";
import { neighbors, pairsOf, type Pair } from "./yarn.ts";

/**
 * 答えの数。余るマスがある答えも、遠回りする答えも別々に数える。
 *
 * 左上から1マスずつ決めていき、決めたマスとまだのマスの境目だけを覚える。境目には
 * 毛糸が出ていく口が size + 1 個あり、口の値は次のどれか
 * - 0：毛糸がない
 * - 正の数：その番号の組の、猫か毛糸玉につながっている
 * - 負の数：まだどこにもつながらない毛糸で、反対の端が -(値) - 1 番の口にある
 */
export function countAnswers(board: string): number {
  const size = sizeOf(board);
  const colorOf = new Map(pairsOf(board).flatMap((pair, i) => pair.map((cell) => [cell, i + 1])));
  const empty = Array<number>(size + 1).fill(0).join();
  let states = new Map([[empty, 1]]);

  for (let cell = 0; cell < board.length; cell++) {
    const x = colOf(cell, size);
    const canDown = rowOf(cell, size) < size - 1;
    const canRight = x < size - 1;
    const color = colorOf.get(cell);
    const next = new Map<string, number>();

    for (const [key, count] of states) {
      let ports = key.split(",").map(Number);
      // 行が変わると、口が1つずつ右へずれる
      if (x === 0) ports = [0, ...ports.slice(0, size).map((port) => (port < 0 ? port - 1 : port))];
      const [left, up] = [ports[x], ports[x + 1]];
      ports[x] = ports[x + 1] = 0;

      const put = (result: number[]) => {
        const name = result.join();
        next.set(name, (next.get(name) ?? 0) + count);
      };
      /** 来ている毛糸を、下か右へ出す */
      const send = (port: number) => {
        for (const [at, isOpen] of [[x, canDown], [x + 1, canRight]] as const) {
          if (!isOpen) continue;
          const result = ports.with(at, port);
          if (port < 0) result[-port - 1] = -(at + 1);
          put(result);
        }
      };

      if (color !== undefined) {
        if (left && up) continue;
        const port = left || up;
        if (port === 0) send(color);
        else if (port < 0) put(ports.with(-port - 1, color));
        else if (port === color) put(ports);
      } else if (left && up) {
        if (left > 0 && up > 0) {
          if (left === up) put(ports);
        } else if (left > 0) put(ports.with(-up - 1, left));
        else if (up > 0) put(ports.with(-left - 1, up));
        // 自分とつながると輪になる
        else if (left !== -(x + 2)) put(ports.with(-left - 1, up).with(-up - 1, left));
      } else if (left || up) {
        send(left || up);
      } else {
        put(ports);
        if (canDown && canRight) put(ports.with(x, -(x + 2)).with(x + 1, -(x + 1)));
      }
    }
    states = next;
  }
  return states.get(empty) ?? 0;
}

/** 手間を数えるのをやめる回数 */
const EFFORT_MAX = 1_000_000;

/** 決めた順に1組ずつ道を試し、全部の道を試し終わるまでに進んだマスの数 */
function countTries(size: number, pairs: Pair[]): number {
  const near = Array.from({ length: size * size }, (_, cell) => neighbors(size, cell));
  const used = new Uint8Array(size * size);
  for (const cell of pairs.flat()) used[cell] = 1;
  const seen = new Int32Array(size * size);
  const queue = new Int32Array(size * size);
  let stamp = 0;
  let tries = 0;

  const canReach = (from: number, to: number) => {
    seen[from] = ++stamp;
    queue[0] = from;
    for (let head = 0, tail = 1; head < tail; head++) {
      for (const cell of near[queue[head]]) {
        if (cell === to) return true;
        if (used[cell] || seen[cell] === stamp) continue;
        seen[cell] = stamp;
        queue[tail++] = cell;
      }
    }
    return false;
  };
  /** 残りの組が、空いたマスを通ってまだつながるか */
  const isAlive = (index: number, from: number) =>
    pairs.slice(index).every(([cat, ball], i) => canReach(i === 0 ? from : cat, ball));

  const go = (index: number, from: number) => {
    if (++tries >= EFFORT_MAX) return;
    for (const cell of near[from]) {
      if (cell === pairs[index][1]) {
        const following = pairs[index + 1];
        if (following && isAlive(index + 1, following[0])) go(index + 1, following[0]);
      } else if (!used[cell]) {
        used[cell] = 1;
        if (isAlive(index, cell)) go(index, cell);
        used[cell] = 0;
      }
    }
  };
  go(0, pairs[0][0]);
  return tries;
}

/** 解く手間。試す組の順番で変わるので、3通りの順番で数えた真ん中を使う */
export function measureEffort(board: string): number {
  const size = sizeOf(board);
  const pairs = pairsOf(board);
  const distance = ([a, b]: Pair) =>
    Math.abs(rowOf(a, size) - rowOf(b, size)) + Math.abs(colOf(a, size) - colOf(b, size));
  const orders = [pairs, pairs.toReversed(), pairs.toSorted((a, b) => distance(a) - distance(b))];
  return orders.map((order) => countTries(size, order)).sort((a, b) => a - b)[1];
}
