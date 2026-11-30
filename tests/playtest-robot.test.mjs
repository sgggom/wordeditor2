import test from "node:test";
import assert from "node:assert/strict";
import { createPlaytestState, submitPlaytestPath } from "../dist/playtest.js";
import { createRobotVocabulary, chooseRobotMove } from "../dist/playtest-robot.js";

const state = createPlaytestState({
  rows: 2, columns: 2,
  cells: [..."CATS"].map(letter => ({ letter, count: 1 })),
  targetWords: [{ word: "CA" }, { word: "TS" }], extraWords: [{ word: "AS" }],
});
const vocabulary = (...words) => createRobotVocabulary(words.map(word => ({ word, rarityLevel: 1 })), () => 0);

test("recognition uses rarity and accepts visible words outside the answer list", () => {
  const known = createRobotVocabulary([{ word: "CT", rarityLevel: 1 }, { word: "CA", rarityLevel: 5 }], () => 0.5);
  const move = chooseRobotMove(state, known, new Set());
  assert.equal(move.mode, "识词");
  assert.equal(submitPlaytestPath(state, move.path).word, "CT");
  assert.equal(chooseRobotMove(state, known, new Set(["CT"])).mode, "盲连");
});

test("random guesses exhaust visible spellings of the remaining sizes and can complete a level", () => {
  let current = state;
  const tried = new Set();
  while (true) {
    const move = chooseRobotMove(current, vocabulary(), tried, () => 0.5);
    if (!move) break;
    assert.equal(move.mode, "盲连");
    assert.equal(move.path.length, 2);
    const result = submitPlaytestPath(current, move.path);
    assert.ok(result.word && !tried.has(result.word));
    tried.add(result.word);
    current = result.state;
  }
  assert.equal(current.foundTargets.length, 2);
  assert.ok(current.cells.every(cell => !cell.count));
  assert.equal(state.foundTargets.length, 0);
});

test("extra words and alternatives use the live board and existing scoring rules", () => {
  const known = vocabulary("AS", "AC", "CA");
  const histogram = new Map();
  for (let i = 0; i < 1000; i++) {
    const move = chooseRobotMove(state, known, new Set(["AS"]), () => (i + 0.5) / 1000);
    const { word } = submitPlaytestPath(state, move.path);
    histogram.set(word, (histogram.get(word) ?? 0) + 1);
  }
  assert.ok(histogram.get("CA") > histogram.get("AC"));
  assert.ok(histogram.get("AC") > 0);
  const extra = chooseRobotMove(state, known, new Set(["AC", "CA"]));
  const result = submitPlaytestPath(state, extra.path);
  assert.equal(result.kind, "extra");
  assert.deepEqual(result.state.cells, state.cells);
});

test("partial memory tries unseen legal one- and two-letter endings before blind guesses", () => {
  const board = createPlaytestState({
    rows: 2, columns: 3,
    cells: [..."CATXER"].map(letter => ({ letter, count: 1 })),
    targetWords: [{ word: "CAT" }, { word: "CATE" }],
  });
  for (const [remembered, length] of [["CAB", 3], ["CABS", 4]]) {
    const draws = [0.99, 0, 0];
    const memory = createRobotVocabulary([{ word: remembered, rarityLevel: 1 }], () => draws.shift());
    const tried = new Set();
    let move;
    while ((move = chooseRobotMove(board, memory, tried, () => 0.5))?.mode === "补词尾") {
      assert.equal(move.prefix, "CA");
      assert.equal(move.path.length, length);
      const result = submitPlaytestPath(board, move.path);
      assert.ok(result.word.startsWith("CA") && !tried.has(result.word));
      tried.add(result.word);
    }
    assert.ok(tried.size >= 2);
    assert.equal(move.mode, "盲连");
    const otherLength = { ...board, targets: board.targets.filter(w => w.length !== length) };
    assert.equal(chooseRobotMove(otherLength, memory, new Set()).mode, "盲连");
  }
});

test("a visible known word takes priority over a remembered prefix", () => {
  const draws = [0.99, 0, 0];
  const memory = createRobotVocabulary([{ word: "CAB", rarityLevel: 1 }, { word: "AS", rarityLevel: 1 }],
    () => draws.shift());
  const board = { ...state, targets: ["CAS"] };
  assert.equal(chooseRobotMove(board, memory, new Set()).mode, "识词");
  assert.equal(chooseRobotMove(board, memory, new Set(["AS"])).mode, "补词尾");
});

test("each scan recognizes a known route with probability 1 / (1 + path difficulty)", () => {
  for (const [word, probability] of [["CA", 1], ["AC", 1 / 2], ["ACT", 1 / 3], ["CAST", 1 / 4]]) {
    const board = { ...state, targets: [word] };
    const memory = vocabulary(word);
    const mode = draw => chooseRobotMove(board, memory, new Set(), () => draw).mode;
    assert.equal(mode(probability - 0.00001), "识词");
    if (probability < 1) assert.equal(mode(probability), "盲连");
  }
});

test("partial recognition uses only the remembered prefix route", () => {
  const draws = [0.99, 0, 0.9];
  const memory = createRobotVocabulary([{ word: "ACTS", rarityLevel: 1 }], () => draws.shift());
  const board = { ...state, targets: ["ACTS"] };
  assert.equal(chooseRobotMove(board, memory, new Set(), () => 1 / 3 - 0.00001).mode, "补词尾");
  assert.equal(chooseRobotMove(board, memory, new Set(), () => 1 / 3).mode, "盲连");
});
