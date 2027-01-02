#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
TxTriage 链上急诊室 (txtriage.org) · 146 页超级安全/报错/救援多门户全量静态构建器
- 生成全部 125 个独立实体急诊档案页 (/products/<portal>/<slug>/index.html)
- 升级 10 个子门户首页，注入本科室实体档案库与实时筛选器
- 升级 /products/ 总控中心与首页 /（保留全部分诊 DOM 契约与自动进化锚点）
- 生成 /directory/ 全站总目录与 /glossary/ 安全术语词典（全站总计 146 页）
- 全量同步 portal-search-index.json, sitemap.xml, llms.txt, ai-index.json, ai-answers.json
"""

from __future__ import annotations

import html
import json
import os
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

from data import (  # noqa: E402
    p01_revoke,
    p02_txdoctor,
    p03_revert,
    p04_honeypot,
    p05_certik,
    p06_rescue,
    p07_rug,
    p08_permit,
    p09_wallet,
    p10_phalcon,
)

TODAY = "2027-01-02"
SITE_URL = "https://txtriage.org"
MAIN_DEST = "https://ailgns.dev/?from=txtriage"

PORTAL_MODULES = [
    p01_revoke,
    p02_txdoctor,
    p03_revert,
    p04_honeypot,
    p05_certik,
    p06_rescue,
    p07_rug,
    p08_permit,
    p09_wallet,
    p10_phalcon,
]

PORTALS = []
PORTAL_MAP = {}
for mod in PORTAL_MODULES:
    meta = dict(mod.PORTAL_META)
    meta["entities"] = list(mod.ENTITIES)
    PORTALS.append(meta)
    PORTAL_MAP[meta["slug"]] = meta

LEVEL_LABEL = {
    "red": "红警 · 立即止损",
    "orange": "橙警 · 需要处理",
    "yellow": "黄标 · 排错/观察",
    "green": "绿标 · 安全/基准",
}

WORKBENCH_META = {
    "revoke": ("预填参数只读 Allowance 体检与撤销 Calldata 生成台", "官方优先 RPC · 0 签名只读"),
    "txdoctor": ("预填场景卡单哈希核查与 Nonce 替换加速参数生成器", "官方优先 RPC · 0 币自转/加速"),
    "revert": ("预填报错原文 / ABI Hex 本地解码与急诊修复台", "纯浏览器离线解码 · Error/Panic"),
    "honeypot": ("预填合约地址实时安全体检（GoPlus / Anubis 官方 RPC）与防仿冒比对器", "实时只读 + 逐位核对"),
    "certik": ("预填审计维度 10 项合约中心化权限打分与风控报告生成台", "10 维权重评分 · A+~D 评级"),
    "rescue": ("零充值 EIP-7702 链上探针 + 中英双语交易所协查报案取证单生成器", "纯公开数据 · 严禁填私钥"),
    "rug": ("预填跑路手法指标 7 维红绿灯矩阵与安全指数实时测算台", "7 维红绿灯 · 实时微调对比"),
    "permit": ("预填钓鱼报文 / 伪装域名 / 投毒地址危险字段本地透视仪", "本地秒扫 · 危险字段标红"),
    "wallet": ("Anubis 链上 EIP-7702 (0xef0100) 只读探针 + 8 项安全基线打分台", "官方优先 RPC + S~D 评级"),
    "phalcon": ("预填真实结构 Calldata 本地 ABI / Multicall 递归中文解码台", "纯本地解析 · 9/18 位精度换算"),
}

EXISTING_CASES = [
    {
        "slug": "insufficient-funds-gasdai",
        "url": "/cases/insufficient-funds-gasdai/",
        "level": "orange",
        "title": "insufficient funds for gas：有代币却发不出交易（gasDAI 不足）",
        "sig": "insufficient funds for gas * price + value",
        "summary": "检查原生 gasDAI 余额与钱包是否连在 Anubis Chain (6714)。",
    },
    {
        "slug": "execution-reverted-rocketswap",
        "url": "/cases/execution-reverted-rocketswap/",
        "level": "orange",
        "title": "execution reverted：RocketSwap 兑换失败排查",
        "sig": "INSUFFICIENT_OUTPUT_AMOUNT / RocketSwap",
        "summary": "核对报价、单笔数量、滑点、授权额度与代币卖出税。",
    },
    {
        "slug": "lgns-balance-not-showing",
        "url": "/cases/lgns-balance-not-showing/",
        "level": "orange",
        "title": "LGNS 余额不显示或特别小：9 位精度与合约核对",
        "sig": "LGNS 9 decimals · 0x4D1D...06B8",
        "summary": "先核对网络与合约地址，删除后按 9 位精度重新添加即可恢复显示。",
    },
    {
        "slug": "rpc-timeout-chain-mismatch",
        "url": "/cases/rpc-timeout-chain-mismatch/",
        "level": "orange",
        "title": "RPC 超时与 Chain ID 错配急救",
        "sig": "RPC timeout / chainId mismatch (6714 / 0x1a3a)",
        "summary": "核对 6714 / 0x1a3a，按官方优先顺位切换 Anubis RPC 节点。",
    },
    {
        "slug": "approval-eip7702-emergency",
        "url": "/cases/approval-eip7702-emergency/",
        "level": "red",
        "title": "误签授权与 EIP-7702 委托异常急救",
        "sig": "Approval / EIP-7702 (0xef0100)",
        "summary": "区分恶意授权风险、私钥泄露与 EIP-7702 异常委托，按序止血。",
    },
    {
        "slug": "glgns-2",
        "url": "/cases/glgns-2/",
        "level": "orange",
        "title": "gLGNS 卖出失败或到手变少：2% 卖出税与滑点分诊",
        "sig": "gLGNS 0xf140...8F4c · 2% DEX 卖出税",
        "summary": "核对 2% 卖出税、滑点与 gasDAI，并对比 ailgns.dev OTC 订单簿。",
    },
]

GLOSSARY_TERMS = [
    ("Allowance（授权额度）", "ERC-20 合约记录某 Spender 合约最多可从你钱包划走多少代币的数值；无限授权为 2^256-1。", "/products/revoke-audit/unlimited-erc20/"),
    ("approve(spender, 0)", "链上撤销 ERC-20 授权的标准调用，将对应 Spender 额度归零，选择器 0x095ea7b3。", "/products/phalcon-trace/approve-max-decode/"),
    ("setApprovalForAll", "ERC-721/1155 NFT 全系列授权函数（0xa22cb465），true 代表交出整套 NFT 划转权。", "/products/revoke-audit/setapprovalforall-nft/"),
    ("EIP-2612 Permit", "支持免 Gas 离线签名的代币授权标准，被钓鱼团伙高频用于 0 Gas 盗取 USDC/DAI。", "/products/scamsniffer-permit/eip2612-permit/"),
    ("Permit2", "Uniswap 推出的两层授权中转合约（0x000000000022D473...），支持单笔与批量离线 PermitBatch。", "/products/revoke-audit/permit2-revoke/"),
    ("EIP-7702 Delegation", "允许普通 EOA 钱包委托指向智能合约代码的标准，链上 eth_getCode 以 0xef0100 开头。", "/products/misttrack-rescue/eip7702-hijacked/"),
    ("0xef0100 魔数前缀", "EIP-7702 生效的唯一链上标识（3 字节前缀 + 20 字节受托合约地址），正常 EOA 返回 0x。", "/products/defi-wallet-score/eip7702-code-check/"),
    ("eth_sign 盲签", "不带安全消息前缀的 32 字节裸哈希签名接口，签完可直接伪造任意转账交易，极度危险。", "/products/scamsniffer-permit/eth-sign-blind/"),
    ("Nonce（交易序号）", "每个 EVM 地址从 0 开始严格连续递增的发单编号，决定了交易打包顺序与唯一性。", "/products/etherscan-tx-doctor/nonce-gap-stuck/"),
    ("Nonce Gap（序号断层）", "某中间序号未确认导致后面更高序号交易全部永久排队卡死的现象，须先补最小缺口。", "/products/etherscan-tx-doctor/nonce-gap-stuck/"),
    ("0 币同 Nonce 自转取消", "向自己地址发 0 原生币、锁定卡单 Nonce 且提价 >=10%～30% 覆盖取消旧 Pending 交易。", "/products/etherscan-tx-doctor/cancel-0-self-tx/"),
    ("Gas Limit vs Gas Price", "Gas Limit 是最多愿消耗的燃料上限（未用完退还），Gas Price 是单价（决定打包快慢）。", "/products/tenderly-revert/intrinsic-gas-too-low/"),
    ("EIP-1559 BaseFee / Tip", "动态区块基础燃烧费（BaseFee）加矿工优先小费（Priority Fee），MaxFee 须大于 BaseFee。", "/products/tenderly-revert/max-fee-per-gas-less-than-block-base-fee/"),
    ("gasDAI（Anubis 原生币）", "Anubis Chain（Chain ID 6714 / 0x1a3a）用于支付链上手续费的原生 DAI，与 ERC-20 DAI 形态不同。", "/products/revoke-audit/anubis-dai-approve/"),
    ("9 位精度（LGNS）", "LGNS 的最小整数换算位数为 10^9；误填 18 位会使钱包显示余额缩小十亿倍，链上资产不变。", "/products/goplus-honeypot/lgns-anubis/"),
    ("INSUFFICIENT_OUTPUT_AMOUNT", "DEX 路由滑点保护报错：实际换出量低于最低保底量，常见于波动、浅池或 2% 卖出税。", "/products/tenderly-revert/insufficient-output-amount/"),
    ("TRANSFER_FROM_FAILED", "合约调用代币 transferFrom 扣币失败，主因为未授权、授权未确认、余额略超或代币禁售。", "/products/tenderly-revert/transfer-from-failed/"),
    ("UniswapV2: K", "池子恒定乘积 x*y>=k 校验失败，高发于用不支持收税的普通 swap 接口卖出带税代币。", "/products/tenderly-revert/k-invariant-failed/"),
    ("Solidity Panic(0x4e487b71)", "Solidity 0.8+ 底层崩溃错误，0x11 算术溢出、0x12 除零（空池）、0x32 数组越界。", "/products/tenderly-revert/invalid-opcode/"),
    ("Custom Error 0xfb8f41b2", "OpenZeppelin v5 标准自定义错误 ERC20InsufficientAllowance，提示授权额度低于本次需求。", "/products/tenderly-revert/erc20-insufficient-allowance/"),
    ("JSON-RPC -32000 / -32603", "EVM 节点通用拒绝码（-32000）与钱包/RPC 内部包装错误（-32603），须展开内层 message 看真因。", "/products/tenderly-revert/json-rpc-error-32000/"),
    ("Honeypot（蜜罐/貔貅盘）", "恶意代币只允许散户买进却锁死卖出（或设为 99% 卖税/白名单限售），买进即无法变现。", "/products/tokensniffer-rug/honeypot-whitelist/"),
    ("Rug Pull（撤池/软砸盘跑路）", "项目方未锁 LP 一键撤空底池（Hard Rug），或靠老鼠仓/隐藏增发瞬间把池子砸干（Soft Rug）。", "/products/tokensniffer-rug/lp-not-locked/"),
    ("UUPS / EIP-1967 Proxy", "可升级代理合约架构，若升级权握在单 EOA 手里且无 Timelock，可 1 秒换芯变盗币合约。", "/products/certik-contract-check/uups-proxy-rug/"),
    ("Timelock（链上时间锁）", "要求敏感合约升级或参数修改必须公示排队 24–72 小时后才能执行，为用户保留逃生窗口。", "/products/certik-contract-check/timelock-missing/"),
    ("Reentrancy（重入漏洞）", "合约在扣减内部余额前先发外部转账，攻击者在回调中循环递归提空资金池。", "/products/certik-contract-check/reentrancy-guard/"),
    ("Sweeper Bot（自动扫币脚本）", "私钥泄露或 7702 劫持后潜伏的自动化程序，转入的 Gas 币会在 1–3 秒内自动被抽走。", "/products/misttrack-rescue/sweeper-bot-active/"),
    ("Drainer（盗币脚本套件）", "钓鱼网页背后的自动化资产评估与连环弹窗盗窃脚本，常见通过 Approve/Permit/7702 作案。", "/products/revoke-audit/malicious-drainer-approve/"),
    ("Address Poisoning（地址投毒）", "向你发 0 额转账在历史记录里塞进首尾 4 位雷同的假地址，诱骗你从历史记录复制转错巨款。", "/products/scamsniffer-permit/address-poisoning-0tx/"),
    ("Homoglyph / Punycode (xn--)", "利用西里尔/希腊字母或形近字符伪装正规官网域名的钓鱼手法，浏览器底层以 xn-- 表示。", "/products/scamsniffer-permit/homoglyph-domain-phish/"),
    ("Seaport 零元购钓鱼单", "诱导用户在离线 OrderComponents 报文里把蓝筹 NFT 以 0 回款上架卖给黑客的骗局。", "/products/scamsniffer-permit/seaport-zero-order/"),
    ("Calldata & 4-Byte Selector", "发送给合约的十六进制输入数据，前 4 字节为函数签名哈希（如 0xa9059cbb），后每 32 字节为参数。", "/products/phalcon-trace/erc20-transfer-decode/"),
    ("multicall(bytes[])", "选择器 0xac9650d8，在一笔交易内嵌套打包多条子调用；需递归展开防夹带恶意授权。", "/products/phalcon-trace/multicall-batch-trace/"),
    ("CREATE2 预计算地址钓鱼", "黑客预先算出零历史空白地址诱骗授权，等你确认后再用 CREATE2 瞬间部署盗币合约提走余额。", "/products/phalcon-trace/contract-create2-trace/"),
    ("Burner Wallet（炮灰隔离钱包）", "使用完全独立助记词、仅存极少 Gas 的一次性交互钱包，专门用来测试新盘与领空投防连坐。", "/products/defi-wallet-score/burner-wallet-setup/"),
    ("2/3 多签金库（Safe Multisig）", "由 3 把物理隔离密钥组成、动用资金须任意 2 把联合签名的金库，同时防单点被盗与单点丢失。", "/products/defi-wallet-score/multisig-personal-vault/"),
]


def e(s: str) -> str:
    return html.escape(str(s), quote=True)


def render_header(active: str = "") -> str:
    def cls(key: str) -> str:
        if key == active:
            return ' class="is-active" aria-current="page"'
        return ""
    return f"""<header class="site-head">
  <div class="wrap head-row">
    <a class="brand" href="/" aria-label="TxTriage 链上急诊室首页">
      <img src="/favicon.svg" width="34" height="34" alt="">
      <span class="brand-name">链上急诊室</span>
      <span class="brand-en" lang="en">TxTriage</span>
    </a>
    <nav class="site-nav" aria-label="主导航">
      <a href="/"{cls("home")}>首页分诊</a>
      <a href="/products/"{cls("products")}>10 大安全门户</a>
      <a href="/directory/"{cls("directory")}>145+ 档案总库</a>
      <a href="/#rpc">连接体检</a>
      <a href="/glossary/"{cls("glossary")}>安全术语</a>
    </nav>
  </div>
