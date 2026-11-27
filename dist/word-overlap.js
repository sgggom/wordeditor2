function overlap(a, b) {
  const shared = [...a].filter(word => b.has(word)).sort();
  const total = a.size + b.size - shared.length;
  return { shared, total, percent: total ? (100 * shared.length / total).toFixed(1) + "%" : "—" };
}

export function compareLevelWords(files, from, to, basis) {
  const pooled = [new Set(), new Set()];
  const rows = [];
  for (let position = from; position <= to; position++) {
    const [a, b] = files.map((levels, side) => {
      const { targetWords: target, extraWords: extra } = levels[position - 1];
      const words = new Set((basis === "target" ? target : basis === "extra" ? extra : [...target, ...extra]).map(entry => entry.word));
      for (const word of words) pooled[side].add(word);
      return words;
    });
    const { shared, percent } = overlap(a, b);
    rows.push([position, a.size, b.size, percent, shared.join("、") || "—"]);
  }
  return { rows, countA: pooled[0].size, countB: pooled[1].size, ...overlap(...pooled) };
}

// Radii encode set size. Solve the circular lens area for the shared word count.
function circleDistance(a, b, fraction) {
  if (fraction === 0) return a + b + 6;
  if (fraction === 1) return Math.abs(a - b);
  const area = fraction * Math.PI * Math.min(a, b) ** 2;
  const segment = (radius, offset) => {
    const cosine = Math.max(-1, Math.min(1, offset / radius));
    const angle = Math.acos(cosine);
    return radius ** 2 * (angle - Math.sin(angle) * cosine);
  };
  let low = Math.abs(a - b), high = a + b;
  for (let step = 0; step < 40; step++) {
    const distance = (low + high) / 2;
    const offset = (distance ** 2 + a ** 2 - b ** 2) / (2 * distance);
    if (segment(a, offset) + segment(b, distance - offset) > area) low = distance;
    else high = distance;
  }
  return (low + high) / 2;
}

function rangeDiagram(countA, countB, shared) {
  const figure = document.createElement("figure");
  figure.className = "word-overlap-diagram";
  if (!countA && !countB) {
    figure.textContent = "所选范围内，双方均无此类单词。";
    return figure;
  }
  const max = Math.max(countA, countB);
  const a = 60 * Math.sqrt(countA / max), b = 60 * Math.sqrt(countB / max);
  const distance = a && b ? circleDistance(a, b, shared / Math.min(countA, countB)) : 0;
  const left = Math.min(-a, distance - b), right = Math.max(a, distance + b);
  const labels = [["A 独有", countA - shared], ["双方共有", shared], ["B 独有", countB - shared]];
  figure.innerHTML = `<svg viewBox="${left - 3} -63 ${right - left + 6} 126" aria-hidden="true">
    <defs><clipPath id="range-circle-a"><circle cx="0" cy="0" r="${a}"/></clipPath></defs>
    <circle fill="#749eca" r="${a}"/>
    <circle fill="#84b99c" cx="${distance}" r="${b}"/>
    <circle fill="#386a70" cx="${distance}" r="${b}" clip-path="url(#range-circle-a)"/>
  </svg>`;
  const caption = document.createElement("figcaption");
  for (const [label, count] of labels) {
    const item = document.createElement("span");
    item.textContent = `${label}　${count} 词`;
    caption.append(item);
  }
  figure.append(caption);
  return figure;
}

export function setupWordOverlap() {
  const form = document.querySelector("#word-overlap-form");
  const { from, to, basis } = form.elements;
  const status = document.querySelector("#word-overlap-status");
  const results = document.querySelector("#word-overlap-results");
  let sources = [];

  function render() {
    results.replaceChildren();
    to.setCustomValidity(+from.value > +to.value ? "结束关不能小于起始关。" : "");
    if (!form.checkValidity()) {
      status.textContent = `请输入第 1～${to.max} 关内的有效范围。`;
      return;
    }
    const { rows, countA, countB, shared, total, percent } = compareLevelWords(sources, +from.value, +to.value, basis.value);
    const headline = document.createElement("strong");
    headline.textContent = `范围重叠度　${percent}`;
    const counts = document.createElement("span");
    counts.textContent = `第 ${from.value}～${to.value} 关 · A 去重 ${countA} 词 · B 去重 ${countB} 词 · 范围共有 ${shared.length} 词 · 合并去重 ${total} 词`;
    status.replaceChildren(headline, counts);
    results.append(rangeDiagram(countA, countB, shared.length));
    if (shared.length) {
      const details = document.createElement("details");
      const summary = document.createElement("summary");
      summary.textContent = `范围内共有单词（${shared.length}）`;
      details.append(summary, shared.join("、"));
      results.append(details);
    }
    const table = document.createElement("table");
    table.createCaption().textContent = "逐关重叠明细";
    const head = table.createTHead().insertRow();
    for (const label of ["关序", "A 词数", "B 词数", "重叠度", "本关共有词"]) {
      const th = document.createElement("th");
      th.textContent = label;
      head.append(th);
    }
    const body = table.createTBody();
    for (const cells of rows) {
      const row = body.insertRow();
      for (const value of cells) row.insertCell().textContent = value;
    }
    results.append(table);
  }
  form.addEventListener("input", () => {
    results.replaceChildren();
    to.setCustomValidity(+from.value > +to.value ? "结束关不能小于起始关。" : "");
    status.textContent = "点击对比以更新结果。";
  });
  form.addEventListener("submit", event => { event.preventDefault(); render(); });
  return levels => {
    const limit = Math.min(...levels.map(source => source.levels.length));
    sources = levels.map(source => source.levels);
    from.max = to.max = String(limit);
    from.value = String(Math.max(1, Math.min(+from.value, limit)));
    to.value = String(Math.max(+from.value, Math.min(+to.value || 50, limit)));
    render();
  };
}
