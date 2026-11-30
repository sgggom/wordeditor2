import test from "node:test";
import assert from "node:assert/strict";
import { simulateRobotLevel } from "../dist/robot-batch.js";
import { createPlaytestState } from "../dist/playtest.js";
import { createRobotVocabulary } from "../dist/playtest-robot.js";

const level = { rows: 2, columns: 2, cells: [..."CATS"].map(letter => ({ letter, count: 1 })),
  targetWords: [{ word: "CA" }, { word: "TS" }] };
const memory = createRobotVocabulary(level.targetWords.map(w => ({ ...w, rarityLevel: 1 })), () => 0);

test("repetitions reset the board and exclude direct recognition from attempts", () => {
  const initial = createPlaytestState(level);
  assert.deepEqual(simulateRobotLevel(initial, memory, 4), {
    wins: 4, repetitions: 4, targets: 2, direct: 8, attempts: 0, extras: 0, frequency: 0, words: [],
  });
  assert.deepEqual(initial.foundTargets, []);
});

test("failed trials include unsuccessful guesses and count all tied unfinished targets", () => {
  const initial = createPlaytestState({ ...level, targetWords: [{ word: "XY" }, { word: "YZ" }] });
  assert.deepEqual(simulateRobotLevel(initial, new Map(), 3), {
    wins: 0, repetitions: 3, targets: 2, direct: 0, attempts: 24, extras: 0, frequency: 3, words: ["XY", "YZ"],
  });
});

test("failures with all targets found have no stuck word", () => {
  const initial = createPlaytestState({ ...level, targetWords: [{ word: "CA" }] });
  assert.deepEqual(simulateRobotLevel(initial, memory, 1, () => 0.99), {
    wins: 0, repetitions: 1, targets: 1, direct: 1, attempts: 0, extras: 0, frequency: 0, words: [],
  });
});


test("direct and guessed extras are collected independently of attempt totals", async () => {
  const { attemptsPerWord, createRobotStats, recordRobotSubmission } = await import("../dist/robot-stats.js");
  const stats = createRobotStats();
  for (const [mode, kind] of [["识词", "extra"], ["识词", "target"], ["补词尾", "invalid"], ["盲连", "extra"], ["补词尾", "complete"]]) {
    recordRobotSubmission(stats, mode, kind);
  }
  assert.deepEqual(stats, { direct: 2, attempts: 3, extras: 2 });
  assert.equal(attemptsPerWord(stats.attempts, 2), "1.50");
  assert.equal(attemptsPerWord(6, 2, 2), "1.50");
});

test("the robot can keep guessing past twenty misses and clear the board", () => {
  const initial = createPlaytestState({ rows: 3, columns: 3,
    cells: [..."ABCDEFGHI"].map(letter => ({ letter, count: 1 })),
    targetWords: [{ word: "IHGDEFCBA" }] });
  const result = simulateRobotLevel(initial, new Map(), 1, () => 0.999);
  assert.ok(result.attempts > 20);
  assert.equal(result.wins, 1);
});
