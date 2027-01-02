/**
 * TxTriage 链上急诊室 · 全站全局报错/合约/骗局/档案直达检索组件
 * 加载静态 /portal-search-index.json，100% 本地前端毫秒检索，内置助记词/私钥误贴本地拦截。
 */

const LEVEL_ZH = {
  red: "红警 · 立即止损",
  orange: "橙警 · 需处理",
  yellow: "黄标 · 排错/观察",
  green: "绿标 · 安全/基准"
};

function escHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function detectSecretLocal(text) {
  const t = (text || "").trim();
  if (!t) return null;
  const words = t.split(/\s+/);
  if ([12, 15, 18, 21, 24].includes(words.length) && words.every((w) => /^[a-z]{3,8}$/i.test(w))) {
    return "警告：检测到疑似 12–24 词助记词，已在本地立即拦截清空！TxTriage 绝不索取助记词。";
  }
  if (/^[0-9a-fA-F]{64}$/.test(t)) {
    return "警告：检测到 64 位无 0x 私钥样式字符串，已在本地拦截清空！请勿在任何网站粘贴私钥。";
  }
  return null;
}

let cachedIndex = null;
async function loadSearchIndex() {
  if (cachedIndex) return cachedIndex;
  const res = await fetch("/portal-search-index.json", { cache: "default" });
  if (!res.ok) throw new Error("search index load failed");
  cachedIndex = await res.json();
  return cachedIndex;
}

function scoreItem(item, tokens) {
  const title = (item.title || "").toLowerCase();
  const shortTitle = (item.short_title || "").toLowerCase();
  const sig = (item.signature || "").toLowerCase();
  const tags = (item.tags || []).join(" ").toLowerCase();
  const summary = (item.summary || "").toLowerCase();
  const slug = (item.slug || "").toLowerCase();
  const portal = `${item.portal_code || ""} ${item.portal_name || ""}`.toLowerCase();

  let score = 0;
  for (const tk of tokens) {
    let hit = 0;
    if (slug.includes(tk) || shortTitle.includes(tk)) hit += 12;
    if (title.includes(tk)) hit += 10;
    if (sig.includes(tk)) hit += 9;
    if (tags.includes(tk)) hit += 7;
    if (portal.includes(tk)) hit += 5;
    if (summary.includes(tk)) hit += 3;
    if (hit === 0) return 0;
    score += hit;
  }
  return score;
}

function renderCard(item) {
  const lv = item.level || "yellow";
  return `
    <li>
      <a class="search-result-card" data-level="${escHtml(lv)}" href="${escHtml(item.url)}">
        <div class="search-result-meta">
          <span>${escHtml(item.portal_code || "ER")} · ${escHtml(item.portal_short || item.portal_name || "急诊档案")}</span>
          <span class="lv-badge" data-level="${escHtml(lv)}">${escHtml(LEVEL_ZH[lv] || lv)}</span>
        </div>
        <div class="search-result-title">${escHtml(item.title)}</div>
        <div class="search-result-sig">${escHtml(item.signature || item.summary || "")}</div>
      </a>
    </li>
  `;
}

