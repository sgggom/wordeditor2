import test from "node:test";
import assert from "node:assert/strict";
import { simulateRobotBatch, simulateRobotLevel } from "../dist/robot-batch.js";
import { createPlaytestState } from "../dist/playtest.js";
import { createRobotVocabulary } from "../dist/playtest-robot.js";
import { profileRandom } from "../dist/robot-profiles.js";
import { attemptsPerWord, createRobotStats, recordRobotSubmission } from "../dist/robot-stats.js";

const level = { rows: 2, columns: 2, cells: [..."CATS"].map(letter => ({ letter, count: 1 })),
  targetWords: [{ word: "CA" }, { word: "TS" }] };
const dictionary = level.targetWords.map(w => ({ ...w, rarityLevel: 1 }));
const memory = createRobotVocabulary(dictionary, () => 0);

test("each player gets a separate vocabulary and plays both levels with it", () => {
  const state = createPlaytestState(level);
  const batch = {
    levels: [{ number: 4, state }, { number: 5, state }],
    dictionary, profile: { exact: [50], fuzzy: [0] }, players: 2,
  };
  const run = simulateRobotBatch(batch, profileRandom(2));
  assert.deepEqual(run.next().value, { completedPlayers: 1 });
  assert.deepEqual(run.next().value, { completedPlayers: 2 });
  const results = [...run];
  assert.deepEqual(results.map(result => result.number), [4, 5]);
  assert.deepEqual(results.map(result => result.direct), [3, 3]);
  assert.deepEqual(state.foundTargets, []);
});

test("unplayable levels are skipped and retain their list position", () => {
  const state = createPlaytestState(level);
  const levels = [{ number: 1, error: "缺少关卡" }, { number: 2, state }];
  const batch = { levels, dictionary, profile: { exact: [100], fuzzy: [0] }, players: 4 };
  const results = [...simulateRobotBatch(batch)].slice(-2);
  assert.deepEqual(results, [
    levels[0], { number: 2, targets: 2, direct: 8, attempts: 0, extras: 0 },
  ]);
});

test("a level stops after exhausting new spellings even when targets remain", () => {
  const initial = createPlaytestState({ ...level, targetWords: [{ word: "XY" }, { word: "YZ" }] });
  assert.deepEqual(simulateRobotLevel(initial, new Map()), { direct: 0, attempts: 8, extras: 0 });
});

test("recognition is recorded independently of attempts", () => {
  const initial = createPlaytestState(level);
  assert.deepEqual(simulateRobotLevel(initial, memory), { direct: 2, attempts: 0, extras: 0 });
});

test("direct and guessed extras are collected independently of attempt totals", () => {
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
  const result = simulateRobotLevel(initial, new Map(), () => 0.999);
  assert.equal(result.attempts, 40);
});
