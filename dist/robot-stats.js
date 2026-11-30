export function createRobotStats() {
  return { direct: 0, attempts: 0, extras: 0 };
}

export function recordRobotSubmission(stats, mode, kind) {
  if (mode === "识词") stats.direct++;
  else stats.attempts++;
  if (kind === "extra") stats.extras++;
}

export function attemptsPerWord(attempts, targets, runs = 1) {
  return (attempts / (targets * runs)).toFixed(2);
}
