/**
 * TxTriage 链上急诊室 · 125 个实体急诊档案页通用预填交互工作台引擎
 * 100% 浏览器只读与本地解码：不连钱包、不索取私钥或助记词，内置助记词/私钥本地拦截。
 * Anubis RPC 严格遵循官方节点优先，https://rpc.ailgns.dev 严格排在最后兜底。
 */

const ANUBIS_RPCS = [
  "https://rpc.anubispace.org",
  "https://rpc4.anubispace.org",
  "https://rpc2.anubispace.org",
  "https://rpc3.anubispace.org",
  "https://rpc.ailgns.dev"
];

const CHAINS = {
  "6714": { id: 6714, name: "Anubis Chain (6714)", gas: "gasDAI", rpcs: ANUBIS_RPCS, goplus: false },
  "137": { id: 137, name: "Polygon (137)", gas: "POL", rpcs: ["https://polygon-bor-rpc.publicnode.com", "https://polygon-rpc.com"], goplus: true },
  "1": { id: 1, name: "Ethereum (1)", gas: "ETH", rpcs: ["https://ethereum-rpc.publicnode.com", "https://cloudflare-eth.com"], goplus: true },
  "56": { id: 56, name: "BNB Smart Chain (56)", gas: "BNB", rpcs: ["https://bsc-rpc.publicnode.com", "https://bsc-dataseed.binance.org"], goplus: true },
  "42161": { id: 42161, name: "Arbitrum One (42161)", gas: "ETH", rpcs: ["https://arbitrum-one-rpc.publicnode.com"], goplus: true },
  "8453": { id: 8453, name: "Base (8453)", gas: "ETH", rpcs: ["https://base-rpc.publicnode.com"], goplus: true }
};

const WHITELIST = {
  "0x4d1d808a081fdac440703b3765fc61f8028c06b8": { name: "Anubis LGNS（官方白名单）", decimals: 9 },
  "0x256edb652db43e721ec6a12b6b51b6967d3bb8cb": { name: "Anubis AiLGNS（官方白名单）", decimals: 18 },
  "0xf140a92c156e76f5a1d3d6f96284b250330f8f4c": { name: "Anubis gLGNS（官方白名单 · 2% 卖出税）", decimals: 18 },
  "0x83fd06f0846d9d90b3016bf670efe2e0b11cde14": { name: "Anubis DAI（官方白名单）", decimals: 18 },
  "0xeb51d9a39ad5eef215dc0bf39a8821ff804a0f01": { name: "Polygon LGNS（官方白名单）", decimals: 9 },
  "0x0e2b1ad54dfd25d9bb09b6244b5975d1098cdf24": { name: "Polygon gLGNS 销毁网关（官方白名单）", decimals: 0 },
  "0xdac17f958d2ee523a2206206994597c13d831ec7": { name: "Ethereum USDT（官方正版）", decimals: 6 },
  "0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48": { name: "Ethereum USDC（官方正版）", decimals: 6 },
  "0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2": { name: "Ethereum WETH9（官方正版）", decimals: 18 },
  "0x2260fac5e5542a773aa44fbcfedf7c193bc2c599": { name: "Ethereum WBTC（官方正版）", decimals: 8 },
  "0x000000000022d473030f116ddee9f6b43ac78ba3": { name: "Uniswap Permit2 官方合约", decimals: 0 }
};

const MAX_U256 = (1n << 256n) - 1n;
const UNLIM_CUTOFF = 1n << 95n;

function esc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function isAddr(v) {
  return /^0x[0-9a-fA-F]{40}$/.test((v || "").trim());
}

function isHash(v) {
  return /^0x[0-9a-fA-F]{64}$/.test((v || "").trim());
}

function pad32(hex) {
  return String(hex || "").toLowerCase().replace(/^0x/, "").padStart(64, "0");
}

function toBig(v) {
  try {
    if (!v || v === "0x") return 0n;
    return BigInt(v);
  } catch {
    return null;
  }
}

function fmtUnits(raw, dec = 18, maxF = 6) {
  if (raw === null || raw === undefined) return "未知";
  const neg = raw < 0n;
  const val = neg ? -raw : raw;
  const d = Math.max(0, Math.min(36, Number(dec) || 0));
  if (d === 0) return `${neg ? "-" : ""}${val.toLocaleString("en-US")}`;
  const base = 10n ** BigInt(d);
  const w = val / base;
  const f = val % base;
  if (f === 0n) return `${neg ? "-" : ""}${w.toLocaleString("en-US")}`;
  const fs = f.toString().padStart(d, "0").slice(0, maxF).replace(/0+$/, "");
  return `${neg ? "-" : ""}${w.toLocaleString("en-US")}${fs ? `.${fs}` : ""}`;
}

function looksLikeSecret(text) {
  const t = (text || "").trim();
  if (!t) return null;
  const words = t.split(/\s+/);
  if ([12, 15, 18, 21, 24].includes(words.length) && words.every((w) => /^[a-z]{3,8}$/i.test(w))) {
    return "高危拦截：检测到疑似 12–24 词助记词，已在本地自动清空！TxTriage 绝不索取助记词。";
  }
  if (/^[0-9a-fA-F]{64}$/.test(t)) {
    return "高危拦截：检测到 64 位无 0x 私钥样式字符串，已立即清空！交易哈希必须为 0x 开头 66 位。";
  }
  return null;
}

function knownName(addr) {
  if (!addr) return "未填写";
  const k = WHITELIST[addr.toLowerCase()];
  return k ? k.name : "非白名单 / 需逐位核对";
}

let toastTimer = 0;
function showToast(msg) {
  const el = document.getElementById("toast");
  if (!el) return;
  clearTimeout(toastTimer);
  el.textContent = msg;
  el.hidden = false;
  toastTimer = setTimeout(() => { el.hidden = true; }, 2400);
}

async function copyText(text) {
  if (navigator.clipboard && window.isSecureContext) {
    try { await navigator.clipboard.writeText(text); return true; } catch { /* fallback */ }
  }
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.readOnly = true;
  ta.style.cssText = "position:fixed;top:0;left:0;opacity:0;font-size:16px";
  document.body.append(ta);
  ta.select();
  let ok = false;
  try { ok = document.execCommand("copy"); } catch { ok = false; }
  ta.remove();
  return ok;
}

document.addEventListener("click", async (e) => {
  const btn = e.target instanceof Element ? e.target.closest("button[data-copy]") : null;
  if (!btn) return;
  const raw = btn.dataset.copy || "";
  const txt = raw.startsWith("#") ? (document.getElementById(raw.slice(1))?.textContent || "").trim() : raw;
  if (!txt) return;
  const ok = await copyText(txt);
  showToast(ok ? "已复制到剪贴板" : "复制失败，请长按手动复制");
});

let rpcId = 0;
async function rpcCall(chainKey, method, params = []) {
  const cfg = CHAINS[String(chainKey)] || CHAINS["6714"];
  let lastErr = "全部 RPC 暂不可达";
  for (const url of cfg.rpcs) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 6500);
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: ++rpcId, method, params }),
        credentials: "omit",
        cache: "no-store",
        referrerPolicy: "strict-origin-when-cross-origin",
        signal: ctrl.signal
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      if (!json || json.error) throw new Error(json?.error?.message || "RPC 错误");
      return { ok: true, result: json.result, rpcUrl: url, chain: cfg };
    } catch (err) {
      lastErr = err?.message || String(err);
    } finally {
      clearTimeout(t);
    }
  }
  return { ok: false, error: lastErr, chain: cfg };
}

function decodeAbiString(hex) {
  if (!hex || hex === "0x" || hex.length < 10) return "";
  const body = hex.slice(2);
  try {
    if (body.length >= 128) {
      const off = Number(BigInt("0x" + body.slice(0, 64))) * 2;
      const len = Number(BigInt("0x" + body.slice(off, off + 64))) * 2;
      if (len > 0 && len <= 512) {
        const bytes = Uint8Array.from(body.slice(off + 64, off + 64 + len).match(/../g) || [], (b) => parseInt(b, 16));
        return new TextDecoder().decode(bytes).replace(/\0/g, "").trim();
      }
    }
    const bytes = Uint8Array.from(body.slice(0, 64).match(/../g) || [], (b) => parseInt(b, 16)).filter((b) => b !== 0);
    return new TextDecoder().decode(new Uint8Array(bytes)).trim();
  } catch {
    return "";
  }
}

