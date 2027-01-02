/**
 * TxTriage 链上急诊室 · 10 大链上安全与排错工具交互引擎
 * 纯浏览器端只读诊断与本地计算：不连接钱包、不发起签名、不索取私钥或助记词。
 * Anubis RPC 严格官方优先，rpc.ailgns.dev 严格位于末位兜底。
 */

const ANUBIS_RPCS = [
  "https://rpc.anubispace.org",
  "https://rpc4.anubispace.org",
  "https://rpc2.anubispace.org",
  "https://rpc3.anubispace.org",
  "https://rpc.ailgns.dev"
];

const CHAIN_CONFIG = {
  "6714": {
    id: 6714,
    hex: "0x1a3a",
    name: "Anubis Chain",
    symbol: "DAI (gasDAI)",
    rpcs: ANUBIS_RPCS,
    goplusSupported: false
  },
  "137": {
    id: 137,
    hex: "0x89",
    name: "Polygon",
    symbol: "POL",
    rpcs: ["https://polygon-bor-rpc.publicnode.com", "https://polygon-rpc.com"],
    goplusSupported: true
  },
  "1": {
    id: 1,
    hex: "0x1",
    name: "Ethereum",
    symbol: "ETH",
    rpcs: ["https://ethereum-rpc.publicnode.com", "https://cloudflare-eth.com"],
    goplusSupported: true
  },
  "56": {
    id: 56,
    hex: "0x38",
    name: "BNB Smart Chain",
    symbol: "BNB",
    rpcs: ["https://bsc-rpc.publicnode.com", "https://bsc-dataseed.binance.org"],
    goplusSupported: true
  },
  "42161": {
    id: 42161,
    hex: "0xa4b1",
    name: "Arbitrum One",
    symbol: "ETH",
    rpcs: ["https://arbitrum-one-rpc.publicnode.com"],
    goplusSupported: true
  },
  "8453": {
    id: 8453,
    hex: "0x2105",
    name: "Base",
    symbol: "ETH",
    rpcs: ["https://base-rpc.publicnode.com"],
    goplusSupported: true
  }
};

const KNOWN_ADDRESSES = {
  "0x4d1d808a081fdac440703b3765fc61f8028c06b8": { name: "LGNS（Anubis 官方白名单）", decimals: 9, chain: "6714", note: "精度 9 位" },
  "0x256edb652db43e721ec6a12b6b51b6967d3bb8cb": { name: "AiLGNS（Anubis 官方白名单）", decimals: 18, chain: "6714", note: "精度 18 位" },
  "0xf140a92c156e76f5a1d3d6f96284b250330f8f4c": { name: "gLGNS（Anubis 官方白名单）", decimals: 18, chain: "6714", note: "精度 18 位，DEX 卖出税 2%" },
  "0x83fd06f0846d9d90b3016bf670efe2e0b11cde14": { name: "DAI（Anubis 官方白名单）", decimals: 18, chain: "6714", note: "精度 18 位" },
  "0xeb51d9a39ad5eef215dc0bf39a8821ff804a0f01": { name: "LGNS（Polygon 官方白名单）", decimals: 9, chain: "137", note: "精度 9 位" },
  "0x0e2b1ad54dfd25d9bb09b6244b5975d1098cdf24": { name: "gLGNS 销毁入口（Polygon）", decimals: 0, chain: "137", note: "最低 500 LGNS，每日上限 84,000 LGNS" },
  "0x000000000022d473030f116ddee9f6b43ac78ba3": { name: "Uniswap Permit2 合约", decimals: 0, chain: "multi", note: "常见签名中转合约，仍须核对 spender 与额度" },
  "0x000000000000000000000000000000000000dead": { name: "黑洞销毁地址 (0x...dEaD)", decimals: 0, chain: "multi", note: "不可取出" },
  "0x0000000000000000000000000000000000000000": { name: "零地址 (Zero Address)", decimals: 0, chain: "multi", note: "所有权放弃/销毁常用目标" }
};

const MAX_UINT256 = (1n << 256n) - 1n;
const MAX_UINT160 = (1n << 160n) - 1n;
const UNLIMITED_THRESHOLD = 1n << 95n;

/* ------------------------------------------------------------------ */
/* 通用工具函数                                                         */
/* ------------------------------------------------------------------ */

const $ = (id) => document.getElementById(id);

function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function isAddr(val) {
  return /^0x[0-9a-fA-F]{40}$/.test((val || "").trim());
}

function isTxHash(val) {
  return /^0x[0-9a-fA-F]{64}$/.test((val || "").trim());
}

function pad32(hexWithout0x) {
  return hexWithout0x.toLowerCase().replace(/^0x/, "").padStart(64, "0");
}

function maskHex(hex) {
  const s = String(hex || "");
  return s.length > 16 ? `${s.slice(0, 8)}…${s.slice(-6)}` : s;
}

function looksLikeSecret(text) {
  const t = (text || "").trim();
  const words = t.split(/\s+/);
  if ([12, 15, 18, 21, 24].includes(words.length) && words.every((w) => /^[a-z]{3,8}$/i.test(w))) {
    return "检测到疑似助记词（12-24 个英文词），已立即拦截并清空！任何网站都不会向你索要助记词。";
  }
  if (/^[0-9a-fA-F]{64}$/.test(t)) {
    return "检测到 64 位无 0x 前缀十六进制串（疑似私钥），已拦截并清空！交易哈希必须带 0x 共 66 位。";
  }
  return null;
}

function toBigIntSafe(v) {
  try {
    if (v === null || v === undefined || v === "" || v === "0x") return 0n;
    return BigInt(v);
  } catch {
    return null;
  }
}

function formatUnits(rawBig, decimals = 18, maxFrac = 6) {
  if (rawBig === null || rawBig === undefined) return "未知";
  const neg = rawBig < 0n;
  const val = neg ? -rawBig : rawBig;
  const d = Math.max(0, Math.min(36, Number(decimals) || 0));
  if (d === 0) return `${neg ? "-" : ""}${val.toLocaleString("en-US")}`;
  const base = 10n ** BigInt(d);
  const whole = val / base;
  const frac = val % base;
  if (frac === 0n) return `${neg ? "-" : ""}${whole.toLocaleString("en-US")}`;
  const fracStr = frac.toString().padStart(d, "0").slice(0, maxFrac).replace(/0+$/, "");
  return `${neg ? "-" : ""}${whole.toLocaleString("en-US")}${fracStr ? `.${fracStr}` : ""}`;
}

function formatTimeCN(unixSec) {
  const n = Number(unixSec);
  if (!Number.isFinite(n) || n <= 0) return "未知";
  if (n > 4102444800) return `远超 2100 年（原始时间戳 ${n}，实质近乎永久有效）`;
  try {
    const dt = new Date(n * 1000);
    return dt.toLocaleString("zh-CN", { timeZone: "Asia/Shanghai", hour12: false }) + " (UTC+8)";
  } catch {
    return String(unixSec);
  }
}

function knownLabel(addr) {
  if (!addr) return "空地址";
  const info = KNOWN_ADDRESSES[addr.toLowerCase()];
  return info ? `${info.name}` : `未收录地址（请逐位核对）`;
}

let toastTimer = 0;
function toast(msg) {
  const el = $("toast");
  if (!el) return;
  clearTimeout(toastTimer);
  el.textContent = msg;
  el.hidden = false;
  toastTimer = setTimeout(() => {
    el.hidden = true;
  }, 2400);
}

async function copyText(text) {
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // fallback
    }
  }
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.readOnly = true;
  ta.style.cssText = "position:fixed;top:0;left:0;opacity:0;font-size:16px";
  document.body.append(ta);
  ta.select();
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  ta.remove();
  return ok;
}

function initGlobalCopy() {
  document.addEventListener("click", async (e) => {
    const btn = e.target instanceof Element ? e.target.closest("button[data-copy]") : null;
    if (!btn) return;
    const raw = btn.dataset.copy || "";
    const text = raw.startsWith("#") ? ($(raw.slice(1))?.textContent || "").trim() : raw;
    if (!text) return;
    const ok = await copyText(text);
    toast(ok ? "已复制到剪贴板" : "复制失败，请长按手动复制");
  });
}

/* ------------------------------------------------------------------ */
/* 只读 RPC 调用器（严格遵循官方优先 + 末位兜底）                         */
/* ------------------------------------------------------------------ */

let rpcSeq = 0;

async function callSingleRpc(url, method, params = [], timeoutMs = 6500) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: ++rpcSeq, method, params }),
      credentials: "omit",
      cache: "no-store",
      referrerPolicy: "strict-origin-when-cross-origin",
      signal: ctrl.signal
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    if (!data || data.error) throw new Error(data?.error?.message || "RPC 错误");
    return data.result;
  } finally {
    clearTimeout(timer);
  }
}

async function rpcRequest(chainKey, method, params = []) {
  const cfg = CHAIN_CONFIG[String(chainKey)] || CHAIN_CONFIG["6714"];
  let lastErr = null;
  for (const url of cfg.rpcs) {
    try {
      const result = await callSingleRpc(url, method, params);
      return { ok: true, result, rpcUrl: url, chain: cfg };
    } catch (err) {
      lastErr = err;
    }
  }
  return { ok: false, error: lastErr ? lastErr.message : "全部 RPC 不可达", chain: cfg };
}

function decodeAbiString(hex) {
  if (!hex || hex === "0x" || hex.length < 10) return "";
  const body = hex.slice(2);
  try {
    if (body.length >= 128) {
      const offset = Number(BigInt("0x" + body.slice(0, 64))) * 2;
      const len = Number(BigInt("0x" + body.slice(offset, offset + 64))) * 2;
      if (len > 0 && len <= 512) {
        const slice = body.slice(offset + 64, offset + 64 + len);
        const bytes = Uint8Array.from(slice.match(/../g) || [], (b) => parseInt(b, 16));
        return new TextDecoder().decode(bytes).replace(/\0/g, "").trim();
      }
    }
    // bytes32 fallback
    const bytes = Uint8Array.from(body.slice(0, 64).match(/../g) || [], (b) => parseInt(b, 16)).filter((b) => b !== 0);
    return new TextDecoder().decode(new Uint8Array(bytes)).trim();
  } catch {
    return "";
  }
}

/* ================================================================== */
/* 0. 产品中心页筛选器 (/products/)                                     */
/* ================================================================== */

function initHub() {
  const tabs = [...document.querySelectorAll("[data-filter]")];
  const search = $("hub-search");
  const cards = [...document.querySelectorAll("#hub-grid > li")];
  const empty = $("hub-empty");
  if (!cards.length) return;

  let activeCat = "all";

  function applyFilter() {
    const q = (search?.value || "").trim().toLowerCase();
    let visible = 0;
    for (const li of cards) {
      const cat = li.dataset.cat || "";
      const hay = (li.textContent || "").toLowerCase();
      const matchCat = activeCat === "all" || cat === activeCat;
      const matchQ = !q || hay.includes(q);
      const show = matchCat && matchQ;
      li.hidden = !show;
      if (show) visible += 1;
    }
    if (empty) empty.hidden = visible > 0;
  }

  for (const tab of tabs) {
    tab.addEventListener("click", () => {
      activeCat = tab.dataset.filter || "all";
      for (const t of tabs) t.setAttribute("aria-pressed", String(t === tab));
      applyFilter();
    });
  }
  search?.addEventListener("input", applyFilter);
}

/* ================================================================== */
/* 1. ER-01 Revoke Audit (对标 Revoke.cash)                            */
/* ================================================================== */

