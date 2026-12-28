import { describe, expect, it } from "vitest";
import { formatTime, newProgress, parseProgress, suspend } from "../src/lib/progress";

describe("途中経過の読み込み", () => {
  it("保存した状態をそのまま読める", () => {
    const saved = {
      started: true,
      paused: true,
      cells: "012".padEnd(64, "0"),
      seconds: 75,
      solved: false,
      best: 60,
      first: 90,
      sent: true,
    };
    expect(parseProgress(JSON.stringify(saved), 64)).toEqual(saved);
  });

  it.each([36, 100])("マスが%i個の盤面も読める", (cellCount) => {
    const saved = { ...newProgress(cellCount), started: true, seconds: 5 };
    expect(saved.cells).toHaveLength(cellCount);
    expect(parseProgress(JSON.stringify(saved), cellCount)).toEqual(saved);
  });

  it("順位表ができる前の保存は、最速の時間を初めての時間とみなす", () => {
    const old = { cells: "0".repeat(64), seconds: 75, solved: false, best: 60 };
    expect(parseProgress(JSON.stringify(old), 64)).toEqual({
      ...old,
      started: true,
      paused: false,
      first: 60,
      sent: false,
    });
  });

  it("中断ボタンができる前の保存は、中断していないとみなす", () => {
    const { paused: _paused, ...old } = { ...newProgress(64), started: true, seconds: 5 };
    expect(parseProgress(JSON.stringify(old), 64)).toEqual({ ...old, paused: false });
  });

  it.each([
    ["始めていない", {}],
    ["解き終えている", { started: true, solved: true }],
  ])("%s問題は、中断中にならない", (_, change) => {
    const saved = { ...newProgress(64), ...change, paused: true };
    expect(parseProgress(JSON.stringify(saved), 64).paused).toBe(false);
  });

  it("スタートを押した直後に閉じても、始めたことが残る", () => {
    const saved = { ...newProgress(64), started: true };
    expect(parseProgress(JSON.stringify(saved), 64).started).toBe(true);
  });

  it.each([
    ["手を付けていない", {}, false],
    ["時間が進んでいる", { seconds: 1 }, true],
    ["マスに印がある", { cells: "1".padEnd(64, "0") }, true],
    ["解き終えている", { solved: true }, true],
  ])("スタートボタンができる前の保存：%s", (_, change, expected) => {
    const { started: _started, ...old } = newProgress(64);
    expect(parseProgress(JSON.stringify({ ...old, ...change }), 64).started).toBe(expected);
  });

  it.each([
    ["保存がない", null],
    ["JSONではない", "{"],
    ["nullが入っている", "null"],
    ["マスの数が違う", JSON.stringify(newProgress(36))],
    ["秒数が負", JSON.stringify({ ...newProgress(64), seconds: -1 })],
  ])("%sなら新しい状態にする", (_, text) => {
    expect(parseProgress(text, 64)).toEqual(newProgress(64));
  });
});

describe("中断", () => {
  it("解いている途中なら、時間とマスを残して中断する", () => {
    const playing = { ...newProgress(16), started: true, seconds: 5, cells: "12".padEnd(16, "0") };
    expect(suspend(playing)).toEqual({ ...playing, paused: true });
  });

  it.each([
    ["始めていない", {}],
    ["解き終えている", { started: true, solved: true }],
  ])("%s問題は、中断しない", (_, change) => {
    const progress = { ...newProgress(16), ...change };
    expect(suspend(progress)).toEqual(progress);
  });
});

it("時間を分:秒で表す", () => {
  expect(formatTime(0)).toBe("0:00");
  expect(formatTime(605)).toBe("10:05");
});
