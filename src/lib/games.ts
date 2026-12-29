// 選ぶ画面に並べるゲーム。遊べるものだけを書く。
export type Game = { name: string; note: string; href: string; plot: Plot };

/** 町の区画。left は瓦の家、right は氷のスケート場 */
export type Plot = "left" | "right";

export const games: Game[] = [
  {
    name: "ねこの場所取り",
    note: "けんかしないように、猫を部屋へ入れるパズル",
    href: "/neko/",
    plot: "left",
  },
  {
    name: "すべる猫",
    note: "氷をすべって、魚の所で止まるパズル",
    href: "/suberu/",
    plot: "right",
  },
];
