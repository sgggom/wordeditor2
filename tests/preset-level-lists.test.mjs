import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import test from "node:test";
import { createGenerator } from "../dist/level-generator.js";
import { normalizePresetLevels, findPresetWordPath, createPresetRecords, createPresetGameExport } from "../dist/preset-level-lists.js";
import { createGameExport } from "../dist/level-export.js";
import { gameLevelData } from "../dist/level-import.js";

const read = path => JSON.parse(readFileSync(new URL(`../dist/data/${path}`, import.meta.url)));

test("the complete reference list preserves source data and every word has an orthogonal path", () => {
  const manifest = read("preset-level-lists.json").referenceLists[0];
  const bytes = readFileSync(new URL(`../dist/data/${manifest.file}`, import.meta.url));
  assert.equal(createHash("sha256").update(bytes).digest("hex"), manifest.source.sha256);
  const source = JSON.parse(bytes);
  const before = JSON.stringify(source);
  const levels = normalizePresetLevels(source, manifest.format);
  assert.equal(levels.length, 1500);
  assert.equal(levels.length, manifest.levelCount);
  assert.deepEqual(levels[0].targetWords.map(entry => entry.word), ["ICE", "JOB", "SUN"]);
  for (const [index, level] of levels.entries()) {
    assert.equal(level.letters.join(""), source[index].letters.split(",").reverse().join(""));
    for (const entry of [...level.targetWords, ...level.extraWords]) {
      const path = findPresetWordPath(level, entry.word);
      assert.ok(path, `Reference ${level.sourceId}: ${entry.word}`);
      assert.equal(path.length, entry.word.length);
      assert.equal(new Set(path).size, path.length);
      assert.equal(path.map(cell => level.letters[cell]).join(""), entry.word);
    }
  }
  assert.equal(JSON.stringify(source), before);
});

test("wt 1.10.0 preserves all 2500 English main levels in list 6 order", () => {
  const { referenceLists } = read("preset-level-lists.json");
  const manifest = referenceLists.find(item => item.id === "word-tiles-1100-english-list6");
  assert.equal(manifest.label, "wt 1.10.0");
  const bytes = readFileSync(new URL(`../dist/data/${manifest.file}`, import.meta.url));
  assert.equal(createHash("sha256").update(bytes).digest("hex"), manifest.source.sha256);
  const source = JSON.parse(bytes);
  const records = createPresetRecords(source, manifest.format);
  assert.equal(records.length, manifest.levelCount);
  assert.equal(records.length, 2500);
  assert.equal(new Set(records.map(record => record.sourceId)).size, 2500);
  assert.deepEqual([records[0].sourceId, records[1].sourceId, records.at(-1).sourceId], [959116, 959117, 961125]);
  for (const [index, original] of source.entries()) {
    assert.equal(original.level_number, index + 1);
    assert.equal(original.level_list_id, 6);
    assert.equal(records[index].sourceId, original.id);
    const { level } = records[index];
    assert.equal(level.cells.map(cell => cell.letter).join(""), original.letters.split(",").reverse().join(""));
    assert.deepEqual(level.targetWords.map(entry => entry.word), original.target_words.map(entry => entry.word));
    assert.deepEqual(level.extraWords.map(entry => entry.word), original.extra_words.map(entry => entry.word));
  }
});

test("local version one retains twenty complete levels and exports the same content in the new format", () => {
  const version = read("local-versions.json").versions[0];
  assert.equal(version.id, "2026-10-28-v1");
  const snapshot = read(version.levels);
  assert.equal(snapshot.records.length, version.levelCount);
  assert.equal(version.levelCount, 20);
  const originalGame = read(version.gameFile);
  assert.deepEqual(createGameExport(snapshot.records), {
    level: originalGame.books.flatMap(book => book.levels).map(gameLevelData),
    daily: originalGame.daily.map(gameLevelData),
  });
  const levels = normalizePresetLevels(snapshot, "editor");
  assert.equal(levels.length, 20);
  assert.deepEqual(levels[0].targetWords.map(entry => entry.word), snapshot.records[0].level.targetWords.map(entry => entry.word));
  const configs = read(version.configs).records;
  for (const [index, record] of snapshot.records.entries()) {
    assert.equal(record.level.sourceConfig.position, index + 1);
    assert.equal(record.level.targetCount, configs[index].config.targetCount);
    assert.deepEqual(record.level.targetLengthPlan, configs[index].config.targetLengthPlan);
  }
});

