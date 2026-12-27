import { describe, expect, it } from "vitest";
import { formatTime, newProgress, parseProgress } from "../src/lib/progress";

describe("途中経過の読み込み", () => {
  it("保存した状態をそのまま読める", () => {
    const saved = {
      started: true,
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
    expect(parseProgress(JSON.stringify(old))).toEqual({
      ...old,
      started: true,
      first: 60,
      sent: false,
    });
  });

  it("スタートを押した直後に閉じても、始めたことが残る", () => {
    const saved = { ...newProgress(), started: true };
    expect(parseProgress(JSON.stringify(saved)).started).toBe(true);
  });

  it.each([
    ["手を付けていない", {}, false],
    ["時間が進んでいる", { seconds: 1 }, true],
    ["マスに印がある", { cells: "1".padEnd(64, "0") }, true],
    ["解き終えている", { solved: true }, true],
  ])("スタートボタンができる前の保存：%s", (_, change, expected) => {
    const { started: _started, ...old } = newProgress();
    expect(parseProgress(JSON.stringify({ ...old, ...change })).started).toBe(expected);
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