/* ================================================================== */
/* 1. Revoke Workbench (ER-01 15 实体页)                               */
/* ================================================================== */
function mountRevoke(root, cfg) {
  const p = cfg.preset || {};
  const isNft = p.revoke_type === "nft";
  root.innerHTML = `
    <form id="ew-form" novalidate>
      <div class="field-grid">
        <div class="field">
          <label for="ew-chain">目标公链</label>
          <select id="ew-chain">
            ${Object.entries(CHAINS).map(([k, c]) => `<option value="${k}" ${String(p.chain || "6714") === k ? "selected" : ""}>${esc(c.name)}</option>`).join("")}
          </select>
        </div>
        <div class="field">
          <label for="ew-owner">你的公开钱包地址（0x 开头 42 位）</label>
          <input id="ew-owner" type="text" spellcheck="false" value="0x71C7656EC7ab88b098defB751B7401B5f6d8976F" placeholder="0x...">
        </div>
        <div class="field">
          <label for="ew-token">${isNft ? "NFT 合约地址（ERC-721 / 1155）" : "代币合约地址（已预填）"}</label>
          <input id="ew-token" type="text" spellcheck="false" value="${esc(p.token || "")}">
        </div>
        <div class="field">
          <label for="ew-spender">被授权 Spender / Operator（${esc(p.spender_label || "已预填")}）</label>
          <input id="ew-spender" type="text" spellcheck="false" value="${esc(p.spender || "")}">
        </div>
      </div>
      <div class="tool-actions">
        <button type="submit" class="btn btn-primary">官方优先 RPC 实时体检</button>
        <button type="button" id="ew-demo-btn" class="btn btn-secondary">查看本场景预设演练单</button>
      </div>
      <p id="ew-status" class="status" role="status" aria-live="polite">已按「${esc(cfg.short_title)}」预填参数，可直接替换成你的公开地址进行只读探测。</p>
    </form>
    <article id="ew-out" class="tool-result"></article>
  `;

  const out = root.querySelector("#ew-out");
  const st = root.querySelector("#ew-status");

  function buildRevokeCalldata(spender) {
    if (!isAddr(spender)) return "请先输入合法的 42 位 Spender 地址";
    if (isNft) return `0xa22cb465${pad32(spender)}${"0".repeat(64)}`;
    return `0x095ea7b3${pad32(spender)}${"0".repeat(64)}`;
  }

  function renderView({ level, head, src, allowText, codeText, token, spender, note }) {
    const cd = buildRevokeCalldata(spender);
    out.dataset.level = level;
    out.innerHTML = `
      <div class="tool-result-head"><span>${esc(head)}</span><span>${esc(src)}</span></div>
      <div class="tool-result-body">
        ${note ? `<p class="status" data-level="${level}">${esc(note)}</p>` : ""}
        <dl class="metric-grid cols-3">
          <div class="metric-box" data-tone="${level}"><dt>${isNft ? "全系列授权状态" : "当前授权额度"}</dt><dd>${esc(allowText)}</dd></div>
          <div class="metric-box" data-tone="${codeText.includes("0xef0100") ? "red" : "green"}"><dt>EIP-7702 代码探测</dt><dd>${esc(codeText)}</dd></div>
          <div class="metric-box"><dt>白名单核验</dt><dd>${esc(knownName(token))}</dd></div>
        </dl>
        <div>
          <h3>对应撤销标准 Calldata（${isNft ? "setApprovalForAll(op, false)" : "approve(spender, 0)"}）</h3>
          <pre class="code-block" id="ew-cd">${esc(cd)}</pre>
          <div class="tool-actions">
            <button type="button" class="btn btn-secondary" data-copy="#ew-cd">复制撤销 Calldata</button>
            <a class="btn btn-carbon" href="https://ailgns.dev/?from=txtriage#/revoke" target="_blank" rel="noopener">去 ailgns.dev 一键归零授权 →</a>
          </div>
        </div>
      </div>
    `;
  }

  function showPresetDemo() {
    const sp = root.querySelector("#ew-spender").value.trim();
    const tk = root.querySelector("#ew-token").value.trim();
    const isUnlim = p.demo_allowance === "unlimited" || p.demo_allowance === "nft_true";
    renderView({
      level: isUnlim ? "red" : "orange",
      head: isNft ? "红警演练：检测到 setApprovalForAll = true" : (isUnlim ? "红警演练：检测到无限额授权 (2^256 - 1)" : "橙警演练：检测到残留非零授权额度"),
      src: "本场景预填演示",
      allowText: isNft ? "TRUE（全系列可划转）" : (isUnlim ? `无限额 (MAX_UINT256) ${p.token_symbol || ""}` : `残留限额 500 ${p.token_symbol || ""}`),
      codeText: "0x（正常 EOA，无 7702）",
      token: tk,
      spender: sp,
      note: "提示：以上为本档案预设高危演示，点击“官方优先 RPC 实时体检”可对你的真实公开地址发起只读探测。"
    });
  }

  root.querySelector("#ew-demo-btn").addEventListener("click", showPresetDemo);
  root.querySelector("#ew-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const ch = root.querySelector("#ew-chain").value;
    const owner = root.querySelector("#ew-owner").value.trim();
    const token = root.querySelector("#ew-token").value.trim();
    const spender = root.querySelector("#ew-spender").value.trim();
    for (const v of [owner, token, spender]) {
      const w = looksLikeSecret(v);
      if (w) { root.querySelector("#ew-owner").value = ""; st.dataset.level = "red"; st.textContent = w; return; }
    }
    if (!isAddr(owner) || !isAddr(token) || !isAddr(spender)) {
      st.dataset.level = "red";
      st.textContent = "请输入合法的 0x 开头 42 位钱包地址、合约地址与 Spender 地址。";
      return;
    }
    st.dataset.level = "";
    st.textContent = "正在连接官方优先 RPC 只读查询链上授权与 EIP-7702 状态…";
    const callData = isNft
      ? `0xe985e9c5${pad32(owner)}${pad32(spender)}`
      : `0xdd62ed3e${pad32(owner)}${pad32(spender)}`;
    const [aRes, cRes] = await Promise.all([
      rpcCall(ch, "eth_call", [{ to: token, data: callData }, "latest"]),
      rpcCall(ch, "eth_getCode", [owner, "latest"])
    ]);
    if (!aRes.ok) {
      st.dataset.level = "orange";
      st.textContent = `公共 RPC 暂不可达（${aRes.error}），你仍可复制下方标准撤销 Calldata 或直接去 ailgns.dev/#/revoke 扫描。`;
      renderView({ level: "yellow", head: "节点暂不可达：已生成标准撤销 Calldata", src: "离线兜底", allowText: "暂未读取", codeText: "暂未读取", token, spender, note: aRes.error });
      return;
    }
    const host = (() => { try { return new URL(aRes.rpcUrl).host; } catch { return aRes.rpcUrl; } })();
    const code = cRes.ok ? String(cRes.result || "0x") : "0x";
    const is7702 = code.toLowerCase().startsWith("0xef0100");
    const rawVal = toBig(aRes.result) ?? 0n;
    let level = "green";
    let head = "安全：当前链上授权为 0 / false";
    let allowText = isNft ? "false（无全系列权限）" : `0 ${p.token_symbol || ""}`;
    if (is7702) {
      level = "red";
      head = "红警：检测到 EIP-7702 (0xef0100) 账户代码委托！";
    } else if (isNft && rawVal > 0n) {
      level = "red";
      head = "高危：已开启 NFT 全系列授权 (true)";
      allowText = "TRUE（可转移全部 NFT）";
    } else if (!isNft && rawVal >= UNLIM_CUTOFF) {
      level = "red";
      head = "高危：存在无限额 ERC-20 授权！";
      allowText = `无限额 (≈ 2^256-1) ${p.token_symbol || ""}`;
    } else if (!isNft && rawVal > 0n) {
      level = "orange";
      head = "注意：存在有效非零剩余授权";
      allowText = `${fmtUnits(rawVal, p.decimals ?? 18)} ${p.token_symbol || ""}`;
    }
    st.textContent = `只读检测完成（节点：${host}）。`;
    renderView({ level, head, src: `RPC: ${host}`, allowText, codeText: is7702 ? `发现 0xef0100 -> 0x${code.slice(8, 48)}` : "0x（正常 EOA）", token, spender });
  });

  showPresetDemo();
}

/* ================================================================== */
/* 2. TxDoctor Workbench (ER-02 12 实体页)                             */
/* ================================================================== */
function mountTxDoctor(root, cfg) {
  const p = cfg.preset || {};
  root.innerHTML = `
    <form id="ew-tx-form" novalidate>
      <div class="field-grid cols-3">
        <div class="field">
          <label for="ew-chain">所在网络</label>
          <select id="ew-chain">
            ${Object.entries(CHAINS).map(([k, c]) => `<option value="${k}" ${String(p.chain || "6714") === k ? "selected" : ""}>${esc(c.name)}</option>`).join("")}
          </select>
        </div>
        <div class="field span-2">
          <label for="ew-hash">可选：粘贴真实 0x 交易哈希进行官方优先 RPC 只读核查</label>
          <input id="ew-hash" type="text" spellcheck="false" placeholder="0x 开头 66 位交易哈希（留空则直接使用下方替换参数计算器）">
        </div>
        <div class="field">
          <label for="ew-mode">急救模式</label>
          <select id="ew-mode">
            <option value="cancel" ${p.mode === "cancel" ? "selected" : ""}>0 币自转同 Nonce 取消卡单</option>
            <option value="speedup" ${p.mode === "speedup" ? "selected" : ""}>同 Nonce 提价加速替换</option>
          </select>
        </div>
        <div class="field">
          <label for="ew-nonce">锁定卡单 Nonce 序号</label>
          <input id="ew-nonce" type="number" min="0" step="1" value="${esc(p.nonce ?? 12)}">
        </div>
        <div class="field">
          <label for="ew-gwei">原卡单 Gas Price (Gwei)</label>
          <input id="ew-gwei" type="number" min="0.1" step="0.5" value="${esc(p.old_gwei ?? 12)}">
        </div>
        <div class="field">
          <label for="ew-bump">建议加价倍率</label>
          <select id="ew-bump">
            <option value="1.15" ${p.bump === 1.15 ? "selected" : ""}>+15%（稳过 10% 底线）</option>
            <option value="1.3" ${!p.bump || p.bump === 1.3 ? "selected" : ""}>+30%（推荐标准急救档）</option>
            <option value="1.5" ${p.bump === 1.5 ? "selected" : ""}>+50%（高峰抢点/严重拥堵）</option>
            <option value="2.0" ${p.bump === 2.0 ? "selected" : ""}>+100%（强力立刻覆盖）</option>
          </select>
        </div>
        <div class="field span-2">
          <label for="ew-addr">你的自身钱包地址（0 币自转取消时 To=From）</label>
          <input id="ew-addr" type="text" spellcheck="false" value="0x71C7656EC7ab88b098defB751B7401B5f6d8976F">
        </div>
      </div>
      <div class="tool-actions">
        <button type="submit" class="btn btn-primary">实时查询哈希 / 刷新替换单</button>
      </div>
      <p id="ew-st" class="status" role="status" aria-live="polite">${esc(p.scenario_note || "已按本卡单场景预填 Nonce 与建议加价参数。")}</p>
    </form>
    <article id="ew-out" class="tool-result"></article>
  `;

  const out = root.querySelector("#ew-out");
  const st = root.querySelector("#ew-st");

  function renderCalc(rpcHtml = "") {
    const ch = CHAINS[root.querySelector("#ew-chain").value] || CHAINS["6714"];
    const mode = root.querySelector("#ew-mode").value;
    const nonce = Math.max(0, parseInt(root.querySelector("#ew-nonce").value || "0", 10) || 0);
    const oldG = Math.max(0.1, parseFloat(root.querySelector("#ew-gwei").value || "12") || 12);
    const bump = parseFloat(root.querySelector("#ew-bump").value || "1.3") || 1.3;
    const addr = root.querySelector("#ew-addr").value.trim() || "0x你的钱包地址";
    const newG = Number((oldG * bump).toFixed(2));
    const minG = Number((oldG * 1.1).toFixed(2));
    const payload = {
      network: ch.name,
      action: mode === "cancel" ? `0 ${ch.gas} 同 Nonce 自转取消` : "同 Nonce 提价替换加速",
      from: addr,
      to: mode === "cancel" ? addr : "(保持原交易目标合约/收款人不变)",
      value: mode === "cancel" ? "0x0" : "(保持原交易金额不变)",
      nonce,
      gasLimit: mode === "cancel" ? 21000 : "(沿用原交易 Gas Limit)",
      oldGasPrice_gwei: oldG,
      recommendedGasPrice_gwei: newG,
      recommendedGasPrice_hex: "0x" + BigInt(Math.round(newG * 1e9)).toString(16),
      minReplacementRule: `>= ${minG} gwei (+10%)`
    };
    out.dataset.level = "orange";
    out.innerHTML = `
      <div class="tool-result-head"><span>${esc(payload.action)}参数单</span><span>${esc(ch.name)}</span></div>
      <div class="tool-result-body">
        ${rpcHtml}
        <dl class="metric-grid cols-3">
          <div class="metric-box" data-tone="green"><dt>锁定 Nonce 序号</dt><dd>${esc(nonce)}</dd></div>
          <div class="metric-box" data-tone="orange"><dt>推荐新 Gas Price</dt><dd>${esc(newG)} Gwei（+${Math.round((bump - 1) * 100)}%）</dd></div>
          <div class="metric-box"><dt>最低节点替换底线</dt><dd>${esc(minG)} Gwei (+10%)</dd></div>
        </dl>
        <pre class="code-block" id="ew-tx-json">${esc(JSON.stringify(payload, null, 2))}</pre>
        <div class="tool-actions">
          <button type="button" class="btn btn-secondary" data-copy="#ew-tx-json">复制替换参数 JSON</button>
          <a class="btn btn-carbon" href="https://ailgns.dev/?from=txtriage#/scan" target="_blank" rel="noopener">去 ailgns.dev 中文浏览器核验记录 →</a>
        </div>
      </div>
    `;
  }

  root.querySelector("#ew-tx-form").addEventListener("input", () => renderCalc());
  root.querySelector("#ew-tx-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const hash = root.querySelector("#ew-hash").value.trim();
    const warn = looksLikeSecret(hash);
    if (warn) { root.querySelector("#ew-hash").value = ""; st.dataset.level = "red"; st.textContent = warn; return; }
    if (!hash) { renderCalc(); return; }
    if (!isHash(hash)) { st.dataset.level = "red"; st.textContent = "交易哈希格式不对：须为 0x 开头共 66 位十六进制。"; return; }
    const ch = root.querySelector("#ew-chain").value;
    st.dataset.level = "";
    st.textContent = "正在通过官方优先 RPC 查询交易与回执…";
    const [txR, rcR] = await Promise.all([
      rpcCall(ch, "eth_getTransactionByHash", [hash]),
      rpcCall(ch, "eth_getTransactionReceipt", [hash])
    ]);
    if (!txR.ok) {
      st.dataset.level = "orange";
      st.textContent = `RPC 暂不可达（${txR.error}），已保留下方离线参数计算器。`;
      renderCalc();
      return;
    }
    const tx = txR.result;
    const rc = rcR.ok ? rcR.result : null;
    if (tx?.nonce) root.querySelector("#ew-nonce").value = String(Number(toBig(tx.nonce) ?? 0n));
    if (tx?.gasPrice) root.querySelector("#ew-gwei").value = (Number(toBig(tx.gasPrice) ?? 0n) / 1e9).toFixed(2);
    if (tx?.from) root.querySelector("#ew-addr").value = tx.from;
    const summary = !tx
      ? "官方 RPC 未查到该哈希（可能已被驱逐、替换或选错公链）。"
      : !rc
        ? `该交易目前仍在内存池 Pending 排队，Nonce = ${Number(toBig(tx.nonce) ?? 0n)}，已自动回填下方覆盖参数！`
        : (rc.status === "0x1" ? `该交易已确认成功 (Status 0x1，区块 #${Number(toBig(rc.blockNumber) ?? 0n)})，无需取消或重发！` : `该交易已上链但执行失败回滚 (Status 0x0)，已消耗 Gas，代币已回滚。`);
    st.textContent = "链上只读核查完成。";
    renderCalc(`<div class="flag-item" data-tone="${!rc && tx ? "orange" : (rc?.status === "0x1" ? "green" : "yellow")}"><span class="flag-badge">链上实测</span>${esc(summary)}</div>`);
  });

  renderCalc();
}

