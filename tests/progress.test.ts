import { describe, expect, it } from "vitest";
import { formatTime, newProgress, parseProgress } from "../src/lib/progress";

describe("途中経過の読み込み", () => {
  it("保存した状態をそのまま読める", () => {
    const saved = {
      cells: "012".padEnd(64, "0"),
      seconds: 75,
      solved: false,
      best: 60,
      first: 90,
      sent: true,
    };
    expect(parseProgress(JSON.stringify(saved))).toEqual(saved);
  });

  it("順位表ができる前の保存は、最速の時間を初めての時間とみなす", () => {
    const old = { cells: "0".repeat(64), seconds: 75, solved: false, best: 60 };
    expect(parseProgress(JSON.stringify(old))).toEqual({ ...old, first: 60, sent: false });
  });

  it.each([
    ["保存がない", null],
    ["JSONではない", "{"],
    ["nullが入っている", "null"],
    ["マスの数が違う", JSON.stringify({ ...newProgress(), cells: "0" })],
    ["秒数が負", JSON.stringify({ ...newProgress(), seconds: -1 })],
  ])("%sなら新しい状態にする", (_, text) => {
    expect(parseProgress(text)).toEqual(newProgress());
  });
});

it("時間を分:秒で表す", () => {
  expect(formatTime(0)).toBe("0:00");
  expect(formatTime(605)).toBe("10:05");
});
