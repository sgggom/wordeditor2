import { describePath } from "./level-statistics.js";

// Model parameters, from common to rare. Sample vocabulary once per player.
export const robotMissLimit = 20;
export const recognitionRates = [0.95, 0.80, 0.55, 0.30, 0.10];

// Conditional on not knowing the full spelling.
const prefixRates = [0.80, 0.65, 0.50, 0.35, 0.20];
const missingLetters = Symbol("missingLetters");

export function sampleRobotVocabulary(dictionary, random = Math.random, profile = null) {
  const root = new Map(), seen = new Set();
  let exact = 0, fuzzy = 0;
  for (const { word, rarityLevel } of dictionary) {
    if (seen.has(word)) continue;
    seen.add(word);
    const tier = rarityLevel - 1;
    const roll = random();
    const known = roll < (profile ? profile.exact[tier] / 100 : recognitionRates[tier]);
    // Consume a fixed number of draws per entry for configured players.
    const suffixRoll = profile ? random() : null;
    let missing = 0;
    if (!known) {
      if (word.length < 3) continue;
      const partial = profile ? roll < (profile.exact[tier] + profile.fuzzy[tier]) / 100 : random() < prefixRates[tier];
      if (!partial) continue;
      missing = word.length >= 4 && (suffixRoll ?? random()) < 0.5 ? 2 : 1;
    }
    let node = root;
    for (const letter of word.slice(0, word.length - missing)) {
      if (!node.has(letter)) node.set(letter, new Map());
      node = node.get(letter);
    }
    if (known) {
      node.set("", word);
      exact++;
    } else {
      node.set(missingLetters, (node.get(missingLetters) ?? 0) | (1 << missing));
      fuzzy++;
    }
  }
  return { root, exact, fuzzy };
}

export function createRobotVocabulary(dictionary, random, profile) {
  return sampleRobotVocabulary(dictionary, random, profile).root;
}

function shuffled(items, random) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export function chooseRobotMove(state, vocabulary, tried, random = Math.random) {
  const found = new Set([...state.foundTargets, ...state.foundExtras, ...tried]);
  const remaining = state.targets.filter(word => !state.foundTargets.includes(word));
  if (!remaining.length) return null;
  const starts = state.cells.flatMap((cell, i) => !cell.disabled && cell.count > 0 ? [i] : []);
  const neighbors = state.cells.map((_, i) => starts.filter(j =>
    Math.abs(i % state.columns - j % state.columns) +
    Math.abs(Math.floor(i / state.columns) - Math.floor(j / state.columns)) === 1));
  const lengths = new Set(shuffled(remaining.map(word => word.length), random));
  const prefixes = [];
  let known = null, totalWeight = 0;
  const path = [];
  function scan(i, node) {
    node = node.get(state.cells[i].letter);
    if (!node) return;
    path.push(i);
    const word = node.get("");
    const endings = node.get(missingLetters);
    const candidate = word && !found.has(word);
    const score = (candidate || endings) ? describePath(path, state.columns).difficultyScore : 0;
    // One recognition draw per visible route, including a remembered prefix.
    const recognized = score === 0 || random() < 1 / (1 + score);
    if (candidate && recognized) {
      const weight = 2 ** -score / (1 + path[0] / state.cells.length);
      totalWeight += weight;
      if (random() * totalWeight < weight) known = [...path];
    }
    if (endings && recognized) {
      for (const length of lengths) {
        const missing = length - path.length;
        if ((missing === 1 || missing === 2) && (endings & (1 << missing))) {
          prefixes.push({ cells: [...path], length });
        }
      }
    }
    for (const j of neighbors[i]) if (!path.includes(j)) scan(j, node);
    path.pop();
  }
  for (const i of starts) scan(i, vocabulary);
  if (known) return { mode: "识词", path: known };

  function guess(i, length, prefix) {
    path.push(i);
    const word = prefix + state.cells[i].letter;
    if (path.length === length) {
      if (!found.has(word)) return [...path];
    } else {
      for (const j of shuffled(neighbors[i], random)) {
        if (path.includes(j)) continue;
        const choice = guess(j, length, word);
        if (choice) return choice;
      }
    }
    path.pop();
    return null;
  }
  for (const { cells, length } of shuffled(prefixes, random)) {
    path.push(...cells);
    const prefix = cells.map(i => state.cells[i].letter).join("");
    for (const j of shuffled(neighbors[cells.at(-1)], random)) {
      if (path.includes(j)) continue;
      const choice = guess(j, length, prefix);
      if (choice) return { mode: "补词尾", prefix, path: choice };
    }
    path.length = 0;
  }
  for (const length of lengths) {
    if (length > starts.length) continue;
    for (const i of shuffled(starts, random)) {
      const choice = guess(i, length, "");
      if (choice) return { mode: "盲连", path: choice };
    }
  }
  return null;
}
