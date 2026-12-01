import { createRobotStats, recordRobotSubmission } from "./robot-stats.js";
import { chooseRobotMove, createRobotVocabulary } from "./playtest-robot.js";
import { playtestComplete, submitPlaytestPath } from "./playtest.js";

export function simulateRobotLevel(initial, vocabulary, random = Math.random) {
  const stats = createRobotStats();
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
  return stats;
}

export function* simulateRobotBatch({ dictionary, profile, levels, players }, random = Math.random) {
  const results = levels.map(({ number, state, error }) => error ? { number, error } :
    { number, targets: state.targets.length, ...createRobotStats() });
  if (levels.some(level => !level.error)) {
    for (let player = 0; player < players; player++) {
      const vocabulary = createRobotVocabulary(dictionary, random, profile);
      for (const [index, level] of levels.entries()) {
        if (level.error) continue;
        const stats = simulateRobotLevel(level.state, vocabulary, random);
        const result = results[index];
        result.direct += stats.direct;
        result.attempts += stats.attempts;
        result.extras += stats.extras;
      }
      yield { completedPlayers: player + 1 };
    }
  }
  yield* results;
}
