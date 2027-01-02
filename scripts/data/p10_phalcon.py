# -*- coding: utf-8 -*-
"""ER-10 Phalcon 内部调用与 Calldata 门户（10 个链上资金流分析模板页）"""

PORTAL_META = {
    "slug": "phalcon-trace",
    "code": "ER-10",
    "name": "复杂合约内部调用与 Calldata 参数中文拆解器",
    "short_name": "Calldata 与资金流分析门户",
    "benchmark": "Phalcon / Blockscout (explorer.phalcon.xyz)",
    "level": "yellow",
    "cat": "tx",
    "cta_route": "#/scan",
    "cta_label": "前往 ailgns.dev 中文浏览器交叉核验真实回执与事件 →",
    "cta_desc": "本地拆解完十六进制 Calldata 后，如需查看该笔交易上链后的真实 Transfer 日志、内部调用结果与地址资产变动，直达 ailgns.dev 中文 Anubis 区块浏览器。",
    "related_portals": ["etherscan-tx-doctor", "tenderly-revert", "scamsniffer-permit"],
    "workbench": "phalcon",
}

def _pad32(hex_str):
    return hex_str.lower().replace("0x", "").rjust(64, "0")

def _u256(val):
    return hex(val)[2:].rjust(64, "0")

# 真实合法 ABI 结构样例（100% 标准 ABI 编码，可供 entity-workbench.js 本地解析）
_CD_TRANSFER = "0xa9059cbb" + _pad32("0x71C7656EC7ab88b098defB751B7401B5f6d8976F") + _u256(500 * 10**9)
_CD_APPROVE_MAX = "0x095ea7b3" + _pad32("0x1111111254EEB25477B68fb85Ed929f73A960582") + ("f" * 64)