/* ================================================================== */
/* 3. Revert Dictionary & Hex Decoder Workbench (ER-03 20 实体页)       */
/* ================================================================== */
const PANIC_CODES = {
  "0x01": "assert() 断言失败",
  "0x11": "算术运算上溢或下溢（如无符号减法为负）",
  "0x12": "除以零或对零取模（常见于空流动性池）",
  "0x21": "枚举类型非法转换",
  "0x32": "数组下标越界",
  "0x41": "内存分配超限",
  "0x51": "调用未初始化的内部函数指针"
};

function decodeRevertHex(raw) {
  const s = (raw || "").trim();
  if (!/^0x[0-9a-fA-F]{8,}$/.test(s)) return null;
  const sel = s.slice(0, 10).toLowerCase();
  if (sel === "0x08c379a0") {
    const str = decodeAbiString("0x" + s.slice(10));
    return { kind: "Error(string)", selector: sel, decoded: str || "(空错误文本)", tone: "orange" };
  }
  if (sel === "0x4e487b71" && s.length >= 74) {
    const code = "0x" + BigInt("0x" + s.slice(10, 74)).toString(16).padStart(2, "0");
    return { kind: "Panic(uint256)", selector: sel, decoded: `Panic(${code})：${PANIC_CODES[code] || "Solidity 底层异常"}`, tone: "red" };
  }
  const CUSTOM = {
    "0xfb8f41b2": "ERC20InsufficientAllowance(spender, allowance, needed) · 授权额度不足",
    "0xe450d38c": "ERC20InsufficientBalance(sender, balance, needed) · 代币余额不足",
    "0x118cdaa7": "OwnableUnauthorizedAccount(account) · 调用者非合约管理员 Owner"
  };
  if (CUSTOM[sel]) {
    return { kind: "Solidity Custom Error", selector: sel, decoded: CUSTOM[sel], tone: "orange" };
  }
  return { kind: "未知 4 字节自定义错误", selector: sel, decoded: `自定义错误选择器 ${sel}，建议结合 ailgns.dev 中文浏览器查看合约源码 errors 定义。`, tone: "yellow" };
}

function mountRevert(root, cfg) {
  const p = cfg.preset || {};
  root.innerHTML = `
    <form id="ew-rev-form" novalidate>
      <div class="field-grid">
        <div class="field span-2">
          <label for="ew-rev-in">已预填本报错原文（可直接粘贴你钱包里的真实报错或 0x08c379a0 / 0x4e487b71 Hex）</label>
          <textarea id="ew-rev-in" rows="3" spellcheck="false">${esc(p.raw_error || "")}</textarea>
        </div>
      </div>
      <div class="tool-actions">
        <button type="submit" class="btn btn-primary">解析报错 / 解码 Hex</button>
        ${p.hex_sample ? `<button type="button" id="ew-rev-hex" class="btn btn-secondary">载入本错误 ABI Hex 样本并解码</button>` : ""}
      </div>
      <p id="ew-rev-st" class="status" role="status" aria-live="polite">${esc(p.hint || "本地纯浏览器即时解码，不上传任何数据。")}</p>
    </form>
    <article id="ew-rev-out" class="tool-result"></article>
  `;

  const inp = root.querySelector("#ew-rev-in");
  const out = root.querySelector("#ew-rev-out");
  const st = root.querySelector("#ew-rev-st");

  function analyze() {
    const val = inp.value.trim();
    const warn = looksLikeSecret(val);
    if (warn) { inp.value = ""; st.dataset.level = "red"; st.textContent = warn; return; }
    const hexMatch = val.match(/0x[0-9a-fA-F]{10,}/);
    const decoded = hexMatch ? decodeRevertHex(hexMatch[0]) : null;
    const lo = val.toLowerCase();
    let verdict = `已匹配本档案报错类型「${cfg.short_title}」`;
    let tone = cfg.level || "orange";
    let tips = cfg.steps || [];

    if (lo.includes("insufficient funds")) {
      verdict = "原生 Gas 代币余额不足（Anubis 链为 gasDAI，Polygon 为 POL）";
    } else if (lo.includes("insufficient_output_amount") || decoded?.decoded?.includes("INSUFFICIENT_OUTPUT_AMOUNT")) {
      verdict = "滑点保护触发（价格波动、池子浅或未覆盖 2% 卖出税）";
    } else if (lo.includes("transfer_from_failed") || lo.includes("allowance") || decoded?.selector === "0xfb8f41b2") {
      verdict = "授权额度不足 / 授权未上链 / 代币余额不足";
    } else if (lo.includes("nonce too low")) {
      verdict = "交易 Nonce 已被占用（原交易很可能已成功，先查浏览器防重复转账）";
      tone = "yellow";
    } else if (lo.includes("underpriced")) {
      verdict = "替换出价未达 +10% 门槛或低于网络最低 Gas Price";
    } else if (lo.includes("out of gas")) {
      verdict = "执行中途 Gas Limit 100% 耗尽回滚（需核对同类成功单 Gas 用量）";
    } else if (lo.includes("expired")) {
      verdict = "交易截止时间 deadline 过期（刷新报价并同步设备时钟）";
      tone = "yellow";
    } else if (lo.includes("not the owner") || decoded?.selector === "0x118cdaa7") {
      verdict = "无管理员 onlyOwner 权限（或遭遇恶意封锁散户卖出）";
      tone = "red";
    } else if (decoded?.kind === "Panic(uint256)") {
      verdict = decoded.decoded;
      tone = "red";
    }

    out.dataset.level = tone;
    out.innerHTML = `
      <div class="tool-result-head"><span>本地即时诊断结论</span><span>${decoded ? esc(decoded.kind) : esc(p.error_code || "文本分析")}</span></div>
      <div class="tool-result-body">
        <p><strong>核心判定：</strong>${esc(verdict)}</p>
        ${decoded ? `<div class="flag-item" data-tone="${decoded.tone}"><span class="flag-badge">${esc(decoded.selector)}</span><strong>ABI Hex 解码原文：</strong><code>${esc(decoded.decoded)}</code></div>` : ""}
        <div>
          <h3>快速处置清单</h3>
          <ol>${tips.slice(0, 4).map((t) => `<li>${esc(t)}</li>`).join("")}</ol>
        </div>
        <div class="tool-actions">
          <a class="btn btn-carbon" href="https://ailgns.dev/?from=txtriage#/scan" target="_blank" rel="noopener">去 ailgns.dev 中文浏览器核验回执 →</a>
          <a class="btn btn-secondary" href="/products/etherscan-tx-doctor/">卡单了？去 ER-02 Nonce 加速器</a>
        </div>
      </div>
    `;
  }

  root.querySelector("#ew-rev-hex")?.addEventListener("click", () => {
    inp.value = p.hex_sample;
    analyze();
  });
  root.querySelector("#ew-rev-form").addEventListener("submit", (e) => { e.preventDefault(); analyze(); });
  analyze();
}

