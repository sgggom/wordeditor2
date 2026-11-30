import { simulateRobotLevel } from "./robot-batch.js";
import { createRobotVocabulary } from "./playtest-robot.js";
import { profileRandom } from "./robot-profiles.js";

self.onmessage = ({ data: { dictionary, profile, levels, repetitions } }) => {
  const vocabulary = createRobotVocabulary(dictionary, profileRandom(profile.seed), profile);
  for (const { number, state, error } of levels) {
    self.postMessage(error ? { number, error } :
      { number, ...simulateRobotLevel(state, vocabulary, repetitions) });
  }
  self.postMessage({ done: true });
};