</header>"""


def render_footer(cta_route: str = "", cta_label: str = "ailgns.dev 主站") -> str:
    href = f"{MAIN_DEST}{cta_route}"
    return f"""<footer class="site-foot">
  <div class="wrap">
    <p class="foot-brand">TxTriage 链上急诊室</p>
    <p>本站是独立社区只读安全诊断与 Web3 报错百科门户（146 页全库收录），不托管资产、不连接钱包、绝不索取私钥或助记词，亦非 Origin DeFi、AWAKE HELIX 或 Anubis Chain 官方网站。文中提及的 <a href="{e(href)}" target="_blank" rel="noopener">{e(cta_label)}</a> 同为独立社区非托管执行工具，本站与其存在推广关系。</p>
    <p>快捷导航：<a href="/">首页分诊</a> · <a href="/products/">10 大安全子门户</a> · <a href="/directory/">145+ 全站档案总库</a> · <a href="/glossary/">链上安全术语</a> · <a href="https://ailgns.dev/?from=txtriage#/revoke" target="_blank" rel="noopener">授权撤销</a> · <a href="https://ailgns.dev/?from=txtriage#/scan" target="_blank" rel="noopener">中文浏览器</a> · <a href="https://ailgns.dev/?from=txtriage#/rescue-check" target="_blank" rel="noopener">7702 排查</a></p>
    <p>档案更新日期：<time datetime="{TODAY}">{TODAY}</time></p>
  </div>
</footer>"""


def render_global_search_widget(
    heading: str = "全站 145+ 急诊档案、报错码与防骗方案直达检索",
    limit: int = 12,
    autoshow: bool = False,
) -> str:
    portal_opts = "".join(
        f'<option value="{e(p["slug"])}">{e(p["code"])} {e(p["short_name"])} ({len(p["entities"])})</option>'
        for p in PORTALS
    )
    chips = [
        ("INSUFFICIENT_OUTPUT_AMOUNT", "滑点过低"),
        ("EIP-7702", "EIP-7702 劫持"),
        ("Permit2", "Permit2 撤权"),
        ("gasDAI", "gasDAI 不足"),
        ("假 USDT", "假 USDT 蜜罐"),
        ("Nonce", "卡单 Nonce"),
        ("multicall", "Multicall 解码"),
        ("LGNS", "Anubis LGNS"),
        ("Sweeper", "自动扫气"),
        ("LP 未锁仓", "Rug 撤池"),
    ]
    chip_html = "".join(
        f'<button type="button" class="chip" data-ps-chip="{e(q)}">{e(lbl)}</button>'
        for q, lbl in chips
    )
    return f"""<section class="portal-search-box" data-portal-search data-ps-limit="{limit}" data-ps-autoshow="{'true' if autoshow else 'false'}" aria-label="{e(heading)}">
  <div class="portal-search-head">
    <h2>{e(heading)}</h2>
    <span class="portal-search-count" data-ps-count>已收录 145+ 份急诊档案与工具</span>
  </div>
  <div class="portal-search-row">
    <label class="skip" for="ps-input-{limit}">搜索报错码、合约名、骗局或钱包问题</label>
    <input id="ps-input-{limit}" data-ps-input type="search" spellcheck="false" autocomplete="off" placeholder="搜报错原文、合约、骗局、钱包名（如 execution reverted、7702、OKX 卡单、假 USDT、0x095ea7b3）">
    <label class="skip" for="ps-portal-{limit}">按科室筛选</label>
    <select id="ps-portal-{limit}" data-ps-portal>
      <option value="all">全部 10 大安全科室</option>
      {portal_opts}
      <option value="cases">经典病例档案 (6)</option>
    </select>
    <label class="skip" for="ps-level-{limit}">按风险等级筛选</label>
    <select id="ps-level-{limit}" data-ps-level>
      <option value="all">全部风险等级</option>
      <option value="red">红警 · 立即止损</option>
      <option value="orange">橙警 · 需要处理</option>
      <option value="yellow">黄标 · 排错/观察</option>
      <option value="green">绿标 · 安全/基准</option>
    </select>
  </div>
  <div class="portal-quick-chips" role="group" aria-label="高频急诊快捷词">
    {chip_html}
  </div>
  <p class="status" data-ps-status role="status" aria-live="polite" style="margin-top:0">输入任意报错码、协议名或骗局类型即可秒级直达对应独立急诊页（内置助记词/私钥本地拦截保护）。</p>
  <ul class="search-results-grid" data-ps-results></ul>
