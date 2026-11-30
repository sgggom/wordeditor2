import { attemptsPerWord } from "./robot-stats.js";
import { createPlaytestState } from "./playtest.js";

export function setupRobotBatch({ getBatchList, currentProfile, loadDictionary }) {
  const form = document.querySelector("#robot-batch-form");
  const [start, end, count] = form.querySelectorAll("input");
  const results = document.querySelector("#robot-batch-results");
  const status = document.querySelector("#robot-batch-status");
  const cancel = document.querySelector("#robot-batch-cancel");
  const submit = form.querySelector('[type="submit"]');
  let active, worker;
  function stop() {
    if (active) status.textContent += "（已停止）";
    active = null;
    worker?.terminate();
    worker = null;
    cancel.hidden = true;
    submit.disabled = false;
  }
  function refreshRange() {
    const size = getBatchList().levels.length;
    start.max = end.max = size;
    start.value = 1;
    end.value = size;
  }
  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (active) return;
    const { label, levels } = getBatchList();
    const first = start.valueAsNumber, last = end.valueAsNumber, repetitions = count.valueAsNumber;
    if (![first, last, repetitions].every(Number.isSafeInteger) || first < 1 || first > last ||
        last > levels.length || repetitions < 1) {
      status.textContent = `请输入 1～${levels.length} 内的有效关卡范围和正整数次数。`;
      return;
    }
    const profile = structuredClone(currentProfile());
    const title = `${label} · ${profile.name} · 第 ${first}～${last} 关 · 每关 ${repetitions} 次`;
    const job = {};
    active = job;
    submit.disabled = true;
    cancel.hidden = false;
    results.replaceChildren();
    status.textContent = title + " · 准备中";
    try {
      const selection = levels.slice(first - 1, last).map((level, i) => {
        const number = first + i;
        try { return { number, state: createPlaytestState(level) }; }
        catch (error) { return { number, error: error.message }; }
      });
      const entries = await loadDictionary();
      if (active !== job) return;
      worker = new Worker(new URL("./robot-batch-worker.js", import.meta.url), { type: "module" });
      let completed = 0, skipped = 0;
      worker.onmessage = ({ data }) => {
        if (active !== job) return;
        if (data.done) {
          stop();
          status.textContent = `${title} · 已完成 ${completed - skipped} 关` + (skipped ? `，跳过 ${skipped} 关` : "");
          return;
        }
        const row = results.insertRow();
        row.insertCell().textContent = String(data.number);
        if (data.error) {
          skipped++;
          const message = row.insertCell();
          message.colSpan = 7;
          message.textContent = "已跳过：" + data.error;
        } else {
          const stuck = repetitions - data.wins;
          row.insertCell().textContent = `${(100 * data.wins / repetitions).toFixed(1)}%（${data.wins}/${repetitions}）` +
            (stuck ? ` · 机器人卡住 ${stuck} 局` : "");
          row.insertCell().textContent = data.targets;
          row.insertCell().textContent = (data.direct / repetitions).toFixed(2);
          row.insertCell().textContent = (data.attempts / repetitions).toFixed(2);
          row.insertCell().textContent = attemptsPerWord(data.attempts, data.targets, repetitions);
          row.insertCell().textContent = (data.extras / repetitions).toFixed(2);
          row.insertCell().textContent = data.frequency ? `${data.words.join("、")}（${data.frequency} 局）` :
            data.wins === repetitions ? "全部通关" : "目标已齐，格子未清空";
        }
        status.textContent = `${title} · 已处理 ${++completed}/${selection.length} 关`;
      };
      worker.onerror = event => {
        if (active !== job) return;
        stop();
        status.textContent = title + " · 运行中断：" + event.message;
      };
      worker.postMessage({ profile, levels: selection, repetitions,
        dictionary: entries.map(({ word, rarityLevel }) => ({ word, rarityLevel })) });
    } catch (error) {
      if (active !== job) return;
      stop();
      status.textContent = title + " · " + error.message;
    }
  });
  cancel.addEventListener("click", stop);
  return { stop, refreshRange };
}
