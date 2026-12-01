const key = "fangge.robot-vocabularies.v1";
const defaults = [
  { id: "default", name: "中国 · 成人（英语较差）", seed: 3511, exact: [30, 20, 10, 5, 5], fuzzy: [30, 20, 20, 5, 5] },
  { id: "uk-primary", name: "英国 · 小学生", seed: 2633, exact: [69, 50, 35, 29, 26], fuzzy: [19, 23, 23, 20, 18] },
  { id: "uk-secondary", name: "英国 · 中学生", seed: 4621, exact: [89, 84, 75, 68, 61], fuzzy: [9, 12, 15, 16, 15] },
  { id: "uk-university", name: "英国 · 大学生", seed: 6577, exact: [91, 90, 87, 82, 75], fuzzy: [8, 8, 8, 8, 8] },
  { id: "uk-adult", name: "英国 · 成人", seed: 7411, exact: [93, 93, 90, 84, 77], fuzzy: [6, 6, 6, 5, 5] },
  { id: "uk-teacher", name: "英国 · 英语教师", seed: 8669, exact: [94, 93, 92, 89, 84], fuzzy: [6, 6, 6, 6, 5] },
  { id: "cn-adult", name: "中国 · 成人", seed: 9719, exact: [59, 48, 30, 17, 17], fuzzy: [32, 26, 16, 9, 9] },
  { id: "beginner", name: "入门机器人", seed: 7829, exact: [75, 50, 25, 10, 3], fuzzy: [15, 25, 25, 15, 8] },
  { id: "regular", name: "普通机器人", seed: 3511, exact: [95, 80, 55, 30, 10], fuzzy: [4, 13, 23, 25, 18] },
  { id: "expert", name: "熟练机器人", seed: 6131, exact: [99, 94, 80, 60, 40], fuzzy: [1, 5, 15, 25, 30] },
];

// Older versions saved every preset, even when the user only changed the selection.
const previousPresets = {
  "uk-primary": { exact: [65, 40, 20, 8, 3], fuzzy: [22, 25, 20, 12, 6] },
  "uk-secondary": { exact: [87, 70, 48, 25, 12], fuzzy: [10, 19, 24, 21, 14] },
  "uk-university": { exact: [97, 90, 76, 55, 32], fuzzy: [2, 8, 17, 23, 24] },
  "uk-adult": { exact: [96, 87, 69, 45, 25], fuzzy: [3, 10, 19, 24, 20] },
  "uk-teacher": { exact: [99, 97, 91, 78, 60], fuzzy: [1, 3, 7, 15, 24] },
  "cn-adult": { exact: [42, 26, 13, 6, 3], fuzzy: [28, 22, 16, 9, 6] },
};

function sameCoverage(first, second) {
  return first.exact.every((rate, i) => rate === second.exact[i]) &&
    first.fuzzy.every((rate, i) => rate === second.fuzzy[i]);
}

export function setupRobotProfiles(onChange) {
  const picker = document.querySelector("#robot-profile");
  const form = document.querySelector("#robot-config");
  const rows = form.querySelector("tbody");
  const status = form.querySelector("output");
  let saved;
  try { saved = JSON.parse(localStorage.getItem(key)); } catch {}
  const profiles = structuredClone(defaults);
  function valid(exact, fuzzy) {
    return [exact, fuzzy].every(a => Array.isArray(a) && a.length === 5 &&
      a.every(n => Number.isInteger(n) && n >= 0 && n <= 100)) && exact.every((n, i) => n + fuzzy[i] <= 100);
  }
  for (const p of profiles) {
    const stored = saved?.settings?.[p.id];
    const previous = saved?.presetRevision === 2 ? null : previousPresets[p.id];
    if (stored && valid(stored.exact, stored.fuzzy) && !(previous && sameCoverage(stored, previous))) {
      Object.assign(p, { exact: stored.exact, fuzzy: stored.fuzzy });
    }
    picker.add(new Option(p.name, p.id));
  }
  picker.value = (saved?.settings?.default && profiles.find(p => p.id === saved.selected)?.id) || "default";
  const current = () => profiles.find(p => p.id === picker.value);
  function persist() {
    try {
      localStorage.setItem(key, JSON.stringify({ selected: picker.value, presetRevision: 2,
        settings: Object.fromEntries(profiles.map(({ id, exact, fuzzy }) => [id, { exact, fuzzy }])) }));
      return true;
    } catch { return false; }
  }
  const fields = Array.from({ length: 5 }, (_, i) => {
    const row = rows.insertRow();
    row.insertCell().textContent = `${i + 1} 档`;
    return ["精准", "模糊"].map(label => {
      const input = document.createElement("input");
      input.type = "number"; input.min = 0; input.max = 100; input.required = true;
      input.setAttribute("aria-label", `生僻 ${i + 1} 档${label}覆盖率（%）`);
      row.insertCell().append(input);
      return input;
    });
  });
  function render() {
    const { exact, fuzzy } = current();
    fields.forEach(([a,b], i) => { a.value = exact[i]; b.value = fuzzy[i]; });
    status.textContent = "";
  }
  render();
  picker.addEventListener("change", () => {
    render();
    const stored = persist();
    onChange();
    if (!stored) status.textContent = "浏览器无法保存，下次打开需重新选择。";
  });
  form.addEventListener("submit", event => {
    event.preventDefault();
    const exact = fields.map(([input]) => input.valueAsNumber);
    const fuzzy = fields.map(([,input]) => input.valueAsNumber);
    if (!valid(exact, fuzzy)) {
      status.textContent = "每档精准和模糊覆盖率之和须小于或等于 100%。";
      return;
    }
    Object.assign(current(), { exact, fuzzy });
    const stored = persist();
    onChange();
    status.textContent = stored ? "已保存，当前关卡已重置。" : "已在本次应用，浏览器无法保存。";
  });
  return current;
}

// Replaying the same per-player draws gives the same vocabulary after reload.
export function profileRandom(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
