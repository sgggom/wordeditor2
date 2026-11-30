import { createRobotStats, recordRobotSubmission } from "./robot-stats.js";
import { chooseRobotMove } from "./playtest-robot.js";
import { playtestComplete, submitPlaytestPath } from "./playtest.js";

export function simulateRobotLevel(initial, vocabulary, repetitions, random = Math.random) {
  let wins = 0;
  const stats = createRobotStats();
  const unfinished = new Map();
  for (let trial = 0; trial < repetitions; trial++) {
    let state = initial;
    const tried = new Set();
    while (!playtestComplete(state)) {
      const move = chooseRobotMove(state, vocabulary, tried, random);
      if (!move) break;
      const result = submitPlaytestPath(state, move.path);
      state = result.state;
      tried.add(result.word);
      recordRobotSubmission(stats, move.mode, result.kind);
    }
    if (playtestComplete(state)) wins++;
    else for (const word of state.targets) {
      if (!state.foundTargets.includes(word)) unfinished.set(word, (unfinished.get(word) ?? 0) + 1);
    }
  }
  const frequency = Math.max(0, ...unfinished.values());
  const words = [...unfinished.keys()].filter(word => unfinished.get(word) === frequency);
  return { wins, repetitions, targets: initial.targets.length, ...stats, frequency, words };
}