test("preview paths do not reuse cells or wrap across rows", () => {
  const level = { columns: 3, letters: [..."ABCDEF"] };
  assert.deepEqual(findPresetWordPath(level, "ABE"), [0, 1, 4]);
  assert.equal(findPresetWordPath(level, "CD"), null);
  assert.equal(findPresetWordPath(level, "ABA"), null);
  assert.throws(() => normalizePresetLevels([], "word-tiles"), /为空/);
});

test("reference levels can open in the main editor without changing the original local version", () => {
  const records = createPresetRecords(read("presets/word-tiles-list0.json"), "word-tiles");
  assert.equal(records.length, 1500);
  assert.equal(records[0].id, -1);
  assert.deepEqual(records[0].level.targetWords.map(entry => entry.word), ["ICE", "JOB", "SUN"]);
  assert.equal(records[0].level.cells.map(cell => cell.letter).join(""), "SUNJICOBE");
  assert.deepEqual(records[0].level.targetWords.find(entry => entry.word === "ICE").path, [4, 5, 8]);
  assert.equal(records[1499].id, -1500);
  const snapshot = read("versions/2026-10-28-v1/levels.json");
  const before = JSON.stringify(snapshot);
  const local = createPresetRecords(snapshot, "editor");
  assert.deepEqual(local[0].level.cells, snapshot.records[0].level.cells);
  local[0].level.cells[0].letter = "Z";
  assert.equal(JSON.stringify(snapshot), before);
  assert.equal(local.length, 20);
});

test("the preset index lists all published versions and preserves their level data", () => {
  const { referenceLists, presets } = read("preset-level-lists.json");
  assert.deepEqual(referenceLists.map(item => item.id), ["word-tiles-list0", "word-tiles-1100-english-list6"]);
  assert.deepEqual(presets.map(item => [item.id, item.levelCount]), [
    ["our-levels-new-plan-first-1660-2026-11-27", 1660],
    ["our-levels-new-plan-first-1660-2026-11-27-filtered-extras", 1660],
    ["our-levels-new-plan-first-2000-2026-11-30", 2000],
    ["our-levels-low-frequency-2-43-2500", 2500],
    ["our-levels-english-main-2500-rev15", 2500],
    ["our-levels-english-main-2500-difficulty-revision", 2500],
    ["our-levels-english-main-2500-v2-high-score", 2500],
    ["our-levels-english-main-2500-left-rate-trial", 2500],
    ["our-levels-english-main-2500-13-level-revision", 2500],
    ["our-levels-english-2500-daily-600-turns-21-100", 3100],
    ["our-levels-english-2500-daily-600-turns-first-34", 3100],
    ["our-levels-english-2500-daily-600-familiar-words-final", 3100],
  ]);
  assert.deepEqual(presets.filter(item => item.levelCount === 2500).map(item => item.label), [
    "英文主线-2.43体验优化版", "英文主线-第15关修订版", "难度修正版", "英文主线-V2高分关替换版",
    "英文主线-含左率调整试验版", "英文关卡导出-13关修订版",
  ]);
  assert.deepEqual(presets.filter(item => item.levelCount === 3100).map(item => item.label), [
    "英文关卡导出-第21至100关多拐优化版", "英文关卡导出-前34关多拐优化版",
    "英文关卡导出-每日挑战熟词版 · 最终版",
  ]);

  for (const preset of presets) {
    const bytes = readFileSync(new URL(`../dist/data/${preset.file}`, import.meta.url));
    assert.equal(createHash("sha256").update(bytes).digest("hex"), preset.sha256);
    const data = JSON.parse(bytes);
    const records = createPresetRecords(data, preset.format);
    assert.equal(records.length, preset.levelCount);
    assert.deepEqual(createPresetGameExport(records), data);
    for (const [index, entry] of data.level.entries()) {
      assert.equal(Object.keys(entry)[0], "level");
      assert.equal(entry.level, `level_${index + 1}`);
      assert.equal(records[index].id, -index - 1);
      assert.equal(records[index].sourceId, index + 1);
    }
    if (preset.levelCount === 3100) {
      assert.equal(data.level.length, 2500);
      assert.equal(data.daily.length, 600);
      for (const [index, entry] of data.daily.entries()) {
        const record = records[data.level.length + index];
        assert.equal(entry.level, `daily_${index + 1}`);
        assert.equal(record.group, "daily");
        assert.equal(record.levelNumber, entry.level);
      }
    }
    const preview = normalizePresetLevels(data, preset.format);
    assert.deepEqual(preview[0].letters, records[0].level.cells.map(cell => cell.letter));
    assert.deepEqual(preview[0].targetWords.map(entry => entry.word), ["CAT", "ALL", "CALL"]);
    assert.deepEqual(data, JSON.parse(bytes));
  }
});

