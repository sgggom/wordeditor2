import { attemptsPerWord } from "./robot-stats.js";
import { createPlaytestState } from "./playtest.js";

export function setupRobotBatch({ getBatchList, currentProfile, loadDictionary }) {
  const form = document.querySelector("#robot-batch-form");
  const [start, end, count] = form.querySelectorAll("input");
  const results = document.querySelector("#robot-batch-results");
  const exportButton = document.querySelector("#robot-batch-export");
  const status = document.querySelector("#robot-batch-status");
  const cancel = document.querySelector("#robot-batch-cancel");
  const submit = form.querySelector('[type="submit"]');
  let active, worker, exportTitle;
  exportButton.addEventListener("click", () => {
    if (!exportTitle) return;
    const header = results.closest("table").tHead.rows[0];
    const lines = [exportTitle, "", ...[header, ...results.rows].map(row =>
      Array.from(row.cells, cell => cell.textContent.replace(/[\t\r\n]+/g, " ")).join("\t"))];
    const url = URL.createObjectURL(new Blob(["\uFEFF", lines.join("\r\n"), "\r\n"], { type: "text/plain;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "批量跑关结果.txt";
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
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
    const first = start.valueAsNumber, last = end.valueAsNumber, players = count.valueAsNumber;
    if (![first, last, players].every(Number.isSafeInteger) || first < 1 || first > last ||
        last > levels.length || players < 1) {
      status.textContent = `请输入 1～${levels.length} 内的有效关卡范围和正整数玩家人数。`;
      return;
    }
    const profile = structuredClone(currentProfile());
    const title = `${label} · ${profile.name} · 第 ${first}～${last} 关 · ${players} 位模拟玩家`;
    const job = {};
    active = job;
    submit.disabled = true;
    cancel.hidden = false;
    results.replaceChildren();
    exportTitle = null;
    exportButton.disabled = true;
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
          exportTitle = status.textContent;
          exportButton.disabled = completed === 0;
          return;
        }
        if (data.completedPlayers) {
          status.textContent = `${title} · 已跑完 ${data.completedPlayers}/${players} 人`;
          return;
        }
        const row = results.insertRow();
        row.insertCell().textContent = String(data.number);
        if (data.error) {
          skipped++;
          const message = row.insertCell();
          message.colSpan = 5;
          message.textContent = "已跳过：" + data.error;
        } else {
          row.insertCell().textContent = String(data.targets);
          row.insertCell().textContent = (data.direct / players).toFixed(2);
          row.insertCell().textContent = (data.attempts / players).toFixed(2);
          row.insertCell().textContent = attemptsPerWord(data.attempts, data.targets, players);
          row.insertCell().textContent = (data.extras / players).toFixed(2);
        }
        completed++;
      };
      worker.onerror = event => {
        if (active !== job) return;
        stop();
        status.textContent = title + " · 运行中断：" + event.message;
      };
      worker.postMessage({ profile, levels: selection, players,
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
