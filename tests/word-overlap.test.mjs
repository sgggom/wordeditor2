import test from "node:test";
import assert from "node:assert/strict";
import { compareLevelWords } from "../dist/word-overlap.js";

test("范围合并跨关共有词，重复使用和范围外的词不重复计入", () => {
  const level = word => ({ targetWords: [{ word }], extraWords: [] });
  const files = [["OUT", "CAT", "DOG", "CAT"], ["OUT", "DOG", "CAT", "DOG"]]
    .map(words => words.map(level));
  const result = compareLevelWords(files, 2, 4, "all");
  assert.deepEqual(result.rows.map(row => row[3]), ["0.0%", "0.0%", "0.0%"]);
  assert.deepEqual(result.shared, ["CAT", "DOG"]);
  assert.equal(result.countA, 2);
  assert.equal(result.countB, 2);
  assert.equal(result.total, 2);
  assert.equal(result.percent, "100.0%");
});