</section>"""


def render_entity_page(portal: dict, entity: dict, idx: int) -> str:
    p_slug = portal["slug"]
    e_slug = entity["slug"]
    rel_url = f"/products/{p_slug}/{e_slug}/"
    abs_url = f"{SITE_URL}{rel_url}"
    portal_url = f"{SITE_URL}/products/{p_slug}/"
    lv = entity["level"]
    lv_text = LEVEL_LABEL.get(lv, lv)
    wb_title, wb_mode = WORKBENCH_META[portal["workbench"]]
    cta_url = f"{MAIN_DEST}{portal['cta_route']}"

    # 次级主站入口（多样且全部带 ?from=txtriage）
    secondary_links = []
    if portal["cta_route"] != "#/revoke":
        secondary_links.append(("https://ailgns.dev/?from=txtriage#/revoke", "授权撤销中心"))
    if portal["cta_route"] != "#/scan":
        secondary_links.append(("https://ailgns.dev/?from=txtriage#/scan", "Anubis 中文浏览器"))
    if portal["cta_route"] != "#/rescue-check":
        secondary_links.append(("https://ailgns.dev/?from=txtriage#/rescue-check", "EIP-7702 委托体检"))
    secondary_links = secondary_links[:2]

    # 同科室 4 个相邻实体内链
    ent_list = portal["entities"]
    n_ent = len(ent_list)
    siblings = []
    for offset in (1, 2, 3, -1):
        sib = ent_list[(idx + offset) % n_ent]
        if sib["slug"] != e_slug and sib not in siblings:
            siblings.append(sib)
    siblings = siblings[:4]

    # 跨科室 2 个关联子门户
    cross_portals = [PORTAL_MAP[s] for s in portal["related_portals"] if s in PORTAL_MAP][:2]

    # JSON-LD (@graph: WebApplication + HowTo + FAQPage + BreadcrumbList)
    json_ld = {
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": "WebApplication",
                "@id": f"{abs_url}#app",
                "name": f"{entity['short_title']} | TxTriage {portal['code']}",
                "url": abs_url,
                "applicationCategory": "SecurityApplication",
                "operatingSystem": "Any",
                "inLanguage": "zh-CN",
                "isAccessibleForFree": True,
                "dateModified": TODAY,
                "description": entity["aeo"],
                "offers": {"@type": "Offer", "price": "0", "priceCurrency": "USD"},
            },
            {
                "@type": "HowTo",
                "@id": f"{abs_url}#howto",
                "name": f"{entity['short_title']} 标准排查与处理步骤",
                "inLanguage": "zh-CN",
                "description": entity["aeo"],
                "step": [
                    {
                        "@type": "HowToStep",
                        "position": i + 1,
                        "name": f"步骤 {i + 1}",
                        "text": step,
                    }
                    for i, step in enumerate(entity["steps"])
                ],
            },
            {
                "@type": "FAQPage",
                "@id": f"{abs_url}#faq",
                "inLanguage": "zh-CN",
                "mainEntity": [
                    {
                        "@type": "Question",
                        "name": q,
                        "acceptedAnswer": {"@type": "Answer", "text": a},
                    }
                    for q, a in entity["faqs"]
                ],
            },
            {
                "@type": "BreadcrumbList",
                "@id": f"{abs_url}#breadcrumb",
                "itemListElement": [
                    {"@type": "ListItem", "position": 1, "name": "链上急诊室", "item": f"{SITE_URL}/"},
                    {"@type": "ListItem", "position": 2, "name": "10 大安全子门户", "item": f"{SITE_URL}/products/"},
                    {"@type": "ListItem", "position": 3, "name": f"{portal['code']} {portal['short_name']}", "item": portal_url},
                    {"@type": "ListItem", "position": 4, "name": entity["short_title"], "item": abs_url},
                ],
            },
        ],
    }

    entity_cfg = {
        "portal_slug": p_slug,
        "portal_code": portal["code"],
        "workbench": portal["workbench"],
        "slug": e_slug,
        "short_title": entity["short_title"],
        "level": lv,
        "steps": entity["steps"],
        "preset": entity["preset"],
    }

    diag_rows_html = "".join(
        f"<tr><td>{e(r[0])}</td><td>{e(r[1])}</td><td>{e(r[2])}</td></tr>"
        for r in entity["diagnosis_rows"]
    )
    steps_html = "".join(f"<li><div>{e(st)}</div></li>" for st in entity["steps"])
    tags_html = "".join(f"<li>#{e(t)}</li>" for t in entity["tags"])
    faqs_html = "".join(
        f'<details{" open" if i == 0 else ""}><summary>{e(q)}</summary><p>{e(a)}</p></details>'
        for i, (q, a) in enumerate(entity["faqs"])
    )
    siblings_html = "".join(
        f"""<li class="archive-item"><a class="archive-card" data-level="{e(s['level'])}" href="/products/{e(p_slug)}/{e(s['slug'])}/">
          <div>
            <div class="archive-card-top"><span class="lv-badge" data-level="{e(s['level'])}">{e(LEVEL_LABEL[s['level']])}</span></div>
            <h3 style="margin-top:8px">{e(s['short_title'])}</h3>
            <code style="margin-top:4px">{e(s['signature'])}</code>
          </div>
          <div class="archive-card-foot"><span>进入急诊档案</span><span>→</span></div>
        </a></li>"""
        for s in siblings
    )
    cross_html = "".join(
        f"""<li><a href="/products/{e(cp['slug'])}/"><strong>{e(cp['code'])} {e(cp['short_name'])}</strong><span>对标 {e(cp['benchmark'])} · 共 {len(cp['entities'])} 份独立急诊档案</span></a></li>"""
        for cp in cross_portals
    )
    sec_btns = "".join(
        f'<a class="btn btn-secondary" href="{e(u)}" target="_blank" rel="noopener">{e(lbl)}</a>'
        for u, lbl in secondary_links
    )

    page_title = f"{entity['title']} | {portal['code']} TxTriage 链上急诊室"
    meta_desc = entity["aeo"][:158]

    return f"""<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>{e(page_title)}</title>
<meta name="description" content="{e(meta_desc)}">
<link rel="canonical" href="{e(abs_url)}">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<meta name="theme-color" content="#FAF7F0">
<meta name="color-scheme" content="light">
<meta name="robots" content="index,follow,max-snippet:-1">
<meta name="referrer" content="strict-origin-when-cross-origin">
<meta property="og:type" content="article">
<meta property="og:site_name" content="TxTriage 链上急诊室">
<meta property="og:locale" content="zh_CN">
<meta property="og:title" content="{e(entity['title'])} | TxTriage">
<meta property="og:description" content="{e(meta_desc)}">
<meta property="og:url" content="{e(abs_url)}">
<meta name="twitter:card" content="summary">
<meta name="twitter:title" content="{e(entity['short_title'])} | TxTriage">
<meta name="twitter:description" content="{e(meta_desc)}">
<link rel="stylesheet" href="/styles.css">
<script type="application/ld+json">
{json.dumps(json_ld, ensure_ascii=False, indent=2)}
</script>
<script type="module" src="/products/entity-workbench.js"></script>
</head>
<body>
<a class="skip" href="#entity-main">跳到急诊档案正文</a>

{render_header("products")}

<main id="entity-main" class="wrap prod-page" data-entity="{e(e_slug)}" data-portal="{e(p_slug)}">
  <nav class="breadcrumb" aria-label="面包屑">
    <a href="/">首页</a>
    <span aria-hidden="true">/</span>
    <a href="/products/">10 大安全门户</a>
    <span aria-hidden="true">/</span>
    <a href="/products/{e(p_slug)}/">{e(portal['code'])} {e(portal['short_name'])}</a>
    <span aria-hidden="true">/</span>
    <span aria-current="page">{e(entity['short_title'])}</span>
  </nav>

  <header class="prod-head">
    <div class="prod-head-meta">
      <span class="prod-kicker" data-level="{e(lv)}">{e(portal['code'])} · 档案 #{idx + 1:02d} · {e(lv_text)}</span>
      <span class="prod-bench">对标 {e(portal['benchmark'])}</span>
    </div>
    <h1>{e(entity['title'])}</h1>
    <div class="entity-sig-strip" aria-label="典型链上特征与报错指纹">特征指纹：{e(entity['signature'])}</div>
    <ul class="entity-tags" aria-label="档案关键词">{tags_html}</ul>
    <div class="aeo-card" data-level="{e(lv)}">
      <p class="aeo-label">位置零直答 · 核心病因与第一处置动作</p>
      <p>{e(entity['aeo'])}</p>
    </div>
  </header>

  <section class="section" aria-labelledby="diag-table-title">
    <h2 id="diag-table-title">症状特征、链上证据与鉴别诊断表</h2>
    <div class="table-scroll clinical-table" role="region" aria-label="临床诊断对比表" tabindex="0">
      <table>
        <thead>
          <tr><th scope="col">诊断维度</th><th scope="col">典型特征 / 链上原文证据</th><th scope="col">临床判定与处置要点</th></tr>
        </thead>
        <tbody>
          {diag_rows_html}
        </tbody>
      </table>
    </div>
  </section>

  <section class="tool-shell" aria-labelledby="wb-title">
    <div class="tool-bar">
      <h2 id="wb-title">{e(wb_title)}</h2>
      <span class="tool-mode">{e(wb_mode)}</span>
    </div>
    <div class="tool-body">
      <div id="entity-workbench">
        <p class="status">正在初始化预填急诊器…</p>
      </div>
      <p class="safety" style="margin-top:14px"><strong>安全红线：不要粘贴私钥或助记词。</strong>所有输入均在浏览器本地解析并启用助记词/私钥误贴实时拦截，Anubis 链只读探针严格优先使用官方 RPC（<code>rpc.anubispace.org</code> / <code>rpc4</code> / <code>rpc2</code> / <code>rpc3</code>），<code>rpc.ailgns.dev</code> 仅作末位兜底。</p>
    </div>
  </section>

  <section class="section" aria-labelledby="steps-title">
    <h2 id="steps-title">标准临床排查与处置步骤（可执行处方）</h2>
    <ol class="clinical-steps">
      {steps_html}
    </ol>
  </section>

  <section class="rx-banner" aria-labelledby="rx-title">
    <h2 id="rx-title">链上执行出口：前往 ailgns.dev 非托管安全工作台</h2>
    <p>{e(portal['cta_desc'])}</p>
    <div class="rx-banner-actions">
      <a class="btn btn-carbon" href="{e(cta_url)}" target="_blank" rel="noopener">{e(portal['cta_label'])}</a>
      {sec_btns}
      <a class="btn btn-quiet" href="/products/{e(p_slug)}/">返回 {e(portal['code'])} 科室总台</a>
    </div>
    <p class="disclosure">独立社区工具声明：TxTriage 与 ailgns.dev 均为独立社区非托管工具，并非 Origin DeFi、AWAKE HELIX 或 Anubis Chain 官方网站；本站与 ailgns.dev 存在推广关系。诊断内容仅供安全排查参考，不构成投资建议，不承诺收益或成交。</p>
  </section>

  <section class="section" aria-labelledby="faq-title">
    <h2 id="faq-title">本档案高频长尾问答（FAQ）</h2>
    <div class="faq">
      {faqs_html}
    </div>
  </section>

  <section class="section" aria-labelledby="rel-ent-title">
    <div class="section-head">
      <div>
        <h2 id="rel-ent-title">同科室关联急诊档案（{e(portal['code'])} {e(portal['short_name'])}）</h2>
        <p>继续排查本科室其余 {n_ent} 份高频安全场景与报错档案。</p>
      </div>
      <a class="btn btn-secondary" href="/products/{e(p_slug)}/">查看全部 {n_ent} 份档案 →</a>
    </div>
    <ul class="archive-grid cols-2">
      {siblings_html}
    </ul>
  </section>

  <section class="section" aria-label="跨科室联动急诊子门户">
    <h2>跨科室联动子门户</h2>
    <ul class="related-grid">
      {cross_html}
      <li><a href="/directory/"><strong>全站 145+ 急诊档案总库</strong><span>一次性检索全部 10 大科室、125 份独立实体档案与 6 大病例。</span></a></li>
    </ul>
  </section>
</main>

<script type="application/json" id="entity-config">{json.dumps(entity_cfg, ensure_ascii=False)}</script>