/* ================================================================== */
/* 4. GoPlus Honeypot Workbench (ER-04 14 实体页)                      */
/* ================================================================== */
function mountHoneypot(root, cfg) {
  const p = cfg.preset || {};
  root.innerHTML = `
    <form id="ew-gp-form" novalidate>
      <div class="field-grid">
        <div class="field">
          <label for="ew-gp-chain">代币所在网络</label>
          <select id="ew-gp-chain">
            ${Object.entries(CHAINS).map(([k, c]) => `<option value="${k}" ${String(p.chain || "6714") === k ? "selected" : ""}>${esc(c.name)}</option>`).join("")}
          </select>
        </div>
        <div class="field">
          <label for="ew-gp-addr">本档案基准合约地址（已预填）</label>
          <input id="ew-gp-addr" type="text" spellcheck="false" value="${esc(p.address || "")}">
        </div>
        <div class="field span-2">
          <label for="ew-gp-compare">防假币逐位比对器：粘贴你在钱包/DEX 看到的合约地址核验真伪</label>
          <input id="ew-gp-compare" type="text" spellcheck="false" placeholder="粘贴待核对的 0x... 合约地址，立即逐位比对是否与本页基准一致">
        </div>
      </div>
      <div class="tool-actions">
        <button type="submit" class="btn btn-primary">实时只读体检合约（RPC / GoPlus）</button>
      </div>
      <p id="ew-gp-st" class="status" role="status" aria-live="polite">${esc(p.risk_note || "")}</p>
    </form>
    <div id="ew-gp-cmp" style="margin-top:12px"></div>
    <article id="ew-gp-out" class="tool-result"></article>
  `;

  const out = root.querySelector("#ew-gp-out");
  const st = root.querySelector("#ew-gp-st");
  const cmp = root.querySelector("#ew-gp-cmp");

  function updateCompare() {
    const base = root.querySelector("#ew-gp-addr").value.trim().toLowerCase();
    const user = root.querySelector("#ew-gp-compare").value.trim();
    const w = looksLikeSecret(user);
    if (w) { root.querySelector("#ew-gp-compare").value = ""; cmp.innerHTML = `<div class="flag-item" data-tone="red">${esc(w)}</div>`; return; }
    if (!user) { cmp.innerHTML = ""; return; }
    if (!isAddr(user)) { cmp.innerHTML = `<div class="flag-item" data-tone="orange">待比对内容不是合法的 42 位 0x 合约地址。</div>`; return; }
    if (user.toLowerCase() === base) {
      cmp.innerHTML = `<div class="flag-item" data-tone="green"><span class="flag-badge">100% 匹配</span>逐位校验完全一致（${esc(knownName(user))}）。</div>`;
    } else {
      cmp.innerHTML = `<div class="flag-item" data-tone="red"><span class="flag-badge">地址不符 · 高危仿冒警报</span>你粘贴的地址与本页基准地址不匹配！同名代币不同地址 100% 可能是仿冒假币或跨链错地址，请立即停止交互！</div>`;
    }
  }

  function renderBaseline(extraHtml = "", src = "档案基线快照") {
    const isDanger = Boolean(p.honeypot) || cfg.level === "red";
    out.dataset.level = isDanger ? "red" : (cfg.level || "green");
    out.innerHTML = `
      <div class="tool-result-head"><span>${esc(p.symbol || cfg.short_title)} 合约安全指标</span><span>${esc(src)}</span></div>
      <div class="tool-result-body">
        ${extraHtml}
        <dl class="metric-grid">
          <div class="metric-box" data-tone="${p.honeypot ? "red" : "green"}"><dt>蜜罐/禁售特征</dt><dd>${p.honeypot ? "高危风险样本" : "非蜜罐（可正常流转）"}</dd></div>
          <div class="metric-box"><dt>标准精度</dt><dd>${esc(p.decimals ?? 18)} 位</dd></div>
          <div class="metric-box"><dt>买入税</dt><dd>${esc(p.buy_tax || "0%")}</dd></div>
          <div class="metric-box" data-tone="${String(p.sell_tax).includes("99") || String(p.sell_tax).includes("100") || String(p.sell_tax).includes("45") ? "red" : "yellow"}"><dt>卖出税</dt><dd>${esc(p.sell_tax || "0%")}</dd></div>
        </dl>
        <p>${esc(p.risk_note || "")}</p>
        <div class="tool-actions">
          <a class="btn btn-carbon" href="https://ailgns.dev/?from=txtriage#/revoke" target="_blank" rel="noopener">误碰可疑币？去 ailgns.dev 撤权 →</a>
          <a class="btn btn-secondary" href="https://ailgns.dev/?from=txtriage#/scan" target="_blank" rel="noopener">打开中文浏览器查链上余额</a>
        </div>
      </div>
    `;
  }

  root.querySelector("#ew-gp-compare").addEventListener("input", updateCompare);
  root.querySelector("#ew-gp-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const ch = root.querySelector("#ew-gp-chain").value;
    const addr = root.querySelector("#ew-gp-addr").value.trim();
    const w = looksLikeSecret(addr);
    if (w) { root.querySelector("#ew-gp-addr").value = ""; st.dataset.level = "red"; st.textContent = w; return; }
    if (!isAddr(addr)) { st.dataset.level = "red"; st.textContent = "请填写合法 42 位代币合约地址。"; return; }

    st.dataset.level = "";
    if (ch === "6714") {
      st.textContent = "正在通过 Anubis 官方优先 RPC 只读校验合约字节码与精度…";
      const [codeR, decR, symR] = await Promise.all([
        rpcCall("6714", "eth_getCode", [addr, "latest"]),
        rpcCall("6714", "eth_call", [{ to: addr, data: "0x313ce567" }, "latest"]),
        rpcCall("6714", "eth_call", [{ to: addr, data: "0x95d89b41" }, "latest"])
      ]);
      if (!codeR.ok) {
        st.dataset.level = "orange";
        st.textContent = `Anubis RPC 暂不可达（${codeR.error}），已保留离线白名单基线。`;
        return;
      }
      const hasCode = codeR.result && codeR.result !== "0x";
      const dec = decR.ok && decR.result !== "0x" ? Number(toBig(decR.result) ?? 0n) : "未知";
      const sym = symR.ok ? decodeAbiString(symR.result) || "未知" : "未知";
      const host = (() => { try { return new URL(codeR.rpcUrl).host; } catch { return codeR.rpcUrl; } })();
      st.textContent = `Anubis 官方优先 RPC 检测完成（${host}）。`;
      renderBaseline(
        `<div class="flag-item" data-tone="${hasCode ? "green" : "red"}"><span class="flag-badge">链上实测</span>字节码存在：${hasCode ? "是" : "否（非合约地址！）"} · Symbol：${esc(sym)} · Decimals：${esc(dec)} · 白名单：${esc(knownName(addr))}</div>`,
        `Anubis RPC: ${host}`
      );
      return;
    }

    st.textContent = "正在请求免费 GoPlus Token Security 公开接口…";
    try {
      const ctrl = new AbortController();
      const tm = setTimeout(() => ctrl.abort(), 7000);
      const res = await fetch(`https://api.gopluslabs.io/api/v1/token_security/${ch}?contract_addresses=${addr.toLowerCase()}`, { signal: ctrl.signal, credentials: "omit", referrerPolicy: "strict-origin-when-cross-origin" });
      clearTimeout(tm);
      const data = await res.json();
      const info = data?.result?.[addr.toLowerCase()];
      if (!info) {
        st.dataset.level = "orange";
        st.textContent = "GoPlus 暂未收录该地址或该地址为演示占位样本，已保留基线体检单。";
        return;
      }
      st.textContent = "GoPlus 实时数据拉取成功。";
      const hp = info.is_honeypot === "1";
      const open = info.is_open_source === "1";
      const mint = info.is_mintable === "1";
      const proxy = info.is_proxy === "1";
      renderBaseline(
        `<div class="flag-item" data-tone="${hp || !open ? "red" : "green"}"><span class="flag-badge">GoPlus 实时</span>蜜罐：${hp ? "是(极危)" : "否"} · 开源：${open ? "是" : "否"} · 增发：${mint ? "可增发" : "不可"} · 代理：${proxy ? "是" : "否"} · 买税 ${((Number(info.buy_tax || 0)) * 100).toFixed(1)}% / 卖税 ${((Number(info.sell_tax || 0)) * 100).toFixed(1)}%</div>`,
        "GoPlus Token Security Live API"
      );
    } catch {
      st.dataset.level = "orange";
      st.textContent = "当前网络无法直连 GoPlus 接口，已展示本档案基线体检视图。";
    }
  });

  renderBaseline();
}

/* ================================================================== */
/* 5. CertiK 10-Dimension Contract Audit Workbench (ER-05 10 实体页)   */
/* ================================================================== */
const CERTIK_DIMS = [
  ["open", "源码已 100% 开源验证", 15],
  ["owner", "Owner 已放弃或受多签制衡", 12],
  ["proxy", "不可升级，或升级锁进 Timelock", 12],
  ["blacklist", "无单 EOA 随意拉黑散户权限", 10],
  ["mint", "无隐蔽无限增发后门", 12],
  ["tax", "买卖税率写死上限且透明", 10],
  ["pause", "无单人随时封盘暂停开关", 8],
  ["multisig", "管理员配置 >=3/5 多签与 24h+ 时间锁", 8],
  ["audit", "第三方审计报告与链上字节码一致", 7],
  ["lp", "核心流动性已锁仓或销毁", 6]
];