test("the 2000-level extension preserves its prefix apart from the retuned opening boards", () => {
  const original = read("presets/our-levels-new-plan-first-1660-2026-11-27.json");
  const extended = read("presets/our-levels-new-plan-first-2000-2026-11-30.json");
  assert.equal(extended.level.length, 2000);
  const retuned = new Set([6, 8, 10, 11, 12, 13, 26, 27, 32, 33]);
  const main = ["required", "guide"].flatMap(group => read(`${group}-words.json`));
  const extra = read("extra-words.json");
  const generator = createGenerator(main, extra);
  const known = new Set([...main, ...extra].map(entry => entry.word));
  for (const [index, game] of extended.level.entries()) {
    const extras = game.d.split(/\s+/).filter(Boolean);
    if (index < original.level.length) {
      const { d: previousExtras, ...previous } = original.level[index];
      const { d: _, ...current } = game;
      const dictionaryExtras = previousExtras.split(/\s+/).filter(word => word && known.has(word));
      if (retuned.has(index + 1)) {
        assert.notEqual(game.a, previous.a);
        assert.equal(game.a.replace(/[A-Z]/g, "."), previous.a.replace(/[A-Z]/g, "."));
        const targets = game.c.split(" ");
        assert.equal(targets.length, previous.c.split(" ").length);
        const rows = game.a.split(",");
        const letters = [...rows.join("")].map(letter => letter === "-" ? "" : letter);
        const found = generator.findWords({ rows: rows.length, columns: rows[0].length, letters,
          disabledCells: letters.flatMap((letter, cell) => letter ? [] : [cell]), minimumWordLength: 3 });
        const lengths = new Set(targets.map(word => word.length));
        const expected = found.map(entry => entry.word).filter(word => lengths.has(word.length) && !targets.includes(word));
        assert.deepEqual(extras, expected.sort());
        assert.ok(extras.length < dictionaryExtras.length);
      } else {
        assert.deepEqual(current, previous);
        assert.deepEqual(extras, dictionaryExtras);
      }
    }
    const targets = game.c.split(/\s+/), lengths = new Set(targets.map(word => word.length));
    for (const word of [...targets, ...extras]) assert.ok(known.has(word), `Level ${index + 1}: ${word}`);
    for (const word of extras) assert.ok(lengths.has(word.length));
  }
});

test("the saved 1000-level snapshot and the current opening have the expected data", () => {
  const version = read("local-versions.json").versions.find(entry => entry.id === "2026-11-18-v1");
  const [preset] = read("preset-level-lists.json").presets;
  const snapshot = read(version.levels);
  assert.equal(snapshot.records.length, version.levelCount);
  const savedGame = read(version.gameFile);
  assert.deepEqual(createPresetGameExport(snapshot.records), savedGame);
  const expected = structuredClone(savedGame);
  expected.level[1] = { ...expected.level[1], a: "ASJA-,-KUMP", c: "ASK JAM JUMP", d: "" };
  expected.level[3] = { ...expected.level[3], a: "NAF,BEW,MOB", b: "111211111" };
  const latest = read("local-versions.json").versions.at(-1);
  assert.equal(latest.id, "2026-11-27-v1");
  const game = read(preset.gameFile);
  assert.deepEqual(game.level.slice(0, 1000), expected.level);
  assert.equal(latest.levelCount, 1660);
  assert.deepEqual(read(latest.gameFile), game);
  assert.deepEqual(createPresetGameExport(read(latest.levels).records), game);
  assert.equal(read(latest.configs).records.length, 2000);
  assert.equal(read(version.configs).records.length, 2000);
});

test("compact presets preserve regular/daily order and derive source numbers from array order", () => {
  const source = { level: [{ a: "ABC,DEF", b: "111111", c: "ABC DEF", d: "FED" }],
    daily: [{ a: "CD-,AO-,TG-", b: "110110110", c: "CAT DOG", d: "" }] };
  const records = createPresetRecords(source, "game");
  assert.deepEqual(records.map(record => record.sourceId), [1, 2]);
  assert.deepEqual(createGameExport(records), source);
  assert.deepEqual(normalizePresetLevels(source, "game")[1].disabledCells, [2, 5, 8]);
});
