// 選ぶ画面に並べるゲーム。遊べるものだけを書く。
export type Game = { name: string; note: string; href: string; plot: Plot };

/** 町の区画。back は奥の林、left は瓦の家、right は氷のスケート場、front は手前の毛糸の店 */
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
    note: "氷をすべって、魚の所で止まるパズル",
    href: "/suberu/",
    plot: "right",
  },
  {
    name: "森のかくれんぼ",
    note: "歩数を手がかりに、かくれた猫を見つけるゲーム",
    href: "/mori/",
    plot: "back",
  },
  {
    name: "毛糸つなぎ",
    note: "同じ印の猫と毛糸玉を、交わらずにつなぐパズル",
    href: "/keito/",
    plot: "front",
  },
];