function mountCertik(root, cfg) {
  const p = cfg.preset || {};
  const defaults = p.defaults || {};
  root.innerHTML = `
    <div class="field" style="margin-bottom:14px">
      <label for="ew-ck-name">待审计项目/合约备注（可改成你正在考察的项目名）</label>
      <input id="ew-ck-name" type="text" value="${esc(p.project_name || cfg.short_title)}">
    </div>
    <ul class="audit-list" id="ew-ck-list">
      ${CERTIK_DIMS.map(([k, label, w]) => {
        const cur = defaults[k] || "warn";
        const isFocus = k === p.focus_key;
        return `
          <li class="audit-item" style="${isFocus ? "border-color:var(--red);background:var(--red-wash)" : ""}">
            <div><strong>${esc(label)}${isFocus ? "（本页核心审计聚焦项）" : ""}</strong><span>权重 ${w} 分</span></div>
            <select data-ck-key="${k}" data-ck-weight="${w}">
              <option value="safe" ${cur === "safe" ? "selected" : ""}>安全达标 (满分)</option>
              <option value="warn" ${cur === "warn" ? "selected" : ""}>存疑/部分风险 (半折)</option>
              <option value="danger" ${cur === "danger" ? "selected" : ""}>高危缺陷 (0 分)</option>
            </select>
          </li>
        `;
      }).join("")}
    </ul>
    <article id="ew-ck-out" class="tool-result"></article>
  `;

  const out = root.querySelector("#ew-ck-out");
  const nameInput = root.querySelector("#ew-ck-name");

  function calc() {
    let score = 0;
    const redFlags = [];
    for (const sel of root.querySelectorAll("[data-ck-key]")) {
      const w = Number(sel.dataset.ckWeight || 0);
      const v = sel.value;
      if (v === "safe") score += w;
      else if (v === "warn") score += Math.round(w * 0.45);
      else redFlags.push(sel.closest("li").querySelector("strong").textContent);
    }
    const level = score >= 80 ? "green" : score >= 60 ? "yellow" : score >= 40 ? "orange" : "red";
    const grade = score >= 90 ? "A+" : score >= 80 ? "A" : score >= 65 ? "B" : score >= 45 ? "C" : "D（高危勿重仓）";
    const report = `[TxTriage 合约权限风控单]\n项目：${nameInput.value.trim() || "未命名"}\n得分：${score}/100（评级 ${grade}）\n高危红灯项：${redFlags.length ? redFlags.join("；") : "无"}\n建议：严禁对单 EOA 高危/无时间锁合约保留无限授权，清理入口 https://ailgns.dev/?from=txtriage#/revoke`;
    out.dataset.level = level;
    out.innerHTML = `
      <div class="tool-result-head"><span>10 维权限审计实时得分</span><span>评级 ${esc(grade)}</span></div>
      <div class="tool-result-body">
        <div class="score-head"><span class="score-num">${score} / 100</span><span>发现 ${redFlags.length} 项高危权限缺陷</span></div>
        <div class="score-bar"><div class="score-fill" data-level="${level}" style="width:${score}%"></div></div>
        <pre class="code-block" id="ew-ck-rep">${esc(report)}</pre>
        <div class="tool-actions">
          <button type="button" class="btn btn-secondary" data-copy="#ew-ck-rep">复制风控诊断报告</button>
          <a class="btn btn-carbon" href="https://ailgns.dev/?from=txtriage#/revoke" target="_blank" rel="noopener">去 ailgns.dev 清理高危授权 →</a>
        </div>
      </div>
    `;
  }

  root.addEventListener("change", calc);
  nameInput.addEventListener("input", calc);
  calc();
}

/* ================================================================== */
/* 6. MistTrack Rescue & Bilingual Evidence Workbench (ER-06 12 页)    */
/* ================================================================== */
function mountRescue(root, cfg) {
  const p = cfg.preset || {};
  root.innerHTML = `
    <div class="flag-item" data-tone="red" style="margin-bottom:16px">
      <span class="flag-badge">黄金第一红牌禁令</span>${esc(p.red_alert || "未查明病因前绝不盲目充 Gas，绝不相信私信付费追回！")}
    </div>
    <form id="ew-rs-probe" novalidate style="margin-bottom:18px">
      <div class="field-grid">
        <div class="field">
          <label for="ew-rs-addr">零充值只读探测 Anubis 链上 EIP-7702（输入公开 0x 受害地址）</label>
          <input id="ew-rs-addr" type="text" spellcheck="false" placeholder="0x...（绝不填私钥/助记词）">
        </div>
        <div class="field" style="align-content:end">
          <button type="submit" class="btn btn-primary">只读查 eth_getCode (7702)</button>
        </div>
      </div>
      <p id="ew-rs-st" class="status" role="status" aria-live="polite">通过 Anubis 官方优先 RPC 只读探测账户是否被挂 0xef0100 恶意扫币代码。</p>
    </form>
    <h3 style="margin-bottom:10px">中英双语交易所协查与报案取证单生成器</h3>
    <form id="ew-ev-form" novalidate>
      <div class="field-grid cols-3">
        <div class="field"><label for="ew-ev-chain">涉案公链</label><input id="ew-ev-chain" type="text" value="Anubis Chain (6714) / EVM"></div>
        <div class="field"><label for="ew-ev-loss">被盗币种与数量</label><input id="ew-ev-loss" type="text" value="例如：2,000 LGNS + 500 DAI"></div>
        <div class="field"><label for="ew-ev-time">案发时间</label><input id="ew-ev-time" type="text" value="2027-01-02 UTC+8"></div>
        <div class="field"><label for="ew-ev-v">受害公开地址</label><input id="ew-ev-v" type="text" spellcheck="false" placeholder="0x受害地址"></div>
        <div class="field"><label for="ew-ev-h">黑客接收地址</label><input id="ew-ev-h" type="text" spellcheck="false" placeholder="0x黑客地址"></div>
        <div class="field"><label for="ew-ev-tx">被盗交易哈希</label><input id="ew-ev-tx" type="text" spellcheck="false" placeholder="0x被盗哈希"></div>
      </div>
    </form>
    <pre class="code-block" id="ew-ev-out" style="margin-top:14px"></pre>
    <div class="tool-actions">
      <button type="button" class="btn btn-primary" data-copy="#ew-ev-out">一键复制双语协查取证单</button>
      <a class="btn btn-carbon" href="https://ailgns.dev/?from=txtriage#/rescue-check" target="_blank" rel="noopener">前往 ailgns.dev 排查 EIP-7702 →</a>
    </div>
  `;

  const st = root.querySelector("#ew-rs-st");
  const evOut = root.querySelector("#ew-ev-out");

  function buildEv() {
    const ch = root.querySelector("#ew-ev-chain").value.trim() || "Anubis Chain (6714)";
    const loss = root.querySelector("#ew-ev-loss").value.trim() || "[待补金额]";
    const tm = root.querySelector("#ew-ev-time").value.trim() || "[待补时间]";
    const v = root.querySelector("#ew-ev-v").value.trim() || "[0x受害公开地址]";
    const h = root.querySelector("#ew-ev-h").value.trim() || "[0x黑客地址]";
    const tx = root.querySelector("#ew-ev-tx").value.trim() || "[0x被盗交易哈希]";
    for (const f of [v, h, tx]) {
      const w = looksLikeSecret(f);
      if (w) { st.dataset.level = "red"; st.textContent = w; return; }
    }
    evOut.textContent =
`=== 涉案链上资产被盗协查与冻结请求（中英双语）===
[案型分类] ${p.case_label || cfg.short_title}
[涉案公链 / Chain] ${ch}
[案发时间 / Time] ${tm}
[被盗资产 / Stolen Assets] ${loss}
[受害公开地址 / Victim Address] ${v}
[黑客接收地址 / Attacker Address] ${h}
[被盗交易哈希 / Theft Tx Hash] ${tx}

[English Notice for CEX Compliance / Security Team]
Dear Security & Compliance Team,
My wallet (${v}) suffered an unauthorized asset theft (${p.case_label || "Unauthorized Drain"}) on ${ch} at ${tm}. Stolen assets: ${loss}. Theft Tx: ${tx} -> Attacker: ${h}.
If any traced funds from this attacker address enter your exchange deposit wallets, I kindly request an urgent risk flag / temporary hold pending official law enforcement documentation. Thank you.
(Generated via TxTriage Read-Only Clinic · https://txtriage.org/ · Public tx data only, zero private keys)`;
  }

  root.querySelector("#ew-ev-form").addEventListener("input", buildEv);
  root.querySelector("#ew-rs-probe").addEventListener("submit", async (e) => {
    e.preventDefault();
    const addr = root.querySelector("#ew-rs-addr").value.trim();
    const w = looksLikeSecret(addr);
    if (w) { root.querySelector("#ew-rs-addr").value = ""; st.dataset.level = "red"; st.textContent = w; return; }
    if (!isAddr(addr)) { st.dataset.level = "red"; st.textContent = "请输入合法的 0x 开头 42 位公开钱包地址。"; return; }
    root.querySelector("#ew-ev-v").value = addr;
    buildEv();
    st.dataset.level = "";
    st.textContent = "正在通过 Anubis 官方优先 RPC 只读查 eth_getCode…";
    const r = await rpcCall("6714", "eth_getCode", [addr, "latest"]);
    if (!r.ok) { st.dataset.level = "orange"; st.textContent = `RPC 暂不可达（${r.error}），请直达 ailgns.dev/#/rescue-check 排查。`; return; }
    const code = String(r.result || "0x");
    if (code.toLowerCase().startsWith("0xef0100")) {
      st.dataset.level = "red";
      st.textContent = `红警确诊！该地址存在 EIP-7702 委托代码，受托目标合约为 0x${code.slice(8, 48)}！切勿继续充 gasDAI！`;
    } else if (code === "0x") {
      st.dataset.level = "";
      st.textContent = "检测结果：eth_getCode = 0x（Anubis 链上未发现 EIP-7702 恶意代码委托，请继续排查授权或助记词风险）。";
    } else {
      st.dataset.level = "orange";
      st.textContent = "该地址为智能合约地址（非普通 EOA）。";
    }
  });
  buildEv();
}