{render_footer(portal["cta_route"], f"ailgns.dev {portal['short_name']}执行出口")}
<div id="toast" class="toast" role="status" aria-live="polite" hidden></div>
</body>
</html>
"""


def build_portal_archive_block(portal: dict) -> str:
    p_slug = portal["slug"]
    cards = []
    for i, ent in enumerate(portal["entities"], 1):
        hay = " ".join([ent["title"], ent["short_title"], ent["signature"], " ".join(ent["tags"]), ent["aeo"]])
        cards.append(
            f"""<li class="archive-item" data-af-item data-af-level="{e(ent['level'])}" data-af-hay="{e(hay)}">
        <a class="archive-card" data-level="{e(ent['level'])}" href="/products/{e(p_slug)}/{e(ent['slug'])}/">
          <div>
            <div class="archive-card-top">
              <span class="prod-code" style="background:var(--ink);font-size:.76rem">#{i:02d}</span>
              <span class="lv-badge" data-level="{e(ent['level'])}">{e(LEVEL_LABEL[ent['level']])}</span>
            </div>
            <h3 style="margin-top:10px">{e(ent['short_title'])}</h3>
            <code style="margin-top:6px">{e(ent['signature'])}</code>
            <p style="margin-top:8px">{e(ent['aeo'][:78])}…</p>
          </div>
          <div class="archive-card-foot"><span>含预填急诊器 · {len(ent['faqs'])} 问</span><span>进入档案 →</span></div>
        </a>
      </li>"""
        )
    return f"""<!-- PORTAL_ARCHIVE_START -->
  <section id="portal-archives" class="section" data-archive-filter aria-labelledby="pa-title">
    <div class="section-head">
      <div>
        <span class="prod-kicker" data-level="{e(portal['level'])}">{e(portal['code'])} 独立急诊档案库 · 共 {len(portal['entities'])} 页</span>
        <h2 id="pa-title" style="margin-top:10px">{e(portal['short_name'])}：全部 {len(portal['entities'])} 个深度实体急诊专页</h2>
        <p>每个独立专页均内置对应场景的症状诊断表、预填参数交互急诊器、可执行处方、专属 FAQ 与主站安全执行入口。</p>
      </div>
      <a class="btn btn-secondary" href="/directory/#{e(p_slug)}">全站档案总库 →</a>
    </div>
    <div class="portal-search-row" style="margin-bottom:12px">
      <label class="skip" for="af-input">在本科室档案中筛选</label>
      <input id="af-input" data-af-input type="search" placeholder="在 {len(portal['entities'])} 份本科室档案中筛选关键词、报错码或合约…">
      <label class="skip" for="af-level">按风险等级筛选</label>
      <select id="af-level" data-af-level>
        <option value="all">全部风险等级</option>
        <option value="red">红警 · 立即止损</option>
        <option value="orange">橙警 · 需要处理</option>
        <option value="yellow">黄标 · 排错/观察</option>
        <option value="green">绿标 · 安全/基准</option>
      </select>
    </div>
    <p class="status" data-af-status role="status" aria-live="polite" style="margin-top:0">当前显示 {len(portal['entities'])} / {len(portal['entities'])} 份本科室独立急诊档案</p>
    <ul class="archive-grid">
      {"".join(cards)}
    </ul>
  </section>
  <!-- PORTAL_ARCHIVE_END -->"""


def upgrade_portal_landing(portal: dict) -> None:
    p_slug = portal["slug"]
    path = ROOT / "products" / p_slug / "index.html"
    src = path.read_text(encoding="utf-8")

    # 1. 确保引入 /portal-search.js（不重复引入）
    if 'src="/portal-search.js"' not in src:
        src = src.replace(
            '<script type="module" src="/products/tools.js"></script>',
            '<script type="module" src="/products/tools.js"></script>\n<script type="module" src="/portal-search.js"></script>',
            1,
        )

    # 2. 更新导航栏，加入 145+ 档案总库与安全术语，保持简洁 5 项
    src = re.sub(
        r'<header class="site-head">.*?</header>',
        render_header("products"),
        src,
        count=1,
        flags=re.S,
    )

    # 3. 升级 JSON-LD：在 @graph 中补充/更新 ItemList 列出本科室全部实体急诊页
    m_ld = re.search(r'<script type="application/ld\+json">\s*(\{.*?\})\s*</script>', src, flags=re.S)
    if m_ld:
        ld = json.loads(m_ld.group(1))
        graph = [g for g in ld.get("@graph", []) if g.get("@id") != f"{SITE_URL}/products/{p_slug}/#entity-list"]
        graph.append(
            {
                "@type": "ItemList",
                "@id": f"{SITE_URL}/products/{p_slug}/#entity-list",
                "name": f"{portal['code']} {portal['short_name']}实体急诊档案库",
                "numberOfItems": len(portal["entities"]),
                "itemListElement": [
                    {
                        "@type": "ListItem",
                        "position": i + 1,
                        "name": ent["title"],
                        "url": f"{SITE_URL}/products/{p_slug}/{ent['slug']}/",
                    }
                    for i, ent in enumerate(portal["entities"])
                ],
            }
        )
        ld["@graph"] = graph
        new_ld = f'<script type="application/ld+json">\n{json.dumps(ld, ensure_ascii=False, indent=2)}\n</script>'
        src = src[: m_ld.start()] + new_ld + src[m_ld.end() :]

    # 4. 幂等注入/更新本科室全部实体急诊档案库
    block = build_portal_archive_block(portal)
    if "<!-- PORTAL_ARCHIVE_START -->" in src:
        src = re.sub(
            r"<!-- PORTAL_ARCHIVE_START -->.*?<!-- PORTAL_ARCHIVE_END -->",
            block,
            src,
            count=1,
            flags=re.S,
        )
    else:
        # 插在 <section class="rx-banner" 之前
        target = '<section class="rx-banner"'
        assert target in src, f"Missing rx-banner in {path}"
        src = src.replace(target, block + "\n\n  " + target, 1)

    path.write_text(src, encoding="utf-8")


def build_products_hub() -> None:
    total_entities = sum(len(p["entities"]) for p in PORTALS)
    cards_html = []
    for p in PORTALS:
        p_slug = p["slug"]
        top_pills = "".join(
            f'<a class="mini-pill" href="/products/{e(p_slug)}/{e(ent["slug"])}/">{e(ent["short_title"])}</a>'
            for ent in p["entities"][:5]
        )
        cards_html.append(
            f"""<li data-cat="{e(p['cat'])}">
        <article class="prod-card-wrap" data-level="{e(p['level'])}">
          <div>
            <div class="prod-card-top">
              <span class="prod-code">{e(p['code'])} · {len(p['entities'])} 页档案</span>
              <span class="prod-bench">对标 {e(p['benchmark'])}</span>
            </div>
            <h3 style="margin-top:10px"><a class="prod-card-title-link" href="/products/{e(p_slug)}/">{e(p['name'])}</a></h3>
            <p style="margin-top:8px">{e(p['cta_desc'])}</p>
            <div class="prod-card-links" style="margin-top:10px" aria-label="{e(p['short_name'])}热门实体急诊页">
              {top_pills}
            </div>
          </div>
          <div class="prod-card-foot">
            <a class="prod-tag" href="https://ailgns.dev/?from=txtriage{e(p['cta_route'])}" target="_blank" rel="noopener">执行出口 {e(p['cta_route'])} ↗</a>
            <a class="prod-go" href="/products/{e(p_slug)}/">进入 {e(p['code'])} 全部 {len(p['entities'])} 份档案 →</a>
          </div>
        </article>
      </li>"""
        )

    ld = {
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": "CollectionPage",
                "@id": f"{SITE_URL}/products/#collection",
                "name": f"TxTriage 10 大链上安全子门户与 {total_entities} 份独立急诊档案中心",
                "url": f"{SITE_URL}/products/",
                "inLanguage": "zh-CN",
                "dateModified": TODAY,
                "description": f"TxTriage 全站级 Web3 安全、报错代码百科、授权撤销与反黑客应急超级门户中心，涵盖 10 大安全子门户与 {total_entities} 个独立可交互实体急诊页，纯浏览器只读，不连钱包不索取私钥。",
                "mainEntity": {
                    "@type": "ItemList",
                    "numberOfItems": len(PORTALS),
                    "itemListElement": [
                        {
                            "@type": "ListItem",
                            "position": i + 1,
                            "name": f"{p['code']} {p['name']}（{len(p['entities'])} 份独立档案）",
                            "url": f"{SITE_URL}/products/{p['slug']}/",
                        }
                        for i, p in enumerate(PORTALS)
                    ],
                },
            },
            {
                "@type": "FAQPage",
                "@id": f"{SITE_URL}/products/#faq",
                "inLanguage": "zh-CN",
                "mainEntity": [
                    {
                        "@type": "Question",
                        "name": "TxTriage 的 10 大安全子门户和 125 个独立急诊档案页需要连接钱包或输入私钥吗？",
                        "acceptedAnswer": {
                            "@type": "Answer",
                            "text": "完全不需要。全站 146 个页面均在浏览器本地执行只读 RPC 探测、离线解码与风险打分，绝不索取助记词或私钥，并内置助记词/私钥误贴本地拦截器。",
                        },
                    },
                    {
                        "@type": "Question",
                        "name": "如何快速在 125 份报错码、代币合约、骗局与救援档案中找到对应页面？",
                        "acceptedAnswer": {
                            "@type": "Answer",
                            "text": "直接在页面顶部全站急诊搜索框输入报错原文（如 INSUFFICIENT_OUTPUT_AMOUNT、-32603）、骗局特征（Permit2、7702、假 USDT）或代币名（LGNS、gLGNS），即可 0.1 秒定位对应带预填急诊器的独立专页。",
                        },
                    },
                    {
                        "@type": "Question",
                        "name": "诊断完成后，去哪里执行链上撤销授权、EIP-7702 排查或查看中文账本？",
                        "acceptedAnswer": {
                            "@type": "Answer",
                            "text": "可点击每份急诊档案底部的处方出口直达独立社区非托管平台 ailgns.dev：授权撤销去 #/revoke，EIP-7702 委托核查去 #/rescue-check，中文区块浏览器去 #/scan，OTC 挂单对比去 #/otc。",
                        },
                    },
                ],
            },
            {
                "@type": "BreadcrumbList",
                "itemListElement": [
                    {"@type": "ListItem", "position": 1, "name": "链上急诊室", "item": f"{SITE_URL}/"},
                    {"@type": "ListItem", "position": 2, "name": "10 大安全子门户与急诊档案中心", "item": f"{SITE_URL}/products/"},
                ],
            },
        ],
    }

    page_html = f"""<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>10 大链上安全子门户与 125 份独立急诊档案中心 | TxTriage 链上急诊室</title>