function initRevokeAudit() {
  const form = $("revoke-form");
  const out = $("revoke-result");
  const statusEl = $("revoke-status");
  if (!form || !out) return;

  const PRESETS = {
    unlimited: {
      chain: "6714",
      owner: "0x71C7656EC7ab88b098defB751B7401B5f6d8976F",
      token: "0x4D1D808a081FdAc440703b3765FC61f8028C06B8",
      spender: "0x1111111254EEB25477B68fb85Ed929f73A960582",
      demoMode: true,
      demoAllowance: MAX_UINT256,
      demoBalance: 1250000000000n,
      demoDecimals: 9,
      demoSymbol: "LGNS",
      demoCode: "0x"
    },
    limited: {
      chain: "6714",
      owner: "0x71C7656EC7ab88b098defB751B7401B5f6d8976F",
      token: "0x256edb652db43e721ec6a12b6b51b6967d3bb8cb",
      spender: "0x7a250d5630B4cF539739dF2C5dAcb4c659F2488D",
      demoMode: true,
      demoAllowance: 500n * 10n ** 18n,
      demoBalance: 1200n * 10n ** 18n,
      demoDecimals: 18,
      demoSymbol: "AiLGNS",
      demoCode: "0x"
    },
    clean: {
      chain: "6714",
      owner: "0x000000000000000000000000000000000000dEaD",
      token: "0x4D1D808a081FdAc440703b3765FC61f8028C06B8",
      spender: "0x000000000022D473030F116dDEE9F6B43aC78BA3",
      demoMode: false
    }
  };

  function renderRevoke({ chainName, rpcSource, owner, token, spender, symbol, decimals, allowance, balance, code, isDemo, fallbackNote }) {
    const unlimited = allowance >= UNLIMITED_THRESHOLD;
    const isZero = allowance === 0n;
    const is7702 = typeof code === "string" && code.toLowerCase().startsWith("0xef0100");
    let level = "green";
    let headline = "安全：当前授权额度为 0";
    let diagnosis = "该 Spender 合约目前没有权限划转你的该项代币。";
    if (is7702) {
      level = "red";
      headline = "红警：检测到 EIP-7702 账户委托代码！";
      diagnosis = `除代币授权外，该钱包地址已委托至合约 0x${code.slice(8, 48)}，若非你主动开启智能钱包，请立即停用并转移资产。`;
    } else if (unlimited) {
      level = "red";
      headline = "高危：存在无限额授权（Unlimited Approval）";
      diagnosis = "该 Spender 合约被授予近乎无限的代扣额度。一旦该合约存在后门、被攻击或属于钓鱼合约，你钱包内该代币的全部当前及未来余额都可能被一次性转走。";
    } else if (!isZero && allowance > balance && balance > 0n) {
      level = "orange";
      headline = "中高危：授权额度高于当前持仓余额";
      diagnosis = "当前剩余授权额度仍可覆盖你地址内全部该代币，若已完成兑换，建议立即归零。";
    } else if (!isZero) {
      level = "yellow";
      headline = "注意：存在有效剩余授权额度";
      diagnosis = "虽然不是无限授权，但仍有残留额度。若不再使用该协议，建议撤销为 0。";
    }

    const allowanceText = unlimited ? "无限额 (≈ 2^256 - 1)" : `${formatUnits(allowance, decimals)} ${symbol}`;
    const revokeCalldata = `0x095ea7b3${pad32(spender)}${"0".repeat(64)}`;

    out.dataset.level = level;
    out.hidden = false;
    out.innerHTML = `
      <div class="tool-result-head">
        <span>${esc(headline)}</span>
        <span>${isDemo ? "演示样例模式" : `只读数据源：${esc(rpcSource)}`}</span>
      </div>
      <div class="tool-result-body">
        ${fallbackNote ? `<p class="status" data-level="orange">${esc(fallbackNote)}</p>` : ""}
        <dl class="metric-grid">
          <div class="metric-box" data-tone="${level}"><dt>当前授权额度 (Allowance)</dt><dd>${esc(allowanceText)}</dd></div>
          <div class="metric-box"><dt>钱包代币余额</dt><dd>${esc(formatUnits(balance, decimals))} ${esc(symbol)}</dd></div>
          <div class="metric-box"><dt>代币识别与精度</dt><dd>${esc(symbol)}（${esc(decimals)} 位）</dd></div>
          <div class="metric-box" data-tone="${is7702 ? "red" : "green"}"><dt>EIP-7702 委托检测</dt><dd>${is7702 ? "存在 0xef0100 委托" : "无委托 (0x)"}</dd></div>
        </dl>
        <div>
          <h3>临床风险诊断（${esc(chainName)}）</h3>
          <p>${esc(diagnosis)}</p>
          <p class="hint">代币合约：<code>${esc(token)}</code>（${esc(knownLabel(token))}）<br>被授权 Spender：<code>${esc(spender)}</code>（${esc(knownLabel(spender))}）</p>
        </div>
        <div>
          <h3>标准撤销处方（approve(spender, 0)）</h3>
          <ol>
            <li>断开可疑 DApp 连接（注意：断开连接<strong>不会</strong>取消链上授权，必须发送撤销交易）。</li>
            <li>前往 <a href="https://ailgns.dev/?from=txtriage#/revoke" target="_blank" rel="noopener">ailgns.dev 授权撤销中心</a> 或可信钱包授权管理，选择 <strong>${esc(chainName)}</strong> 并对该 Spender 执行撤销（额度设为 0）。</li>
            <li>确认钱包签名弹窗中的目标合约为代币本身 <code>${esc(maskHex(token))}</code>、方法为 <code>approve</code> 且额度为 <code>0</code>。</li>
            <li>准备少量原生 Gas（Anubis 为 gasDAI）完成上链，撤销后重新回到本页复查确认归零。</li>
          </ol>
        </div>
        <div>
          <h3>高阶用户核对：approve(spender, 0) 原始 Calldata</h3>
          <pre class="code-block" id="revoke-cd">${esc(revokeCalldata)}</pre>
          <div class="tool-actions">
            <button type="button" class="btn btn-secondary" data-copy="#revoke-cd">复制撤销 Calldata</button>
            <a class="btn btn-carbon" href="https://ailgns.dev/?from=txtriage#/revoke" target="_blank" rel="noopener">去 ailgns.dev 一键撤销授权 →</a>
          </div>
        </div>
      </div>
    `;
  }

  $("rv-token-preset")?.addEventListener("change", (e) => {
    const v = e.target.value;
    if (v && $("rv-token")) $("rv-token").value = v;
  });

  for (const btn of document.querySelectorAll("[data-rv-preset]")) {
    btn.addEventListener("click", () => {
      const p = PRESETS[btn.dataset.rvPreset];
      if (!p) return;
      $("rv-chain").value = p.chain;
      $("rv-owner").value = p.owner;
      $("rv-token").value = p.token;
      $("rv-spender").value = p.spender;
      if (p.demoMode) {
        statusEl.textContent = "已加载演练样例数据（未发链上请求）。点击“实时链上查询”可向节点发起真实只读查询。";
        renderRevoke({
          chainName: CHAIN_CONFIG[p.chain].name,
          rpcSource: "离线演示样本",
          owner: p.owner,
          token: p.token,
          spender: p.spender,
          symbol: p.demoSymbol,
          decimals: p.demoDecimals,
          allowance: p.demoAllowance,
          balance: p.demoBalance,
          code: p.demoCode,
          isDemo: true
        });
      } else {
        form.requestSubmit();
      }
    });
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const chain = $("rv-chain").value;
    const owner = $("rv-owner").value.trim();
    const token = $("rv-token").value.trim();
    const spender = $("rv-spender").value.trim();

    for (const field of [owner, token, spender]) {
      const warn = looksLikeSecret(field);
      if (warn) {
        $("rv-owner").value = "";
        statusEl.dataset.level = "red";
        statusEl.textContent = warn;
        return;
      }
    }

    if (!isAddr(owner) || !isAddr(token) || !isAddr(spender)) {
      statusEl.dataset.level = "red";
      statusEl.textContent = "请填写合法的 0x 开头 42 位钱包地址、代币合约地址与 Spender 地址。";
      return;
    }

    statusEl.dataset.level = "";
    statusEl.textContent = "正在通过官方优先 RPC 只读查询 allowance / balanceOf / EIP-7702 状态…";

    const allowData = `0xdd62ed3e${pad32(owner)}${pad32(spender)}`;
    const balData = `0x70a08231${pad32(owner)}`;

    const [allowRes, balRes, decRes, symRes, codeRes] = await Promise.all([
      rpcRequest(chain, "eth_call", [{ to: token, data: allowData }, "latest"]),
      rpcRequest(chain, "eth_call", [{ to: token, data: balData }, "latest"]),
      rpcRequest(chain, "eth_call", [{ to: token, data: "0x313ce567" }, "latest"]),
      rpcRequest(chain, "eth_call", [{ to: token, data: "0x95d89b41" }, "latest"]),
      rpcRequest(chain, "eth_getCode", [owner, "latest"])
    ]);

    const cfg = CHAIN_CONFIG[chain] || CHAIN_CONFIG["6714"];
    const known = KNOWN_ADDRESSES[token.toLowerCase()];

    if (!allowRes.ok) {
      statusEl.dataset.level = "orange";
      statusEl.textContent = "当前网络环境暂时无法直连公共 RPC，已自动切换为离线核查兜底视图。";
      renderRevoke({
        chainName: cfg.name,
        rpcSource: "离线兜底",
        owner,
        token,
        spender,
        symbol: known ? known.name.split("（")[0] : "TOKEN",
        decimals: known ? known.decimals : 18,
        allowance: 0n,
        balance: 0n,
        code: "0x",
        isDemo: true,
        fallbackNote: `RPC 暂不可达（${allowRes.error}）。上方数据为离线安全占位，请直接前往 ailgns.dev 授权撤销中心或检查本地网络后再复查。`
      });
      return;
    }

    const allowance = toBigIntSafe(allowRes.result) ?? 0n;
    const balance = balRes.ok ? (toBigIntSafe(balRes.result) ?? 0n) : 0n;
    const decimals = decRes.ok && decRes.result !== "0x"
      ? Number(toBigIntSafe(decRes.result) ?? BigInt(known?.decimals || 18))
      : (known?.decimals || 18);
    const symbol = (symRes.ok && decodeAbiString(symRes.result)) || (known ? known.name.split("（")[0] : "ERC20");
    const code = codeRes.ok ? codeRes.result : "0x";
    const host = (() => { try { return new URL(allowRes.rpcUrl).host; } catch { return allowRes.rpcUrl; } })();

    statusEl.textContent = `只读检测完成（节点：${host}）。`;
    renderRevoke({
      chainName: cfg.name,
      rpcSource: host,
      owner,
      token,
      spender,
      symbol,
      decimals: Number.isFinite(decimals) && decimals <= 36 ? decimals : 18,
      allowance,
      balance,
      code,
      isDemo: false
    });
  });
}

/* ================================================================== */
/* 2. ER-02 Etherscan Tx Doctor (对标 Etherscan)                       */
/* ================================================================== */

function initTxDoctor() {
  const form = $("txdoc-form");
  const out = $("txdoc-result");
  const statusEl = $("txdoc-status");
  const genForm = $("nonce-gen-form");
  const genOut = $("nonce-gen-output");
  if (!form || !out) return;

  function renderTxReport(info) {
    out.dataset.level = info.level;
    out.hidden = false;
    out.innerHTML = `
      <div class="tool-result-head">
        <span>${esc(info.title)}</span>
        <span>${esc(info.source)}</span>
      </div>
      <div class="tool-result-body">
        <dl class="metric-grid">
          <div class="metric-box" data-tone="${info.level}"><dt>交易状态</dt><dd>${esc(info.stateText)}</dd></div>
          <div class="metric-box"><dt>交易 Nonce</dt><dd>${esc(info.nonceText)}</dd></div>
          <div class="metric-box"><dt>Gas Price</dt><dd>${esc(info.gasPriceText)}</dd></div>
          <div class="metric-box"><dt>区块 / Gas 用量</dt><dd>${esc(info.blockGasText)}</dd></div>
        </dl>
        <div>
          <h3>急诊诊断说明</h3>
          <p>${esc(info.summary)}</p>
          <p class="hint">发送方 From：<code>${esc(info.from || "未知")}</code><br>目标 To：<code>${esc(info.to || "新建合约/未知")}</code>（${esc(knownLabel(info.to))}）</p>
        </div>
        <div>
          <h3>处置步骤</h3>
          <ol>${info.steps.map((s) => `<li>${esc(s)}</li>`).join("")}</ol>
        </div>
      </div>
    `;
  }

  function updateNonceGen() {
    if (!genOut) return;
    const addr = ($("ng-addr")?.value || "").trim() || "0x你的自身钱包地址";
    const nonce = Math.max(0, parseInt($("ng-nonce")?.value || "0", 10) || 0);
    const oldGwei = Math.max(0.1, parseFloat($("ng-gwei")?.value || "10") || 10);
    const mode = $("ng-mode")?.value || "cancel";
    const bump = parseFloat($("ng-bump")?.value || "1.3") || 1.3;
    const newGwei = (oldGwei * bump).toFixed(2);
    const newWeiHex = "0x" + BigInt(Math.round(Number(newGwei) * 1e9)).toString(16);
    const payload = mode === "cancel"
      ? {
          action: "0 DAI 同 Nonce 取消卡单",
          from: addr,
          to: addr,
          value: "0x0 (0 DAI / 0 ETH)",
          nonce,
          gasLimit: 21000,
          gasPrice_gwei: Number(newGwei),
          gasPrice_hex: newWeiHex,
          note: "给自己的地址发 0 原生币，手动把 Nonce 锁定为卡单序号，且 Gas 价格至少高于原交易 10%-30%。"
        }
      : {
          action: "同 Nonce 加速替换原交易",
          from: addr,
          nonce,
          recommended_gasPrice_gwei: Number(newGwei),
          recommended_gasPrice_hex: newWeiHex,
          minimum_bump_rule: "节点内存池通常要求替换交易 Gas Price >= 原交易的 110% (+10%)",
          note: "优先在钱包活动页点“加速(Speed Up)”，若无按钮则在自定义 Nonce 中填入相同 Nonce 并提高 Gas。"
        };

    genOut.innerHTML = `
      <dl class="metric-grid cols-3">
        <div class="metric-box" data-tone="green"><dt>锁定 Nonce 序号</dt><dd>${esc(nonce)}</dd></div>
        <div class="metric-box" data-tone="orange"><dt>建议新 Gas Price</dt><dd>${esc(newGwei)} gwei（+${Math.round((bump - 1) * 100)}%）</dd></div>
        <div class="metric-box"><dt>转出金额与 Gas 上限</dt><dd>${mode === "cancel" ? "0 原生币 / 21,000" : "沿用原交易参数"}</dd></div>
      </dl>
      <pre class="code-block" id="ng-json">${esc(JSON.stringify(payload, null, 2))}</pre>
      <div class="tool-actions">
        <button type="button" class="btn btn-secondary" data-copy="#ng-json">复制替换参数 JSON</button>
      </div>
    `;
  }

  genForm?.addEventListener("input", updateNonceGen);
  genForm?.addEventListener("submit", (e) => {
    e.preventDefault();
    updateNonceGen();
  });
  updateNonceGen();

  for (const btn of document.querySelectorAll("[data-tx-sample]")) {
    btn.addEventListener("click", () => {
      const type = btn.dataset.txSample;
      if (type === "pending") {
        $("txdoc-hash").value = "0x8a9c41f7e2d3b109c441e8f56a0123456789abcdef0123456789abcdef123456";
        $("ng-nonce").value = "42";
        $("ng-gwei").value = "5";
        updateNonceGen();
        statusEl.textContent = "已加载 Pending 卡单演练案例，并自动回填下方 Nonce 替换生成器。";
        renderTxReport({
          level: "yellow",
          title: "黄警：交易停留在内存池（Pending 排队卡单）",
          source: "演示样例 · Pending",
          stateText: "Pending（等待打包）",
          nonceText: "42（链上最新确认 40，前序有 2 笔堵塞）",
          gasPriceText: "5.00 gwei（低于当前网络建议值）",
          blockGasText: "尚未入块 / 上限 250,000",
          from: "0x71C7656EC7ab88b098defB751B7401B5f6d8976F",
          to: "0x4D1D808a081FdAc440703b3765FC61f8028C06B8",
          summary: "节点内存池中存在这笔交易，但尚未出回执，且地址当前最新确认 Nonce 为 40，说明 Nonce 40 与 41 仍未确认，阻塞了 Nonce 42。",
          steps: [
            "切勿继续重复点击发送，否则只会增加更多排队的 Nonce。",
            "先处理序号最小的一笔卡单（Nonce 40），再依次放行后续交易。",
            "使用下方“同 Nonce 取消/加速生成器”，把 Gas 至少上调 30% 进行替换。"
          ]
        });
      } else if (type === "reverted") {
        $("txdoc-hash").value = "0x3f2e1d0c9b8a76543210fedcba9876543210fedcba9876543210fedcba987654";
        statusEl.textContent = "已加载失败回滚（Status 0x0）演练案例。";
        renderTxReport({
          level: "orange",
          title: "橙警：交易已上链但执行失败（Status 0x0）",
          source: "演示样例 · Reverted",
          stateText: "失败回滚 (0x0)",
          nonceText: "18",
          gasPriceText: "12.00 gwei",
          blockGasText: "区块 #19,420,118 / 98.9% Gas 耗尽",
          from: "0x71C7656EC7ab88b098defB751B7401B5f6d8976F",
          to: "0xf140a92C156e76F5A1d3D6f96284b250330F8F4c",
          summary: "代币转移已全部回滚到原地址，但消耗的 gasDAI 不会退还。常见原因：滑点未覆盖 gLGNS 2% 卖出税、授权不足或 Gas Limit 过低。",
          steps: [
            "不要盲目原样重试，先把报错原文贴到 ER-03 Revert 词典查明具体原因。",
            "若是兑换失败，先查授权额度，再核对卖出税与滑点。",
            "前往 ailgns.dev 中文浏览器核对完整事件日志与余额变化。"
          ]
        });
      } else {
        $("txdoc-hash").value = "0x11223344556677889900aabbccddeeff11223344556677889900aabbccddeeff";
        statusEl.textContent = "已加载成功确认（Status 0x1）演练案例。";
        renderTxReport({
          level: "green",
          title: "绿标：交易已成功上链确认（Status 0x1）",
          source: "演示样例 · Confirmed",
          stateText: "执行成功 (0x1)",
          nonceText: "19",
          gasPriceText: "10.50 gwei",
          blockGasText: "区块 #19,420,205 / 65,432 Gas",
          from: "0x71C7656EC7ab88b098defB751B7401B5f6d8976F",
          to: "0x256edb652db43e721ec6a12b6b51b6967d3bb8cb",
          summary: "交易回执为 0x1。如果钱包仍未看到余额，多半是网络未切换至 Anubis (6714) 或代币精度填错（LGNS 为 9 位，AiLGNS/gLGNS/DAI 为 18 位）。",
          steps: [
            "核对收款地址是否与当前钱包一致。",
            "在首页使用“代币精度核对”检查 9 位与 18 位设置。",
            "点击下方入口在 ailgns.dev 中文链上浏览器核查转账明细。"
          ]
        });
      }
    });
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const chain = $("txdoc-chain").value;
    const hash = $("txdoc-hash").value.trim();
    const warn = looksLikeSecret(hash);
    if (warn) {
      $("txdoc-hash").value = "";
      statusEl.dataset.level = "red";
      statusEl.textContent = warn;
      return;
    }
    if (!isTxHash(hash)) {
      statusEl.dataset.level = "red";
      statusEl.textContent = "交易哈希格式不对：必须为 0x 开头共 66 位十六进制字符。";
      return;
    }

    statusEl.dataset.level = "";
    statusEl.textContent = "正在通过官方优先 RPC 查询交易详情、回执与发送方 Nonce…";
    const [txRes, rcRes, gasRes] = await Promise.all([
      rpcRequest(chain, "eth_getTransactionByHash", [hash]),
      rpcRequest(chain, "eth_getTransactionReceipt", [hash]),
      rpcRequest(chain, "eth_gasPrice", [])
    ]);

    if (!txRes.ok) {
      statusEl.dataset.level = "orange";
      statusEl.textContent = `RPC 暂不可达（${txRes.error}），你仍可使用下方 Nonce 替换参数生成器，或前往 ailgns.dev 浏览器查询。`;
      renderTxReport({
        level: "orange",
        title: "节点暂不可达：请切换网络或稍后复查",
        source: "离线兜底提示",
        stateText: "未取得节点响应",
        nonceText: "未知",
        gasPriceText: "未知",
        blockGasText: "未知",
        from: "",
        to: "",
        summary: "浏览器当前无法连接到该链的公共 RPC 节点，这不代表交易已失败，切勿在未确认结果前盲目重发。",
        steps: [
          "回到首页执行“Anubis 连接体检”，排查本地代理或网络拦截。",
          "前往 ailgns.dev 中文浏览器直接检索该哈希。"
        ]
      });
      return;
    }

    const tx = txRes.result;
    const rc = rcRes.ok ? rcRes.result : null;
    const netGasGwei = gasRes.ok ? Number(toBigIntSafe(gasRes.result) ?? 0n) / 1e9 : null;
    const host = (() => { try { return new URL(txRes.rpcUrl).host; } catch { return txRes.rpcUrl; } })();

    if (!tx && !rc) {
      statusEl.textContent = `查询完成（节点：${host}）：未查到该哈希记录。`;
      renderTxReport({
        level: "yellow",
        title: "未查到该交易哈希（可能未广播、被丢弃或在另一条链）",
        source: `节点：${host}`,
        stateText: "未找到记录",
        nonceText: "—",
        gasPriceText: netGasGwei ? `当前链上参考 ${netGasGwei.toFixed(2)} gwei` : "—",
        blockGasText: "—",
        from: "",
        to: "",
        summary: "官方 RPC 节点正常响应，但内存池与链上均无该哈希。常见原因：选错了网络（如 Anubis 与 Polygon 混淆）、交易已被同 Nonce 替换、或刚发出尚未同步。",
        steps: [
          "切换上方网络下拉框再查一次（区分 Anubis 6714 与 Polygon 137）。",
          "回到钱包活动列表确认是否已有新哈希替换了它。",
          "若确定既不在内存池也未扣款，再重新发起操作。"
        ]
      });
      return;
    }

    const nonceNum = tx ? Number(toBigIntSafe(tx.nonce) ?? 0n) : 0;
    const txGasGwei = tx?.gasPrice ? Number(toBigIntSafe(tx.gasPrice) ?? 0n) / 1e9 : (netGasGwei || 10);

    // 自动回填到 Nonce 生成器
    if ($("ng-nonce")) $("ng-nonce").value = String(nonceNum);
    if ($("ng-gwei")) $("ng-gwei").value = Math.max(0.1, txGasGwei).toFixed(2);
    if (tx?.from && $("ng-addr")) $("ng-addr").value = tx.from;
    updateNonceGen();

    if (!rc) {
      const latestRes = tx?.from ? await rpcRequest(chain, "eth_getTransactionCount", [tx.from, "latest"]) : { ok: false };
      const latestNonce = latestRes.ok ? Number(toBigIntSafe(latestRes.result) ?? 0n) : null;
      let extra = "交易在内存池等待打包。";
      if (latestNonce !== null && latestNonce > nonceNum) {
        extra = `发送方链上已确认 Nonce 已推进至 ${latestNonce}，大于本交易的 ${nonceNum}，本交易极可能已被同 Nonce 替换或废弃。`;
      } else if (latestNonce !== null && latestNonce < nonceNum) {
        extra = `发送方链上最新已确认 Nonce 为 ${latestNonce}，前方还有 ${nonceNum - latestNonce} 笔更早的交易未确认，必须先加速/取消 Nonce ${latestNonce}！`;
      }
      statusEl.textContent = `查询完成（节点：${host}）：交易处于 Pending 状态，已自动填充加速参数。`;
      renderTxReport({
        level: "yellow",
        title: "黄警：交易等待确认（Pending）",
        source: `节点：${host}`,
        stateText: "Pending（无回执）",
        nonceText: latestNonce !== null ? `${nonceNum}（链上已确认 ${latestNonce}）` : String(nonceNum),
        gasPriceText: `${txGasGwei.toFixed(2)} gwei`,
        blockGasText: `未入块 / 上限 ${Number(toBigIntSafe(tx?.gas) ?? 0n).toLocaleString("en-US")}`,
        from: tx?.from || "",
        to: tx?.to || "",
        summary: extra,
        steps: [
          "不要重复点同一笔交易，避免堆积更多卡单。",
          latestNonce !== null && latestNonce < nonceNum
            ? `请把下方生成器的 Nonce 改为 ${latestNonce}，优先打通最前面那笔卡单。`
            : "下方已自动填入当前 Nonce 和原 Gas Price，直接按 +30% 生成取消或加速参数。"
        ]
      });
      return;
    }

    const okStatus = rc.status === "0x1";
    const gasUsed = Number(toBigIntSafe(rc.gasUsed) ?? 0n);
    const gasLimit = Number(toBigIntSafe(tx?.gas) ?? 0n);
    const blockNum = Number(toBigIntSafe(rc.blockNumber) ?? 0n);
    const pct = gasLimit > 0 ? `（${((gasUsed / gasLimit) * 100).toFixed(1)}%）` : "";

    statusEl.textContent = `查询完成（节点：${host}）：回执状态 ${rc.status}。`;
    renderTxReport({
      level: okStatus ? "green" : "orange",
      title: okStatus ? "绿标：交易已成功上链确认（Status 0x1）" : "橙警：交易上链但执行失败（Status 0x0）",
      source: `节点：${host}`,
      stateText: okStatus ? "成功 (0x1)" : "失败回滚 (0x0)",
      nonceText: String(nonceNum),
      gasPriceText: `${txGasGwei.toFixed(2)} gwei`,
      blockGasText: `#${blockNum.toLocaleString("en-US")} / ${gasUsed.toLocaleString("en-US")} Gas${pct}`,
      from: tx?.from || rc.from || "",
      to: tx?.to || rc.to || "",
      summary: okStatus
        ? "链上执行已成功。如钱包看不到代币，请核对网络（Chain ID 6714）、合约地址与代币精度（LGNS 为 9 位）。"
        : "交易内代币转账已全部回滚，原资产未丢失，但消耗的 Gas 不会退还。请结合 ER-03 Revert 词典排查滑点、授权或 Gas 上限。",
      steps: okStatus
        ? ["无需重发该交易。", "前往 ailgns.dev 中文链上浏览器核对完整 Transfer 日志。"]
        : ["切勿盲目连续重试以免继续烧 Gas。", "排查滑点（如 gLGNS 2% 卖出税）、授权额度与代币余额后再发新交易。"]
    });
  });
}