/* ================================================================== */
/* 7. TokenSniffer Rug Pull Traffic Matrix Workbench (ER-07 10 页)     */
/* ================================================================== */
function mountRug(root, cfg) {
  const p = cfg.preset || {};
  root.innerHTML = `
    <p class="hint" style="margin-top:0;margin-bottom:14px">已预填「${esc(p.label || cfg.short_title)}」典型跑路数值，可实时改成你正在考察的新币参数做红绿灯比对：</p>
    <form id="ew-rug-form" novalidate>
      <div class="field-grid cols-3">
        <div class="field"><label for="rg-top10">前 10 普通持仓占比 (%)</label><input id="rg-top10" type="number" min="0" max="100" value="${esc(p.top10 ?? 45)}"></div>
        <div class="field"><label for="rg-lplock">LP 锁仓/销毁比例 (%)</label><input id="rg-lplock" type="number" min="0" max="100" value="${esc(p.lplock ?? 10)}"></div>
        <div class="field"><label for="rg-lpdays">LP 剩余锁仓天数</label><input id="rg-lpdays" type="number" min="0" value="${esc(p.lpdays ?? 7)}"></div>
        <div class="field"><label for="rg-buy">买入税 (%)</label><input id="rg-buy" type="number" min="0" max="100" step="0.5" value="${esc(p.buytax ?? 2)}"></div>
        <div class="field"><label for="rg-sell">卖出税 (%)</label><input id="rg-sell" type="number" min="0" max="100" step="0.5" value="${esc(p.selltax ?? 20)}"></div>
        <div class="field"><label for="rg-liq">流动池深度 (USD)</label><input id="rg-liq" type="number" min="0" step="1000" value="${esc(p.liq ?? 15000)}"></div>
        <div class="field"><label for="rg-owner">Owner 权限状态</label>
          <select id="rg-owner">
            <option value="renounced" ${p.owner === "renounced" ? "selected" : ""}>已彻底放弃 (0x0)</option>
            <option value="multisig" ${p.owner === "multisig" ? "selected" : ""}>多签 + Timelock</option>
            <option value="eoa" ${!p.owner || p.owner === "eoa" ? "selected" : ""}>单个人 EOA 掌控</option>
          </select>
        </div>
        <div class="field"><label for="rg-src">合约源码开源验证</label>
          <select id="rg-src">
            <option value="yes" ${p.source !== "no" ? "selected" : ""}>已 100% 开源</option>
            <option value="no" ${p.source === "no" ? "selected" : ""}>未开源黑盒</option>
          </select>
        </div>
      </div>
    </form>
    <article id="ew-rug-out" class="tool-result"></article>
  `;

  const out = root.querySelector("#ew-rug-out");

  function calc() {
    const top10 = Number(root.querySelector("#rg-top10").value || 0);
    const lplock = Number(root.querySelector("#rg-lplock").value || 0);
    const lpdays = Number(root.querySelector("#rg-lpdays").value || 0);
    const buy = Number(root.querySelector("#rg-buy").value || 0);
    const sell = Number(root.querySelector("#rg-sell").value || 0);
    const liq = Number(root.querySelector("#rg-liq").value || 0);
    const owner = root.querySelector("#rg-owner").value;
    const src = root.querySelector("#rg-src").value;

    const rows = [
      { k: "前 10 持仓集中度", v: `${top10}%`, t: top10 >= 35 ? "red" : top10 >= 22 ? "yellow" : "green" },
      { k: "LP 锁仓比例", v: `${lplock}%`, t: lplock < 50 ? "red" : lplock < 85 ? "yellow" : "green" },
      { k: "LP 剩余锁期", v: `${lpdays} 天`, t: lpdays < 30 ? "red" : lpdays < 180 ? "yellow" : "green" },
      { k: "买入 / 卖出税", v: `${buy}% / ${sell}%`, t: sell >= 15 || buy >= 15 ? "red" : sell >= 6 ? "yellow" : "green" },
      { k: "Owner 控制权", v: owner === "renounced" ? "已放弃" : owner === "multisig" ? "多签时间锁" : "单 EOA 高危", t: owner === "eoa" ? "red" : "green" },
      { k: "流动池深度", v: `$${liq.toLocaleString("en-US")}`, t: liq < 20000 ? "red" : liq < 50000 ? "yellow" : "green" },
      { k: "合约源码验证", v: src === "yes" ? "已开源" : "未开源黑盒", t: src === "no" ? "red" : "green" }
    ];
    const reds = rows.filter((r) => r.t === "red").length;
    const yellows = rows.filter((r) => r.t === "yellow").length;
    const safety = Math.max(0, 100 - reds * 22 - yellows * 8);
    const lv = reds >= 2 || sell >= 25 || src === "no" ? "red" : reds === 1 ? "orange" : yellows >= 2 ? "yellow" : "green";
    out.dataset.level = lv;
    out.innerHTML = `
      <div class="tool-result-head"><span>7 维 Rug Pull 跑路红绿灯矩阵</span><span>安全指数 ${safety} / 100</span></div>
      <div class="tool-result-body">
        <div class="score-bar"><div class="score-fill" data-level="${lv}" style="width:${safety}%"></div></div>
        <dl class="metric-grid">
          ${rows.map((r) => `<div class="metric-box" data-tone="${r.t}"><dt>${esc(r.k)}</dt><dd>${esc(r.v)}</dd></div>`).join("")}
        </dl>
        <div class="tool-actions">
          <a class="btn btn-carbon" href="https://ailgns.dev/?from=txtriage#/revoke" target="_blank" rel="noopener">已交互高危盘？立即去 ailgns.dev 撤权 →</a>
        </div>
      </div>
    `;
  }

  root.querySelector("#ew-rug-form").addEventListener("input", calc);
  calc();
}

/* ================================================================== */
/* 8. ScamSniffer Permit & Phishing Inspector (ER-08 12 页)            */
/* ================================================================== */
function mountPermit(root, cfg) {
  const p = cfg.preset || {};
  root.innerHTML = `
    <form id="ew-sig-form" novalidate>
      <div class="field">
        <label for="ew-sig-in">已预填本骗局结构样本（可清空粘贴你收到的真实签名 JSON / 可疑网址 / 地址对进行本地透视）</label>
        <textarea id="ew-sig-in" rows="7" spellcheck="false">${esc(p.sample_text || "")}</textarea>
      </div>
      <div class="tool-actions">
        <button type="submit" class="btn btn-primary">扫描高危钓鱼字段</button>
      </div>
      <p id="ew-sig-st" class="status" role="status" aria-live="polite">${esc(p.hint || "")}</p>
    </form>
    <article id="ew-sig-out" class="tool-result"></article>
  `;

  const inp = root.querySelector("#ew-sig-in");
  const out = root.querySelector("#ew-sig-out");
  const st = root.querySelector("#ew-sig-st");

  function scan() {
    const raw = inp.value.trim();
    const w = looksLikeSecret(raw);
    if (w) { inp.value = ""; st.dataset.level = "red"; st.textContent = w; return; }
    const flags = [];
    const lo = raw.toLowerCase();

    if (/115792089237|146150163733|ffffffffffffffffffffffffffffffff/i.test(raw)) {
      flags.push({ t: "red", b: "无限额度", m: "检测到 MAX_UINT256 或 Permit2 MAX_UINT160 无限代扣数值！" });
    }
    if (/"chain_id"\s*:\s*0|"chainid"\s*:\s*0/i.test(raw) || lo.includes("eip-7702") || lo.includes("delegation")) {
      flags.push({ t: "red", b: "EIP-7702 / 跨链重放", m: "命中 EIP-7702 账户代码委派或 chain_id=0 全 EVM 链通杀重放风险！" });
    }
    if (lo.includes("eth_sign")) {
      flags.push({ t: "red", b: "eth_sign 盲签", m: "检测到高危无前缀 eth_sign 原始哈希签名，签完即可被伪造为盗币交易！" });
    }
    if (lo.includes("permitbatch") || lo.includes("permit2") || lo.includes('"primarytype": "permit"')) {
      flags.push({ t: "red", b: "Permit 离线授权", m: "命中离线 Permit / Permit2 授权签名，0 Gas 即可被黑客拿走链上代扣权！" });
    }
    if (lo.includes("ordercomponents") || lo.includes("seaport") || lo.includes("blur exchange")) {
      flags.push({ t: "red", b: "NFT 零元挂单", m: "检测到 Seaport / Blur 离线挂单报文，核对 consideration 回款与收款地址防零元购！" });
    }
    if (lo.includes("increaseallowance") || lo.includes("0x39509351") || lo.includes("setapprovalforall")) {
      flags.push({ t: "red", b: "高危授权变种", m: "命中 increaseAllowance / setApprovalForAll 绕过告警式全权授权！" });
    }
    if (/[\u0400-\u04FF\u0370-\u03FF]/.test(raw) || lo.includes("xn--")) {
      flags.push({ t: "red", b: "同形异义伪装字符", m: "检测到非英文西里尔/希腊 Unicode 字母或 Punycode (xn--)，100% 属高仿假域名！" });
    }
    if (lo.includes("rpc") && !lo.includes("anubispace.org") && !lo.includes("ailgns.dev")) {
      flags.push({ t: "red", b: "陌生自定义 RPC", m: "发现非官方自定义 RPC URL，恶意节点可伪造假余额并篡改模拟结果！" });
    }
    const addrs = [...new Set(raw.match(/0x[0-9a-fA-F]{40}/g) || [])];
    if (addrs.length >= 2 && lo.includes("poison")) {
      flags.push({ t: "orange", b: "首尾雷同地址投毒", m: `对比发现 ${addrs[0]} 与 ${addrs[1]} 首尾高度雷同但中间字符不同，严禁从历史记录直接复制地址！` });
    }
    if (lo.includes("claim") && (lo.includes("value") || lo.includes("eth"))) {
      flags.push({ t: "red", b: "假 Claim 附带高额转出", m: "良性函数名伪装！确认页 Value 非零会直接把你的原生币转给黑客。" });
    }
    if (lo.includes("sponsored") || lo.includes("ad_url") || lo.includes("rev0ke")) {
      flags.push({ t: "red", b: "搜索假广告伪装", m: "高仿赞助商置顶广告域名，请关闭并使用个人收藏书签直达正规站！" });
    }
    if (!flags.length) {
      flags.push({ t: "yellow", b: "人工复核", m: "未匹配固定红警模式，仍请逐项核对 domain.verifyingContract、spender、收款人与金额后再签名。" });
    }

    const level = flags.some((f) => f.t === "red") ? "red" : flags.some((f) => f.t === "orange") ? "orange" : "yellow";
    out.dataset.level = level;
    out.innerHTML = `
      <div class="tool-result-head"><span>本地危险字段透视结果</span><span>命中 ${flags.length} 条风控提示</span></div>
      <div class="tool-result-body">
        <ul class="flag-list">
          ${flags.map((f) => `<li class="flag-item" data-tone="${f.t}"><span class="flag-badge">${esc(f.b)}</span>${esc(f.m)}</li>`).join("")}
        </ul>
        <div class="tool-actions">
          <a class="btn btn-carbon" href="https://ailgns.dev/?from=txtriage#/rescue-check" target="_blank" rel="noopener">怀疑已误签？立刻去 ailgns.dev 查 7702 →</a>
          <a class="btn btn-secondary" href="https://ailgns.dev/?from=txtriage#/revoke" target="_blank" rel="noopener">去授权撤销中心归零</a>
        </div>
      </div>
    `;
  }

  root.querySelector("#ew-sig-form").addEventListener("submit", (e) => { e.preventDefault(); scan(); });
  inp.addEventListener("input", scan);
  scan();
}

/* ================================================================== */
/* 9. De.Fi Wallet Score & 7702 Probe Workbench (ER-09 10 页)          */
/* ================================================================== */
const WALLET_HABITS = [
  ["h_offline", "助记词 100% 离线手写/钢板保存，从未截屏拍照", 18],
  ["h_no_cloud", "助记词从未存入微信收藏、备忘录、网盘或发给自己", 14],
  ["h_hw", "大额资产（>$5,000）使用硬件冷钱包或 2/3 多签隔离", 16],
  ["h_split", "金库储蓄号与日常交互/空投炮灰号采用独立助记词隔离", 14],
  ["h_revoke", "按需精确授权，每月去 ailgns.dev/#/revoke 清零旧授权", 12],
  ["h_7702", "定期用公开地址只读查 eth_getCode 确认无 0xef0100 委托", 10],
  ["h_sim", "开启交易模拟预演，大额交互逐位核对收款与合约尾号", 8],
  ["h_bookmark", "常用 Web3 网址全走个人书签与纯净浏览器 Profile，不点广告", 8]
];