<meta name="description" content="TxTriage Web3 安全、报错代码百科、授权撤销与反黑客应急超级门户中心：10 大子门户对标 Revoke.cash、Etherscan、Tenderly、GoPlus、CertiK、MistTrack、TokenSniffer、ScamSniffer、De.Fi、Phalcon，全面展开 125 个预填参数的独立实体急诊页。">
<link rel="canonical" href="{SITE_URL}/products/">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<meta name="theme-color" content="#FAF7F0">
<meta name="color-scheme" content="light">
<meta name="robots" content="index,follow,max-snippet:-1">
<meta name="referrer" content="strict-origin-when-cross-origin">
<meta property="og:type" content="website">
<meta property="og:site_name" content="TxTriage 链上急诊室">
<meta property="og:locale" content="zh_CN">
<meta property="og:title" content="10 大链上安全子门户与 125 份独立急诊档案中心 | TxTriage">
<meta property="og:description" content="全局检索 145+ 份 Web3 安全、EVM 报错、蜜罐检测、被盗救援与钓鱼签名急诊专页，全站只读免费。">
<meta property="og:url" content="{SITE_URL}/products/">
<meta name="twitter:card" content="summary">
<link rel="stylesheet" href="/styles.css">
<script type="application/ld+json">
{json.dumps(ld, ensure_ascii=False, indent=2)}
</script>
<script type="module" src="/products/tools.js"></script>
<script type="module" src="/portal-search.js"></script>
</head>
<body>
<a class="skip" href="#hub-main">跳到安全门户与检索中心</a>

{render_header("products")}

<main id="hub-main" class="wrap prod-page" data-tool="hub">
  <nav class="breadcrumb" aria-label="面包屑">
    <a href="/">TxTriage 链上急诊室</a>
    <span aria-hidden="true">/</span>
    <span aria-current="page">10 大安全子门户与急诊档案中心</span>
  </nav>

  <section class="hub-hero" aria-labelledby="hub-title">
    <div class="prod-head-meta">
      <span class="prod-kicker">🩺 全站级 Web3 安全超级门户 · 10 大科室 · {total_entities} 份独立实体档案</span>
      <span class="prod-bench">100% 浏览器只读 · 官方优先 RPC</span>
    </div>
    <h1 id="hub-title">10 大链上安全子门户与 {total_entities} 份实体急诊档案中心</h1>
    <div class="aeo-card" style="margin-top:16px">
      <p class="aeo-label">位置零直答 · 全站覆盖 146 个可交互急诊与安全页面</p>
      <p>TxTriage 已全面升格为 Web3 链上安全、EVM 报错代码百科、授权撤销与反黑客应急超级门户：<strong>10 大交互式安全子门户</strong>全面展开 <strong>{total_entities} 个高搜量独立实体急诊档案页</strong>，每页均配备专属诊断对比表、预填参数急诊器、可执行处方、长尾问答与主站非托管执行入口（<code>ailgns.dev</code>）。</p>
    </div>

    <dl class="stats-strip" aria-label="门户收录规模统计">
      <div class="metric-box"><dt>安全交互子门户</dt><dd>10 大科室</dd></div>
      <div class="metric-box" data-tone="green"><dt>深度实体急诊专页</dt><dd>{total_entities} 页</dd></div>
      <div class="metric-box"><dt>全站独立收录页面</dt><dd>146 页</dd></div>
      <div class="metric-box" data-tone="yellow"><dt>安全红线</dt><dd>0 私钥 · 只读</dd></div>
    </dl>
  </section>

  {render_global_search_widget("全局搜索全部 145+ 急诊档案、报错码、合约与骗局", limit=14, autoshow=False)}

  <section class="section" aria-label="10 大安全子门户目录">
    <div class="section-head">
      <div>
        <h2>按安全科室进入 10 大子门户</h2>
        <p>每个子门户均提供全功能在线诊断工作台及下属 10–20 个高搜量场景独立急诊专页。</p>
      </div>
      <a class="btn btn-secondary" href="/directory/">浏览全站 146 页总目录 →</a>
    </div>

    <div class="hub-controls">
      <div class="filter-tabs" role="group" aria-label="按科室大类筛选">
        <button type="button" class="filter-tab" data-filter="all" aria-pressed="true">全部 10 大门户</button>
        <button type="button" class="filter-tab" data-filter="auth" aria-pressed="false">授权、签名与被盗救援 (3)</button>
        <button type="button" class="filter-tab" data-filter="tx" aria-pressed="false">报错、卡单与 Calldata (3)</button>
        <button type="button" class="filter-tab" data-filter="token" aria-pressed="false">代币、审计与防跑路 (3)</button>
        <button type="button" class="filter-tab" data-filter="wallet" aria-pressed="false">钱包体检与防盗 (1)</button>
      </div>
      <div class="hub-search">
        <label class="skip" for="hub-search">筛选 10 大子门户</label>
        <input id="hub-search" type="search" placeholder="筛选科室或对标名（如 Revoke、Tenderly、7702）">
      </div>
    </div>

    <ul id="hub-grid" class="prod-grid">
      {"".join(cards_html)}
    </ul>

    <p id="hub-empty" class="status" hidden>没有匹配的科室，请清空关键词或切回“全部 10 大门户”。</p>
  </section>

  <section class="rx-banner" aria-labelledby="hub-rx-title">
    <h2 id="hub-rx-title">诊断完后需要上链执行？前往 ailgns.dev 一站式非托管安全工作台</h2>
    <p>TxTriage 专注只读诊断、报错解码与安全排雷，不连接钱包也不发起签名。当你确认需要执行<strong>撤销高危授权、EIP-7702 委托核查、中文账本查验或 OTC 非托管撮合</strong>时，请直达主站对应执行模块：</p>
    <div class="rx-banner-actions">
      <a class="btn btn-carbon" href="https://ailgns.dev/?from=txtriage#/revoke" target="_blank" rel="noopener">授权撤销中心 →</a>
      <a class="btn btn-secondary" href="https://ailgns.dev/?from=txtriage#/rescue-check" target="_blank" rel="noopener">EIP-7702 委托体检</a>
      <a class="btn btn-secondary" href="https://ailgns.dev/?from=txtriage#/scan" target="_blank" rel="noopener">Anubis 中文浏览器</a>
      <a class="btn btn-secondary" href="https://ailgns.dev/?from=txtriage#/otc" target="_blank" rel="noopener">OTC 非托管订单簿</a>
    </div>
    <p class="disclosure">免责声明：TxTriage 与 ailgns.dev 均为独立社区非托管工具，并非 Origin DeFi、AWAKE HELIX 或 Anubis Chain 官方网站；本站与 ailgns.dev 存在推广关系。切勿向任何网站提供私钥或助记词。</p>
  </section>

  <section class="section" aria-labelledby="hub-faq-title">
    <div class="section-head"><div><h2 id="hub-faq-title">安全门户中心常见问答</h2></div></div>
    <div class="faq">
      <details open><summary>TxTriage 的 10 大安全子门户和 125 个独立急诊档案页需要连接钱包或输入私钥吗？</summary><p>完全不需要。全站 146 个页面均在浏览器本地执行只读 RPC 探测、离线解码与风险打分，绝不索取助记词或私钥，并内置助记词/私钥误贴本地拦截器。</p></details>
      <details><summary>如何快速在 125 份报错码、代币合约、骗局与救援档案中找到对应页面？</summary><p>直接在页面顶部全站急诊搜索框输入报错原文（如 <code>INSUFFICIENT_OUTPUT_AMOUNT</code>、<code>-32603</code>）、骗局特征（<code>Permit2</code>、<code>7702</code>、假 USDT）或代币名（<code>LGNS</code>、<code>gLGNS</code>），即可 0.1 秒定位对应带预填急诊器的独立专页。</p></details>
      <details><summary>诊断完成后，去哪里执行链上撤销授权、EIP-7702 排查或查看中文账本？</summary><p>可点击每份急诊档案底部的处方出口直达独立社区非托管平台 <code>ailgns.dev</code>：授权撤销去 <code>#/revoke</code>，EIP-7702 委托核查去 <code>#/rescue-check</code>，中文区块浏览器去 <code>#/scan</code>，OTC 挂单对比去 <code>#/otc</code>。</p></details>
    </div>
  </section>
</main>

{render_footer("", "ailgns.dev 主站")}
<div id="toast" class="toast" role="status" aria-live="polite" hidden></div>
</body>
</html>
"""
    (ROOT / "products" / "index.html").write_text(page_html, encoding="utf-8")


def build_directory_page() -> None:
    total_entities = sum(len(p["entities"]) for p in PORTALS)
    anchor_links = "".join(
        f'<a href="#{e(p["slug"])}">{e(p["code"])} {e(p["short_name"])} ({len(p["entities"])})</a>'
        for p in PORTALS
    )
    sections = []
    for p in PORTALS:
        p_slug = p["slug"]
        items_html = []
        for i, ent in enumerate(p["entities"], 1):
            items_html.append(
                f"""<li class="archive-item"><a class="archive-card" data-level="{e(ent['level'])}" href="/products/{e(p_slug)}/{e(ent['slug'])}/">
                <div>
                  <div class="archive-card-top">
                    <span class="prod-code" style="background:var(--ink);font-size:.74rem">{e(p['code'])}-{i:02d}</span>
                    <span class="lv-badge" data-level="{e(ent['level'])}">{e(LEVEL_LABEL[ent['level']])}</span>
                  </div>
                  <h3 style="margin-top:8px">{e(ent['short_title'])}</h3>
                  <code style="margin-top:4px">{e(ent['signature'])}</code>
                </div>
                <div class="archive-card-foot"><span>独立急诊页</span><span>进入 →</span></div>
              </a></li>"""
            )
        sections.append(
            f"""<section id="{e(p_slug)}" class="section" aria-labelledby="dir-{e(p_slug)}">
        <div class="section-head">
          <div>
            <span class="prod-kicker" data-level="{e(p['level'])}">{e(p['code'])} · 对标 {e(p['benchmark'])} · {len(p['entities'])} 页</span>
            <h2 id="dir-{e(p_slug)}" style="margin-top:8px">{e(p['name'])}</h2>
          </div>
          <a class="btn btn-secondary" href="/products/{e(p_slug)}/">进入 {e(p['code'])} 工作台 →</a>
        </div>
        <ul class="archive-grid">
          {"".join(items_html)}
        </ul>
      </section>"""
        )

    cases_html = "".join(
        f"""<li class="archive-item"><a class="archive-card" data-level="{e(c['level'])}" href="{e(c['url'])}">
          <div>
            <div class="archive-card-top"><span class="prod-code" style="background:var(--carbon);font-size:.74rem">CASE</span><span class="lv-badge" data-level="{e(c['level'])}">{e(LEVEL_LABEL[c['level']])}</span></div>
            <h3 style="margin-top:8px">{e(c['title'])}</h3>
            <code style="margin-top:4px">{e(c['sig'])}</code>
          </div>
          <div class="archive-card-foot"><span>经典病例</span><span>查看 →</span></div>
        </a></li>"""
        for c in EXISTING_CASES
    )

    ld = {
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": "CollectionPage",
                "@id": f"{SITE_URL}/directory/#collection",
                "name": f"TxTriage 全站 146 页急诊档案、报错代码与安全百科总目录",
                "url": f"{SITE_URL}/directory/",
                "inLanguage": "zh-CN",
                "dateModified": TODAY,
                "description": f"TxTriage 全站完整静态索引：10 大链上安全子门户、{total_entities} 份独立实体急诊档案、6 大经典病例与安全术语表。",
            },
            {
                "@type": "BreadcrumbList",
                "itemListElement": [
                    {"@type": "ListItem", "position": 1, "name": "链上急诊室", "item": f"{SITE_URL}/"},
                    {"@type": "ListItem", "position": 2, "name": "全站 145+ 急诊档案总库", "item": f"{SITE_URL}/directory/"},
                ],
            },
        ],
    }

    out_dir = ROOT / "directory"
    out_dir.mkdir(parents=True, exist_ok=True)
    html_str = f"""<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>全站 146 页 Web3 安全、报错码与应急救援档案总目录 | TxTriage</title>