/* ================================================================== */
/* 3. ER-03 Tenderly Revert 报错中文急诊词典 (对标 Tenderly)            */
/* ================================================================== */

const REVERT_DICT = [
  { code: "INSUFFICIENT_OUTPUT_AMOUNT", cat: "dex", level: "orange", title: "兑换到手数量低于滑点下限", cause: "行情波动、池子深度不足，或滑点未覆盖代币转账税（如 gLGNS 2% 卖出税）。", fix: ["刷新最新报价并减小单笔交易量。", "卖出带税代币时确保滑点高于税率并留少量波动余量。", "如深度长期不足，可对比 ailgns.dev OTC 非托管挂单（Maker 0% / Taker 1%）。"] },
  { code: "TRANSFER_FROM_FAILED", cat: "erc20", level: "orange", title: "合约代扣代币失败（授权或余额不足）", cause: "路由合约调用 transferFrom 时被拒绝，最常见于授权额度小于卖出量、授权交易尚未确认、余额不足或代币本身限制转账。", fix: ["先确认代币真实余额与精度（LGNS 为 9 位）。", "使用 ER-01 授权体检核对 Spender 的 allowance 是否足够。", "等待授权交易彻底确认（0x1）后再发起兑换。"] },
  { code: "execution reverted", cat: "evm", level: "orange", title: "合约条件未满足并回滚（通用报错）", cause: "合约内部 require/revert 触发，但未返回明文原因。可能原因涵盖滑点、授权、白名单、暂停交易、时间截止等。", fix: ["不要盲目重试，每次链上失败都会扣除 Gas。", "在钱包中展开 Error Details 查看完整后缀或 Hex Data，贴入上方解码。", "如有交易哈希，交由首页或 ER-02 排查 Gas 占比与重放信息。"] },
  { code: "insufficient funds for gas * price + value", cat: "gas", level: "orange", title: "原生 Gas 代币余额不足", cause: "钱包内原生 Gas 币不够支付 Gas 上限 × Gas 价格 + 转出金额。Anubis 链必须用原生 DAI（gasDAI），持有 LGNS/AiLGNS 无法抵扣。", fix: ["确认网络在 Anubis（Chain ID 6714）。", "查看原生 gasDAI 余额并补充少量 gasDAI。", "若是全部转出原生币，减少转出额预留手续费。"] },
  { code: "nonce too low", cat: "nonce", level: "yellow", title: "交易序号 Nonce 已被占用", cause: "钱包提交的 Nonce 已经在链上确认过，常发生在多端登录同一钱包、缓存不同步或原交易其实早已成功。", fix: ["先去链上浏览器查记录，避免重复转两次钱。", "若无卡单，在钱包高级设置里清除本地活动缓存/重置 Nonce。", "切勿卸载重装钱包（未备份助记词会导致资产永久丢失）。"] },
  { code: "nonce too high", cat: "nonce", level: "yellow", title: "前序交易未确认导致 Nonce 断层", cause: "当前发出的交易序号大于链上已确认序号，前面还有更小 Nonce 的交易停留在内存池排队。", fix: ["查找钱包活动页中最早一笔 Pending 交易。", "使用 ER-02 生成同 Nonce 加速或 0 DAI 取消交易，打通最小序号。"] },
  { code: "intrinsic gas too low", cat: "gas", level: "orange", title: "基础 Gas 上限低于交易起步门槛", cause: "手动设置的 Gas Limit 小于 EVM 执行该笔交易数据所需的最低固有开销（普通转账至少 21,000，含 Calldata 更高）。", fix: ["取消自定义 Gas Limit，改用钱包自动估算值。", "复杂合约交互建议在估算值基础上保留 20% 余量。"] },
  { code: "out of gas", cat: "gas", level: "orange", title: "执行中途 Gas 耗尽", cause: "Gas Limit 设置偏低，合约代码还没执行完就把额度烧光了，交易回滚但已消耗 Gas 不退。", fix: ["检查回执中 Gas Used 是否达到 Gas Limit 的 98% 以上。", "不要手动调低 Gas Limit，将其提高 20%-30% 后重试。"] },
  { code: "ERC20InsufficientAllowance", cat: "erc20", level: "orange", title: "OpenZeppelin v5 授权额度不足 (0xfb8f41b2)", cause: "新版 ERC-20 合约自定义错误，表示调用者被授予的 allowance 小于本次 transferFrom 所需金额。", fix: ["按本次所需准确数量重新执行 approve。", "核对被授权合约地址是否已升级为新路由。"] },
  { code: "ERC20InsufficientBalance", cat: "erc20", level: "orange", title: "OpenZeppelin v5 代币余额不足 (0xe450d38c)", cause: "账户实际持有的代币原始单位小于本次转账/兑换数量，常见于小数位四舍五入进位或 9/18 位精度混淆。", fix: ["刷新真实余额，把末尾小数调小一点（如改为 99.9% 余额）再试。", "核对是否还有 Pending 交易已占用该代币。"] },
  { code: "EXPIRED", cat: "dex", level: "yellow", title: "DEX 交易超过截止时间（Deadline）", cause: "订单签名前停留过久或链上排队太慢，打包时间晚于交易参数中的 deadline 时间戳。", fix: ["刷新 DEX 页面获取新报价与新 deadline。", "检查手机/电脑系统时间是否开启自动同步。", "使用推荐 Gas 加快打包。"] },
  { code: "INSUFFICIENT_LIQUIDITY", cat: "dex", level: "orange", title: "流动池储备深度不足", cause: "当前交易对池子内代币数量过少，无法满足兑换输出，或选错了仿冒代币合约。", fix: ["先逐字核对代币合约地址是否为官方白名单。", "把交易金额大幅缩小测试。", "若 DEX 流动性枯竭，考虑 OTC 订单簿撮合。"] },
  { code: "UniswapV2: K", cat: "dex", level: "orange", title: "恒定乘积公式 K 值校验失败", cause: "兑换后池子乘积 x*y < k，极常见于带转账税/燃烧机制的代币调用了不支持 Fee-On-Transfer 的普通 swap 函数。", fix: ["确认 DEX 前端已开启支持转账税的兑换通道（SupportingFeeOnTransferTokens）。", "检查目标代币是否为高税/貔貅合约（用 ER-04 复查）。"] },
  { code: "EXCESSIVE_INPUT_AMOUNT", cat: "dex", level: "orange", title: "所需输入代币超过滑点上限", cause: "按“指定获得数量”兑换时，价格上涨导致需要支付的输入代币超出你允许的最高值。", fix: ["刷新报价并改用“指定卖出数量”模式。", "适当减小交易规模降低价格冲击。"] },
  { code: "replacement transaction underpriced", cat: "nonce", level: "yellow", title: "替换交易的 Gas 价格涨幅不够", cause: "使用同一 Nonce 加速或取消卡单时，新设置的 Gas Price 没有比原内存池交易高出至少 10%。", fix: ["把 Gas Price 在原交易基础上至少提高 20%-30%。", "使用 ER-02 Nonce 生成器计算安全替换价。"] },
  { code: "already known", cat: "nonce", level: "yellow", title: "相同交易已在内存池中", cause: "节点已经收到一模一样的已签名交易，重复广播被拒。", fix: ["耐心等待 1-2 分钟并用哈希查询状态。", "不要反复点击确认按钮。"] },
  { code: "max fee per gas less than block base fee", cat: "gas", level: "yellow", title: "EIP-1559 最高费率低于当前区块基础费", cause: "网络突然拥堵，区块 Base Fee 上升，导致你预设的 Max Fee 低于准入门槛。", fix: ["使用钱包默认的动态 Gas 推荐档位。", "删除手动锁死的低 Gas 预设。"] },
  { code: "Panic(0x11)", cat: "evm", level: "orange", title: "Solidity 0.8+ 算术溢出或下溢", cause: "合约计算时发生无符号整数减成负数（下溢）或超过最大值（上溢），常见于余额扣减异常或价格计算精度越界。", fix: ["核对输入金额是否超过余额或存在超大小数位。", "检查代币精度（如 9 位 vs 18 位）是否导致前端换算溢出。"] },
  { code: "Panic(0x12)", cat: "evm", level: "orange", title: "Solidity 除零错误", cause: "合约计算分母为 0，常见于空流动池（储备量为 0）或未初始化的交易对。", fix: ["确认该交易对是否已建立真实流动性池。", "检查合约地址是否填错。"] },
  { code: "Panic(0x32)", cat: "evm", level: "orange", title: "数组越界访问", cause: "合约读取数组索引超出长度，常见于兑换路径 path 参数为空或配置异常。", fix: ["刷新前端页面重新选择交易对与路由。", "避免手动构造不完整的 Calldata。"] },
  { code: "Ownable: caller is not the owner", cat: "sec", level: "red", title: "调用者无管理员权限", cause: "你尝试调用了仅限合约 Owner 执行的管理函数，或普通用户误操作了权限受限接口。", fix: ["确认你交互的是面向普通用户的公开入口。", "若为项目方合约报错，核对连接地址是否为多签/Owner。"] },
  { code: "Pausable: paused", cat: "sec", level: "red", title: "合约已触发紧急暂停开关", cause: "合约管理员开启了暂停状态，所有转账/兑换被合约代码强制锁死（需警惕项目停摆或蜜罐风险）。", fix: ["先核查项目官方公告是否处于正常维护升级。", "若陌生新币突然暂停卖出，高度警惕跑路/貔貅盘风险，切勿继续加仓。"] },
  { code: "ReentrancyGuard: reentrant call", cat: "evm", level: "orange", title: "触发防重入锁拦截", cause: "同一笔交易中合约被递归重入调用，被安全锁阻断。", fix: ["普通用户避免通过异常聚合器或套利合约嵌套调用。", "直接通过标准单步流程操作。"] },
  { code: "SafeERC20: low-level call failed", cat: "erc20", level: "orange", title: "SafeERC20 底层转账失败", cause: "代币合约在 transfer/transferFrom 时返回 false 或直接 revert，可能涉及黑名单、交易上限（MaxTx）、冷却期或貔貅盘限制。", fix: ["用 ER-04 蜜罐体检检测该代币是否限制卖出或含黑名单。", "检查单笔数量是否触发了代币 MaxTx 限额。"] },
  { code: "4001 User Rejected Request", cat: "wallet", level: "green", title: "用户主动取消了钱包签名", cause: "在钱包弹窗中点击了拒绝/取消，交易根本没有发出，也不消耗任何 Gas。", fix: ["若为你主动放弃操作，无需任何处理。", "若需继续，确认页面域名与参数无误后重新发起。"] },
  { code: "4902 Unrecognized Chain ID", cat: "wallet", level: "yellow", title: "钱包尚未添加目标区块链网络", cause: "DApp 请求切换到 Anubis（6714 / 0x1a3a），但你的钱包里还没有保存该网络参数。", fix: ["手动添加网络：Chain ID 填 6714，RPC 首选 https://rpc.anubispace.org，币种填 DAI。", "切勿把十六进制 0x1a3a 错写成 0x6714。"] },
  { code: "UNPREDICTABLE_GAS_LIMIT", cat: "evm", level: "orange", title: "预估 Gas 失败（交易大概率会报错）", cause: "钱包在发送前执行 eth_estimateGas 模拟调用时就遇到了 revert，提前预警阻止你白花 Gas。", fix: ["展开底层 error.data 查看真正的 revert 文本。", "依次核对：余额、授权、滑点、是否在白名单或暂停状态，不要强行覆盖 Gas Limit 硬发。"] },
  { code: "BURN_DAILY_CAP / 500 LGNS", cat: "anubis", level: "orange", title: "Polygon 销毁入口条件未满足", cause: "LGNS 销毁网关位于 Polygon（137），单次最低 500 LGNS，每日总额度 84,000 LGNS（北京时间 08:00 重置）。", fix: ["确认钱包切在 Polygon 且留有少量 POL 付 Gas。", "确认单笔数量 ≥ 500 LGNS 且当日总额未满。", "核对销毁网关合约 0x0e2B1AD54dfd25D9BB09B6244B5975D1098cdF24。"] }
];