function mountWallet(root, cfg) {
  const p = cfg.preset || {};
  const checkedSet = new Set(p.checked || []);
  root.innerHTML = `
    <p class="hint" style="margin-top:0;margin-bottom:14px">${esc(p.plan_note || "")}</p>
    <form id="ew-ws-probe" novalidate style="margin-bottom:16px">
      <div class="field-grid">
        <div class="field">
          <label for="ew-ws-addr">可选：输入 Anubis 公开 0x 地址执行只读 7702 与余额体检</label>
          <input id="ew-ws-addr" type="text" spellcheck="false" placeholder="0x...（纯只读查询，不连钱包）">
        </div>
        <div class="field" style="align-content:end">
          <button type="submit" class="btn btn-primary">官方优先 RPC 实时体检</button>
        </div>
      </div>
      <p id="ew-ws-st" class="status" role="status" aria-live="polite">通过 Anubis 官方优先 RPC 检测 eth_getCode (0xef0100)、gasDAI 与 Nonce。</p>
    </form>
    <div id="ew-ws-habits" class="audit-list">
      ${WALLET_HABITS.map(([k, txt, w]) => `
        <label class="check-item" style="${k === p.focus_habit ? "border-color:var(--carbon);background:var(--carbon-wash)" : ""}">
          <input type="checkbox" data-wh-key="${k}" data-wh-w="${w}" ${checkedSet.has(k) ? "checked" : ""}>
          <span><strong>${esc(txt)}</strong>${k === p.focus_habit ? " ·（本方案核心强化项）" : ""}（+${w} 分）</span>
        </label>
      `).join("")}
    </div>
    <article id="ew-ws-out" class="tool-result"></article>
  `;

  const st = root.querySelector("#ew-ws-st");
  const out = root.querySelector("#ew-ws-out");
  let chainPenalty = 0;
  let chainBanner = "";

  function renderScore() {
    let score = 0;
    for (const cb of root.querySelectorAll("[data-wh-key]")) {
      if (cb.checked) score += Number(cb.dataset.whW || 0);
    }
    score = Math.max(0, score - chainPenalty);
    const lv = score >= 85 ? "green" : score >= 65 ? "yellow" : score >= 45 ? "orange" : "red";
    const rank = score >= 90 ? "S 级（金库防线）" : score >= 78 ? "A 级（稳健）" : score >= 60 ? "B 级（存在短板）" : score >= 40 ? "C 级（风险偏高）" : "D 级（极危）";
    out.dataset.level = lv;
    out.innerHTML = `
      <div class="tool-result-head"><span>钱包综合安全健康等级</span><span>${esc(rank)}</span></div>
      <div class="tool-result-body">
        ${chainBanner}
        <div class="score-head"><span class="score-num">${score} / 100</span><span>继续勾选落地习惯，观察等级实时跃升</span></div>
        <div class="score-bar"><div class="score-fill" data-level="${lv}" style="width:${score}%"></div></div>
        <div class="tool-actions">
          <a class="btn btn-carbon" href="https://ailgns.dev/?from=txtriage#/revoke" target="_blank" rel="noopener">前往 ailgns.dev 清理冗余授权 →</a>
          <a class="btn btn-secondary" href="https://ailgns.dev/?from=txtriage#/rescue-check" target="_blank" rel="noopener">核验 EIP-7702 委托</a>
        </div>
      </div>
    `;
  }

  root.querySelector("#ew-ws-habits").addEventListener("change", renderScore);
  root.querySelector("#ew-ws-probe").addEventListener("submit", async (e) => {
    e.preventDefault();
    const addr = root.querySelector("#ew-ws-addr").value.trim();
    const w = looksLikeSecret(addr);
    if (w) { root.querySelector("#ew-ws-addr").value = ""; st.dataset.level = "red"; st.textContent = w; return; }
    if (!isAddr(addr)) { st.dataset.level = "red"; st.textContent = "请输入合法的 42 位公开 0x 钱包地址。"; return; }
    st.dataset.level = "";
    st.textContent = "正在连接 Anubis 官方优先 RPC 只读探测…";
    const [cR, bR, nR] = await Promise.all([
      rpcCall("6714", "eth_getCode", [addr, "latest"]),
      rpcCall("6714", "eth_getBalance", [addr, "latest"]),
      rpcCall("6714", "eth_getTransactionCount", [addr, "latest"])
    ]);
    if (!cR.ok) { st.dataset.level = "orange"; st.textContent = `RPC 暂不可达（${cR.error}），已保留下方习惯自评。`; return; }
    const code = String(cR.result || "0x");
    const bal = bR.ok ? fmtUnits(toBig(bR.result) ?? 0n, 18, 4) : "未知";
    const non = nR.ok ? Number(toBig(nR.result) ?? 0n) : "未知";
    const is7702 = code.toLowerCase().startsWith("0xef0100");
    chainPenalty = is7702 ? 60 : 0;
    const host = (() => { try { return new URL(cR.rpcUrl).host; } catch { return cR.rpcUrl; } })();
    chainBanner = `<div class="flag-item" data-tone="${is7702 ? "red" : "green"}"><span class="flag-badge">${esc(host)}</span>eth_getCode：${is7702 ? `发现 EIP-7702 委托 0x${code.slice(8, 48)}（-60 分红警！）` : "0x（纯净 EOA）"} · gasDAI：${esc(bal)} · 历史 Nonce：${esc(non)}</div>`;
    st.textContent = "链上只读探针完成。";
    renderScore();
  });

  renderScore();
}

/* ================================================================== */
/* 10. Phalcon Calldata & Multicall Decoder Workbench (ER-10 10 页)    */
/* ================================================================== */
function slotWord(body, i) {
  return body.slice(i * 64, (i + 1) * 64);
}
function slotAddr(word) {
  return word && word.length === 64 ? "0x" + word.slice(24) : "无效地址";
}