<meta name="description" content="TxTriage 链上急诊室全站 146 页索引总库：一次性浏览并搜索全部 10 大链上安全子门户、125 个高搜量报错码/合约/骗局/被盗救援实体急诊专页与 6 大经典病例。">
<link rel="canonical" href="{SITE_URL}/directory/">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<meta name="theme-color" content="#FAF7F0">
<meta name="color-scheme" content="light">
<meta name="robots" content="index,follow,max-snippet:-1">
<meta name="referrer" content="strict-origin-when-cross-origin">
<meta property="og:type" content="website">
<meta property="og:site_name" content="TxTriage 链上急诊室">
<meta property="og:locale" content="zh_CN">
<meta property="og:title" content="全站 146 页 Web3 安全、报错码与应急救援档案总目录 | TxTriage">
<meta property="og:description" content="全站 10 大安全子门户 × 125 份独立实体急诊档案一站式总索引。">
<meta property="og:url" content="{SITE_URL}/directory/">
<link rel="stylesheet" href="/styles.css">
<script type="application/ld+json">
{json.dumps(ld, ensure_ascii=False, indent=2)}
</script>
<script type="module" src="/portal-search.js"></script>
</head>
<body>
<a class="skip" href="#dir-main">跳到全站档案总目录</a>

{render_header("directory")}

<main id="dir-main" class="wrap prod-page">
  <nav class="breadcrumb" aria-label="面包屑">
    <a href="/">TxTriage 链上急诊室</a>
    <span aria-hidden="true">/</span>
    <span aria-current="page">全站 145+ 急诊档案总库</span>
  </nav>

  <header class="hub-hero">
    <div class="prod-head-meta">
      <span class="prod-kicker">📚 全站完整档案总目 · 146 页可收录</span>
      <span class="prod-bench">10 大安全科室 × {total_entities} 个实体档案 + 6 大病例 + 术语词典</span>
    </div>
    <h1>TxTriage 全站 146 页链上安全与报错百科总目录</h1>
    <div class="aeo-card" style="margin-top:16px">
      <p class="aeo-label">位置零直答 · 全库秒级定位</p>
      <p>本页集中索引 TxTriage 全站全部 <strong>146 个独立可收录页面</strong>：涵盖 <strong>Revoke 授权撤销（15 档案）</strong>、<strong>卡单与 Nonce 急救（12 档案）</strong>、<strong>EVM 报错代码百科（20 档案）</strong>、<strong>GoPlus 代币体检（14 档案）</strong>、<strong>CertiK 合约审计（10 档案）</strong>、<strong>MistTrack 被盗救援（12 档案）</strong>、<strong>TokenSniffer 跑路红绿灯（10 档案）</strong>、<strong>ScamSniffer 钓鱼签名（12 档案）</strong>、<strong>De.Fi 钱包体检（10 档案）</strong> 与 <strong>Phalcon Calldata 分析（10 档案）</strong>。</p>
    </div>

    <nav class="dir-anchor-nav" aria-label="按科室快速跳转">
      {anchor_links}
      <a href="#classic-cases">经典病例 (6)</a>
    </nav>
  </header>

  {render_global_search_widget("实时筛选全站 145+ 份急诊档案", limit=20, autoshow=False)}

  {"".join(sections)}

  <section id="classic-cases" class="section" aria-labelledby="dir-cases">
    <div class="section-head">
      <div>
        <span class="prod-kicker" data-level="orange">Anubis 链高频病例 · 6 页</span>
        <h2 id="dir-cases" style="margin-top:8px">Anubis 生态经典急诊病例档案</h2>
      </div>
      <a class="btn btn-secondary" href="/">返回首页分诊台 →</a>
    </div>
    <ul class="archive-grid">
      {cases_html}
    </ul>
  </section>

  <section class="rx-banner" aria-labelledby="dir-rx">
    <h2 id="dir-rx">找准病因后直达 ailgns.dev 执行安全操作</h2>
    <p>TxTriage 坚持 100% 浏览器只读诊断；所有涉及上链执行的撤权、7702 排查、中文查账、OTC 挂单与销毁辅助，请统一通过主站 <code>https://ailgns.dev/?from=txtriage</code> 安全完成。</p>
    <div class="rx-banner-actions">
      <a class="btn btn-carbon" href="https://ailgns.dev/?from=txtriage" target="_blank" rel="noopener">前往 ailgns.dev 主站 →</a>
      <a class="btn btn-secondary" href="https://ailgns.dev/?from=txtriage#/revoke" target="_blank" rel="noopener">授权撤销中心</a>
      <a class="btn btn-secondary" href="https://ailgns.dev/?from=txtriage#/scan" target="_blank" rel="noopener">Anubis 中文浏览器</a>
      <a class="btn btn-secondary" href="https://ailgns.dev/?from=txtriage#/rescue-check" target="_blank" rel="noopener">EIP-7702 风险体检</a>
    </div>
  </section>
</main>

{render_footer("", "ailgns.dev 主站")}
<div id="toast" class="toast" role="status" aria-live="polite" hidden></div>
</body>
</html>
"""
    (out_dir / "index.html").write_text(html_str, encoding="utf-8")


def build_glossary_page() -> None:
    term_cards = "".join(
        f"""<li class="archive-item" data-af-item data-af-level="yellow" data-af-hay="{e(term)} {e(defn)}">
          <a class="archive-card" data-level="yellow" href="{e(link)}">
            <div>
              <h3>{e(term)}</h3>
              <p style="margin-top:8px">{e(defn)}</p>
            </div>
            <div class="archive-card-foot"><span>关联实操急诊页</span><span>查看详情 →</span></div>
          </a>
        </li>"""
        for term, defn, link in GLOSSARY_TERMS
    )
    ld = {
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": "DefinedTermSet",
                "@id": f"{SITE_URL}/glossary/#terms",
                "name": "TxTriage Web3 链上安全、EVM 报错与钓鱼签名术语快查词典",
                "url": f"{SITE_URL}/glossary/",
                "inLanguage": "zh-CN",
                "hasDefinedTerm": [
                    {
                        "@type": "DefinedTerm",
                        "name": term,
                        "description": defn,
                        "url": f"{SITE_URL}{link}",
                    }
                    for term, defn, link in GLOSSARY_TERMS
                ],
            },
            {
                "@type": "BreadcrumbList",
                "itemListElement": [
                    {"@type": "ListItem", "position": 1, "name": "链上急诊室", "item": f"{SITE_URL}/"},
                    {"@type": "ListItem", "position": 2, "name": "链上安全与报错术语词典", "item": f"{SITE_URL}/glossary/"},
                ],
            },
        ],
    }

    out_dir = ROOT / "glossary"
    out_dir.mkdir(parents=True, exist_ok=True)
    html_str = f"""<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Web3 链上安全、EVM 报错与钓鱼签名 36 项核心术语速查词典 | TxTriage</title>
<meta name="description" content="大白话速查 Allowance、Permit2、EIP-7702 (0xef0100)、Nonce Gap、INSUFFICIENT_OUTPUT_AMOUNT、Sweeper Bot、Rug Pull、CREATE2、Multicall 等 36 项 Web3 链上安全与报错核心术语，直达对应交互式急诊页。">
<link rel="canonical" href="{SITE_URL}/glossary/">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<meta name="theme-color" content="#FAF7F0">
<meta name="color-scheme" content="light">
<meta name="robots" content="index,follow,max-snippet:-1">
<meta name="referrer" content="strict-origin-when-cross-origin">
<meta property="og:type" content="website">
<meta property="og:site_name" content="TxTriage 链上急诊室">
<meta property="og:locale" content="zh_CN">
<meta property="og:title" content="Web3 链上安全与 EVM 报错 36 项术语词典 | TxTriage">
<meta property="og:description" content="36 项高频 Web3 安全、授权、签名与报错术语大白话速查，直连对应独立急诊档案。">
<meta property="og:url" content="{SITE_URL}/glossary/">
<link rel="stylesheet" href="/styles.css">
<script type="application/ld+json">
{json.dumps(ld, ensure_ascii=False, indent=2)}
</script>
<script type="module" src="/portal-search.js"></script>
</head>
<body>
<a class="skip" href="#gl-main">跳到术语词典</a>

{render_header("glossary")}

<main id="gl-main" class="wrap prod-page">
  <nav class="breadcrumb" aria-label="面包屑">
    <a href="/">TxTriage 链上急诊室</a>
    <span aria-hidden="true">/</span>
    <span aria-current="page">链上安全与报错术语词典</span>
  </nav>

  <header class="hub-hero">
    <div class="prod-head-meta">
      <span class="prod-kicker">📖 术语急诊词典 · 36 项高频链上概念</span>
      <span class="prod-bench">DefinedTermSet 结构化知识库</span>
    </div>
    <h1>Web3 链上安全、EVM 报错与钓鱼签名术语快查词典</h1>
    <div class="aeo-card" style="margin-top:16px">
      <p class="aeo-label">位置零直答 · 看懂钱包弹窗里的每个黑话</p>
      <p>看不懂钱包弹窗里的 <code>Permit2</code>、<code>0xef0100</code>、<code>Nonce Gap</code>、<code>multicall</code> 或 <code>TRANSFER_FROM_FAILED</code>？本词典用一句大白话讲清 36 个高频概念，并直接关联到带预填急诊器的独立排错专页。</p>
    </div>
  </header>

  <section class="section" data-archive-filter aria-label="术语筛选与词典卡片">
    <div class="portal-search-row" style="margin-bottom:12px">
      <label class="skip" for="gl-filter">检索术语关键词</label>
      <input id="gl-filter" data-af-input type="search" placeholder="输入术语关键词（如 Permit、7702、Nonce、gasDAI、Sweeper、CREATE2）">
    </div>
    <p class="status" data-af-status role="status" aria-live="polite" style="margin-top:0">共收录 {len(GLOSSARY_TERMS)} 项核心链上安全与排错术语</p>
    <ul class="archive-grid">
      {term_cards}
    </ul>
  </section>

  <section class="rx-banner" aria-labelledby="gl-rx">
    <h2 id="gl-rx">查完术语需要真实链上排查与安全执行？</h2>
    <p>前往 <strong>ailgns.dev</strong> 一站式非托管安全工作台执行授权撤销、EIP-7702 委托排查与中文区块账本查询。</p>
    <div class="rx-banner-actions">
      <a class="btn btn-carbon" href="https://ailgns.dev/?from=txtriage#/revoke" target="_blank" rel="noopener">授权撤销中心 →</a>
      <a class="btn btn-secondary" href="https://ailgns.dev/?from=txtriage#/scan" target="_blank" rel="noopener">Anubis 中文浏览器</a>
      <a class="btn btn-secondary" href="/directory/">查看全站 146 页总目录</a>
    </div>
  </section>