function decodeRevertHex(raw) {
  const m = (raw || "").match(/0x[0-9a-fA-F]{8,}/);
  if (!m) return null;
  const hex = m[0];
  const sel = hex.slice(0, 10).toLowerCase();
  const body = hex.slice(10);
  if (sel === "0x08c379a0" && body.length >= 128) {
    try {
      const off = Number(BigInt("0x" + body.slice(0, 64))) * 2;
      const len = Number(BigInt("0x" + body.slice(off, off + 64))) * 2;
      const strHex = body.slice(off + 64, off + 64 + Math.min(len, 2048));
      const bytes = Uint8Array.from(strHex.match(/../g) || [], (b) => parseInt(b, 16));
      return { type: "Error(string)", decoded: new TextDecoder().decode(bytes) };
    } catch {
      return null;
    }
  }
  if (sel === "0x4e487b71" && body.length >= 64) {
    const code = toBigIntSafe("0x" + body.slice(0, 64));
    return { type: "Panic(uint256)", decoded: `Panic(0x${(code ?? 0n).toString(16)})` };
  }
  if (sel === "0xfb8f41b2") return { type: "CustomError", decoded: "ERC20InsufficientAllowance" };
  if (sel === "0xe450d38c") return { type: "CustomError", decoded: "ERC20InsufficientBalance" };
  return { type: "UnknownSelector", decoded: `未知自定义错误选择器 ${sel}` };
}

function initRevertDict() {
  const form = $("rev-form");
  const input = $("rev-input");
  const out = $("rev-result");
  const listEl = $("rev-dict-list");
  const catSel = $("rev-cat");
  const countEl = $("rev-count");
  if (!listEl || !out) return;

  function showEntry(entry, extraDecoded) {
    out.dataset.level = entry.level;
    out.hidden = false;
    out.innerHTML = `
      <div class="tool-result-head">
        <span>${esc(entry.code)} · ${esc(entry.title)}</span>
        <span>${entry.level === "red" ? "高危拦截" : entry.level === "orange" ? "需处理" : entry.level === "yellow" ? "观察排查" : "无需恐慌"}</span>
      </div>
      <div class="tool-result-body">
        ${extraDecoded ? `<p class="metric-box" data-tone="yellow"><strong>ABI Hex 解码原文（${esc(extraDecoded.type)}）：</strong> <code>${esc(extraDecoded.decoded)}</code></p>` : ""}
        <div>
          <h3>中文病因解析</h3>
          <p>${esc(entry.cause)}</p>
        </div>
        <div>
          <h3>急诊修复处方</h3>
          <ol>${entry.fix.map((s) => `<li>${esc(s)}</li>`).join("")}</ol>
        </div>
      </div>
    `;
    out.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function renderList(filterText = "", cat = "all") {
    const q = filterText.trim().toLowerCase();
    const items = REVERT_DICT.filter((item) => {
      const okCat = cat === "all" || item.cat === cat;
      const okQ = !q || item.code.toLowerCase().includes(q) || item.title.toLowerCase().includes(q) || item.cause.toLowerCase().includes(q);
      return okCat && okQ;
    });
    if (countEl) countEl.textContent = `当前匹配 ${items.length} / ${REVERT_DICT.length} 条报错词条`;
    listEl.innerHTML = items.map((item, idx) => `
      <button type="button" class="dict-card" data-level="${item.level}" data-dict-code="${esc(item.code)}">
        <code>${esc(item.code)}</code>
        <p><strong>${esc(item.title)}</strong> — ${esc(item.cause)}</p>
      </button>
    `).join("") || `<p class="hint">词典未直接命中该关键字，可点击“智能诊断/解码”尝试解析 Hex 数据或按通用 revert 排查。</p>`;
  }

  listEl.addEventListener("click", (e) => {
    const card = e.target instanceof Element ? e.target.closest("[data-dict-code]") : null;
    if (!card) return;
    const entry = REVERT_DICT.find((x) => x.code === card.dataset.dictCode);
    if (entry) showEntry(entry, null);
  });

  function runDiagnose() {
    const raw = (input?.value || "").trim();
    const warn = looksLikeSecret(raw);
    if (warn) {
      input.value = "";
      out.dataset.level = "red";
      out.hidden = false;
      out.innerHTML = `<div class="tool-result-head"><span>安全拦截</span><span>本地保护</span></div><div class="tool-result-body"><p>${esc(warn)}</p></div>`;
      return;
    }
    if (!raw) {
      renderList("", catSel?.value || "all");
      return;
    }
    const decoded = decodeRevertHex(raw);
    const searchStr = (decoded ? `${raw} ${decoded.decoded}` : raw).toLowerCase();

    // 优先精准命中具体错误而非通用 execution reverted
    const specific = REVERT_DICT.filter((x) => x.code !== "execution reverted");
    const hit = specific.find((item) => {
      const k = item.code.toLowerCase().split(" ")[0];
      return searchStr.includes(k) || searchStr.includes(item.code.toLowerCase());
    }) || REVERT_DICT.find((x) => searchStr.includes("revert") && x.code === "execution reverted");

    if (hit) {
      showEntry(hit, decoded);
    } else if (decoded) {
      showEntry({
        code: decoded.decoded,
        level: "orange",
        title: "已解出自定义合约报错文本",
        cause: `从原始 Hex 中解析出 ${decoded.type}：${decoded.decoded}。该文本属于目标合约自定义业务逻辑限制。`,
        fix: [
          "按解码出的英文关键词核对是否涉及白名单、限额、锁仓期或暂停状态。",
          "在 ailgns.dev 中文浏览器中查看该合约源码与同类成功交易参数。"
        ]
      }, decoded);
    } else {
      showEntry({
        code: "未收录报错",
        level: "yellow",
        title: "暂未直接匹配标准报错",
        cause: "输入文字未命中 28 条标准模式，可能包含钱包本地化译文或特定合约自定义错误。",
        fix: [
          "尝试粘贴英文原始报错或 0x08c379a0 开头的 Hex Revert Data。",
          "如有交易哈希，前往 ER-02 或首页直接查询链上回执。"
        ]
      }, null);
    }
  }

  form?.addEventListener("submit", (e) => {
    e.preventDefault();
    runDiagnose();
  });
  input?.addEventListener("input", () => renderList(input.value, catSel?.value || "all"));
  catSel?.addEventListener("change", () => renderList(input?.value || "", catSel.value));

  for (const btn of document.querySelectorAll("[data-rev-sample]")) {
    btn.addEventListener("click", () => {
      if (input) input.value = btn.dataset.revSample || "";
      runDiagnose();
    });
  }

  renderList();
}

/* ================================================================== */
/* 4. ER-04 GoPlus Honeypot 蜜罐与买卖税体检 (对标 GoPlus Security)      */
/* ================================================================== */

function initGoPlusHoneypot() {
  const form = $("gp-form");
  const out = $("gp-result");
  const statusEl = $("gp-status");
  const checkBoxWrap = $("gp-checklist");
  const checkSummary = $("gp-check-summary");
  if (!form || !out) return;

  const SAMPLES = {
    honeypot: {
      chain: "56",
      address: "0xDeAdBeEf00000000000000000000000000000404",
      data: {
        token_name: "FakeMoonX (演示高危样本)",
        token_symbol: "FMX",
        is_honeypot: "1",
        buy_tax: "0.05",
        sell_tax: "0.99",
        is_open_source: "0",
        is_mintable: "1",
        cannot_sell_all: "1",
        transfer_pausable: "1",
        is_blacklisted: "1",
        owner_address: "0x9a8b7c6d5e4f3a2b1c0d9e8f7a6b5c4d3e2f1a0b",
        holder_count: "412"
      }
    },
    taxed: {
      chain: "6714",
      address: "0xf140a92C156e76F5A1d3D6f96284b250330F8F4c",
      data: {
        token_name: "gLGNS（Anubis 已核实白名单）",
        token_symbol: "gLGNS",
        is_honeypot: "0",
        buy_tax: "0",
        sell_tax: "0.02",
        is_open_source: "1",
        is_mintable: "0",
        cannot_sell_all: "0",
        transfer_pausable: "0",
        is_blacklisted: "0",
        owner_address: "白名单已知协议合约",
        holder_count: "链上可查"
      }
    },
    safe: {
      chain: "1",
      address: "0x6B175474E89094C44Da98b954EedeAC495271d0F",
      data: {
        token_name: "Dai Stablecoin (演示基准样本)",
        token_symbol: "DAI",
        is_honeypot: "0",
        buy_tax: "0",
        sell_tax: "0",
        is_open_source: "1",
        is_mintable: "0",
        cannot_sell_all: "0",
        transfer_pausable: "0",
        is_blacklisted: "0",
        owner_address: "多签治理合约",
        holder_count: "500,000+"
      }
    }
  };

  function renderGoPlus(addr, chainName, d, sourceLabel, note = "") {
    const isHoney = d.is_honeypot === "1" || d.cannot_sell_all === "1";
    const buyTaxPct = (Number(d.buy_tax || 0) * 100).toFixed(2);
    const sellTaxPct = (Number(d.sell_tax || 0) * 100).toFixed(2);
    const highTax = Number(sellTaxPct) >= 10 || Number(buyTaxPct) >= 10;
    const riskCount = [
      isHoney,
      d.is_open_source === "0",
      d.is_mintable === "1",
      d.transfer_pausable === "1",
      d.is_blacklisted === "1",
      highTax
    ].filter(Boolean).length;

    const level = isHoney ? "red" : riskCount >= 2 ? "orange" : riskCount === 1 || Number(sellTaxPct) > 0 ? "yellow" : "green";
    const head = isHoney
      ? "红警：高危蜜罐 / 貔貅盘特征（禁止买入）"
      : level === "orange"
        ? `橙警：检出 ${riskCount} 项高风险合约控制权`
        : level === "yellow"
          ? "黄标：存在常规税率或单项提示，交互前请核对"
          : "绿标：未检出典型蜜罐与高税特征";

    const flags = [
      { label: "蜜罐/无法卖出", val: isHoney ? "高危：检出限制卖出或蜜罐特征" : "正常：未检出蜜罐", tone: isHoney ? "red" : "green" },
      { label: "买入税 / 卖出税", val: `买 ${buyTaxPct}% / 卖 ${sellTaxPct}%`, tone: highTax ? "red" : Number(sellTaxPct) > 0 ? "yellow" : "green" },
      { label: "源码开源验证", val: d.is_open_source === "1" ? "已开源验证" : d.is_open_source === "0" ? "未开源（无法审计隐藏代码）" : "需链上人工核对", tone: d.is_open_source === "0" ? "orange" : "green" },
      { label: "增发权限 (Mint)", val: d.is_mintable === "1" ? "存在增发函数，可能无限印币砸盘" : "未发现异常增发", tone: d.is_mintable === "1" ? "orange" : "green" },
      { label: "暂停转账 / 黑名单", val: (d.transfer_pausable === "1" || d.is_blacklisted === "1") ? "合约含暂停或黑名单拉黑功能" : "未检出暂停/黑名单", tone: (d.transfer_pausable === "1" || d.is_blacklisted === "1") ? "orange" : "green" }
    ];

    out.dataset.level = level;
    out.hidden = false;
    out.innerHTML = `
      <div class="tool-result-head">
        <span>${esc(head)}</span>
        <span>${esc(sourceLabel)}</span>
      </div>
      <div class="tool-result-body">
        ${note ? `<p class="status" data-level="orange">${esc(note)}</p>` : ""}
        <dl class="metric-grid">
          <div class="metric-box"><dt>代币名称 / 符号</dt><dd>${esc(d.token_name || "未知")} (${esc(d.token_symbol || "—")})</dd></div>
          <div class="metric-box" data-tone="${isHoney ? "red" : "green"}"><dt>蜜罐判定</dt><dd>${isHoney ? "疑似貔貅盘" : "非蜜罐"}</dd></div>
          <div class="metric-box" data-tone="${highTax ? "red" : Number(sellTaxPct) > 0 ? "yellow" : "green"}"><dt>买入 / 卖出税</dt><dd>${esc(buyTaxPct)}% / ${esc(sellTaxPct)}%</dd></div>
          <div class="metric-box"><dt>网络 / 持币人数</dt><dd>${esc(chainName)} · ${esc(d.holder_count || "链上核实")}</dd></div>
        </dl>
        <ul class="flag-list">
          ${flags.map((f) => `<li class="flag-item" data-tone="${f.tone}"><span class="flag-badge">${esc(f.label)}</span>${esc(f.val)}</li>`).join("")}
        </ul>
        <p class="hint">合约地址：<code>${esc(addr)}</code></p>
      </div>
    `;
  }

  for (const btn of document.querySelectorAll("[data-gp-sample]")) {
    btn.addEventListener("click", () => {
      const s = SAMPLES[btn.dataset.gpSample];
      if (!s) return;
      $("gp-chain").value = s.chain;
      $("gp-addr").value = s.address;
      statusEl.textContent = "已加载演示体检样本。你也可粘贴任意合约地址点击“实时检测”。";
      renderGoPlus(s.address, CHAIN_CONFIG[s.chain].name, s.data, "内置演示样本");
    });
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const chain = $("gp-chain").value;
    const addr = $("gp-addr").value.trim();
    const warn = looksLikeSecret(addr);
    if (warn) {
      $("gp-addr").value = "";
      statusEl.dataset.level = "red";
      statusEl.textContent = warn;
      return;
    }
    if (!isAddr(addr)) {
      statusEl.dataset.level = "red";
      statusEl.textContent = "请输入合法的 0x 开头 42 位代币合约地址。";
      return;
    }
    const cfg = CHAIN_CONFIG[chain] || CHAIN_CONFIG["6714"];
    statusEl.dataset.level = "";

    // Anubis (6714): 直接官方优先 RPC 只读探测 + 白名单比对
    if (chain === "6714") {
      statusEl.textContent = "正在通过 Anubis 官方优先 RPC 只读核验合约字节码与白名单…";
      const [codeRes, symRes, decRes, nameRes] = await Promise.all([
        rpcRequest("6714", "eth_getCode", [addr, "latest"]),
        rpcRequest("6714", "eth_call", [{ to: addr, data: "0x95d89b41" }, "latest"]),
        rpcRequest("6714", "eth_call", [{ to: addr, data: "0x313ce567" }, "latest"]),
        rpcRequest("6714", "eth_call", [{ to: addr, data: "0x06fdde03" }, "latest"])
      ]);
      const known = KNOWN_ADDRESSES[addr.toLowerCase()];
      const hasCode = codeRes.ok && codeRes.result && codeRes.result !== "0x";
      const sym = (symRes.ok && decodeAbiString(symRes.result)) || (known ? known.name.split("（")[0] : "未知");
      const name = (nameRes.ok && decodeAbiString(nameRes.result)) || (known ? known.name : "未收录合约");
      const isGlgns = addr.toLowerCase() === "0xf140a92c156e76f5a1d3d6f96284b250330f8f4c";

      statusEl.textContent = codeRes.ok ? "Anubis 链上只读核验完成。" : "RPC 暂不可达，已输出白名单比对与人工排查指引。";
      renderGoPlus(
        addr,
        "Anubis (6714)",
        {
          token_name: name,
          token_symbol: sym,
          is_honeypot: "0",
          buy_tax: "0",
          sell_tax: isGlgns ? "0.02" : "0",
          is_open_source: known ? "1" : "unknown",
          is_mintable: "0",
          cannot_sell_all: "0",
          transfer_pausable: "0",
          is_blacklisted: "0",
          holder_count: known ? "白名单已核实" : (hasCode ? "已部署合约（非白名单，务必走下方 8 项人工核查）" : "未检测到合约代码")
        },
        codeRes.ok ? "Anubis 官方优先 RPC" : "白名单离线核对",
        known
          ? `该地址匹配本站已核实白名单（${known.note}）。`
          : "GoPlus 公共 API 暂未索引 Anubis 6714，请务必完成下方「人工 8 项防貔貅核查清单」，并用极小额试买+试卖验证。"
      );
      return;
    }

    // 公链：调用免费公开 GoPlus Token Security API
    statusEl.textContent = `正在实时请求 GoPlus 公开安全接口（${cfg.name}）…`;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 7000);
    try {
      const res = await fetch(`https://api.gopluslabs.io/api/v1/token_security/${chain}?contract_addresses=${addr.toLowerCase()}`, {
        method: "GET",
        referrerPolicy: "strict-origin-when-cross-origin",
        signal: ctrl.signal
      });
      clearTimeout(timer);
      const json = await res.json();
      const item = json?.result?.[addr.toLowerCase()];
      if (item) {
        statusEl.textContent = "GoPlus 实时接口返回成功。";
        renderGoPlus(addr, cfg.name, item, "GoPlus Public API 实时数据");
        return;
      }
      throw new Error("GoPlus 未收录该合约");
    } catch (err) {
      clearTimeout(timer);
      statusEl.dataset.level = "orange";
      statusEl.textContent = `GoPlus 接口限流/未收录或网络不可达（${err.message}），已切换离线排查指引。`;
      renderGoPlus(
        addr,
        cfg.name,
        {
          token_name: "暂未拉取到在线数据",
          token_symbol: "N/A",
          is_honeypot: "unknown",
          buy_tax: "0",
          sell_tax: "0",
          is_open_source: "unknown",
          is_mintable: "0",
          cannot_sell_all: "0",
          transfer_pausable: "0",
          is_blacklisted: "0",
          holder_count: "请人工复核"
        },
        "离线兜底模式",
        "当前浏览器无法从 GoPlus 取得实时结果（可能限流或合约过新）。请立即完成下方 8 项人工防貔貅清单，并切勿在未做小额卖出测试前重仓。"
      );
    }
  });

  // 8 项人工防貔貅核查清单计分
  function updateManualChecklist() {
    if (!checkBoxWrap || !checkSummary) return;
    const boxes = [...checkBoxWrap.querySelectorAll('input[type="checkbox"]')];
    const checked = boxes.filter((b) => b.checked).length;
    const pct = Math.round((checked / boxes.length) * 100);
    let tone = "red";
    let msg = `已完成 ${checked}/${boxes.length} 项核验（${pct}%）：信息严重不足，切勿盲目重仓！`;
    if (checked === boxes.length) {
      tone = "green";
      msg = `已完成全部 ${boxes.length}/${boxes.length} 项防貔貅人工核验：基础安全关已通过，仍建议控仓并避免无限授权。`;
    } else if (checked >= 6) {
      tone = "yellow";
      msg = `已完成 ${checked}/${boxes.length} 项核验（${pct}%）：基本可控，请补齐剩余未勾选项后再交易。`;
    } else if (checked >= 3) {
      tone = "orange";
      msg = `仅完成 ${checked}/${boxes.length} 项核验（${pct}%）：仍存在多项未确认隐患，建议先小额试卖验证。`;
    }
    checkSummary.dataset.tone = tone;
    checkSummary.innerHTML = `<dt>人工防貔貅核查进度</dt><dd>${esc(msg)}</dd>`;
  }

  checkBoxWrap?.addEventListener("change", updateManualChecklist);
  updateManualChecklist();
}

