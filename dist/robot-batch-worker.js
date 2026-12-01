import { simulateRobotBatch } from "./robot-batch.js";

self.onmessage = ({ data }) => {
  for (const update of simulateRobotBatch(data)) self.postMessage(update);
  self.postMessage({ done: true });
};