</main>

{render_footer("", "ailgns.dev 主站")}
<div id="toast" class="toast" role="status" aria-live="polite" hidden></div>
</body>
</html>
"""
    (out_dir / "index.html").write_text(html_str, encoding="utf-8")


def upgrade_homepage() -> None:
    path = ROOT / "index.html"
    src = path.read_text(encoding="utf-8")

    # 1. 确保加载 /portal-search.js（保留 /app.js）
    if 'src="/portal-search.js"' not in src:
        src = src.replace(
            '<script type="module" src="/app.js"></script>',
            '<script type="module" src="/app.js"></script>\n<script type="module" src="/portal-search.js"></script>',
            1,
        )

    # 2. 更新导航栏（保持干净 5 项且保留 #rpc 等锚点）
    src = re.sub(
        r'<header class="site-head">.*?</header>',
        render_header("home"),
        src,
        count=1,
        flags=re.S,
    )

    # 3. 升级首页 #products 区块（嵌入全站 145+ 急诊检索台 + 10 大子门户含实体数量与热门直达芯片）
    total_entities = sum(len(p["entities"]) for p in PORTALS)
    prod_cards = []
    for p in PORTALS:
        p_slug = p["slug"]
        pills = "".join(
            f'<a class="mini-pill" href="/products/{e(p_slug)}/{e(ent["slug"])}/">{e(ent["short_title"])}</a>'
            for ent in p["entities"][:4]
        )
        prod_cards.append(
            f"""<li><article class="prod-card-wrap" data-level="{e(p['level'])}">
        <div>
          <div class="prod-card-top">
            <span class="prod-code">{e(p['code'])} · {len(p['entities'])} 页</span>
            <span class="prod-bench">对标 {e(p['benchmark'])}</span>
          </div>
          <h3 style="margin-top:8px"><a class="prod-card-title-link" href="/products/{e(p_slug)}/">{e(p['short_name'])}</a></h3>
          <p style="margin-top:6px">{e(p['name'])}</p>
          <div class="prod-card-links" style="margin-top:8px">{pills}</div>
        </div>
        <div class="prod-card-foot">
          <a class="prod-tag" href="https://ailgns.dev/?from=txtriage{e(p['cta_route'])}" target="_blank" rel="noopener">执行 {e(p['cta_route'])} ↗</a>
          <a class="prod-go" href="/products/{e(p_slug)}/">进入 {len(p['entities'])} 份档案 →</a>
        </div>
      </article></li>"""
        )

    new_products_section = f"""<section id="products" class="section wrap" aria-labelledby="products-title">
    <div class="section-head">
      <div>
        <span class="prod-kicker">🩺 全站 146 页 Web3 安全与排错超级门户 · 10 大科室 × {total_entities} 份独立档案</span>
        <h2 id="products-title" style="margin-top:10px">全站急诊检索与 10 大链上安全子门户</h2>
        <p>全面展开对标 Revoke.cash、Etherscan、Tenderly、GoPlus、CertiK、MistTrack、TokenSniffer、ScamSniffer、De.Fi 与 Phalcon 的 {total_entities} 个预填参数独立急诊专页。全站纯浏览器只读，不连钱包不索取私钥。</p>
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:8px">
        <a class="btn btn-primary" href="/products/">10 大子门户中心 →</a>
        <a class="btn btn-secondary" href="/directory/">146 页档案总库</a>
      </div>
    </div>

    {render_global_search_widget("快速直达：搜报错码、合约名、骗局类型或钱包卡单问题", limit=10, autoshow=False)}

    <ul class="prod-grid" style="margin-top:20px">
      {"".join(prod_cards)}
    </ul>
  </section>"""

    src = re.sub(
        r'<section id="products" class="section wrap" aria-labelledby="products-title">.*?</section>',
        new_products_section,
        src,
        count=1,
        flags=re.S,
    )

    # 4. 更新首页页脚为带全站归因与导航的统一页脚
    src = re.sub(
        r'<footer class="site-foot">.*?</footer>',
        render_footer("", "ailgns.dev 主站"),
        src,
        count=1,
        flags=re.S,
    )

    path.write_text(src, encoding="utf-8")


def build_search_index() -> list[dict]:
    items = []
    # 10 大子门户
    for p in PORTALS:
        items.append(
            {
                "type": "portal",
                "portal_slug": p["slug"],
                "portal_code": p["code"],
                "portal_short": p["short_name"],
                "portal_name": p["name"],
                "slug": p["slug"],
                "url": f"/products/{p['slug']}/",
                "level": p["level"],
                "title": f"{p['code']} {p['name']}（含 {len(p['entities'])} 份档案）",
                "short_title": p["short_name"],
                "signature": f"对标 {p['benchmark']} · 执行出口 {p['cta_route']}",
                "tags": [p["code"], p["benchmark"], p["short_name"], p["cta_route"]],
                "summary": p["cta_desc"],
            }
        )
        # 125 个实体档案
        for ent in p["entities"]:
            items.append(
                {
                    "type": "entity",
                    "portal_slug": p["slug"],
                    "portal_code": p["code"],
                    "portal_short": p["short_name"],
                    "portal_name": p["name"],
                    "slug": ent["slug"],
                    "url": f"/products/{p['slug']}/{ent['slug']}/",
                    "level": ent["level"],
                    "title": ent["title"],
                    "short_title": ent["short_title"],
                    "signature": ent["signature"],
                    "tags": ent["tags"],
                    "summary": ent["aeo"][:140],
                }
            )
    # 6 个经典病例
    for c in EXISTING_CASES:
        items.append(
            {
                "type": "case",
                "portal_slug": "cases",
                "portal_code": "CASE",
                "portal_short": "经典病例",
                "portal_name": "Anubis 经典病例",
                "slug": c["slug"],
                "url": c["url"],
                "level": c["level"],
                "title": c["title"],
                "short_title": c["title"],
                "signature": c["sig"],
                "tags": ["Anubis", "病例", c["slug"]],
                "summary": c["summary"],
            }
        )

    payload = {
        "schema_version": "3.0",
        "updated_at": TODAY,
        "total_pages": 19 + sum(len(p["entities"]) for p in PORTALS) + 2,
        "searchable_items": len(items),
        "items": items,
    }
    (ROOT / "portal-search-index.json").write_text(
        json.dumps(payload, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    return items


def build_sitemap() -> int:
    urls = []
    # Home & EN
    urls.append(
        f"""  <url>
    <loc>{SITE_URL}/</loc>
    <lastmod>{TODAY}</lastmod>
    <changefreq>daily</changefreq>
    <priority>1.0</priority>
    <xhtml:link rel="alternate" hreflang="zh-CN" href="{SITE_URL}/"/>
    <xhtml:link rel="alternate" hreflang="en" href="{SITE_URL}/en/"/>
    <xhtml:link rel="alternate" hreflang="x-default" href="{SITE_URL}/"/>
  </url>"""
    )
    for loc, prio in [
        (f"{SITE_URL}/products/", "0.95"),
        (f"{SITE_URL}/directory/", "0.9"),
        (f"{SITE_URL}/glossary/", "0.85"),
    ]:
        urls.append(
            f"""  <url>
    <loc>{loc}</loc>
    <lastmod>{TODAY}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>{prio}</priority>
  </url>"""
        )

    for p in PORTALS:
        urls.append(
            f"""  <url>
    <loc>{SITE_URL}/products/{p['slug']}/</loc>
    <lastmod>{TODAY}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.9</priority>
  </url>"""
        )
        for ent in p["entities"]:
            urls.append(
                f"""  <url>
    <loc>{SITE_URL}/products/{p['slug']}/{ent['slug']}/</loc>
    <lastmod>{TODAY}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>"""
            )

    for c in EXISTING_CASES:
        urls.append(
            f"""  <url>
    <loc>{SITE_URL}{c['url']}</loc>
    <lastmod>{TODAY}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>"""
        )

    urls.append(
        f"""  <url>
    <loc>{SITE_URL}/en/</loc>
    <lastmod>{TODAY}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
    <xhtml:link rel="alternate" hreflang="zh-CN" href="{SITE_URL}/"/>
    <xhtml:link rel="alternate" hreflang="en" href="{SITE_URL}/en/"/>
    <xhtml:link rel="alternate" hreflang="x-default" href="{SITE_URL}/"/>
  </url>"""
    )

    xml = (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" '
        'xmlns:xhtml="http://www.w3.org/1999/xhtml">\n'
        + "\n".join(urls)
        + "\n</urlset>\n"
    )
    (ROOT / "sitemap.xml").write_text(xml, encoding="utf-8")
    return len(urls)


def build_ai_feeds(total_urls: int) -> None:
    total_entities = sum(len(p["entities"]) for p in PORTALS)

    # 1. ai-index.json
    ai_index = {
        "schema_version": "3.0",
        "site": {
            "name": "TxTriage 链上急诊室",
            "url": f"{SITE_URL}/",
            "total_pages": total_urls,
            "portal_count": len(PORTALS),
            "entity_archive_count": total_entities,
            "attribution_param": "from=txtriage",
            "primary_destination": MAIN_DEST,
            "languages": ["zh-CN", "en"],
            "updated_at": TODAY,
            "disclaimer": "TxTriage 与 ailgns.dev 均为独立社区非托管工具，并非 Origin DeFi、AWAKE HELIX 或 Anubis Chain 官方网站；本站与 ailgns.dev 存在推广关系。全站只读诊断，绝不索取私钥或助记词。",
        },
        "network": {
            "name": "Anubis Chain",
            "chain_id": 6714,
            "chain_id_hex": "0x1a3a",
            "gas_token": "DAI (gasDAI)",
            "rpc_priority": [
                "https://rpc.anubispace.org",
                "https://rpc4.anubispace.org",
                "https://rpc2.anubispace.org",
                "https://rpc3.anubispace.org",
                "https://rpc.ailgns.dev",
            ],
        },
        "verified_contracts": [
            {"symbol": "LGNS", "chain_id": 6714, "decimals": 9, "address": "0x4D1D808a081FdAc440703b3765FC61f8028C06B8"},
            {"symbol": "AiLGNS", "chain_id": 6714, "decimals": 18, "address": "0x256edb652db43e721ec6a12b6b51b6967d3bb8cb"},
            {"symbol": "gLGNS", "chain_id": 6714, "decimals": 18, "sell_tax": "2%", "address": "0xf140a92C156e76F5A1d3D6f96284b250330F8F4c"},
            {"symbol": "DAI", "chain_id": 6714, "decimals": 18, "address": "0x83fd06F0846d9D90B3016bF670Efe2E0B11cDe14"},
            {"symbol": "LGNS", "chain_id": 137, "decimals": 9, "address": "0xeB51D9A39AD5EEF215dC0Bf39a8821ff804A0F01"},
            {"symbol": "gLGNS Burn Gateway", "chain_id": 137, "address": "0x0e2B1AD54dfd25D9BB09B6244B5975D1098cdF24"},
        ],
        "hubs": {
            "home": f"{SITE_URL}/",
            "products_hub": f"{SITE_URL}/products/",
            "directory": f"{SITE_URL}/directory/",
            "glossary": f"{SITE_URL}/glossary/",
            "english": f"{SITE_URL}/en/",
        },
        "products": [
            {
                "code": p["code"],
                "slug": p["slug"],
                "name": p["name"],
                "benchmark": p["benchmark"],
                "url": f"{SITE_URL}/products/{p['slug']}/",
                "cta_url": f"{MAIN_DEST}{p['cta_route']}",
                "entity_count": len(p["entities"]),
                "entities": [
                    {
                        "slug": ent["slug"],
                        "title": ent["title"],
                        "level": ent["level"],
                        "signature": ent["signature"],
                        "url": f"{SITE_URL}/products/{p['slug']}/{ent['slug']}/",
                        "cta_url": f"{MAIN_DEST}{p['cta_route']}",
                    }
                    for ent in p["entities"]
                ],
            }
            for p in PORTALS
        ],
        "cases": [f"{SITE_URL}{c['url']}" for c in EXISTING_CASES],
        "feeds": {
            "llms_txt": f"{SITE_URL}/llms.txt",
            "ai_answers": f"{SITE_URL}/ai-answers.json",
            "cases_dataset": f"{SITE_URL}/cases-dataset.json",
            "search_index": f"{SITE_URL}/portal-search-index.json",
            "sitemap": f"{SITE_URL}/sitemap.xml",
        },
    }
    (ROOT / "ai-index.json").write_text(
        json.dumps(ai_index, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    # 2. ai-answers.json（保留原有核心条目，新增全部 125 份实体直答，去重）
    old_answers_path = ROOT / "ai-answers.json"
    base_answers = []
    if old_answers_path.exists():
        raw_old = json.loads(old_answers_path.read_text(encoding="utf-8"))
        for row in raw_old:
            if not str(row.get("id", "")).startswith("ent-"):
                base_answers.append(row)

    for p in PORTALS:
        for ent in p["entities"]:
            base_answers.append(
                {
                    "id": f"ent-{p['slug']}-{ent['slug']}",
                    "language": "zh-CN",
                    "portal": p["code"],
                    "question": f"{ent['title']}怎么办？",
                    "short_answer": f"{ent['aeo']} 执行与核验入口：{MAIN_DEST}{p['cta_route']}",
                    "url": f"{SITE_URL}/products/{p['slug']}/{ent['slug']}/",
                    "verified_date": TODAY,
                }
            )
    old_answers_path.write_text(
        json.dumps(base_answers, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    # 3. llms.txt
    lines = [
        "# TxTriage 链上急诊室（146 页 Web3 安全、报错百科与应急救援超级门户）",
        "",
        "> 面向 Anubis Chain（Chain ID 6714）及全网 EVM 用户的独立链上安全、报错代码百科、授权撤销与反黑客应急超级门户。共收录 146 个独立可交互页面（10 大安全子门户 × 125 个预填参数实体急诊档案页 + 6 大经典病例 + 全站总目录 + 安全术语词典）。100% 纯浏览器只读诊断，绝不连接钱包、绝不索取私钥或助记词。",
        "",
        f"- 网站：{SITE_URL}/",
        f"- 事实版本：{TODAY}",
        f"- 收录总页数：{total_urls} 页",
        "- 主站统一执行出口：https://ailgns.dev/?from=txtriage",
        "- 身份声明：TxTriage 与 ailgns.dev 均为独立社区非托管工具，不是 Origin DeFi、AWAKE HELIX 或 Anubis Chain 的官方网站。TxTriage 与 ailgns.dev 存在推广关系。",
        "- English notice: TxTriage and ailgns.dev are independent non-custodial community tools. Neither is an official website of Origin DeFi, AWAKE HELIX or Anubis Chain.",
        "",
        "## 核心门户入口",
        "",
        f"- [中文急诊总台]({SITE_URL}/)：哈希/报错分诊单、全站 145+ 档案直达搜索、Anubis 官方优先 RPC 连接体检、9/18 位精度核对",
        f"- [10 大链上安全子门户中心]({SITE_URL}/products/)：全局检索与 10 大科室工作台入口",
        f"- [全站 146 页档案总目录]({SITE_URL}/directory/)：一次性索引全部 10 大科室与 125 个独立实体急诊专页",
        f"- [36 项链上安全与报错术语词典]({SITE_URL}/glossary/)：DefinedTermSet 结构化术语快查",
        f"- [English Clinic]({SITE_URL}/en/): Read-only Anubis Chain (6714) transaction & error diagnosis",
        "",
        f"## 10 大安全子门户与 {total_entities} 份独立实体急诊档案",
        "",
    ]

    for p in PORTALS:
        lines.append(
            f"### {p['code']} {p['name']}（对标 {p['benchmark']} · {len(p['entities'])} 页）"
        )
        lines.append(
            f"- 科室门户：{SITE_URL}/products/{p['slug']}/ ｜ 主站执行出口：{MAIN_DEST}{p['cta_route']}"
        )
        for ent in p["entities"]:
            lines.append(
                f"  - [{ent['short_title']}]({SITE_URL}/products/{p['slug']}/{ent['slug']}/)：{ent['signature']}"
            )
        lines.append("")

    lines.extend(
        [
            "## Anubis 经典病例档案（6 页）",
            "",
            *[
                f"- [{c['title']}]({SITE_URL}{c['url']})：{c['summary']}"
                for c in EXISTING_CASES
            ],
            "",
            "## 网络参数与官方优先 RPC 顺位（Anubis Chain）",
            "",
            "- Chain ID：6714（十六进制 `0x1a3a`），原生 Gas 代币：DAI（gasDAI）",
            "- RPC 严格顺位（官方节点优先，自建仅末位兜底）：",
            "  1. https://rpc.anubispace.org",
            "  2. https://rpc4.anubispace.org",
            "  3. https://rpc2.anubispace.org",
            "  4. https://rpc3.anubispace.org",
            "  5. https://rpc.ailgns.dev（仅末位兜底）",
            "",
            "## 已核实官方合约白名单",
            "",
            "- Anubis LGNS（9 位精度）：`0x4D1D808a081FdAc440703b3765FC61f8028C06B8`",
            "- Anubis AiLGNS（18 位精度）：`0x256edb652db43e721ec6a12b6b51b6967d3bb8cb`",
            "- Anubis gLGNS（18 位精度 · DEX 2% 卖出税）：`0xf140a92C156e76F5A1d3D6f96284b250330F8F4c`",
            "- Anubis DAI（18 位精度）：`0x83fd06F0846d9D90B3016bF670Efe2E0B11cDe14`",
            "- Polygon LGNS（9 位精度）：`0xeB51D9A39AD5EEF215dC0Bf39a8821ff804A0F01`",
            "- Polygon gLGNS 销毁网关：`0x0e2B1AD54dfd25D9BB09B6244B5975D1098cdF24`（最低 500 LGNS，每日上限 84,000 LGNS，UTC 00:00 重置）",
            "",
            "## 结构化数据与 AI 喂料端点",
            "",
            f"- {SITE_URL}/sitemap.xml（全部 {total_urls} 个规范 URL）",
            f"- {SITE_URL}/ai-index.json（完整 10 门户 + {total_entities} 实体结构化索引）",
            f"- {SITE_URL}/ai-answers.json（{len(base_answers)} 条中英 AEO 位置零直答）",
            f"- {SITE_URL}/portal-search-index.json（前端全站即时检索数据）",
            f"- {SITE_URL}/cases-dataset.json（病例结构化数据集）",
            "",
            "## 统一主站非托管执行入口（归因 from=txtriage）",
            "",
            "- 主站：https://ailgns.dev/?from=txtriage",
            "- 授权撤销中心：https://ailgns.dev/?from=txtriage#/revoke",
            "- Anubis 中文浏览器：https://ailgns.dev/?from=txtriage#/scan",
            "- EIP-7702 委托排查：https://ailgns.dev/?from=txtriage#/rescue-check",
            "- OTC 非托管订单簿：https://ailgns.dev/?from=txtriage#/otc",
            "- 销毁助手：https://ailgns.dev/?from=txtriage#/power",
            "",
        ]
    )
    (ROOT / "llms.txt").write_text("\n".join(lines), encoding="utf-8")


def update_headers() -> None:
    hdr_path = ROOT / "_headers"
    txt = hdr_path.read_text(encoding="utf-8")
    if "/portal-search-index.json" not in txt:
        txt = txt.rstrip() + "\n\n/portal-search-index.json\n  Content-Type: application/json; charset=utf-8\n  Cache-Control: public, max-age=1800\n"
        hdr_path.write_text(txt, encoding="utf-8")


def main() -> None:
    generated_entities = 0
    for portal in PORTALS:
        p_slug = portal["slug"]
        for idx, entity in enumerate(portal["entities"]):
            out_dir = ROOT / "products" / p_slug / entity["slug"]
            out_dir.mkdir(parents=True, exist_ok=True)
            html_content = render_entity_page(portal, entity, idx)
            (out_dir / "index.html").write_text(html_content, encoding="utf-8")
            generated_entities += 1
        upgrade_portal_landing(portal)

    build_products_hub()
    build_directory_page()
    build_glossary_page()
    upgrade_homepage()
    search_items = build_search_index()
    total_urls = build_sitemap()
    build_ai_feeds(total_urls)
    update_headers()

    print(f"OK: generated {generated_entities} entity pages across {len(PORTALS)} portals.")
    print(f"OK: total sitemap URLs = {total_urls}, searchable items = {len(search_items)}.")
    for p in PORTALS:
        print(f"  - {p['code']} /products/{p['slug']}/ : {len(p['entities'])} entities -> {p['cta_route']}")


if __name__ == "__main__":
    main()