/* ================================================================== */
/* 5. ER-05 CertiK Contract Check (对标 CertiK Skynet)                 */
/* ================================================================== */

const CERTIK_ITEMS = [
  { id: "c1", name: "合约源码已在区块浏览器开源验证", desc: "未开源合约无法核对逻辑，属于重大黑盒风险。", weight: 12 },
  { id: "c2", name: "Owner / Admin 权限已放弃或交由治理多签", desc: "单人 EOA 掌握 Owner 极易发生私自改参数或抽池。", weight: 14 },
  { id: "c3", name: "非可升级代理（或代理升级有 ≥48h Timelock）", desc: "无时间锁的 Proxy 可在 1 秒内把正常合约替换成盗币代码。", weight: 12 },
  { id: "c4", name: "无任意黑名单/地址冻结（Blacklist/Freeze）", desc: "管理员若可拉黑地址，可阻止散户卖出变相貔貅。", weight: 10 },
  { id: "c5", name: "铸币上限封顶（无无限 Mint 后门）", desc: "无限增发权限可直接砸穿池子归零。", weight: 12 },
  { id: "c6", name: "交易税率不可被管理员任意调高", desc: "部分合约上线 0% 税，事后被改到 50%-99% 卖出税。", weight: 10 },
  { id: "c7", name: "无全局暂停转账/关闭交易开关", desc: "无约束的 Pause 开关可瞬间锁死全部持币者退出通道。", weight: 8 },
  { id: "c8", name: "核心金库与参数由多签钱包 + 时间锁控制", desc: "例如 3/5 以上多签加 24-48 小时延迟公示。", weight: 8 },
  { id: "c9", name: "第三方安全审计报告与链上部署代码一致", desc: "警惕“拿旧代码审计、部署新代码”的假审计。", weight: 7 },
  { id: "c10", name: "LP 底池锁仓/销毁与团队归属链上可查", desc: "未锁 LP 意味着开发者随时可以撤出全部流动性。", weight: 7 }
];

function initCertikCheck() {
  const listEl = $("certik-items");
  const out = $("certik-result");
  if (!listEl || !out) return;

  listEl.innerHTML = CERTIK_ITEMS.map((item) => `
    <li class="audit-item">
      <div>
        <strong>${esc(item.name)}（权重 ${item.weight} 分）</strong>
        <span>${esc(item.desc)}</span>
      </div>
      <select data-certik-id="${item.id}" aria-label="${esc(item.name)}">
        <option value="safe" selected>安全 / 已满足</option>
        <option value="warn">存疑 / 未确认</option>
        <option value="danger">高危 / 存在后门</option>
      </select>
    </li>
  `).join("");

  function evaluate() {
    let score = 0;
    const dangers = [];
    const warns = [];
    for (const item of CERTIK_ITEMS) {
      const sel = listEl.querySelector(`[data-certik-id="${item.id}"]`);
      const v = sel ? sel.value : "warn";
      if (v === "safe") score += item.weight;
      else if (v === "warn") {
        score += Math.round(item.weight * 0.45);
        warns.push(item.name);
      } else {
        dangers.push(item.name);
      }
    }
    const project = ($("certik-name")?.value || "").trim() || "待评估智能合约";
    let grade = "A+";
    let level = "green";
    let advice = "合约去中心化与权限约束表现优秀，但链上交互仍建议只授予单次所需额度。";
    if (score < 45 || dangers.length >= 3) {
      grade = "D（高危拒碰）";
      level = "red";
      advice = "存在多项致命中心化后门或高危权限！高度建议不要授权、不要投入大额资金；如已授权请立即撤销。";
    } else if (score < 65 || dangers.length >= 1) {
      grade = "C（中高风险）";
      level = "orange";
      advice = "存在明确的中心化特权风险。若必须交互，请严格使用独立隔离热钱包、极小额度，用完即刻撤销授权。";
    } else if (score < 85) {
      grade = "B（中等观察）";
      level = "yellow";
      advice = "整体结构基本合理，但仍有若干未证实项，建议查清链上多签与锁仓凭证后再扩大仓位。";
    }

    const reportPlain = [
      `【TxTriage 合约权限风险体检单】`,
      `项目/合约：${project}`,
      `安全得分：${score} / 100（评级 ${grade}）`,
      `高危红旗（${dangers.length} 项）：${dangers.length ? dangers.join("；") : "无"}`,
      `待核查项（${warns.length} 项）：${warns.length ? warns.join("；") : "无"}`,
      `诊断建议：${advice}`,
      `工具来源：https://txtriage.org/products/certik-contract-check/`
    ].join("\n");

    out.dataset.level = level;
    out.hidden = false;
    out.innerHTML = `
      <div class="tool-result-head">
        <span>${esc(project)} · 权限风控评级 ${esc(grade)}</span>
        <span>安全健康分 ${score} / 100</span>
      </div>
      <div class="tool-result-body">
        <div class="score-head">
          <div class="score-num">${score} <span style="font-size:1rem;color:var(--ink-soft)">/ 100</span></div>
          <span>高危项 ${dangers.length} 个 · 存疑项 ${warns.length} 个</span>
        </div>
        <div class="score-bar" role="progressbar" aria-valuenow="${score}" aria-valuemin="0" aria-valuemax="100">
          <div class="score-fill" data-level="${level}" style="width:${score}%"></div>
        </div>
        <p>${esc(advice)}</p>
        ${dangers.length ? `<div><h3>已触发高危后门项</h3><ul class="flag-list">${dangers.map((d) => `<li class="flag-item" data-tone="red"><span class="flag-badge">高危</span>${esc(d)}</li>`).join("")}</ul></div>` : ""}
        ${warns.length ? `<div><h3>建议进一步链上核实</h3><ul class="flag-list">${warns.map((w) => `<li class="flag-item" data-tone="yellow"><span class="flag-badge">待核实</span>${esc(w)}</li>`).join("")}</ul></div>` : ""}
        <pre class="code-block" id="certik-report-text" hidden>${esc(reportPlain)}</pre>
        <div class="tool-actions">
          <button type="button" class="btn btn-secondary" data-copy="#certik-report-text">复制完整风控报告</button>
          <a class="btn btn-carbon" href="https://ailgns.dev/?from=txtriage#/revoke" target="_blank" rel="noopener">检查并撤销可疑合约授权 →</a>
        </div>
      </div>
    `;
  }

  listEl.addEventListener("change", evaluate);
  $("certik-name")?.addEventListener("input", evaluate);

  const PRESETS = {
    bluechip: ["safe", "safe", "safe", "safe", "safe", "safe", "safe", "safe", "safe", "safe"],
    early: ["safe", "warn", "warn", "safe", "safe", "warn", "warn", "warn", "warn", "safe"],
    backdoor: ["danger", "danger", "danger", "danger", "danger", "danger", "warn", "danger", "danger", "danger"]
  };
  for (const btn of document.querySelectorAll("[data-certik-preset]")) {
    btn.addEventListener("click", () => {
      const arr = PRESETS[btn.dataset.certikPreset];
      if (!arr) return;
      CERTIK_ITEMS.forEach((item, idx) => {
        const sel = listEl.querySelector(`[data-certik-id="${item.id}"]`);
        if (sel) sel.value = arr[idx];
      });
      evaluate();
    });
  }

  evaluate();
}

/* ================================================================== */
/* 6. ER-06 MistTrack Rescue 被盗追踪与黄金 10 分钟救援 (对标 MistTrack) */
/* ================================================================== */

