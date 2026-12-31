// 選ぶ画面に並べるゲーム。遊べるものだけを書く。森のかくれんぼは、URLでだけ遊べるようにして、ここには書かない。
export type Game = { name: string; note: string; href: string; plot: Plot };

/** 町の区画。back は奥のキャットタワー、left は瓦の家、right は氷のスケート場、front は手前の毛糸の店 */
export type Plot = "back" | "left" | "right" | "front";

export const games: Game[] = [
  {
    name: "ねこの場所取り",
    note: "けんかしないように、猫を部屋へ入れるパズル",
    href: "/neko/",
    plot: "left",
  },
  {
    name: "すべる猫",
    note: "割れる氷に気をつけて、魚の所で止まるパズル",
    href: "/suberu/",
    plot: "right",
  },
  {
    name: "毛糸つなぎ",
    note: "同じ印の猫と毛糸玉を、交わらずにつなぐパズル",
    href: "/keito/",
    plot: "front",
  },
  {
    name: "ねこれんさ",
    note: "同じ猫を4匹つなげて消し、お題を達成するパズル",
    href: "/rensa/",
    plot: "back",
  },
];