_SUB1 = "095ea7b3" + _pad32("0x1111111254EEB25477B68fb85Ed929f73A960582") + ("f" * 64)
_SUB2 = "a9059cbb" + _pad32("0x71C7656EC7ab88b098defB751B7401B5f6d8976F") + _u256(500 * 10**9)
_SUB1_LEN = len(_SUB1) // 2
_SUB2_LEN = len(_SUB2) // 2
_SUB1_PAD = _SUB1.ljust(((_SUB1_LEN + 31) // 32) * 64, "0")
_SUB2_PAD = _SUB2.ljust(((_SUB2_LEN + 31) // 32) * 64, "0")
_OFF0 = 64
_OFF1 = _OFF0 + 32 + len(_SUB1_PAD) // 2
_CD_MULTICALL = (
    "0xac9650d8"
    + _u256(32)
    + _u256(2)
    + _u256(_OFF0)
    + _u256(_OFF1)
    + _u256(_SUB1_LEN) + _SUB1_PAD
    + _u256(_SUB2_LEN) + _SUB2_PAD
)

_CD_DEX_HOPS = (
    "0x5c11d795"
    + _u256(1000 * 10**18)
    + _u256(950 * 10**18)
    + _u256(160)
    + _pad32("0x71C7656EC7ab88b098defB751B7401B5f6d8976F")
    + _u256(1893456000)
    + _u256(3)
    + _pad32("0xf140a92C156e76F5A1d3D6f96284b250330F8F4c")
    + _pad32("0x4D1D808a081FdAc440703b3765FC61f8028C06B8")
    + _pad32("0x83fd06F0846d9D90B3016bF670Efe2E0B11cDe14")
)

_CD_FLASHLOAN = (
    "0xab9c4b5d"
    + _pad32("0x71C7656EC7ab88b098defB751B7401B5f6d8976F")
    + _pad32("0x83fd06F0846d9D90B3016bF670Efe2E0B11cDe14")
    + _u256(500000 * 10**18)
    + _u256(128)
    + _u256(0)
)

_CD_BRIDGE_DEPOSIT = (
    "0xb6b55f25"
    + _u256(2500 * 10**18)
)

_CD_CREATE2 = (
    "0x1688f0b9"
    + _pad32("0x0000000000000000000000000000000000000000")
    + "0000000000000000000000000000000000000000000000000000000000006714"
    + _u256(96)
    + _u256(4)
    + "60806040".ljust(64, "0")
)

_CD_DELEGATE_7702 = (
    "0x51945447"
    + _pad32("0x0000db5c8B030ae20308ac975898E09741e70000")
    + _u256(0)
    + _u256(96)
    + _u256(68)
    + (_SUB2.ljust(192, "0"))
)

_CD_OTC_SETTLE = (
    "0x23b872dd"
    + _pad32("0x71C7656EC7ab88b098defB751B7401B5f6d8976F")
    + _pad32("0x256edb652db43e721ec6a12b6b51b6967d3bb8cb")
    + _u256(1000 * 10**18)
)

_CD_BURN_POWER = (
    "0x42966c68"
    + _u256(500 * 10**9)
)

ENTITIES = [
    {
        "slug": "erc20-transfer-decode",
        "level": "green",
        "title": "ERC-20 transfer(address,uint256) 转账 Calldata 参数拆解模板",
        "short_title": "ERC-20 transfer 参数拆解",
        "signature": "0xa9059cbb · transfer(address to, uint256 amount)",
        "tags": ["transfer", "0xa9059cbb", "Calldata 解码", "LGNS 9位", "ABI"],
        "aeo": "所有 ERC-20 代币转账的底层 Calldata 均以 4 字节选择器 0xa9059cbb 开头，后跟两个 32 字节（64 位十六进制）槽位：槽位 1 是收款人 20 字节地址（去掉前导 24 个零），槽位 2 是不带小数点的最小整数金额。在 Anubis 链解码 LGNS 务必选 9 位精度，AiLGNS/gLGNS/DAI 选 18 位精度。",
        "diagnosis_rows": [
            ["前 4 字节 Selector", "0xa9059cbb = keccak256('transfer(address,uint256)') 前 4 字节", "直接从发币人余额划转给接收方"],
            ["槽位 1（64 字符）", "前 24 位补 0 + 后 40 位收款地址（to）", "核对收款人中间段防地址投毒"],
            ["槽位 2（64 字符）", "十六进制 uint256 整数（如 0x746a528800 = 500,000,000,000）", "按 9 位精度折算正是 500 LGNS"],
            ["常见误判点", "发 ERC-20 转账时，交易外层的 To 是【代币合约】，真正收币人在 Calldata 槽位 1 里！", "别把代币合约当成收款人"],
        ],
        "steps": [
            "下方已预填一笔标准的 500 LGNS（9 位精度）transfer Calldata，立即查看逐槽位中文解码结果。",
            "如需核对自己的交易，从钱包确认页“十六进制数据”或区块浏览器复制 Input Data 粘贴覆盖。",
            "在精度下拉框中选对币种精度（LGNS 9 位 / AiLGNS·gLGNS·DAI 18 位 / USDT·USDC 6 位）。",
            "核对收款地址与金额完全无误后再签发，上链后可前往 ailgns.dev/#/scan 核对真实 Transfer 日志。",
        ],
        "preset": {
            "hex": _CD_TRANSFER,
            "decimals": "9",
            "template_name": "标准 ERC-20 转账（500 LGNS · 9 位精度）",
        },
        "faqs": [
            ("为什么我给朋友转 LGNS，区块浏览器最外层的 To 显示的却是 LGNS 合约地址而不是朋友地址？", "这是所有 ERC-20 代币的底层机制：你的交易是发给代币合约的，并把“朋友地址 + 金额”写进了 Input Calldata 槽位里，由合约内部记账划转。"),
            ("十六进制数量 0x746a528800 怎么快速换算成真实代币数？", "先把十六进制转成十进制（500000000000），再除以 10^decimals（LGNS 为 10^9），得出精确的 500 LGNS。本页解码器自动帮你算好。"),
            ("如果一笔 0xa9059cbb 交易外层 Value 不是 0 正常吗？", "绝对不正常！普通 ERC-20 transfer 不需要附带任何原生币（ETH/gasDAI），如果弹窗里 Value 非 0，务必警惕前端异常或钓鱼！"),
        ],
    },
    {
        "slug": "approve-max-decode",
        "level": "red",
        "title": "approve(address,uint256) 无限授权（MAX_UINT256）Calldata 解剖模板",
        "short_title": "approve 无限授权解码",
        "signature": "0x095ea7b3 · approve(address spender, uint256 0xffff...ffff)",
        "tags": ["approve", "0x095ea7b3", "MAX_UINT256", "无限授权", "Calldata"],
        "aeo": "钱包弹窗底层出现 0x095ea7b3 且槽位 2 满屏都是 ffff…ffff（64 个 f = 2^256 - 1）时，说明网页正在向你索要该代币的“无限额代扣权”。而把槽位 2 全部改成 64 个 0（0000…0000），就是标准的撤销授权交易 approve(spender, 0)！",
        "diagnosis_rows": [
            ["前 4 字节 Selector", "0x095ea7b3 = approve(address,uint256)", "写入 allowance[你][spender] 额度"],
            ["槽位 1：Spender", "真正获得扣币钥匙的合约地址（核对是否白名单路由）", "若为陌生 EOA 或未开源合约 100% 是钓鱼"],
            ["槽位 2：全 f 警示", "64 个 f 代表 2^256 - 1（无限额）；64 个 0 代表撤销归零", "肉眼扫一眼全 f 就能识破无限授权"],
            ["撤权出口", "想清理历史全 f 授权，直达 ailgns.dev/#/revoke 或用 ER-01 生成全 0 撤权 Calldata", "一招辨清授权与撤权"],
        ],
        "steps": [
            "观察下方预填的无限授权 0x095ea7b3 样本，看解码器如何标红“无限额 MAX_UINT256”和 Spender 身份。",
            "以后在陌生站点点击授权前，把钱包里的 Hex Data 粘贴到下方校验 Spender 地址与实际授权数值。",
            "如发现已被诱签无限额，立即前往 ailgns.dev/#/revoke（或把槽位 2 改全 0）提交链上撤权。",
        ],
        "preset": {
            "hex": _CD_APPROVE_MAX,
            "decimals": "9",
            "template_name": "高危无限授权（approve MAX_UINT256）",
        },
        "faqs": [
            ("如果槽位 2 不是 64 个 f，而是 0x8000000...000（最高位是 8）也是无限授权吗？", "是的！只要数量远超该代币总发行量（例如大于 2^95），实质效果就和无限额完全一样，本解码器会自动将此类超大值全部标红为无限额。"),
            ("撤销授权发出的 0x095ea7b3 交易，槽位 2 应该是什么样？", "槽位 1 是你要拉黑撤销的 Spender 地址，槽位 2 是整整 64 个连续的 0（代表数值 0）。"),
            ("approve 交易可以同时授权两个不同的代币吗？", "单笔 approve(address,uint256) 只能授权外层 To 指向的那 1 个代币合约，但注意 Permit2 批量签名或 multicall 可以在一次交互中覆盖多种代币。"),
        ],
    },
    {
        "slug": "multicall-batch-trace",
        "level": "red",
        "title": "multicall(bytes[]) 嵌套批量调用递归解剖模板（防夹带恶意子调用）",
        "short_title": "multicall 递归调用解剖",
        "signature": "0xac9650d8 · multicall(bytes[] data) · 嵌套子调用逐层剥离",
        "tags": ["multicall", "0xac9650d8", "嵌套调用", "夹带私货", "ABI 递归解码"],
        "aeo": "Uniswap V3、聚合器与现代合约高频使用 multicall(bytes[])（选择器 0xac9650d8）把多条操作塞进同一笔交易打包执行。它既能省 Gas，也常被钓鱼前端用来“掩人耳目”——外层只看到无害的 multicall 字样，里面却夹带了无限授权或盗币转账！本页支持纯本地递归剥出每一条内部子调用。",
        "diagnosis_rows": [
            ["外层结构", "0xac9650d8 + 动态 bytes[] 偏移指针 + 子调用条数 N + N 段独立 Calldata", "肉眼直接看十六进制几乎不可读"],
            ["递归解包效果", "本工具自动循环解码每一条子 bytes，逐条还原函数名、地址与金额", "任何夹带私货 1 秒现原形"],
            ["高危夹带特征", "表面在做普通兑换，内部子调用 #2 却把币转给了陌生黑客收款地址", "重点核对每条子调用的 recipient / spender"],
            ["多版本选择器", "除 0xac9650d8 外，还有 multicall(uint256 deadline, bytes[]) (0x5ae401dc)", "均按动态数组偏移解码"],
        ],
        "steps": [
            "观察下方预填的双层嵌套 multicall 样本：解码器已自动拆出子调用 #1（高危无限授权）和子调用 #2（500 LGNS 转账）。",
            "把你在钱包或区块浏览器遇到的复杂 0xac9650d8 长串粘贴覆盖，立即看清每一条隐藏子动作。",
            "一旦发现子调用中夹杂未知接收人或异常授权，立刻拒绝签名并去 ailgns.dev/#/scan 核验合约来源。",
        ],
        "preset": {
            "hex": _CD_MULTICALL,
            "decimals": "9",
            "template_name": "Multicall 嵌套双子调用（含高危无限授权 + 转账）",
        },
        "faqs": [
            ("正规 DEX（如 Uniswap Universal Router）为什么也经常用 multicall？", "因为把“退还多余 ETH + 执行 Swap + 解包 WETH”合在 1 笔交易里原子执行，既少付基础 Gas，又能保证要么全部成功、要么一起回滚。"),
            ("如果 multicall 里的第 2 条子调用失败了，第 1 条已经扣的币会退回来吗？", "标准 multicall 会整体 revert 回滚，第 1 条也会跟着撤销；但如果是 tryMulticall / aggregate3(allowFailure=true)，允许部分失败而保留其他子调用生效，审核时务必格外小心！"),
            ("为什么有的 multicall 里面还嵌了另一层 multicall？", "复杂聚合器经常多层路由嵌套，遇到极复杂真实交易可同步前往 ailgns.dev/#/scan 核对最终资产变动事件日志。"),
        ],
    },
    {
        "slug": "dex-router-hops",
        "level": "orange",
        "title": "DEX 多跳兑换路由（SupportingFeeOnTransferTokens / Path 路径）拆解",
        "short_title": "DEX 多跳兑换路径拆解",
        "signature": "0x5c11d795 · swapExactTokensForTokensSupportingFeeOnTransferTokens",
        "tags": ["DEX 路由", "多跳路径", "0x5c11d795", "amountOutMin", "滑点校验"],
        "aeo": "在 RocketSwap 或 Uniswap V2 发起含税代币兑换（如 gLGNS → LGNS → DAI 多跳路由）时，核心选择器是 0x5c11d795。通过拆解 Calldata，你可以亲眼验证五大救命参数：卖出数量（amountIn）、最低保底到手量（amountOutMin，防三明治夹子！）、完整兑换路径数组（path）、最终收币地址（to）以及截止时间（deadline）。",
        "diagnosis_rows": [
            ["含税专用选择器", "0x5c11d795 支持转账/卖出税（如 gLGNS 2% 税）；0x38ed1739 仅支持 0 税币", "调错选择器会触发 UniswapV2: K"],
            ["防夹子生死槽位", "槽位 2（amountOutMin）：如果为 0 代表你放弃了全部滑点保护，会被夹子吃光！", "见到 amountOutMin = 0 立刻拒签"],
            ["偷换收币人陷阱", "槽位 4（to）：必须严格等于你自己的钱包地址！钓鱼前端常把 to 偷偷改成黑客地址", "一秒识破假 DEX 偷币"],
            ["路径数组 path", "依次列出 卖出币 → 中转币 → 目标币，自动匹配 Anubis 白名单核验真伪", "防止中转路径掺入假币池"],
        ],
        "steps": [
            "观察下方预填的 gLGNS → LGNS → DAI 三跳含税兑换样例，核对 amountIn、amountOutMin、收币人与截止时间。",
            "将你准备签名或已失败的 DEX 交易 Input 贴入下方，核实 amountOutMin 是否过紧（导致 INSUFFICIENT_OUTPUT_AMOUNT）或为 0（防夹子）。",
            "特别确认 to 收币地址正是你自己，而非陌生黑客钱包。",
            "已上链交易可直达 ailgns.dev/#/scan 核对每跳实际换出日志。",
        ],
        "preset": {
            "hex": _CD_DEX_HOPS,
            "decimals": "18",
            "template_name": "DEX 含税三跳兑换（gLGNS → LGNS → DAI）",
        },
        "faqs": [
            ("如果 Calldata 里的 amountOutMin 被前端设成了 0，会发生什么？", "相当于你在市场里大喊“不管按多烂的价格成交我都认”！MEV 夹子机器人会立刻抢跑把价格砸到极低让你只换回几分钱，绝不要签 amountOutMin=0 的大额单。"),
            ("三跳兑换（A → B → C）比直接一跳（A → C）更容易失败吗？", "多跳意味着要经过两个池子，不仅多付一次池子手续费和更高 Gas，而且两段池子任意一段深度不足都可能触发滑点保护回滚。"),
            ("怎么从 Calldata 里算出前端到底给我设了百分之几的滑点？", "用当前理论报价减掉 Calldata 里拆出来的 amountOutMin，再除以理论报价，就是前端实际写进合约的硬滑点容忍度。"),
        ],
    },
    {
        "slug": "flashloan-tx-trace",
        "level": "orange",
        "title": "闪电贷交易结构（FlashLoan 借还原子调用）资金流分析模板",
        "short_title": "闪电贷交易结构分析",
        "signature": "0xab9c4b5d · flashLoanSimple(receiver, asset, amount, params, referral)",
        "tags": ["闪电贷", "FlashLoan", "0xab9c4b5d", "MEV 套利", "资金流分析"],
        "aeo": "闪电贷（如 Aave V3 的 flashLoanSimple 0xab9c4b5d）允许合约零抵押借出巨额资产，并在同一笔交易的回调函数 executeOperation() 内完成套利/清算/再融资，最后连本带微息归还——若尾声还不上整笔交易自动回滚。看懂闪电贷 Calldata，可瞬间区分正常清算套利与恶意价格预言机攻击。",
        "diagnosis_rows": [
            ["核心函数签名", "flashLoanSimple(address receiver, address asset, uint256 amount, bytes params, uint16)", "receiver 必须是实现回调接口的合约"],
            ["资金流特征", "同笔交易内出现：池子出巨资 → 多跳 DEX 砸价/套利 → 归还本金+0.05% 费用 → 利润转给操作者", "看净资产变动表（Balance Diff）最清晰"],
            ["攻击 vs 套利", "若中间环节把某个新协议的金库余额直接清零，则为闪电贷漏洞攻击", "联动 ER-05/flashloan-oracle-attack 查根因"],
            ["防骗提醒", "网上所有“花 1 ETH 教你部署闪电贷稳赚套利代码”的视频 100% 是钓鱼盗币合约！", "代码里藏着把你充的钱转给骗子的隐藏地址"],
        ],
        "steps": [
            "观察下方预填的 500,000 DAI 闪电贷标准 Calldata 结构，了解借贷资产、金额与回调接收合约槽位。",
            "遇到链上巨额异动交易时，前往 ailgns.dev/#/scan 查看内部 Transfer 事件列表，核对首尾借还是否持平。",
            "切勿复制 YouTube/Telegram 里陌生人发的“一键闪电贷套利 Solidity 代码”去 Remix 部署，那 100% 是偷你本金的陷阱！",
        ],
        "preset": {
            "hex": _CD_FLASHLOAN,
            "decimals": "18",
            "template_name": "闪电贷标准调用（500,000 DAI FlashLoanSimple）",
        },
        "faqs": [
            ("为什么网上一堆视频演示用 Remix 部署闪电贷机器人一天赚几千美元？", "100% 是精心剪辑的诈骗视频！骗子在几百行看似专业的 Solidity 代码里通过拼接十六进制字符串暗藏了自己的收款地址，你一往合约里充“启动 Gas 资金”点启动，钱立刻全转进了骗子钱包！"),
            ("普通个人钱包（EOA）能直接发起闪电贷吗？", "不能，EOA 没有可执行回调代码，必须由专门编写并部署的智能合约作为 receiver 承接闪电贷回调。"),
            ("怎么分析一笔闪电贷交易最终到底赚了多少钱？", "看这笔交易结束后，攻击者/套利者控制地址的净资产增减（扣除本次交易消耗的 Gas 与给矿工的贿赂费），在区块浏览器核对净收支最直观。"),
        ],
    },
    {
        "slug": "bridge-deposit-trace",
        "level": "yellow",
        "title": "跨链桥存入与锁定（Bridge Deposit / Lock）Calldata 核验模板",
        "short_title": "跨链桥 Deposit 参数核验",
        "signature": "0xb6b55f25 · deposit(uint256 amount) / bridgeAsset · 源链存币参数验证",
        "tags": ["跨链桥", "deposit", "0xb6b55f25", "源链锁定", "资金流"],
        "aeo": "跨链桥源链交易的核心是把资金锁进官方桥金库（如 deposit 0xb6b55f25 或各类桥路由锁仓函数），并附带目标链 Chain ID 与目标收款地址。签名前解码 Calldata 核对三大关键项——存入数量、目标链 ID、以及目标收款人没被前端篡改——是防止跨错链或遭假跨链桥截胡的最后一道保险。",
        "diagnosis_rows": [
            ["核心核对 1：目标合约", "交易外层 To 必须为正版跨链桥托管合约，绝非普通个人 EOA 地址", "打给个人 EOA 等于直接捐款给骗子"],
            ["核心核对 2：数量精度", "按源链代币真实精度核对 deposit 整数（如 DAI 18 位、USDC 6 位、LGNS 9 位）", "防止多打/少打一个零"],
            ["核心核对 3：目标收款人", "跨链参数里的 recipient/to 应严格为你自己在目标链掌控的地址", "绝不要直接跨进不支持合约入账的交易所地址"],
            ["延迟排查联动", "源链已 0x1 确认却未到账？不要重发，转去 ER-02/bridge-pending-delay 核验", "查目标链浏览器 ailgns.dev/#/scan"],
        ],
        "steps": [
            "观察下方预填的 2,500 DAI 跨链/金库存入 Calldata 解码视图，核实函数名与精确数量。",
            "粘贴你的跨链待签数据或源链 Input Data 进行中文参数核对。",
            "确认目标合约已开源且与官方文档完全一致后再确认签名。",
            "源链打包成功后，保存哈希并在目标链浏览器（Anubis 用 ailgns.dev/#/scan）追踪到账状态。",
        ],
        "preset": {
            "hex": _CD_BRIDGE_DEPOSIT,
            "decimals": "18",
            "template_name": "桥接/金库存入调用（deposit 2,500 DAI）",
        },
        "faqs": [
            ("跨链时为什么不能把目标地址直接填成中心化交易所的充值地址？", "因为许多跨链桥在目标链是通过合约内部转账（Internal Tx）或特殊封装资产把币打过去的，部分交易所无法自动识别合约内部入账，极易造成资金不上账甚至难以找回！应先跨到自己钱包再充交易所。"),
            ("我给跨链桥存完钱，源链上我的钱去哪了？", "锁在源链桥托管合约里（或被销毁），随后跨链验证者/中继器观察到源链 Deposit 事件，在目标链为你等额释放或铸造对应资产。"),
            ("如果跨链桥历史旧路由爆出漏洞，我存完钱以后还需要撤销授权吗？", "非常需要！跨完链立刻把源链对桥路由的多余 ERC-20 授权在 ailgns.dev/#/revoke 清零，彻底杜绝历史漏洞躺枪。"),
        ],
    },
    {
        "slug": "contract-create2-trace",
        "level": "red",
        "title": "CREATE2 预计算地址钓鱼与动态部署（先偷再建合约）追踪模板",
        "short_title": "CREATE2 钓鱼合约追踪",
        "signature": "CREATE2 Factory · salt + initCode → 绕过黑名单与空白新地址伪装",
        "tags": ["CREATE2", "预计算地址", "绕过风控", "钓鱼合约", "追踪分析"],
        "aeo": "高阶 Drainer 钓鱼团伙早已学会利用 EVM 的 CREATE2 指令绕过钱包安全拦截：先用确定性公式算出一个“此刻链上还没有代码、历史交易为 0、不在任何安全黑名单里”的空白地址，诱骗你给这个空白地址签授权或转币；等你上钩后再用 CREATE2 一瞬间把盗币合约部署到该地址把币提走并销毁！",
        "diagnosis_rows": [
            ["为什么能绕过黑名单", "签名那一刻目标地址 eth_getCode 还是 0x，零历史记录、安全库无记录", "专门绕开依赖黑名单的钱包拦截"],
            ["核心识别红警", "正规协议路由绝不会是一个“零历史、未部署代码”的空白地址！", "让你授权给完全空白新地址 = 100% 钓鱼"],
            ["CREATE2 决定公式", "address = keccak256(0xff ++ factory ++ salt ++ keccak256(initCode))[12:]", "黑客每次换一个 salt 就能换一个全新地址"],
            ["防守原则", "坚持白名单反向验证：只授权给有长期公开历史、已开源验证的知名合约", "绝不因为“没报红”就授权陌生空白地址"],
        ],
        "steps": [
            "观察下方预填的 CREATE2 工厂部署调用样例，理解 salt 与初始化字节码如何生成全新合约地址。",
            "以后在钱包签任何 Approve/Permit 时，若去区块浏览器一查 Spender 竟然是 0 笔交易、无代码的空白地址，立即 100% 拒签！",
            "如已不幸授权给 CREATE2 钓鱼地址，立即去 ailgns.dev/#/revoke 清零授权并抢转对应代币。",
        ],
        "preset": {
            "hex": _CD_CREATE2,
            "decimals": "18",
            "template_name": "CREATE2 确定性合约部署调用（Salt 0x...6714）",
        },
        "faqs": [
            ("我给一个还没部署代码的空白地址点了 approve，黑客是怎么把币转走的？", "在以太坊规则下，你可以对任意 42 位地址授予 ERC-20 allowance；等你授权确认后，黑客立刻在同一秒调用工厂合约用 CREATE2 在那个精确地址把盗币合约部署出来，合约构造函数当场调用 transferFrom 把你的币划走！"),
            ("CREATE2 本身是恶意功能吗？", "不是！Safe 多签、Uniswap 交易对合约、Permit2 都合法使用 CREATE2 来实现在所有 EVM 链上拥有完全相同的官方合约地址，只是被黑客恶意滥用来躲避黑名单。"),
            ("普通用户最简单识破 CREATE2 钓鱼的方法是什么？", "不要只看钱包有没有弹红框！只要你互动的 Spender 或接收合约不是你熟悉的正版知名协议、且区块浏览器查不到开源代码和长期历史，一律拒签！"),
        ],
    },
    {
        "slug": "delegatecall-7702-trace",
        "level": "red",
        "title": "delegatecall / EIP-7702 代理执行与权限上下文劫持调用拆解",
        "short_title": "delegatecall / 7702 调用拆解",
        "signature": "execute(target, value, data) / delegatecall · 以你的地址身份执行任意动作",
        "tags": ["delegatecall", "EIP-7702", "execute", "上下文劫持", "Calldata"],
        "aeo": "在普通合约调用（call）中，合约只能动它自己的存储；但在 delegatecall 与 EIP-7702 委托执行中，目标合约代码直接在【你的钱包地址身份与存储上下文】里运行！这意味着一旦你的地址委托给了恶意逻辑，对方调用一条 execute() 就能以你本人身份转走全部原生币、所有 ERC-20 和全部 NFT。",
        "diagnosis_rows": [
            ["本质差别", "call 在目标合约地盘干活；delegatecall/7702 把外部代码请进你家卧室用你的身份干活", "权限级别直接等同于最高控制权"],
            ["高危调用形态", "execute(target, value, nestedCalldata) 内部常嵌套转移资产或清空授权逻辑", "拆解内层 data 可见真实最终收款人"],
            ["链上特征", "你的地址 eth_getCode 变成 0xef0100 + 受托逻辑地址", "必须立即用 ER-09 或 #/rescue-check 排查"],
            ["核验建议", "把可疑批量执行 Calldata 贴进下方拆解，确认内层目标地址与金额", "绝不对未知代理合约执行委托授权"],
        ],
        "steps": [
            "观察下方预填的代理 execute 嵌套调用样例，核查外部执行目标合约与内层实际执行的子数据。",
            "前往 ailgns.dev/#/rescue-check 或本站 ER-09 只读查询你的地址 eth_getCode，确认没有 0xef0100 异常委托。",
            "如已发现非本人发起的 delegatecall/7702 资产流转，立即按 ER-06/eip7702-hijacked 停止充气并留证追踪。",
        ],
        "preset": {
            "hex": _CD_DELEGATE_7702,
            "decimals": "9",
            "template_name": "EIP-7702 / 代理批量执行（execute 嵌套转币子调用）",
        },
        "faqs": [
            ("为什么说 EIP-7702 的底层安全模型非常接近 delegatecall？", "因为当你的 EOA 指向 0xef0100 + ContractA 时，任何发给你的地址的调用都会把 ContractA 的代码加载到你 EOA 的上下文中执行，msg.sender 与资产归属全部以你 EOA 身份生效。"),
            ("合约审计里为什么把无校验的 delegatecall 视为最严重高危漏洞？", "因为外部调用者一旦能控制 delegatecall 的目标地址或参数，就能直接覆盖合约的存储槽 0（往往存着 owner 地址），一笔交易就能夺取整个合约的控制权！"),
            ("发现自己的地址在浏览器交易里突然出现“Execute”或内部批量转出怎么办？", "先零充值查 eth_getCode 确认是否已被 EIP-7702 劫持，绝不再往里打新 Gas，并立刻按 ER-06 止损取证。"),
        ],
    },
    {
        "slug": "otc-escrow-settlement",
        "level": "green",
        "title": "非托管 OTC 托管订单簿结算（transferFrom 原子交割）Calldata 拆解",
        "short_title": "OTC 托管交割 Calldata",
        "signature": "0x23b872dd · transferFrom(from, to, amount) · 非托管原子结算核验",
        "tags": ["OTC 交割", "transferFrom", "0x23b872dd", "非托管托管", "Anubis OTC"],
        "aeo": "正规链上非托管 OTC 订单簿（如 ailgns.dev OTC，挂单 0%、吃单 1%）通过智能合约原子交割：一手扣代币、一手付对手方稳定币，全部在同一笔交易内同时成功或同时回滚，彻底告别场外私下转币跑路风险。本页展示标准 transferFrom / 托管结算参数解码，助你上链前后一眼核清数量与收付双方。",
        "diagnosis_rows": [
            ["原子交割优势", "买卖双方资金由合约原子撮合，不存在“我先打币对方拉黑不打钱”的对手方违约", "比微信群/TG 担保安全数个量级"],
            ["核心核验槽位", "核对 from（出币方）、to（托管/收款方）与按正确精度换算的精确数量", "LGNS 选 9 位，AiLGNS/gLGNS/DAI 选 18 位"],
            ["费用对比透明", "ailgns.dev OTC 为挂单方 0%、吃单方 1%，无 DEX 滑点与 2% 卖出税", "注：挂单能否成交取决于市场对手方，不保本不保证成交"],
            ["防仿冒底线", "认准主短域名 https://ailgns.dev/?from=txtriage#/otc 与白名单代币合约", "绝不相信私聊自称“内部 OTC 代操”的个人地址"],
        ],
        "steps": [
            "观察下方预填的标准 transferFrom 交割参数样例，学会快速核对发送方、接收方与 18 位精度金额。",
            "实际吃单或挂单前，核实合约交互页的币种合约地址属于 Anubis 官方白名单。",
            "交割完成后，点击直达 ailgns.dev 中文浏览器（#/scan）核对最终到账日志，闲置多余授权也可随时去 #/revoke 清理。",
        ],
        "preset": {
            "hex": _CD_OTC_SETTLE,
            "decimals": "18",
            "template_name": "非托管托管划转（transferFrom 1,000 AiLGNS）",
        },
        "faqs": [
            ("非托管 OTC 和微信群里找中间人担保场外交易有什么本质区别？", "中间人担保靠的是“人品”，随时可能卷款跑路或遇到假 U/三角诈骗；链上非托管 OTC 靠公开智能合约原子交割，在同一区块内要么两手交钱交货同时完成，要么原路退回，无需信任任何中间人。"),
            ("在 OTC 挂卖单为什么能避开 DEX 滑点？", "因为挂单是你自己设定固定期望单价等待对手方吃单，不经过 AMM 流动性池价格曲线，没有池子深度滑点冲击；但需要市场有人愿意按你的价格成交。"),
            ("如何查看自己在 ailgns.dev OTC 成交的链上明细？", "复制成交哈希前往 ailgns.dev 中文浏览器（https://ailgns.dev/?from=txtriage#/scan），即可清晰查看双方代币 Transfer 流水与精确费率扣除。"),
        ],
    },
    {
        "slug": "burn-power-calldata",
        "level": "yellow",
        "title": "Polygon gLGNS 销毁入口（500 LGNS 起 · 日限 84,000）Calldata 拆解",
        "short_title": "gLGNS 销毁 Calldata 拆解",
        "signature": "0x42966c68 · burn(uint256 amount) · Polygon 0x0e2B...cdF24 · 9 decimals",
        "tags": ["LGNS 销毁", "burn", "0x42966c68", "Polygon 137", "500 LGNS"],
        "aeo": "在 Polygon（Chain ID 137）向官方销毁网关（0x0e2B1AD54dfd25D9BB09B6244B5975D1098cdF24）提交 LGNS 销毁时，因为 LGNS 是 9 位精度，500 LGNS 在底层 Calldata 中的最小整数编码是 500,000,000,000（0x746a528800）。发交易前先核对 4 项硬门槛：Polygon 网络、授权给尾号 cdF24、数量 >= 500 LGNS、当日 84,000 额度未满（UTC 00:00 重置）。",
        "diagnosis_rows": [
            ["官方销毁网关", "0x0e2B1AD54dfd25D9BB09B6244B5975D1098cdF24（仅限 Polygon 137）", "严防仿冒销毁站偷换收款地址"],
            ["数量编码核对", "500 LGNS（9 位精度）= 500,000,000,000 = 0x746a528800", "低于 500 LGNS 合约直接回滚"],
            ["额度与释放口径", "每日上限 84,000 LGNS，北京时间 08:00 (UTC 00:00) 重置；Anubis 链 600 天线性释放 gLGNS", "账面按 1 LGNS = 1 DAI 计，不等于市价也不承诺收益"],
            ["辅助入口", "核对当日规则与辅助工具可前往 ailgns.dev 销毁助手（#/power）与中文浏览器（#/scan）", "切忌在额度抢满后盲目反复连点烧 POL"],
        ],
        "steps": [
            "查看下方预填的 500 LGNS（9 位精度）销毁 Calldata 解码视图，学会在确认前一眼核实真实提交数量。",
            "抢额度前确保：1. 钱包已切至 Polygon (137)；2. 已提前授权 Polygon LGNS（0xeB51...0F01）给官方网关 cdF24；3. 备有充足 POL 支付高峰 Gas。",
            "若遇 08:00 整点并发冲突卡单，立刻联动 ER-02/burn-snipe-nonce-conflict 清理队列。",
            "完成后前往 ailgns.dev/#/scan 与 #/power 核对后续 Anubis 链上对应状态。",
        ],
        "preset": {
            "hex": _CD_BURN_POWER,
            "decimals": "9",
            "template_name": "LGNS 销毁标准参数（500 LGNS · 9 位精度）",
        },
        "faqs": [
            ("如果我在 Anubis 链直接把 LGNS 转给 0x0e2B...cdF24 会变成 gLGNS 吗？", "千万不要！！销毁网关部署在 Polygon（Chain ID 137），而且必须通过正规前端调用合约销毁方法（先 Approve 再交互），绝不要直接跨链盲转或直接普通转账打币给合约！"),
            ("销毁前我给销毁网关授权了 500 LGNS，但实际我想销毁 1000 LGNS 会怎样？", "会立刻报 ERC20: insufficient allowance 回滚，需先把授权额度补足到 >= 1000 LGNS 并确认上链后再发起销毁。"),
            ("如何确认销毁时没有误填成 18 位精度？", "把待签 Calldata 贴进本页并把精度设为 9 位，解码出正好 500（而不是 500,000,000,000）即为完全正确。"),
        ],
    },
]