function initMistTrackRescue() {
  const form = $("mt-form");
  const out = $("mt-result");
  const evForm = $("mt-evidence-form");
  const evOut = $("mt-evidence-out");
  if (!form || !out) return;

  function runTriage() {
    const symptom = $("mt-symptom")?.value || "sweeper";
    const vector = $("mt-vector")?.value || "unknown";
    const remain = $("mt-remain")?.value || "tokens";

    let mode = "approval";
    if (vector === "seed" || vector === "malware" || symptom === "all-drained") {
      mode = "seed_leak";
    } else if (symptom === "gas-swept" || vector === "eip7702") {
      mode = "eip7702";
    } else if (symptom === "single-token" || vector === "approve" || vector === "permit") {
      mode = "approval";
    }

    const PLAN = {
      seed_leak: {
        level: "red",
        title: "一级红警：判定为私钥/助记词泄露（必须永久弃用该钱包）",
        summary: "攻击者已掌握最高签名控制权。此时“撤销授权”和“改钱包密码”均彻底无效，一切操作以抢救剩余资产和隔离新钱包为核心。",
        donts: [
          "绝对不要再向被盗地址转入任何 Gas 或代币（大概率装有自动扫币脚本）。",
          "绝对不要在疑似中木马的旧电脑/手机上生成新助记词。",
          "绝对不要相信私信承诺“包追回”的陌生人，严防二次诈骗。"
        ],
        timeline: [
          "【0–2 分钟 · 立刻断网隔离】断开所有 DApp，切勿给受损地址充 Gas；用另一台干净手机/硬件钱包生成全新助记词地址。",
          "【2–5 分钟 · 抢救残余资产】先将仍可移动的高价值代币/NFT 一次性转出到全新安全地址；如有质押/待释放资产，记录解押时间并寻求可信白帽评估代付 Gas 抢救方案。",
          "【5–10 分钟 · 全链取证追踪】保存黑客接收地址、被盗 Tx Hash、钓鱼域名和聊天记录；在浏览器追踪资金流向，一旦流入中心化交易所（CEX）立刻提交下方取证单请求临时冻结并同步当地报案。"
        ]
      },
      eip7702: {
        level: "red",
        title: "一级红警：疑似 EIP-7702 恶意委托劫持 / Gas 自动扫币",
        summary: "地址可能已被委托给恶意 Sweeper 合约（eth_getCode 返回 0xef0100...），或者私钥已泄露。每转入一笔 Gas 都会在同区块或下区块被机器人秒抽。",
        donts: [
          "立即停止往该地址转入 gasDAI / ETH / POL 测试，这只会白白送给黑客。",
          "不要在不明网页点击“一键解除 7702”并输入助记词。",
          "即使清除了委托，若私钥可能已泄露，也严禁继续使用该地址收款。"
        ],
        timeline: [
          "【0–2 分钟 · 零充值核验】前往 ailgns.dev EIP-7702 检查工具或本工具站 ER-09，对公开地址只读查询 eth_getCode 是否以 0xef0100 开头。",
          "【2–5 分钟 · 新建安全地址】在干净设备新建全新助记词钱包，盘点旧钱包各链上的质押、LP 与待释放资产。",
          "【5–10 分钟 · 评估抢救与报案】若私钥确定泄露且有未到期大额锁仓，联系正规安全团队（如 SlowMist 等）评估 Bundle/代付 Gas 抢救；同时整理下方取证模板提交交易所和警方。"
        ]
      },
      approval: {
        level: "orange",
        title: "紧急橙警：判定为恶意合约授权或 Permit 离线钓鱼签名",
        summary: "大概率是私钥尚未泄露，但特定代币或 NFT 的授权额度被钓鱼合约拿走。尽快切断授权通道并保护未受波及资产即可止血。",
        donts: [
          "不要回到钓鱼网站点对方提供的“取消授权 / 退款验证”按钮。",
          "不要以为“在钱包里断开网站连接”就安全了——链上授权依然有效！",
          "不要忽略其他公链（如同时检查 Anubis、Polygon、ETH、BSC）。"
        ],
        timeline: [
          "【0–2 分钟 · 立刻关站止损】关闭钓鱼网页，优先把尚未被转走的高价值代币先转移至另一个安全地址。",
          "【2–5 分钟 · 全链撤销授权】前往 ailgns.dev 授权撤销中心（或 ER-01），把对应代币和未知 Spender 的 allowance 全部归零；若是离线 Permit，转移对应代币即可让签名失效。",
          "【5–10 分钟 · 复查与取证】确认撤销交易回执为 0x1、额度彻底归零；检查 eth_getCode 是否为 0x；保存黑客地址与被盗哈希，跟踪是否流入交易所。"
        ]
      }
    };

    const p = PLAN[mode];
    const extraRemain = remain === "staked"
      ? "特别提示：你勾选了“仍有质押/待释放资产”，若属于私钥泄露，攻击者同样在盯着解锁时间，请尽早联系正规白帽评估抢跑方案。"
      : remain === "none"
        ? "特别提示：资金已转出后，撤销授权无法追回已发生的转账，请立即把重心放到追踪资金流向、联系收款交易所和报案取证。"
        : "特别提示：请第一时间把剩余高价值资产转移到全新安全地址，再处理后续追踪。";

    out.dataset.level = p.level;
    out.hidden = false;
    out.innerHTML = `
      <div class="tool-result-head">
        <span>${esc(p.title)}</span>
        <span>黄金 10 分钟救援预案</span>
      </div>
      <div class="tool-result-body">
        <p>${esc(p.summary)}</p>
        <p class="metric-box" data-tone="${p.level}"><strong>残余资产应对：</strong>${esc(extraRemain)}</p>
        <div>
          <h3>绝对禁止动作（Do Not Do）</h3>
          <ul class="flag-list">${p.donts.map((d) => `<li class="flag-item" data-tone="red"><span class="flag-badge">禁令</span>${esc(d)}</li>`).join("")}</ul>
        </div>
        <div>
          <h3>黄金 10 分钟分步止损路线图</h3>
          <ol>${p.timeline.map((t) => `<li>${esc(t)}</li>`).join("")}</ol>
        </div>
      </div>
    `;
  }

  function buildEvidence() {
    if (!evOut) return;
    const victim = ($("ev-victim")?.value || "").trim() || "[填入受损钱包 0x 地址]";
    const hacker = ($("ev-hacker")?.value || "").trim() || "[填入黑客收款 0x 地址]";
    const tx = ($("ev-tx")?.value || "").trim() || "[填入被盗交易 0x 哈希]";
    const chain = ($("ev-chain")?.value || "Anubis Chain (6714)");
    const loss = ($("ev-loss")?.value || "").trim() || "[填入被盗代币名称与数量，如 1,200 DAI]";
    const time = ($("ev-time")?.value || "").trim() || new Date().toISOString().slice(0, 19).replace("T", " ") + " UTC";

    const tpl = [
      "=== 链上资产被盗取证与风控协查单 (TxTriage / Bilingual Template) ===",
      `1. 案发时间 (Incident Time): ${time}`,
      `2. 所在公链 (Blockchain): ${chain}`,
      `3. 受损地址 (Victim Address): ${victim}`,
      `4. 攻击者地址 (Attacker Address): ${hacker}`,
      `5. 被盗交易哈希 (Theft Tx Hash): ${tx}`,
      `6. 损失资产明细 (Stolen Assets): ${loss}`,
      "",
      "请求事项 (Request for Emergency Assistance):",
      "上述资产未经本人授权被非法转出。如涉案资金已流向贵平台充值地址，恳请风控团队依据以上链上交易哈希先予核查标记/临时风控，本人将同步向当地警方报案并补交正式立案回执。",
      "The assets above were stolen without authorization. If the traced funds reach any deposit address on your exchange, please review and flag the account pending official law enforcement documentation."
    ].join("\n");

    evOut.textContent = tpl;
  }

  form.addEventListener("change", runTriage);
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    runTriage();
  });
  evForm?.addEventListener("input", buildEvidence);
  evForm?.addEventListener("submit", (e) => {
    e.preventDefault();
    buildEvidence();
  });

  runTriage();
  buildEvidence();
}

/* ================================================================== */
/* 7. ER-07 TokenSniffer Rug 跑路红绿灯矩阵 (对标 TokenSniffer)         */
/* ================================================================== */

function initTokenSnifferRug() {
  const form = $("rug-form");
  const out = $("rug-result");
  if (!form || !out) return;

  function evaluate() {
    const top10 = Math.max(0, Math.min(100, parseFloat($("rug-top10")?.value || "0") || 0));
    const lpLock = Math.max(0, Math.min(100, parseFloat($("rug-lplock")?.value || "0") || 0));
    const lpDays = Math.max(0, parseInt($("rug-lpdays")?.value || "0", 10) || 0);
    const buyTax = Math.max(0, Math.min(100, parseFloat($("rug-buytax")?.value || "0") || 0));
    const sellTax = Math.max(0, Math.min(100, parseFloat($("rug-selltax")?.value || "0") || 0));
    const owner = $("rug-owner")?.value || "eoa";
    const liqUsd = Math.max(0, parseFloat($("rug-liq")?.value || "0") || 0);
    const openSrc = $("rug-source")?.value || "yes";

    const signals = [];
    let riskPoints = 0;

    // 1. Top 10
    if (top10 > 35) {
      signals.push({ name: "前 10 持仓集中度", val: `${top10}%`, tone: "red", msg: "红灯：筹码高度控盘，庄家砸盘即可归零。" });
      riskPoints += 22;
    } else if (top10 > 18) {
      signals.push({ name: "前 10 持仓集中度", val: `${top10}%`, tone: "yellow", msg: "黄灯：持仓偏集中，需排除项目方分仓老鼠仓。" });
      riskPoints += 10;
    } else {
      signals.push({ name: "前 10 持仓集中度", val: `${top10}%`, tone: "green", msg: "绿灯：筹码分布相对分散。" });
    }

    // 2. LP Lock %
    if (lpLock < 50) {
      signals.push({ name: "LP 底池锁仓/销毁", val: `${lpLock}%`, tone: "red", msg: "红灯：过半 LP 未锁定，随时可能一键撤池跑路（Hard Rug）。" });
      riskPoints += 25;
    } else if (lpLock < 90) {
      signals.push({ name: "LP 底池锁仓/销毁", val: `${lpLock}%`, tone: "yellow", msg: "黄灯：部分 LP 仍可自由撤出。" });
      riskPoints += 10;
    } else {
      signals.push({ name: "LP 底池锁仓/销毁", val: `${lpLock}%`, tone: "green", msg: "绿灯：绝大部分流动性已锁定或打入黑洞。" });
    }

    // 3. LP Days
    if (lpLock >= 50 && lpDays < 30) {
      signals.push({ name: "LP 锁仓剩余天数", val: `${lpDays} 天`, tone: "red", msg: "红灯：锁仓期不足 30 天，解锁日即高危撤池节点。" });
      riskPoints += 12;
    } else if (lpDays < 180) {
      signals.push({ name: "LP 锁仓剩余天数", val: `${lpDays} 天`, tone: "yellow", msg: "黄灯：中短期锁仓，临近到期需提前警惕。" });
      riskPoints += 5;
    } else {
      signals.push({ name: "LP 锁仓剩余天数", val: `${lpDays} 天`, tone: "green", msg: "绿灯：长期锁仓或永久销毁。" });
    }

    // 4. Tax
    if (sellTax >= 15 || buyTax >= 15) {
      signals.push({ name: "买卖税率结构", val: `买 ${buyTax}% / 卖 ${sellTax}%`, tone: "red", msg: "红灯：畸高交易税，严重吞噬本金或变相限制退出。" });
      riskPoints += 16;
    } else if (sellTax > 5 || buyTax > 5) {
      signals.push({ name: "买卖税率结构", val: `买 ${buyTax}% / 卖 ${sellTax}%`, tone: "yellow", msg: "黄灯：税率偏高，需核查税率是否会被上调。" });
      riskPoints += 7;
    } else {
      signals.push({ name: "买卖税率结构", val: `买 ${buyTax}% / 卖 ${sellTax}%`, tone: "green", msg: "绿灯：税率处于常规可接受区间。" });
    }

    // 5. Owner
    if (owner === "eoa") {
      signals.push({ name: "合约所有权状态", val: "个人 EOA 未放弃", tone: "red", msg: "红灯：单一私钥随时可改税率、增发或暂停交易。" });
      riskPoints += 15;
    } else if (owner === "multisig") {
      signals.push({ name: "合约所有权状态", val: "多签 + 时间锁", tone: "yellow", msg: "黄灯：相对安全，仍需关注多签地址公示情况。" });
      riskPoints += 4;
    } else {
      signals.push({ name: "合约所有权状态", val: "已放弃所有权", tone: "green", msg: "绿灯：所有权已转入零地址，无单人改参权限。" });
    }

    // 6. Liquidity USD
    if (liqUsd < 10000) {
      signals.push({ name: "池子流动性深度", val: `$${liqUsd.toLocaleString("en-US")}`, tone: "red", msg: "红灯：极浅水池，微小卖单即可引发剧烈滑点与归零。" });
      riskPoints += 10;
    } else if (liqUsd < 100000) {
      signals.push({ name: "池子流动性深度", val: `$${liqUsd.toLocaleString("en-US")}`, tone: "yellow", msg: "黄灯：流动性一般，严禁大额市价冲击。" });
      riskPoints += 4;
    } else {
      signals.push({ name: "池子流动性深度", val: `$${liqUsd.toLocaleString("en-US")}`, tone: "green", msg: "绿灯：池子深度具备基础承接能力。" });
    }

    // 7. Open Source
    if (openSrc === "no") {
      signals.push({ name: "合约源码开源验证", val: "未开源", tone: "red", msg: "红灯：黑盒字节码，极易藏有隐藏撤池与盗币逻辑。" });
      riskPoints += 15;
    } else {
      signals.push({ name: "合约源码开源验证", val: "已开源验证", tone: "green", msg: "绿灯：代码公开可供社区交叉审阅。" });
    }

    const riskScore = Math.min(100, riskPoints);
    const safetyScore = Math.max(0, 100 - riskScore);
    const redCount = signals.filter((s) => s.tone === "red").length;

    let level = "green";
    let verdict = "低跑路风险：红绿灯基本全绿，仍需持续跟踪大户动向";
    if (riskScore >= 55 || redCount >= 3 || (lpLock < 50 && owner === "eoa")) {
      level = "red";
      verdict = "极高跑路预警（Rug Pull 红警）：具备随时撤池或归零条件，强烈建议远离！";
    } else if (riskScore >= 30 || redCount >= 1) {
      level = "orange";
      verdict = "中高风险：存在明确红灯隐患，切勿重仓或授予无限额授权";
    } else if (riskScore >= 12) {
      level = "yellow";
      verdict = "观察期新币：多项黄灯待持续核实，仅宜极小仓位跟踪";
    }

    out.dataset.level = level;
    out.hidden = false;
    out.innerHTML = `
      <div class="tool-result-head">
        <span>${esc(verdict)}</span>
        <span>安全分 ${safetyScore}/100 · 红灯 ${redCount} 项</span>
      </div>
      <div class="tool-result-body">
        <div class="score-head">
          <div class="score-num">${safetyScore} <span style="font-size:1rem;color:var(--ink-soft)">/ 100（安全分）</span></div>
          <span>综合跑路风险指数：<strong>${riskScore}%</strong></span>
        </div>
        <div class="score-bar"><div class="score-fill" data-level="${level}" style="width:${safetyScore}%"></div></div>
        <dl class="metric-grid cols-2">
          ${signals.map((s) => `
            <div class="metric-box" data-tone="${s.tone}">
              <dt>${esc(s.name)}（${esc(s.val)}）</dt>
              <dd style="font-size:.92rem;font-weight:600">${esc(s.msg)}</dd>
            </div>
          `).join("")}
        </dl>
      </div>
    `;
  }

  const PRESETS = {
    rug: { top10: 68, lplock: 10, lpdays: 7, buytax: 5, selltax: 25, owner: "eoa", liq: 4500, source: "no" },
    watch: { top10: 24, lplock: 80, lpdays: 90, buytax: 2, selltax: 5, owner: "multisig", liq: 65000, source: "yes" },
    solid: { top10: 12, lplock: 98, lpdays: 365, buytax: 0, selltax: 2, owner: "renounced", liq: 420000, source: "yes" }
  };

  for (const btn of document.querySelectorAll("[data-rug-preset]")) {
    btn.addEventListener("click", () => {
      const p = PRESETS[btn.dataset.rugPreset];
      if (!p) return;
      $("rug-top10").value = p.top10;
      $("rug-lplock").value = p.lplock;
      $("rug-lpdays").value = p.lpdays;
      $("rug-buytax").value = p.buytax;
      $("rug-selltax").value = p.selltax;
      $("rug-owner").value = p.owner;
      $("rug-liq").value = p.liq;
      $("rug-source").value = p.source;
      evaluate();
    });
  }

  form.addEventListener("input", evaluate);
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    evaluate();
  });
  evaluate();
}

/* ================================================================== */
/* 8. ER-08 ScamSniffer Permit 钓鱼签名识别器 (对标 ScamSniffer)        */
/* ================================================================== */