function decodeCalldata(rawHex, decimals = 18, depth = 0) {
  const s = (rawHex || "").trim().replace(/\s+/g, "");
  if (!/^0x[0-9a-fA-F]{8,}$/.test(s)) {
    return { ok: false, error: "请输入合法的 0x 开头十六进制 Calldata（至少 10 位字符）。" };
  }
  const sel = s.slice(0, 10).toLowerCase();
  const body = s.slice(10).toLowerCase();

  if (sel === "0x095ea7b3" && body.length >= 128) {
    const sp = slotAddr(slotWord(body, 0));
    const amt = BigInt("0x" + slotWord(body, 1));
    const unlim = amt >= UNLIM_CUTOFF;
    return {
      ok: true, level: unlim ? "red" : "orange", selector: sel,
      zh: "ERC-20 授权 (approve)", sig: "approve(address spender, uint256 amount)",
      summary: unlim ? "警告：正在授予 Spender 无限额代币代扣权（MAX_UINT256）！" : (amt === 0n ? "标准撤销授权交易（将额度归零）。" : "授予有限额代币代扣权。"),
      params: [
        { k: "被授权 Spender", v: `${sp}（${knownName(sp)}）`, t: unlim ? "red" : "yellow" },
        { k: "授权数量", v: unlim ? "无限额 (≈ 2^256 - 1)" : `${fmtUnits(amt, decimals)}（按 ${decimals} 位精度）`, t: unlim ? "red" : (amt === 0n ? "green" : "orange") }
      ]
    };
  }
  if (sel === "0xa9059cbb" && body.length >= 128) {
    const to = slotAddr(slotWord(body, 0));
    const amt = BigInt("0x" + slotWord(body, 1));
    return {
      ok: true, level: "green", selector: sel,
      zh: "ERC-20 直接转账 (transfer)", sig: "transfer(address to, uint256 amount)",
      summary: "直接从发币方账户将代币转给目标收款地址。",
      params: [
        { k: "收款地址 to", v: `${to}（${knownName(to)}）`, t: "green" },
        { k: "转账数量", v: `${fmtUnits(amt, decimals)}（按 ${decimals} 位精度）`, t: "green" }
      ]
    };
  }
  if (sel === "0x23b872dd" && body.length >= 192) {
    const from = slotAddr(slotWord(body, 0));
    const to = slotAddr(slotWord(body, 1));
    const amt = BigInt("0x" + slotWord(body, 2));
    return {
      ok: true, level: "orange", selector: sel,
      zh: "授权代扣划转 (transferFrom)", sig: "transferFrom(address from, address to, uint256 amount)",
      summary: "使用已授予的 allowance 额度，将 from 地址的代币划转给 to（常用于 OTC 托管结算、DEX 扣币或钓鱼抽币）。",
      params: [
        { k: "被扣款方 from", v: `${from}（${knownName(from)}）`, t: "orange" },
        { k: "接收方 to", v: `${to}（${knownName(to)}）`, t: "yellow" },
        { k: "划转数量", v: `${fmtUnits(amt, decimals)}（按 ${decimals} 位精度）`, t: "orange" }
      ]
    };
  }
  if (sel === "0xa22cb465" && body.length >= 128) {
    const op = slotAddr(slotWord(body, 0));
    const app = BigInt("0x" + slotWord(body, 1)) > 0n;
    return {
      ok: true, level: app ? "red" : "green", selector: sel,
      zh: "NFT 全系列授权 (setApprovalForAll)", sig: "setApprovalForAll(address operator, bool approved)",
      summary: app ? "红警：正在把整套 NFT 系列的全权划转交由 Operator！" : "安全：撤销该 Operator 的 NFT 全系列授权。",
      params: [
        { k: "操作方 Operator", v: `${op}（${knownName(op)}）`, t: app ? "red" : "green" },
        { k: "开启状态", v: app ? "TRUE（高危全权开启）" : "FALSE（已安全关闭）", t: app ? "red" : "green" }
      ]
    };
  }
  if (sel === "0x5c11d795" && body.length >= 320) {
    const amtIn = BigInt("0x" + slotWord(body, 0));
    const amtMin = BigInt("0x" + slotWord(body, 1));
    const to = slotAddr(slotWord(body, 3));
    const ddl = Number(BigInt("0x" + slotWord(body, 4)));
    const pathOff = Number(BigInt("0x" + slotWord(body, 2))) * 2;
    const hops = [];
    if (pathOff + 64 <= body.length) {
      const len = Math.min(8, Number(BigInt("0x" + body.slice(pathOff, pathOff + 64))));
      for (let i = 0; i < len; i++) {
        const w = body.slice(pathOff + 64 + i * 64, pathOff + 128 + i * 64);
        if (w.length === 64) {
          const a = slotAddr(w);
          hops.push(`${a} (${knownName(a)})`);
        }
      }
    }
    return {
      ok: true, level: amtMin === 0n ? "red" : "yellow", selector: sel,
      zh: "含税代币 DEX 兑换", sig: "swapExactTokensForTokensSupportingFeeOnTransferTokens(...)",
      summary: amtMin === 0n ? "红警：最低到手量 amountOutMin 为 0，极易遭三明治夹子攻击！" : "支持转账税/卖出税（如 gLGNS 2% 税）的标准 AMM 多跳兑换。",
      params: [
        { k: "卖出数量 amountIn", v: `${fmtUnits(amtIn, decimals)}（按 ${decimals} 位精度）`, t: "yellow" },
        { k: "最低到手 amountOutMin", v: `${fmtUnits(amtMin, decimals)}${amtMin === 0n ? "（危险：零滑点保护！）" : ""}`, t: amtMin === 0n ? "red" : "green" },
        { k: "收币地址 to", v: `${to}（务必确认为你自己地址！）`, t: "orange" },
        { k: "截止时间 deadline", v: `${new Date(ddl * 1000).toLocaleString("zh-CN", { hour12: false })} (Unix ${ddl})`, t: "yellow" },
        { k: "兑换路径 Path", v: hops.length ? hops.join(" → ") : "动态路径", t: "green" }
      ]
    };
  }
  if (sel === "0xac9650d8" && depth < 2) {
    const subCalls = [];
    try {
      const arrOff = Number(BigInt("0x" + slotWord(body, 0))) * 2;
      const count = Math.min(10, Number(BigInt("0x" + body.slice(arrOff, arrOff + 64))));
      const base = arrOff + 64;
      for (let i = 0; i < count; i++) {
        const rel = Number(BigInt("0x" + body.slice(base + i * 64, base + (i + 1) * 64))) * 2;
        const pos = base + rel;
        const byteLen = Number(BigInt("0x" + body.slice(pos, pos + 64)));
        const subHex = "0x" + body.slice(pos + 64, pos + 64 + byteLen * 2);
        subCalls.push(decodeCalldata(subHex, decimals, depth + 1));
      }
    } catch { /* ignore */ }
    return {
      ok: true, level: subCalls.some((c) => c.level === "red") ? "red" : "orange", selector: sel,
      zh: `批量嵌套调用 multicall（共 ${subCalls.length} 条子调用）`, sig: "multicall(bytes[] data)",
      summary: "在一笔交易内连续执行多条子调用，已为你逐层递归剥开内部隐藏调用！",
      params: [{ k: "内部子调用数量", v: `${subCalls.length} 条`, t: "orange" }],
      subCalls
    };
  }
  if (sel === "0xab9c4b5d" && body.length >= 192) {
    const rec = slotAddr(slotWord(body, 0));
    const asset = slotAddr(slotWord(body, 1));
    const amt = BigInt("0x" + slotWord(body, 2));
    return {
      ok: true, level: "orange", selector: sel,
      zh: "闪电贷调用 (flashLoanSimple)", sig: "flashLoanSimple(address receiver, address asset, uint256 amount, bytes, uint16)",
      summary: "单区块无抵押借贷回调模板，须在同一笔交易尾声归还本息，否则整体回滚。",
      params: [
        { k: "回调合约 receiver", v: rec, t: "orange" },
        { k: "借入资产 asset", v: `${asset}（${knownName(asset)}）`, t: "yellow" },
        { k: "借入数量 amount", v: `${fmtUnits(amt, decimals)}（按 ${decimals} 位精度）`, t: "orange" }
      ]
    };
  }
  if (sel === "0xb6b55f25" && body.length >= 64) {
    const amt = BigInt("0x" + slotWord(body, 0));
    return {
      ok: true, level: "yellow", selector: sel,
      zh: "桥接/金库存入 (deposit)", sig: "deposit(uint256 amount)",
      summary: "向托管池或跨链桥金库存入指定数量代币，签名前务必核对外层 To 是否为官方白名单合约。",
      params: [{ k: "存入数量 amount", v: `${fmtUnits(amt, decimals)}（按 ${decimals} 位精度）`, t: "yellow" }]
    };
  }
  if (sel === "0x42966c68" && body.length >= 64) {
    const amt = BigInt("0x" + slotWord(body, 0));
    return {
      ok: true, level: "yellow", selector: sel,
      zh: "代币销毁 (burn)", sig: "burn(uint256 amount)",
      summary: "销毁指定数量代币（若为 Polygon gLGNS 销毁网关，须确认精度为 9 位且数量 >= 500 LGNS）。",
      params: [{ k: "销毁数量 amount", v: `${fmtUnits(amt, decimals)}（按 ${decimals} 位精度）`, t: "orange" }]
    };
  }
  if (sel === "0x51945447" && body.length >= 192) {
    const target = slotAddr(slotWord(body, 0));
    const val = BigInt("0x" + slotWord(body, 1));
    return {
      ok: true, level: "red", selector: sel,
      zh: "代理/7702 批量执行 (execute)", sig: "execute(address target, uint256 value, bytes data)",
      summary: "高危代理/EIP-7702 委托执行入口：以你的账户上下文直接调用目标合约并可转发资产！",
      params: [
        { k: "执行目标 target", v: `${target}（${knownName(target)}）`, t: "red" },
        { k: "附带原生币 value", v: `${fmtUnits(val, 18)} 原生币`, t: "orange" }
      ]
    };
  }
  if (sel === "0x1688f0b9" && body.length >= 128) {
    const salt = "0x" + slotWord(body, 1);
    return {
      ok: true, level: "red", selector: sel,
      zh: "CREATE2 确定性部署调用", sig: "deployCreate2(address, bytes32 salt, bytes initCode)",
      summary: "通过确定性 salt 在预计算地址部署新合约。警惕钓鱼团伙诱骗你先给空白预计算地址授权，再用 CREATE2 瞬间部署抽币合约！",
      params: [{ k: "部署盐值 Salt", v: salt, t: "orange" }]
    };
  }
  return {
    ok: true, level: "yellow", selector: sel,
    zh: `通用合约调用（Selector ${sel}）`, sig: `${sel}(...)`,
    summary: `共解析出 ${Math.floor(body.length / 64)} 个 32 字节参数槽，可结合 ailgns.dev 中文浏览器查看目标合约完整 ABI 源码。`,
    params: Array.from({ length: Math.min(4, Math.floor(body.length / 64)) }, (_, i) => ({
      k: `参数槽 #${i + 1}`, v: "0x" + slotWord(body, i), t: "yellow"
    }))
  };
}

function mountPhalcon(root, cfg) {
  const p = cfg.preset || {};
  root.innerHTML = `
    <p class="hint" style="margin-top:0;margin-bottom:12px">已预填「${esc(p.template_name || cfg.short_title)}」真实结构十六进制 Calldata，可替换粘贴任意 0x Input Data 实时拆解：</p>
    <form id="ew-cd-form" novalidate>
      <div class="field-grid">
        <div class="field span-2">
          <label for="ew-cd-in">原始 Calldata / Input Data（0x 开头十六进制）</label>
          <textarea id="ew-cd-in" rows="4" spellcheck="false">${esc(p.hex || "")}</textarea>
        </div>
        <div class="field">
          <label for="ew-cd-dec">金额换算精度（Decimals）</label>
          <select id="ew-cd-dec">
            <option value="9" ${String(p.decimals) === "9" ? "selected" : ""}>9 位（LGNS 专用）</option>
            <option value="18" ${String(p.decimals || "18") === "18" ? "selected" : ""}>18 位（AiLGNS / gLGNS / DAI / 通用）</option>
            <option value="6" ${String(p.decimals) === "6" ? "selected" : ""}>6 位（USDT / USDC）</option>
            <option value="8" ${String(p.decimals) === "8" ? "selected" : ""}>8 位（WBTC）</option>
          </select>
        </div>
        <div class="field" style="align-content:end">
          <button type="submit" class="btn btn-primary">中文拆解 Calldata</button>
        </div>
      </div>
    </form>
    <article id="ew-cd-out" class="tool-result"></article>
  `;

  const inp = root.querySelector("#ew-cd-in");
  const decSel = root.querySelector("#ew-cd-dec");
  const out = root.querySelector("#ew-cd-out");

  function run() {
    const raw = inp.value.trim();
    const w = looksLikeSecret(raw);
    if (w) { inp.value = ""; out.dataset.level = "red"; out.innerHTML = `<div class="tool-result-head"><span>本地安全拦截</span><span>高危</span></div><div class="tool-result-body"><p>${esc(w)}</p></div>`; return; }
    const res = decodeCalldata(raw, Number(decSel.value || 18));
    if (!res.ok) {
      out.dataset.level = "red";
      out.innerHTML = `<div class="tool-result-head"><span>格式核验失败</span><span>请检查 0x 十六进制</span></div><div class="tool-result-body"><p>${esc(res.error)}</p></div>`;
      return;
    }
    const subHtml = res.subCalls?.length
      ? `<div><h3>内部嵌套子调用逐条拆解</h3>${res.subCalls.map((sub, i) => `
          <div class="flag-item" data-tone="${sub.level || "yellow"}" style="margin-top:8px">
            <p><span class="flag-badge">子调用 #${i + 1}</span><strong>${esc(sub.zh)}</strong> <code>${esc(sub.sig)}</code></p>
            <ul>${(sub.params || []).map((x) => `<li><strong>${esc(x.k)}：</strong>${esc(x.v)}</li>`).join("")}</ul>
          </div>
        `).join("")}</div>`
      : "";
    out.dataset.level = res.level;
    out.innerHTML = `
      <div class="tool-result-head"><span>${esc(res.zh)}</span><span>Selector ${esc(res.selector)}</span></div>
      <div class="tool-result-body">
        <p><strong>标准签名：</strong><code>${esc(res.sig)}</code></p>
        <p>${esc(res.summary)}</p>
        <ul class="flag-list">
          ${res.params.map((x) => `<li class="flag-item" data-tone="${x.t || "yellow"}"><span class="flag-badge">${esc(x.k)}</span>${esc(x.v)}</li>`).join("")}
        </ul>
        ${subHtml}
        <div class="tool-actions">
          <a class="btn btn-carbon" href="https://ailgns.dev/?from=txtriage#/scan" target="_blank" rel="noopener">前往 ailgns.dev 中文浏览器交叉核验 →</a>
        </div>
      </div>
    `;
  }

  root.querySelector("#ew-cd-form").addEventListener("submit", (e) => { e.preventDefault(); run(); });
  decSel.addEventListener("change", run);
  run();
}

/* ================================================================== */
/* 启动挂接                                                            */
/* ================================================================== */
const cfgEl = document.getElementById("entity-config");
const rootEl = document.getElementById("entity-workbench");

if (cfgEl && rootEl) {
  try {
    const cfg = JSON.parse(cfgEl.textContent || "{}");
    const MOUNTS = {
      revoke: mountRevoke,
      txdoctor: mountTxDoctor,
      revert: mountRevert,
      honeypot: mountHoneypot,
      certik: mountCertik,
      rescue: mountRescue,
      rug: mountRug,
      permit: mountPermit,
      wallet: mountWallet,
      phalcon: mountPhalcon
    };
    const fn = MOUNTS[cfg.workbench];
    if (fn) fn(rootEl, cfg);
  } catch (err) {
    rootEl.innerHTML = `<p class="status" data-level="red">急诊器初始化异常：${esc(err?.message || err)}</p>`;
  }
}