async function mountGlobalSearchBox(box) {
  const input = box.querySelector("[data-ps-input]");
  const portalSel = box.querySelector("[data-ps-portal]");
  const levelSel = box.querySelector("[data-ps-level]");
  const resultsEl = box.querySelector("[data-ps-results]");
  const statusEl = box.querySelector("[data-ps-status]");
  const countEl = box.querySelector("[data-ps-count]");
  const chips = [...box.querySelectorAll("[data-ps-chip]")];
  const limit = Math.max(6, parseInt(box.dataset.psLimit || "12", 10) || 12);
  const autoShow = box.dataset.psAutoshow === "true";

  if (!input || !resultsEl) return;

  let items = [];
  try {
    const data = await loadSearchIndex();
    items = Array.isArray(data.items) ? data.items : [];
    if (countEl) countEl.textContent = `已收录 ${items.length} 份急诊档案与工具`;
  } catch {
    if (statusEl) statusEl.textContent = "检索索引加载失败，请刷新页面或通过下方科室目录直达。";
    return;
  }

  function runSearch() {
    const raw = input.value.trim();
    const secretWarn = detectSecretLocal(raw);
    if (secretWarn) {
      input.value = "";
      if (statusEl) {
        statusEl.dataset.level = "red";
        statusEl.textContent = secretWarn;
      }
      resultsEl.innerHTML = "";
      return;
    }

    const portalFilter = portalSel ? portalSel.value : "all";
    const levelFilter = levelSel ? levelSel.value : "all";
    const tokens = raw.toLowerCase().split(/\s+/).filter(Boolean);

    if (!tokens.length && portalFilter === "all" && levelFilter === "all" && !autoShow) {
      resultsEl.innerHTML = "";
      if (statusEl) {
        statusEl.dataset.level = "";
        statusEl.textContent = `输入任意报错码（如 INSUFFICIENT_OUTPUT_AMOUNT / -32603）、骗局名（如 Permit2 / 7702 / 假 USDT）或代币名（LGNS / gLGNS）即时直达对应独立急诊页。`;
      }
      return;
    }

    const matched = [];
    for (const item of items) {
      if (portalFilter !== "all" && item.portal_slug !== portalFilter) continue;
      if (levelFilter !== "all" && item.level !== levelFilter) continue;
      if (!tokens.length) {
        matched.push({ item, score: 1 });
      } else {
        const sc = scoreItem(item, tokens);
        if (sc > 0) matched.push({ item, score: sc });
      }
    }

    matched.sort((a, b) => b.score - a.score);
    const slice = matched.slice(0, limit);

    if (statusEl) {
      statusEl.dataset.level = matched.length ? "" : "orange";
      statusEl.textContent = matched.length
        ? `共命中 ${matched.length} 份档案${matched.length > limit ? `（当前展示最相关前 ${limit} 份，可继续加词精准筛选或前往 /directory/ 看全库）` : ""}：`
        : `未找到与「${raw}」匹配的档案，请尝试更短的关键词（如 Nonce、7702、Permit、LGNS、Out of Gas）。`;
    }
    resultsEl.innerHTML = slice.map((m) => renderCard(m.item)).join("");
  }

  input.addEventListener("input", runSearch);
  portalSel?.addEventListener("change", runSearch);
  levelSel?.addEventListener("change", runSearch);

  for (const chip of chips) {
    chip.addEventListener("click", () => {
      input.value = chip.dataset.psChip || "";
      if (portalSel) portalSel.value = "all";
      if (levelSel) levelSel.value = "all";
      runSearch();
      input.focus();
    });
  }

  // 支持 URL ?q= 参数直达检索
  const urlQ = new URLSearchParams(window.location.search).get("q");
  if (urlQ && !detectSecretLocal(urlQ)) {
    input.value = urlQ;
    runSearch();
  } else if (autoShow) {
    runSearch();
  }
}

/* 科室子门户内嵌的实体列表实时过滤 */
function initPortalArchiveFilter() {
  const wrap = document.querySelector("[data-archive-filter]");
  if (!wrap) return;
  const input = wrap.querySelector("[data-af-input]");
  const levelSel = wrap.querySelector("[data-af-level]");
  const statusEl = wrap.querySelector("[data-af-status]");
  const cards = [...wrap.querySelectorAll("[data-af-item]")];
  if (!cards.length) return;

  function filterList() {
    const raw = (input?.value || "").trim();
    const warn = detectSecretLocal(raw);
    if (warn && input) {
      input.value = "";
      if (statusEl) {
        statusEl.dataset.level = "red";
        statusEl.textContent = warn;
      }
      return;
    }
    const q = raw.toLowerCase();
    const lv = levelSel ? levelSel.value : "all";
    let visible = 0;
    for (const el of cards) {
      const hay = (el.dataset.afHay || el.textContent || "").toLowerCase();
      const elLv = el.dataset.afLevel || "";
      const ok = (!q || hay.includes(q)) && (lv === "all" || elLv === lv);
      el.hidden = !ok;
      if (ok) visible += 1;
    }
    if (statusEl) {
      statusEl.dataset.level = visible ? "" : "orange";
      statusEl.textContent = visible
        ? `当前显示 ${visible} / ${cards.length} 份本科室独立急诊档案`
        : "没有匹配的档案，请清空筛选关键词。";
    }
  }

  input?.addEventListener("input", filterList);
  levelSel?.addEventListener("change", filterList);
  filterList();
}

for (const box of document.querySelectorAll("[data-portal-search]")) {
  mountGlobalSearchBox(box);
}
initPortalArchiveFilter();