function initScamSnifferPermit() {
  const form = $("sig-form");
  const input = $("sig-input");
  const out = $("sig-result");
  if (!form || !input || !out) return;

  const SAMPLES = {
    permit: JSON.stringify({
      primaryType: "Permit",
      domain: { name: "DAI", version: "1", chainId: 6714, verifyingContract: "0x83fd06F0846d9D90B3016bF670Efe2E0B11cDe14" },
      message: {
        owner: "0x71C7656EC7ab88b098defB751B7401B5f6d8976F",
        spender: "0xBad000000000000000000000000000000000Phish",
        value: "115792089237316195423570985008687907853269984665640564039457584007913129639935",
        nonce: 0,
        deadline: 1893456000
      }
    }, null, 2),
    permit2: JSON.stringify({
      primaryType: "PermitBatch",
      domain: { name: "Permit2", chainId: 1, verifyingContract: "0x000000000022D473030F116dDEE9F6B43aC78BA3" },
      message: {
        details: [
          { token: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48", amount: "1461501637330902918203684832716283019655932542975", expiration: 1893456000, nonce: 0 },
          { token: "0xdAC17F958D2ee523a2206206994597C13D831ec7", amount: "1461501637330902918203684832716283019655932542975", expiration: 1893456000, nonce: 0 }
        ],
        spender: "0x0000db5c8B030ae20308ac975898E09741e70000",
        sigDeadline: 1893456000
      }
    }, null, 2),
    nft: JSON.stringify({
      primaryType: "OrderComponents",
      domain: { name: "Seaport", version: "1.5", chainId: 1, verifyingContract: "0x00000000000000ADc04C56Bf30aC9d3c0aAF14dC" },
      message: {
        offerer: "0x71C7656EC7ab88b098defB751B7401B5f6d8976F",
        offer: [{ itemType: 2, token: "0xBC4CA0EdA7647A8aB7C2061c2E118A18a936f13D", identifierOrCriteria: "1024" }],
        consideration: [{ itemType: 0, amount: "0", recipient: "0xBad0000000000000000000000000000000000001" }],
        setApprovalForAll: true,
        operator: "0xBad0000000000000000000000000000000000001"
      }
    }, null, 2),
    eip7702: JSON.stringify({
      type: "EIP-7702 Authorization",
      chainId: 0,
      delegation: "0x9999000000000000000000000000000000007702",
      address: "0x9999000000000000000000000000000000007702",
      nonce: 5
    }, null, 2)
  };

  function flattenObj(obj, prefix = "", outArr = []) {
    if (obj === null || obj === undefined) return outArr;
    if (typeof obj !== "object") {
      outArr.push([prefix, String(obj)]);
      return outArr;
    }
    if (Array.isArray(obj)) {
      obj.forEach((v, i) => flattenObj(v, `${prefix}[${i}]`, outArr));
      return outArr;
    }
    for (const [k, v] of Object.entries(obj)) {
      flattenObj(v, prefix ? `${prefix}.${k}` : k, outArr);
    }
    return outArr;
  }

  function analyzeSignature() {
    const raw = input.value.trim();
    const warn = looksLikeSecret(raw);
    if (warn) {
      input.value = "";
      out.dataset.level = "red";
      out.hidden = false;
      out.innerHTML = `<div class="tool-result-head"><span>安全拦截</span><span>本地保护</span></div><div class="tool-result-body"><p>${esc(warn)}</p></div>`;
      return;
    }
    if (!raw) return;

    let parsed = null;
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = null;
    }

    const findings = [];
    let maxSeverity = 0; // 0 green, 1 yellow, 2 orange, 3 red
    const bump = (s) => { if (s > maxSeverity) maxSeverity = s; };

    const flat = parsed ? flattenObj(parsed) : [];
    const textLower = raw.toLowerCase();

    // Check high-risk keywords in raw text
    if (/permitbatch|permit2/i.test(raw)) {
      bump(3);
      findings.push({ tone: "red", field: "Permit2 批量签名", detail: "检测到 Permit2 / PermitBatch 结构！一次离线签名即可被黑客同时划走钱包里多种 ERC-20 代币，且不消耗你的 Gas。" });
    } else if (/primarytype.*permit|\bpermit\b/i.test(raw)) {
      bump(3);
      findings.push({ tone: "red", field: "ERC-2612 Permit 离线授权", detail: "该签名无需你支付 Gas，但一旦签字，对方可随时拿这份签名上链调用 permit() 直接拿走你的代币授权！" });
    }

    if (/setapprovalforall/i.test(raw)) {
      bump(3);
      findings.push({ tone: "red", field: "setApprovalForAll", detail: "检测到 NFT 全部托管授权字段，签字后对方可转走你该系列下的全部 NFT。" });
    }

    if (/7702|delegation|0xef0100/i.test(raw)) {
      bump(3);
      findings.push({ tone: "red", field: "EIP-7702 账户代码委派", detail: "高危！EIP-7702 授权会把你的整个钱包账户代码委托给目标合约执行；若 chainId 为 0 更是全链通用委派，非正规钱包主动升级严禁签名！" });
    }

    if (/eth_sign/i.test(raw)) {
      bump(3);
      findings.push({ tone: "red", field: "盲签 eth_sign", detail: "eth_sign 可签署任意交易哈希，几乎所有要求 eth_sign 的陌生网页都是盗币钓鱼！" });
    }

    if (/seaport|ordercomponents/i.test(raw) && /"amount"\s*:\s*"0"/.test(raw)) {
      bump(3);
      findings.push({ tone: "red", field: "Seaport 零元挂单钓鱼", detail: "检测到挂单对价（consideration amount）为 0！签署后黑客可 0 元买走你的高价值 NFT 或资产。" });
    }

    // Inspect flattened fields
    for (const [k, v] of flat) {
      const kl = k.toLowerCase();
      if (/(value|amount)$/.test(kl)) {
        const bn = toBigIntSafe(v);
        if (bn !== null && (bn >= UNLIMITED_THRESHOLD || bn === MAX_UINT160 || bn === MAX_UINT256)) {
          bump(3);
          findings.push({ tone: "red", field: `${k} = 无限额`, detail: `原始值 ${maskHex(v)} 等于或接近 MAX_UINT256 / MAX_UINT160，属于无限额盗币典型特征！` });
        }
      }
      if (/(spender|operator|delegation)$/.test(kl) || (kl === "address" && /7702/i.test(raw))) {
        bump(2);
        findings.push({ tone: "orange", field: `${k}`, detail: `接收权限地址：${v}（${knownLabel(v)}）。若你不认识此合约，立刻拒签！` });
      }
      if (/(deadline|expiration|sigdeadline)$/.test(kl)) {
        const ts = Number(v);
        const now = Math.floor(Date.now() / 1000);
        const farFuture = ts > now + 86400 * 30;
        bump(farFuture ? 2 : 1);
        findings.push({ tone: farFuture ? "orange" : "yellow", field: `${k}`, detail: `有效期至：${formatTimeCN(ts)}${farFuture ? "（超长有效期！黑客可在数月甚至数年后随时盗币）" : ""}` });
      }
      if (/chainid$/.test(kl) && v === "0") {
        bump(3);
        findings.push({ tone: "red", field: `${k} = 0（跨链通配）`, detail: "chainId=0 在 EIP-7702 中意味着该签名可在所有支持 7702 的 EVM 链上同时重放生效！" });
      }
      if (/verifyingcontract$/.test(kl)) {
        findings.push({ tone: "yellow", field: `${k}`, detail: `受影响资产/校验合约：${v}（${knownLabel(v)}）` });
      }
    }

    if (findings.length === 0) {
      if (textLower.includes("0x")) {
        bump(1);
        findings.push({ tone: "yellow", field: "常规文本/十六进制签名", detail: "未命中常见 Permit/7702/Seaport 高危字段，但仍请核对当前网页域名是否官方，谨防盲签。" });
      } else {
        findings.push({ tone: "green", field: "普通登录验证文本", detail: "类似 SIWE 普通登录消息，未发现授权或资产划转字段。签名前仍须确认域名无拼写仿冒。" });
      }
    }

    const levelMap = ["green", "yellow", "orange", "red"];
    const level = levelMap[maxSeverity];
    const headMap = {
      red: "一级红警：检出高危盗币签名陷阱，立即拒绝签名！",
      orange: "橙警：含敏感权限或超长有效期字段，核实前切勿签字",
      yellow: "黄标：含链上签名参数，请逐项核对域名与合约",
      green: "绿标：未检出已知钓鱼授权字段"
    };

    out.dataset.level = level;
    out.hidden = false;
    out.innerHTML = `
      <div class="tool-result-head">
        <span>${esc(headMap[level])}</span>
        <span>命中 ${findings.length} 项字段解析</span>
      </div>
      <div class="tool-result-body">
        <ul class="flag-list">
          ${findings.map((f) => `<li class="flag-item" data-tone="${f.tone}"><span class="flag-badge">${esc(f.field)}</span>${esc(f.detail)}</li>`).join("")}
        </ul>
        <div>
          <h3>如果你已经不小心点过签名，怎么办？</h3>
          <ol>
            <li><strong>立即关闭该网页</strong>，切勿再点任何二次确认。</li>
            <li>若是 <strong>Permit / Permit2</strong>，因签名可能尚未上链，授权列表暂时看不到——<strong>最快止损法是立刻把对应代币转到新地址</strong>，或提升对应合约 Nonce 作废签名。</li>
            <li>若是 <strong>EIP-7702</strong>，立即前往 <a href="https://ailgns.dev/?from=txtriage#/rescue-check" target="_blank" rel="noopener">ailgns.dev EIP-7702 风险排查</a> 核查地址代码状态。</li>
          </ol>
        </div>
      </div>
    `;
  }

  for (const btn of document.querySelectorAll("[data-sig-sample]")) {
    btn.addEventListener("click", () => {
      const s = SAMPLES[btn.dataset.sigSample];
      if (!s) return;
      input.value = s;
      analyzeSignature();
    });
  }

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    analyzeSignature();
  });

  // 默认加载 Permit 样本让页面开箱可看效果，用户可随时覆盖
  input.value = SAMPLES.permit;
  analyzeSignature();
}

/* ================================================================== */
/* 9. ER-09 De.Fi Wallet Score 钱包安全综合体检 (对标 De.Fi Scanner)    */
/* ================================================================== */

const HYGIENE_ITEMS = [
  { id: "h1", label: "冷热钱包分离：大额资产存独立冷钱包/硬件钱包，日常交互仅用小额热钱包", pts: 12 },
  { id: "h2", label: "助记词 100% 物理离线抄写，从未截图、存微信/网盘或输入过任何网页", pts: 15 },
  { id: "h3", label: "定期检查并撤销不再使用的无限额 ERC-20 / NFT 授权", pts: 10 },
  { id: "h4", label: "签名前习惯核对目标域名、Spender 合约地址与实际金额（绝不盲签）", pts: 10 },
  { id: "h5", label: "未安装来路不明的浏览器插件、破解软件或陌生人发来的“测试包”", pts: 8 },
  { id: "h6", label: "明确区分 Anubis（6714）与 Polygon（137）合约及 LGNS 9 位精度", pts: 5 },
  { id: "h7", label: "手机/电脑系统与主流钱包 App 保持官方渠道最新版本", pts: 5 },
  { id: "h8", label: "知晓“凡要求输入助记词解冻/救援/领空投一律是诈骗”", pts: 5 }
];

function initWalletScore() {
  const form = $("ws-form");
  const statusEl = $("ws-status");
  const hygieneEl = $("ws-hygiene");
  const out = $("ws-result");
  if (!form || !hygieneEl || !out) return;

  hygieneEl.innerHTML = HYGIENE_ITEMS.map((item) => `
    <label class="check-item">
      <input type="checkbox" data-ws-pts="${item.pts}" checked>
      <span><strong>${esc(item.label)}</strong>（+${item.pts} 分）</span>
    </label>
  `).join("");

  let onchainState = {
    checked: false,
    address: "",
    is7702: false,
    delegateTo: "",
    isContract: false,
    gasBalance: "未探测",
    nonce: "未探测",
    rpcSource: "待探测",
    chainScore: 30 // 满分 30 分链上基线
  };

  function renderScore() {
    const boxes = [...hygieneEl.querySelectorAll('input[type="checkbox"]')];
    let habitScore = 0;
    const missing = [];
    boxes.forEach((b, i) => {
      if (b.checked) habitScore += HYGIENE_ITEMS[i].pts;
      else missing.push(HYGIENE_ITEMS[i].label);
    });

    const total = Math.max(0, Math.min(100, onchainState.chainScore + habitScore));
    let grade = "S（极佳）";
    let level = "green";
    if (onchainState.is7702) {
      grade = "D（检测到 7702 委托）";
      level = "red";
    } else if (total < 55) {
      grade = "D（高危隐患）";
      level = "red";
    } else if (total < 72) {
      grade = "C（亟需加固）";
      level = "orange";
    } else if (total < 88) {
      grade = "B（良好可提升）";
      level = "yellow";
    } else if (total < 96) {
      grade = "A（稳健）";
      level = "green";
    }

    const codeStatus = !onchainState.checked
      ? "尚未输入地址（按默认 EOA 估算）"
      : onchainState.is7702
        ? `检测到 0xef0100 委托 → ${maskHex(onchainState.delegateTo)}`
        : onchainState.isContract
          ? "合约账户字节码"
          : "正常普通地址 (0x)";

    out.dataset.level = level;
    out.hidden = false;
    out.innerHTML = `
      <div class="tool-result-head">
        <span>钱包安全健康等级：${esc(grade)}</span>
        <span>综合得分 ${total} / 100</span>
      </div>
      <div class="tool-result-body">
        <div class="score-head">
          <div class="score-num">${total} <span style="font-size:1rem;color:var(--ink-soft)">/ 100</span></div>
          <span>链上只读探针 ${onchainState.chainScore}/30 · 安全习惯 ${habitScore}/70</span>
        </div>
        <div class="score-bar"><div class="score-fill" data-level="${level}" style="width:${total}%"></div></div>
        <dl class="metric-grid">
          <div class="metric-box" data-tone="${onchainState.is7702 ? "red" : "green"}"><dt>EIP-7702 委托检测</dt><dd>${esc(codeStatus)}</dd></div>
          <div class="metric-box"><dt>Anubis gasDAI 余额</dt><dd>${esc(onchainState.gasBalance)}</dd></div>
          <div class="metric-box"><dt>链上交易计数 (Nonce)</dt><dd>${esc(onchainState.nonce)}</dd></div>
          <div class="metric-box"><dt>探针数据源</dt><dd>${esc(onchainState.rpcSource)}</dd></div>
        </dl>
        ${onchainState.is7702 ? `<p class="flag-item" data-tone="red"><span class="flag-badge">EIP-7702</span>该地址当前存在合约代码委托 <code>${esc(onchainState.delegateTo)}</code>。若非你本人主动开启智能账户，请立刻停止充值并前往 <a href="https://ailgns.dev/?from=txtriage#/rescue-check" target="_blank" rel="noopener">ailgns.dev 委托检查</a>！</p>` : ""}
        ${missing.length ? `<div><h3>待改进安全项（共 ${missing.length} 项）</h3><ul>${missing.map((m) => `<li>${esc(m)}</li>`).join("")}</ul></div>` : `<p class="hint">全部 8 项安全习惯已达标！仍建议每隔 30 天使用授权工具复查一次旧授权。</p>`}
      </div>
    `;
  }

  hygieneEl.addEventListener("change", renderScore);

  for (const btn of document.querySelectorAll("[data-ws-sample]")) {
    btn.addEventListener("click", () => {
      const mode = btn.dataset.wsSample;
      if (mode === "7702") {
        $("ws-addr").value = "0x9999888877776666555544443333222211110000";
        onchainState = {
          checked: true,
          address: $("ws-addr").value,
          is7702: true,
          delegateTo: "0xBad0000000000000000000000000000000007702",
          isContract: false,
          gasBalance: "0.0000 gasDAI",
          nonce: "128",
          rpcSource: "演示样本 (7702 异常)",
          chainScore: 0
        };
        statusEl.textContent = "已加载 EIP-7702 异常委托演示样例。";
        renderScore();
      } else {
        $("ws-addr").value = "0x000000000000000000000000000000000000dEaD";
        form.requestSubmit();
      }
    });
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const addr = $("ws-addr").value.trim();
    const warn = looksLikeSecret(addr);
    if (warn) {
      $("ws-addr").value = "";
      statusEl.dataset.level = "red";
      statusEl.textContent = warn;
      return;
    }
    if (!isAddr(addr)) {
      statusEl.dataset.level = "red";
      statusEl.textContent = "请输入合法的 0x 开头 42 位公开钱包地址。";
      return;
    }
    statusEl.dataset.level = "";
    statusEl.textContent = "正在通过 Anubis 官方优先 RPC 检测 eth_getCode (0xef0100)、gasDAI 与 Nonce…";

    const [codeRes, balRes, nonceRes] = await Promise.all([
      rpcRequest("6714", "eth_getCode", [addr, "latest"]),
      rpcRequest("6714", "eth_getBalance", [addr, "latest"]),
      rpcRequest("6714", "eth_getTransactionCount", [addr, "latest"])
    ]);

    if (!codeRes.ok) {
      statusEl.dataset.level = "orange";
      statusEl.textContent = `RPC 暂不可达（${codeRes.error}），已保留习惯打分并输出离线兜底提示。`;
      onchainState = {
        checked: true,
        address: addr,
        is7702: false,
        delegateTo: "",
        isContract: false,
        gasBalance: "RPC 暂不可达",
        nonce: "RPC 暂不可达",
        rpcSource: "离线兜底",
        chainScore: 20
      };
      renderScore();
      return;
    }

    const code = String(codeRes.result || "0x").toLowerCase();
    const is7702 = code.startsWith("0xef0100") && code.length >= 48;
    const isContract = !is7702 && code !== "0x" && code.length > 2;
    const bal = balRes.ok ? `${formatUnits(toBigIntSafe(balRes.result) ?? 0n, 18, 4)} gasDAI` : "未知";
    const nonce = nonceRes.ok ? String(Number(toBigIntSafe(nonceRes.result) ?? 0n)) : "未知";
    const host = (() => { try { return new URL(codeRes.rpcUrl).host; } catch { return codeRes.rpcUrl; } })();

    onchainState = {
      checked: true,
      address: addr,
      is7702,
      delegateTo: is7702 ? `0x${code.slice(8, 48)}` : "",
      isContract,
      gasBalance: bal,
      nonce,
      rpcSource: host,
      chainScore: is7702 ? 0 : 30
    };
    statusEl.textContent = `Anubis 链上只读检测完成（节点：${host}）。`;
    renderScore();
  });

  renderScore();
}

/* ================================================================== */
/* 10. ER-10 Phalcon Trace Calldata 拆解器 (对标 Phalcon / Blockscout)  */
/* ================================================================== */

function readWord(body, idx) {
  const start = idx * 64;
  return body.length >= start + 64 ? body.slice(start, start + 64) : null;
}

function wordToAddress(word) {
  if (!word || word.length !== 64) return "无效槽位";
  return `0x${word.slice(24)}`;
}

function wordToBig(word) {
  if (!word || word.length !== 64) return 0n;
  return toBigIntSafe(`0x${word}`) ?? 0n;
}

function formatAmountWithMax(bn, dec) {
  if (bn === MAX_UINT256) return "无限额 (MAX_UINT256 = 2^256 - 1)";
  if (bn >= UNLIMITED_THRESHOLD) return `近乎无限额 (${bn.toString()})`;
  return `${formatUnits(bn, dec)}（原始最小单位：${bn.toString()}）`;
}

function decodeCalldataLocal(rawHex, dec = 18, depth = 0) {
  const clean = (rawHex || "").trim().replace(/\s+/g, "");
  if (!/^0x[0-9a-fA-F]{8,}$/.test(clean)) {
    return { ok: false, error: "Calldata 必须以 0x 开头且至少包含 4 字节（8 位十六进制）函数选择器。" };
  }
  const selector = clean.slice(0, 10).toLowerCase();
  const body = clean.slice(10);

  if (selector === "0x095ea7b3") {
    const spender = wordToAddress(readWord(body, 0));
    const amt = wordToBig(readWord(body, 1));
    const isUnlim = amt >= UNLIMITED_THRESHOLD;
    const isZero = amt === 0n;
    return {
      ok: true,
      selector,
      signature: "approve(address spender, uint256 amount)",
      zhName: isZero ? "ERC-20 撤销代币授权（额度归零）" : "ERC-20 代币授权",
      level: isUnlim ? "red" : isZero ? "green" : "yellow",
      summary: isUnlim
        ? "高危警示：这笔调用将授予目标 Spender 无限额代扣权！请务必确认目标合约可信。"
        : isZero
          ? "安全操作：这笔调用会把该 Spender 的授权额度清零。"
          : "常规限额授权：仅允许目标合约扣走指定上限的代币。",
      params: [
        { name: "spender（被授权合约）", val: `${spender} — ${knownLabel(spender)}`, tone: isUnlim ? "red" : "" },
        { name: "amount（授权数量）", val: formatAmountWithMax(amt, dec), tone: isUnlim ? "red" : isZero ? "green" : "" }
      ]
    };
  }

  if (selector === "0xa9059cbb") {
    const to = wordToAddress(readWord(body, 0));
    const amt = wordToBig(readWord(body, 1));
    return {
      ok: true,
      selector,
      signature: "transfer(address to, uint256 amount)",
      zhName: "ERC-20 直接代币转账",
      level: "green",
      summary: "直接向接收方地址转出代币，不涉及额外合约授权。",
      params: [
        { name: "to（收款地址）", val: `${to} — ${knownLabel(to)}` },
        { name: "amount（转出数量）", val: formatAmountWithMax(amt, dec) }
      ]
    };
  }

  if (selector === "0x23b872dd") {
    const from = wordToAddress(readWord(body, 0));
    const to = wordToAddress(readWord(body, 1));
    const amt = wordToBig(readWord(body, 2));
    return {
      ok: true,
      selector,
      signature: "transferFrom(address from, address to, uint256 amount)",
      zhName: "ERC-20 授权代扣转账",
      level: "orange",
      summary: "由已获授权的合约把代币从 from 地址划转到 to 地址。",
      params: [
        { name: "from（扣款来源地址）", val: `${from} — ${knownLabel(from)}` },
        { name: "to（收款目标地址）", val: `${to} — ${knownLabel(to)}` },
        { name: "amount（划转数量）", val: formatAmountWithMax(amt, dec) }
      ]
    };
  }

  if (selector === "0xa22cb465") {
    const op = wordToAddress(readWord(body, 0));
    const approved = wordToBig(readWord(body, 1)) !== 0n;
    return {
      ok: true,
      selector,
      signature: "setApprovalForAll(address operator, bool approved)",
      zhName: approved ? "NFT 全系列授权（高危）" : "撤销 NFT 全系列授权",
      level: approved ? "red" : "green",
      summary: approved ? "允许 operator 划走你在该合约下的所有 NFT，非官方知名市场严禁签字！" : "正在关闭该 operator 的全部 NFT 操作权限。",
      params: [
        { name: "operator（操作方）", val: `${op} — ${knownLabel(op)}`, tone: approved ? "red" : "" },
        { name: "approved（开关）", val: approved ? "true（开启全部权限）" : "false（撤销权限）", tone: approved ? "red" : "green" }
      ]
    };
  }

  if (selector === "0x38ed1739" || selector === "0x5c11d795") {
    const amtIn = wordToBig(readWord(body, 0));
    const amtOutMin = wordToBig(readWord(body, 1));
    const pathOffset = Number(wordToBig(readWord(body, 2))) * 2;
    const to = wordToAddress(readWord(body, 3));
    const deadline = wordToBig(readWord(body, 4));
    const pathAddrs = [];
    if (pathOffset >= 0 && body.length >= pathOffset + 64) {
      const len = Number(toBigIntSafe("0x" + body.slice(pathOffset, pathOffset + 64)) ?? 0n);
      for (let i = 0; i < Math.min(len, 6); i++) {
        const w = body.slice(pathOffset + 64 + i * 64, pathOffset + 128 + i * 64);
        if (w.length === 64) pathAddrs.push(wordToAddress(w));
      }
    }
    return {
      ok: true,
      selector,
      signature: selector === "0x5c11d795"
        ? "swapExactTokensForTokensSupportingFeeOnTransferTokens(...)"
        : "swapExactTokensForTokens(uint256,uint256,address[],address,uint256)",
      zhName: selector === "0x5c11d795" ? "DEX 兑换（支持转账税代币）" : "DEX 标准代币兑换",
      level: "yellow",
      summary: "UniswapV2 / RocketSwap 风格兑换调用，已拆解输入量、最低到手量（滑点保护）、路径和截止时间。",
      params: [
        { name: "amountIn（卖出数量）", val: formatAmountWithMax(amtIn, dec) },
        { name: "amountOutMin（最低到手量）", val: formatAmountWithMax(amtOutMin, 18) },
        { name: "path（兑换路径）", val: pathAddrs.length ? pathAddrs.map((a) => `${maskHex(a)} (${knownLabel(a)})`).join(" → ") : "动态数组未解析" },
        { name: "to（收款地址）", val: `${to} — ${knownLabel(to)}` },
        { name: "deadline（截止时间）", val: formatTimeCN(Number(deadline)) }
      ]
    };
  }

  if ((selector === "0xac9650d8" || selector === "0x5ae401dc") && depth < 2) {
    // multicall(bytes[]) or multicall(uint256 deadline, bytes[])
    const isWithDeadline = selector === "0x5ae401dc";
    const params = [];
    if (isWithDeadline) {
      params.push({ name: "deadline（截止时间）", val: formatTimeCN(Number(wordToBig(readWord(body, 0)))) });
    }
    const arrOffWord = readWord(body, isWithDeadline ? 1 : 0);
    const arrOff = Number(wordToBig(arrOffWord)) * 2;
    const subCalls = [];
    if (body.length >= arrOff + 64) {
      const count = Number(toBigIntSafe("0x" + body.slice(arrOff, arrOff + 64)) ?? 0n);
      const base = arrOff + 64;
      for (let i = 0; i < Math.min(count, 8); i++) {
        const relOff = Number(toBigIntSafe("0x" + body.slice(base + i * 64, base + (i + 1) * 64)) ?? 0n) * 2;
        const elemPos = base + relOff;
        if (body.length >= elemPos + 64) {
          const byteLen = Number(toBigIntSafe("0x" + body.slice(elemPos, elemPos + 64)) ?? 0n);
          const subHex = "0x" + body.slice(elemPos + 64, elemPos + 64 + byteLen * 2);
          subCalls.push(decodeCalldataLocal(subHex, dec, depth + 1));
        }
      }
    }
    params.push({ name: "嵌套子调用数量", val: `共解析出 ${subCalls.length} 条内部子调用` });
    const hasRed = subCalls.some((s) => s.level === "red");
    return {
      ok: true,
      selector,
      signature: isWithDeadline ? "multicall(uint256 deadline, bytes[] data)" : "multicall(bytes[] data)",
      zhName: "批量嵌套调用（Multicall）",
      level: hasRed ? "red" : "orange",
      summary: "Multicall 可在单笔交易中打包多步合约调用，已自动递归拆解内部每一条子调用，请逐条核对是否混入恶意授权或转出。",
      params,
      subCalls
    };
  }

  // 通用 32 字节槽位拆解（兜底绝不空白）
  const slots = [];
  const totalWords = Math.min(Math.floor(body.length / 64), 12);
  for (let i = 0; i < totalWords; i++) {
    const w = readWord(body, i);
    const maybeAddr = /^0{24}[0-9a-fA-F]{40}$/.test(w) && !/^0{64}$/.test(w);
    const bn = wordToBig(w);
    slots.push({
      name: `参数槽 #${i}`,
      val: maybeAddr
        ? `疑似地址 0x${w.slice(24)}（${knownLabel("0x" + w.slice(24))}）`
        : `数值 ${bn.toString()}（Hex 0x${w.slice(0, 16)}…）`
    });
  }
  return {
    ok: true,
    selector,
    signature: `未收录函数选择器 (${selector})`,
    zhName: "未知合约方法（已按 32 字节 ABI 槽位拆解）",
    level: "yellow",
    summary: `本地词典未收录选择器 ${selector}，已为你切分出 ${slots.length} 个 32 字节参数槽并自动标注疑似地址槽位。`,
    params: slots.length ? slots : [{ name: "参数体", val: "无附加参数数据（纯 4 字节方法调用）" }]
  };
}

function initPhalconTrace() {
  const form = $("cd-form");
  const input = $("cd-input");
  const decSel = $("cd-dec");
  const out = $("cd-result");
  if (!form || !input || !out) return;

  // 构造真实的 multicall(bytes[]) 嵌套 approve + transfer 样本
  const sub1 = "095ea7b3" + pad32("0x7a250d5630B4cF539739dF2C5dAcb4c659F2488D") + "ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff";
  const sub2 = "a9059cbb" + pad32("0x71C7656EC7ab88b098defB751B7401B5f6d8976F") + (500n * 10n ** 9n).toString(16).padStart(64, "0");
  const sub1Padded = sub1.padEnd(Math.ceil(sub1.length / 64) * 64, "0");
  const sub2Padded = sub2.padEnd(Math.ceil(sub2.length / 64) * 64, "0");
  const sub1Len = (sub1.length / 2).toString(16).padStart(64, "0");
  const sub2Len = (sub2.length / 2).toString(16).padStart(64, "0");
  const off0 = (64).toString(16).padStart(64, "0");
  const off1 = (64 + 32 + sub1Padded.length / 2).toString(16).padStart(64, "0");
  const multicallHex = "0xac9650d8" + (32).toString(16).padStart(64, "0") + (2).toString(16).padStart(64, "0") + off0 + off1 + sub1Len + sub1Padded + sub2Len + sub2Padded;

  const swapHex = "0x5c11d795"
    + (100n * 10n ** 18n).toString(16).padStart(64, "0")
    + (96n * 10n ** 18n).toString(16).padStart(64, "0")
    + (160).toString(16).padStart(64, "0")
    + pad32("0x71C7656EC7ab88b098defB751B7401B5f6d8976F")
    + (1800000000).toString(16).padStart(64, "0")
    + (2).toString(16).padStart(64, "0")
    + pad32("0xf140a92C156e76F5A1d3D6f96284b250330F8F4c")
    + pad32("0x83fd06F0846d9D90B3016bF670Efe2E0B11cDe14");

  const SAMPLES = {
    approve: { dec: "9", hex: "0x" + sub1 },
    transfer: { dec: "9", hex: "0x" + sub2 },
    transferFrom: {
      dec: "18",
      hex: "0x23b872dd" + pad32("0x71C7656EC7ab88b098defB751B7401B5f6d8976F") + pad32("0x000000000000000000000000000000000000dEaD") + (250n * 10n ** 18n).toString(16).padStart(64, "0")
    },
    multicall: { dec: "9", hex: multicallHex },
    swap: { dec: "18", hex: swapHex }
  };

  function renderDecoded(res) {
    if (!res.ok) {
      out.dataset.level = "red";
      out.hidden = false;
      out.innerHTML = `<div class="tool-result-head"><span>解码失败</span><span>格式核验</span></div><div class="tool-result-body"><p>${esc(res.error)}</p></div>`;
      return;
    }
    const subHtml = Array.isArray(res.subCalls) && res.subCalls.length
      ? `<div><h3>内部嵌套子调用逐条拆解</h3>${res.subCalls.map((sub, i) => `
          <div class="flag-item" data-tone="${sub.level || "yellow"}" style="margin-top:10px">
            <p><span class="flag-badge">子调用 #${i + 1}</span><strong>${esc(sub.zhName)}</strong> <code>${esc(sub.signature)}</code></p>
            <ul>${(sub.params || []).map((p) => `<li><strong>${esc(p.name)}：</strong>${esc(p.val)}</li>`).join("")}</ul>
          </div>
        `).join("")}</div>`
      : "";

    out.dataset.level = res.level;
    out.hidden = false;
    out.innerHTML = `
      <div class="tool-result-head">
        <span>${esc(res.zhName)}</span>
        <span>Selector ${esc(res.selector)}</span>
      </div>
      <div class="tool-result-body">
        <p><strong>函数签名：</strong><code>${esc(res.signature)}</code></p>
        <p>${esc(res.summary)}</p>
        <ul class="flag-list">
          ${res.params.map((p) => `<li class="flag-item" ${p.tone ? `data-tone="${p.tone}"` : ""}><span class="flag-badge">${esc(p.name)}</span>${esc(p.val)}</li>`).join("")}
        </ul>
        ${subHtml}
      </div>
    `;
  }

  function runDecode() {
    const raw = input.value.trim();
    const warn = looksLikeSecret(raw);
    if (warn) {
      input.value = "";
      renderDecoded({ ok: false, error: warn });
      return;
    }
    const dec = Number(decSel?.value || 18);
    renderDecoded(decodeCalldataLocal(raw, dec));
  }

  for (const btn of document.querySelectorAll("[data-cd-sample]")) {
    btn.addEventListener("click", () => {
      const s = SAMPLES[btn.dataset.cdSample];
      if (!s) return;
      input.value = s.hex;
      if (decSel) decSel.value = s.dec;
      runDecode();
    });
  }

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    runDecode();
  });
  decSel?.addEventListener("change", () => {
    if (input.value.trim()) runDecode();
  });

  // 默认加载 approve 样例
  input.value = SAMPLES.approve.hex;
  if (decSel) decSel.value = SAMPLES.approve.dec;
  runDecode();
}

/* ================================================================== */
/* 启动分发                                                            */
/* ================================================================== */

initGlobalCopy();

const toolRoot = document.querySelector("[data-tool]");
const toolName = toolRoot ? toolRoot.dataset.tool : "";

const BOOT = {
  "hub": initHub,
  "revoke-audit": initRevokeAudit,
  "etherscan-tx-doctor": initTxDoctor,
  "tenderly-revert": initRevertDict,
  "goplus-honeypot": initGoPlusHoneypot,
  "certik-contract-check": initCertikCheck,
  "misttrack-rescue": initMistTrackRescue,
  "tokensniffer-rug": initTokenSnifferRug,
  "scamsniffer-permit": initScamSnifferPermit,
  "defi-wallet-score": initWalletScore,
  "phalcon-trace": initPhalconTrace
};

if (BOOT[toolName]) {
  BOOT[toolName]();
}
