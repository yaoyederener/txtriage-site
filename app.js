/**
 * TxTriage 链上急诊室 | app.js
 * 纯浏览器端只读诊断：不连接钱包、不发起签名、不索取私钥或助记词。
 * 独立社区工具，并非 Origin DeFi、AWAKE HELIX 或 Anubis Chain 官网。
 */

/* ------------------------------------------------------------------ */
/* 1. 配置（来自 Ground Truth，改动前请逐字核对）                       */
/* ------------------------------------------------------------------ */

// 顺序固定：官方 RPC 优先，rpc.ailgns.dev 严格位于末位兜底。
const ANUBIS_RPCS = ["https://rpc.anubispace.org", "https://rpc4.anubispace.org", "https://rpc2.anubispace.org", "https://rpc3.anubispace.org", "https://rpc.ailgns.dev"];
const FALLBACK_RPC = ANUBIS_RPCS[ANUBIS_RPCS.length - 1];

// Polygon 公共节点，仅用于查询 Polygon 上的交易（例如 LGNS 销毁）。
const POLYGON_RPCS = ["https://polygon-bor-rpc.publicnode.com", "https://polygon-rpc.com"];

const NETWORKS = {
  anubis: { key: "anubis", name: "Anubis", chainId: 6714, rpcs: ANUBIS_RPCS, gas: "gasDAI" },
  polygon: { key: "polygon", name: "Polygon", chainId: 137, rpcs: POLYGON_RPCS, gas: "POL" }
};

const KNOWN_CONTRACTS = {
  anubis: {
    "0x256edb652db43e721ec6a12b6b51b6967d3bb8cb": "AiLGNS 代币",
    "0x4D1D808a081FdAc440703b3765FC61f8028C06B8": "LGNS 代币（Anubis）",
    "0xf140a92C156e76F5A1d3D6f96284b250330F8F4c": "gLGNS 代币（Anubis）",
    "0x83fd06F0846d9D90B3016bF670Efe2E0B11cDe14": "DAI 代币（Anubis）"
  },
  polygon: {
    "0xeB51D9A39AD5EEF215dC0Bf39a8821ff804A0F01": "LGNS 代币（Polygon）",
    "0x0e2B1AD54dfd25D9BB09B6244B5975D1098cdF24": "gLGNS 销毁入口（Polygon）"
  }
};
const BURN_GATEWAY = "0x0e2B1AD54dfd25D9BB09B6244B5975D1098cdF24".toLowerCase();

const METHODS = {
  "0xa9059cbb": "transfer（代币转账）",
  "0x23b872dd": "transferFrom（代扣转账）",
  "0x095ea7b3": "approve（代币授权）",
  "0x39509351": "increaseAllowance（增加授权）",
  "0xa22cb465": "setApprovalForAll（NFT 全部授权）",
  "0xd505accf": "permit（签名授权）",
  "0x38ed1739": "swapExactTokensForTokens（兑换）",
  "0x8803dbee": "swapTokensForExactTokens（兑换）",
  "0x7ff36ab5": "swapExactETHForTokens（原生币兑换）",
  "0x18cbafe5": "swapExactTokensForETH（兑换为原生币）",
  "0x5c11d795": "swapExactTokensForTokens（支持转账税）",
  "0x791ac947": "swapExactTokensForETH（支持转账税）",
  "0xb6f9de95": "swapExactETHForTokens（支持转账税）",
  "0xe8e33700": "addLiquidity（添加流动性）",
  "0xf305d719": "addLiquidityETH（添加流动性）",
  "0xbaa2abde": "removeLiquidity（移除流动性）",
  "0x02751cec": "removeLiquidityETH（移除流动性）",
  "0xac9650d8": "multicall（批量调用）",
  "0x5ae401dc": "multicall（带截止时间）",
  "0x3593564c": "execute（聚合路由）",
  "0xd0e30db0": "deposit（存入）",
  "0x2e1a7d4d": "withdraw（取出）"
};

// 兑换函数中 deadline 参数所在的位置（从 0 计）。
const DEADLINE_INDEX = {
  "0x38ed1739": 4,
  "0x8803dbee": 4,
  "0x18cbafe5": 4,
  "0x5c11d795": 4,
  "0x791ac947": 4,
  "0x7ff36ab5": 3,
  "0xb6f9de95": 3
};

// ERC-20 Transfer 事件主题，省略十六进制前缀。
const TRANSFER_TOPIC = "ddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";

const LEVELS = {
  red: "红 · 立即停手",
  orange: "橙 · 需处理",
  yellow: "黄 · 观察",
  green: "绿 · 正常"
};

const CERTAINTY = {
  confirmed: "已证实",
  likely: "推测",
  unknown: "无法判断"
};

const DISCLOSURE = "ailgns.dev 是独立社区工具，并非 Origin DeFi、AWAKE HELIX 或 Anubis Chain 官网；本站与其存在推广关系。";

const RX = {
  scan: {
    text: "想查看这笔交易或核对合约地址，可以使用中文链上浏览器，查询时无需提供私钥或助记词。",
    label: "打开链上浏览器",
    href: "https://ailgns.dev/?from=txtriage#/scan"
  },
  otc: {
    text: "如果问题反复出在池子滑点或 gLGNS 的 2% 卖出税，AiLGNS / LGNS 可以考虑非托管 OTC 挂单：maker 0%，taker 1%，没有 DEX 滑点，但挂单不保证成交。你也可以继续使用 RocketSwap，减小单笔数量后重试。",
    label: "了解 OTC 挂单",
    href: "https://ailgns.dev/?from=txtriage#/otc"
  },
  power: {
    text: "可以用销毁助手核对规则与操作步骤。销毁不可撤回，提交前请自行确认网络、数量和合约地址；你也可以直接在 Polygon 上操作。",
    label: "打开销毁助手",
    href: "https://ailgns.dev/?from=txtriage#/power"
  },
  revoke: {
    text: "可以用授权撤销中心检查并撤销授权。每次撤销都是一笔链上交易，需要支付 Gas；你也可以使用钱包自带的授权管理功能。",
    label: "检查并撤销授权",
    href: "https://ailgns.dev/?from=txtriage#/revoke"
  },
  rescue: {
    text: "可以检查地址是否存在 EIP-7702 委托。检查不能追回已经转出的资产；任何要求你输入私钥或助记词的“救援”都不要相信。",
    label: "检查 EIP-7702 委托",
    href: "https://ailgns.dev/?from=txtriage#/rescue-check"
  }
};

/* ------------------------------------------------------------------ */
/* 2. 病例规则：按顺序匹配，具体病因在前，笼统报错在后                 */
/* ------------------------------------------------------------------ */

const RULES = [
  {
    id: "leaked",
    level: "red",
    patterns: [/(私钥|助记词).{0,8}(泄露|泄漏|被盗|暴露|给了|发给|填了|输入了)/, /(泄露|泄漏|暴露).{0,8}(私钥|助记词)/, /(seed phrase|private key).{0,20}(leak|stolen|compromis|expos)/i],
    title: "私钥或助记词可能已经泄露",
    cause: "掌握私钥或助记词的人可以直接转走资产。此时撤销授权没有用，更换钱包密码也没有用。",
    steps: [
      "停止使用这个钱包，不要再向它转入任何资产，包括 Gas。",
      "在一台确认安全的设备上新建钱包，离线抄写新的助记词。",
      "把剩余资产尽快转到新地址，优先处理价值高的资产。",
      "不要相信能“追回资产”的私信，也不要把助记词交给任何人。"
    ],
    recheck: "确认旧地址不再持有重要资产，且新助记词从未在旧设备上输入过。",
    rx: null
  },
  {
    id: "eip7702",
    level: "red",
    patterns: [/7702/, /0xef0100/i, /委托.{0,8}(异常|被盗|恶意|合约)/, /(一转入|刚转入|转入).{0,10}(就被转走|被转走|自动转走)/, /(自动|秒).{0,3}转走/, /sweeper/i],
    title: "疑似 EIP-7702 委托异常",
    cause: "EIP-7702 允许普通钱包地址委托给一段合约代码。如果委托到恶意合约，转入的资产可能被立即转走。正规智能钱包也会使用此功能，所以要先核对委托对象。",
    steps: [
      "暂停向该地址转入任何资产，包括用来付 Gas 的代币。",
      "回忆是否主动开启过智能账户功能，并核对委托的合约是否来自你的钱包服务商。",
      "如果不是你本人操作，应按私钥已泄露处理：在安全设备上新建钱包，转移剩余资产。",
      "仅在确认私钥安全时，才考虑把委托重置为空地址。"
    ],
    recheck: "用 eth_getCode 查询该地址：返回 0x 表示当前没有委托，以 0xef0100 开头表示仍有委托。",
    rx: "rescue"
  },
  {
    id: "approval",
    level: "red",
    patterns: [/误签|误授权|错误授权|恶意授权|可疑授权|授权(有)?风险|撤销授权|无限授权/, /钓鱼|假网站|假空投/, /授权.{0,6}(被盗|异常|怎么办|怎么撤)/, /phishing|unlimited approval|malicious approv/i],
    title: "授权存在风险，先停止签名",
    cause: "授权允许某个合约转走你指定的代币。如果授权对象不可信，在额度撤销之前，资产一直有被转走的风险。",
    steps: [
      "关闭可疑网站，不要再签名，也不要点击它提供的“取消授权”按钮。",
      "从自己保存的入口打开授权管理工具，找到最近新增的授权。",
      "核对被授权合约；无法确认来源的，把授权额度撤销为 0。",
      "如果曾输入过私钥或助记词，撤销授权不够，应新建钱包并转移资产。"
    ],
    recheck: "撤销交易成功后重新查询授权额度，确认显示为 0。每条链需要分别检查。",
    rx: "revoke"
  },
  {
    id: "gas",
    level: "orange",
    patterns: [/insufficient funds/i, /insufficient balance for (gas|transfer)/i, /gas required exceeds allowance/i, /(没有|没|缺|不足|不够).{0,6}(gas|手续费|矿工费)/i, /(gas|手续费|矿工费|gasDAI).{0,6}(不足|不够|没有)/i],
    title: "原生代币不足，付不起 Gas",
    cause: "钱包里的原生代币不够支付“转出金额 + 最高 Gas 费用”。Anubis 的 Gas 是原生 DAI（gasDAI），持有 LGNS 或 AiLGNS 不能抵扣 Gas；Polygon 上则需要 POL。",
    steps: [
      "确认钱包当前网络：Anubis 的 Chain ID 是 6714（0x1a3a）。",
      "查看该网络的原生代币余额，而不是代币列表里的同名代币。",
      "向同一地址补充少量原生代币，注意必须是同一条链。",
      "如果正在转出原生代币，请减少金额，留出 Gas。"
    ],
    recheck: "原生代币余额大于转出金额与预估 Gas 之和，钱包不再提示余额不足。",
    rx: null
  },
  {
    id: "slippage",
    level: "orange",
    patterns: [/INSUFFICIENT_OUTPUT_AMOUNT/i, /EXCESSIVE_INPUT_AMOUNT/i, /too little received|too much requested/i, /slippage/i, /滑点/, /卖不出去|卖不掉|兑换失败/, /return amount is not enough|min return/i],
    title: "实际到手数量低于最低接收量",
    cause: "兑换结果没有达到你设置的最低接收量，合约因此撤销交易。常见原因是价格变动、池子深度不足，或滑点没有覆盖代币税，例如 gLGNS 的 2% 卖出税。",
    steps: [
      "刷新报价，确认代币合约地址无误。",
      "把单笔数量减小后再试，观察价格影响是否明显下降。",
      "如果卖出 gLGNS，滑点需要覆盖 2% 卖出税，再加上少量价格波动。",
      "只小幅上调滑点。滑点过高会放大夹子攻击和成交价变差的风险。"
    ],
    recheck: "新报价的最低接收量可以接受，交易回执状态为 0x1。",
    rx: "otc"
  },
  {
    id: "balance",
    level: "orange",
    patterns: [/transfer amount exceeds balance/i, /ERC20InsufficientBalance/i, /exceeds balance|insufficient balance/i, /代币余额不足/],
    title: "代币余额不足",
    cause: "要转出的代币数量大于地址实际持有的数量。常见于手动输入的数字略大于余额，或代币精度填错导致显示数量不准。",
    steps: [
      "重新查询代币余额，确认没有其他交易刚刚用掉它。",
      "核对精度：LGNS 是 9 位，AiLGNS、gLGNS、DAI 是 18 位。",
      "把数量调到略低于余额后重试。"
    ],
    recheck: "输入数量不大于链上余额，钱包预估不再报错。",
    rx: "scan"
  },
  {
    id: "allowance",
    level: "orange",
    patterns: [/TRANSFER_FROM_FAILED/i, /exceeds allowance|insufficient allowance|ERC20InsufficientAllowance/i, /\bSTF\b/, /授权(额度)?(不足|不够|失败)/, /TransferHelper/i],
    title: "合约没能扣走代币，多半是授权额度不足",
    cause: "兑换合约代扣代币时失败。最常见的是授权额度不足或授权交易还没确认；代币余额不足、代币自身限制转账也会触发同样的报错。",
    steps: [
      "确认授权交易已经成功上链，而不是仍在等待。",
      "确认代币余额不小于本次卖出数量。",
      "在可信的兑换页面重新授权，额度填本次所需数量即可，不必无限授权。",
      "授权确认后刷新页面，再发起兑换。"
    ],
    recheck: "授权额度和余额都不小于本次兑换数量，再次兑换不再报错。",
    rx: "scan"
  },
  {
    id: "nonce",
    level: "yellow",
    patterns: [/nonce too low|nonce too high|invalid nonce|nonce has already been used|NONCE_EXPIRED/i, /already known|known transaction/i, /replacement (transaction|fee)/i, /nonce/i],
    title: "交易序号（nonce）冲突",
    cause: "每个地址发出的交易都有连续序号。nonce too low 表示该序号已被使用；replacement transaction underpriced 表示替换交易的 Gas 价格不够高；nonce too high 通常是前面还有交易没有确认。",
    steps: [
      "先查看交易记录，确认之前那笔是否其实已经成功，避免重复操作。",
      "如果有等待中的交易，在钱包里选择加速或取消，Gas 价格要高于原交易。",
      "如果没有等待中的交易，在钱包高级设置中清除活动记录，让序号重新同步。",
      "多台设备使用同一个钱包时，一次只在一台设备上发交易。"
    ],
    recheck: "地址的 latest 与 pending 交易计数一致，新交易可以正常发出。",
    rx: "scan"
  },
  {
    id: "expired",
    level: "yellow",
    patterns: [/\bEXPIRED\b/i, /transaction too old|deadline/i, /(交易|报价).{0,3}(过期|超时)/],
    title: "交易超过截止时间",
    cause: "兑换交易带有截止时间。它上链时已经超过这个时间，合约因此拒绝执行。常见原因是 Gas 价格偏低、确认太慢，或签名前停留过久。",
    steps: [
      "刷新兑换页面，获取新的报价。",
      "使用钱包推荐的 Gas 价格，并在签名弹窗出现后尽快确认。",
      "检查设备时间是否准确，必要时开启自动校时。"
    ],
    recheck: "新交易在截止时间之前上链，回执状态为 0x1。",
    rx: null
  },
  {
    id: "oog",
    level: "orange",
    patterns: [/out of gas|OutOfGas/i, /intrinsic gas too low/i, /gas limit/i, /gas 上限/i],
    title: "Gas 上限设置过低",
    cause: "交易执行到一半，Gas 上限就用完了。这与余额不足不同：钱包可能有足够的原生代币，只是这笔交易允许使用的 Gas 太少。",
    steps: [
      "重新发起交易，使用钱包自动估算的 Gas 上限，不要手动调低。",
      "如果估算值仍然偏低，把 Gas 上限提高 20%～30%。",
      "如果钱包提示无法估算 Gas，说明交易本身可能会失败，应先排查授权、余额和滑点。"
    ],
    recheck: "新交易的 Gas 使用量明显低于 Gas 上限，回执状态为 0x1。",
    rx: null
  },
  {
    id: "liquidity",
    level: "orange",
    patterns: [/INSUFFICIENT_LIQUIDITY|INSUFFICIENT_INPUT_AMOUNT/i, /流动性不足|池子(太浅|没有)/, /(UniswapV2|Pancake|RocketSwap)?:\s*K\b/],
    title: "池子流动性不足或兑换路径不合适",
    cause: "当前交易对的池子太浅、路径不对，或代币带有转账税，使池子收到的数量与预期不符。",
    steps: [
      "核对两个代币的合约地址，避免选到同名代币。",
      "大幅减小数量试算一次，判断是否为深度问题。",
      "代币带税时，确认兑换页面使用的是支持转账税的兑换方式。"
    ],
    recheck: "小额报价正常，价格影响处于可接受范围。",
    rx: "otc"
  },
  {
    id: "burn",
    level: "orange",
    patterns: [/销毁|燃烧/, /84[,，]?000/, /\bburn/i, /(每日|当日|今日).{0,4}(额度|上限)/, /daily (cap|limit)/i],
    title: "LGNS 销毁失败，先查网络、数量和当日额度",
    cause: "销毁入口在 Polygon（Chain ID 137）上，单次至少 500 LGNS，每日总额度 84,000 LGNS。网络不对、数量不足或当日额度用完都会导致失败。",
    steps: [
      "把钱包切换到 Polygon，并准备少量 POL 支付 Gas。",
      "确认数量不少于 500 LGNS，且使用的是 Polygon 上的 LGNS。",
      "确认已经对销毁入口授权足够额度，并逐字核对入口合约地址。",
      "如果当日额度已用完，等待 UTC 00:00（北京时间 08:00）重置后再试。"
    ],
    recheck: "Polygon 回执状态为 0x1。对应的 gLGNS 在 Anubis 上按 600 天线性释放，不会一次性到账。",
    rx: "power"
  },
  {
    id: "decimals",
    level: "yellow",
    patterns: [/余额.{0,6}(不显示|没显示|显示(为|是)?\s*0|不对|变小|很小|特别小|错误|不见)/, /(看不到|找不到|不显示).{0,8}(余额|代币|LGNS|gLGNS)/i, /精度|小数位/, /decimals?/i, /(没|未)到账/, /balance.{0,12}(not show|wrong|missing|zero)/i],
    title: "余额显示异常，先查网络和代币精度",
    cause: "多半是显示问题：钱包在错误的网络、代币合约没有添加，或精度填错。LGNS 是 9 位，误填 18 位会让显示数量缩小到十亿分之一，链上余额不受影响。",
    steps: [
      "确认网络：Anubis 与 Polygon 上的 LGNS 是两个不同的合约。",
      "在钱包中隐藏或删除该代币，再用正确的合约地址重新添加。",
      "填写精度：LGNS 为 9，AiLGNS、gLGNS、DAI 为 18。",
      "仍不显示时，粘贴转入交易的哈希，核对它是否成功以及收款地址。"
    ],
    recheck: "钱包显示数量与链上浏览器查到的余额一致。",
    rx: "scan"
  },
  {
    id: "rejected",
    level: "green",
    patterns: [/user (rejected|denied|cancel)/i, /ACTION_REJECTED|\b4001\b/, /用户(拒绝|取消)|已取消签名/],
    title: "签名被取消，交易没有发出",
    cause: "钱包收到了拒绝或取消操作，所以交易没有广播，也没有产生 Gas 费用。",
    steps: [
      "如果是你主动取消，不需要处理。",
      "如果想继续，重新发起操作，并在弹窗中核对网络、合约和金额。",
      "如果没有点过取消，检查钱包弹窗是否被关闭，或钱包应用是否需要更新。"
    ],
    recheck: "钱包活动记录中没有对应的新交易。",
    rx: null
  },
  {
    id: "underpriced",
    level: "yellow",
    patterns: [/underpriced/i, /max fee per gas less than block base fee/i, /fee cap less than/i],
    title: "Gas 价格低于网络要求",
    cause: "交易给出的 Gas 价格低于节点当前接受的水平，因此被拒绝或长期等待。",
    steps: [
      "重新发起交易，使用钱包推荐的 Gas 价格。",
      "如果旧交易仍在等待，用加速功能提高价格。",
      "清除此前手动保存的自定义 Gas 设置。"
    ],
    recheck: "交易被节点接受，并能查询到哈希。",
    rx: null
  },
  {
    id: "network",
    level: "orange",
    patterns: [/could not detect network|network (error|changed)|failed to fetch|ERR_CONNECTION|ECONN/i, /timeout|timed out|\b50[234]\b|\b429\b/i, /(unrecognized|wrong|invalid|unsupported|mismatch).{0,16}(chain|network)/i, /\b4902\b|chain\s?id/i, /连不上|连接(失败|超时)|网络(错误|异常|不通|连不上)|无法连接/, /\brpc\b/i],
    title: "钱包没有连上正确的网络",
    cause: "当前 RPC 可能不可用、被本地网络拦截，或钱包保存的 Chain ID 不对。Anubis 的 Chain ID 是 6714，十六进制为 0x1a3a。",
    steps: [
      "使用本页的“Anubis 连接体检”，看哪些 RPC 能从你的网络访问。",
      "在钱包中把 RPC 换成体检正常的官方节点，优先 https://rpc.anubispace.org。",
      "核对 Chain ID 为 6714、货币符号为 DAI。",
      "全部节点都失败时，换一个网络或暂停广告拦截、代理后再测。"
    ],
    recheck: "体检显示 Chain ID 为 6714，区块高度持续增长。",
    rx: null
  },
  {
    id: "pending",
    level: "yellow",
    patterns: [/pending|处理中|等待确认|一直(不|没)确认|卡住/i],
    title: "交易还在等待确认",
    cause: "交易尚未被打包。常见原因是 Gas 价格偏低，或前面还有更早的交易没有确认。",
    steps: [
      "不要重复发起同样的操作，以免最终执行两次。",
      "检查同一地址是否有更早的等待中交易，先处理序号最小的一笔。",
      "需要加快时，用钱包的加速功能；不想执行时，用取消功能。"
    ],
    recheck: "再次查询该哈希，出现回执后以回执状态为准。",
    rx: "scan"
  },
  {
    id: "reverted",
    level: "orange",
    patterns: [/execution reverted|reverted|CALL_EXCEPTION|UNPREDICTABLE_GAS_LIMIT|cannot estimate gas/i, /交易失败|执行失败|合约.{0,4}(失败|报错)/],
    title: "合约拒绝执行，但没有给出具体原因",
    cause: "execution reverted 只说明合约撤销了交易，不能单独确定病因。授权、余额、滑点、截止时间和合约自身限制都可能导致它。",
    steps: [
      "展开钱包的错误详情，查找 reverted 后面的文字，再粘贴完整原文。",
      "如果交易已经上链，粘贴交易哈希，可以得到更多证据。",
      "依次检查：原生代币余额、代币余额、授权额度、滑点。",
      "没有查清之前，不要反复重试，每次失败都会消耗 Gas。"
    ],
    recheck: "钱包能够正常预估 Gas，不再提示交易可能失败。",
    rx: "scan"
  }
];

// 只由链上查询或输入检查得出的结论，不参与文本匹配。
const SPECIAL = [
  {
    id: "success",
    level: "green",
    title: "交易已成功执行",
    cause: "回执状态为 0x1，合约没有撤销这笔交易。如果钱包没有显示代币，问题多半在网络、代币合约或精度设置。",
    steps: [
      "核对收款地址和所在网络是否正确。",
      "在钱包中按正确的合约地址添加代币：LGNS 精度 9 位，AiLGNS、gLGNS、DAI 为 18 位。",
      "如果是跨链或销毁操作，还要到目标链上单独核对结果。"
    ],
    recheck: "钱包余额与链上浏览器查到的余额一致。",
    rx: "scan"
  },
  {
    id: "unlimited",
    level: "yellow",
    title: "授权成功，但额度接近无限",
    cause: "这笔交易给了某个合约极高的代币额度。额度本身不等于被盗，但对方合约一旦不可信或出现漏洞，你持有的该代币都可能被转走。",
    steps: [
      "核对被授权的合约是否属于你正在使用的应用。",
      "不认识这个合约时，立即把授权额度撤销为 0。",
      "以后授权时，只填本次需要的数量。"
    ],
    recheck: "重新查询授权额度，确认为 0 或你认可的数量。",
    rx: "revoke"
  },
  {
    id: "notfound",
    level: "yellow",
    title: "没有查到这笔交易",
    cause: "节点有响应，但没有这个哈希的记录。交易可能没有广播成功、已被替换，或发生在其他链上。",
    steps: [
      "从钱包活动记录重新复制完整哈希。",
      "确认交易所在的网络；本站只查询 Anubis 与 Polygon。",
      "刚发出的交易，等待一两分钟后再查。",
      "确认旧交易没有执行之前，不要急着重复转账。"
    ],
    recheck: "重新查询能看到交易，或确认钱包中没有相应的扣款。",
    rx: "scan"
  },
  {
    id: "rpcdown",
    level: "orange",
    title: "节点没有响应，暂时无法诊断",
    cause: "你的浏览器没能从任何一个节点取得有效数据。这不代表交易失败，也不代表资产有问题。",
    steps: [
      "使用本页的“Anubis 连接体检”查看各节点状态。",
      "切换网络，或暂停广告拦截、代理后重试。",
      "也可以改为粘贴报错原文，这种方式不需要访问节点。"
    ],
    recheck: "至少一个节点恢复正常后，再次提交同一个哈希。",
    rx: null
  },
  {
    id: "unmatched",
    level: "yellow",
    title: "现有规则无法识别这段内容",
    cause: "这段文字没有匹配到已知病因。为了避免误导，这里不做猜测。",
    steps: [
      "粘贴完整的英文报错，而不只是“交易失败”这类概括。",
      "如果交易已经上链，改为粘贴 0x 开头的交易哈希。",
      "记录当时的网络、操作和代币，便于进一步排查。"
    ],
    recheck: "换用完整报错或交易哈希后，重新诊断。",
    rx: null
  }
];

const RULE_BY_ID = new Map([...RULES, ...SPECIAL].map((rule) => [rule.id, rule]));

/* ------------------------------------------------------------------ */
/* 3. 通用工具                                                         */
/* ------------------------------------------------------------------ */

const $ = (id) => document.getElementById(id);

function setText(id, value) {
  const el = $(id);
  if (el) el.textContent = value;
}

function on(id, type, handler) {
  const el = $(id);
  if (el) el.addEventListener(type, handler);
}

function hostOf(url) {
  return new URL(url).host;
}

function maskHex(hex) {
  return hex.length > 14 ? `${hex.slice(0, 6)}…${hex.slice(-4)}` : hex;
}

function sanitize(text, max = 180) {
  const clean = text
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "[邮箱已隐藏]")
    .replace(/https?:\/\/\S+/gi, "[链接已隐藏]")
    .replace(/(?:0x)?[0-9a-fA-F]{32,}/g, (match) => maskHex(match))
    .replace(/\s+/g, " ")
    .trim();
  return clean.length > max ? `${clean.slice(0, max)}…` : clean;
}

function toBig(value) {
  try {
    return value === undefined || value === null || value === "0x" ? null : BigInt(value);
  } catch {
    return null;
  }
}

function formatInt(value) {
  return value === null ? "未知" : value.toLocaleString("en-US");
}

function formatUtc(seconds) {
  return `${new Date(seconds * 1000).toISOString().slice(0, 19).replace("T", " ")} UTC`;
}

let toastTimer = 0;
function toast(message) {
  const el = $("toast");
  if (!el) return;
  clearTimeout(toastTimer);
  el.textContent = message;
  el.hidden = false;
  el.classList.add("show", "is-visible");
  toastTimer = setTimeout(() => {
    el.classList.remove("show", "is-visible");
    el.hidden = true;
  }, 2400);
}

async function copyText(text) {
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // 权限被拒绝时，继续尝试下面的兼容方式。
    }
  }
  const previous = document.activeElement;
  const area = document.createElement("textarea");
  area.value = text;
  area.readOnly = true;
  area.style.cssText = "position:fixed;top:0;left:0;opacity:0;font-size:16px";
  document.body.append(area);
  area.select();
  area.setSelectionRange(0, text.length);
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  area.remove();
  if (previous instanceof HTMLElement) previous.focus({ preventScroll: true });
  return ok;
}

/* ------------------------------------------------------------------ */
/* 4. JSON-RPC（只读）                                                 */
/* ------------------------------------------------------------------ */

class RpcError extends Error {
  constructor(error) {
    super(typeof error.message === "string" ? error.message : "RPC error");
    this.name = "RpcError";
    this.code = error.code;
    this.data = error.data;
  }
}

let rpcId = 0;
async function rpc(url, method, params = [], timeout = 7000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: ++rpcId, method, params }),
      credentials: "omit",
      cache: "no-store",
      referrerPolicy: "strict-origin-when-cross-origin",
      signal: controller.signal
    });
    let payload = null;
    try {
      payload = await response.json();
    } catch (error) {
      if (controller.signal.aborted) throw error;
    }
    if (payload && payload.error) throw new RpcError(payload.error);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    if (!payload || !("result" in payload)) throw new Error("响应格式无效");
    return payload.result;
  } catch (error) {
    if (controller.signal.aborted) throw new Error("请求超时");
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

async function optionalRpc(url, method, params) {
  try {
    return await rpc(url, method, params);
  } catch {
    return null;
  }
}

async function findTransaction(network, hash) {
  let misses = 0;
  for (const url of network.rpcs) {
    try {
      const [chainId, tx, receipt] = await Promise.all([
        rpc(url, "eth_chainId"),
        rpc(url, "eth_getTransactionByHash", [hash]),
        rpc(url, "eth_getTransactionReceipt", [hash])
      ]);
      if (Number(chainId) !== network.chainId) continue;
      if (tx) return { status: "found", network, url, tx, receipt };
      misses += 1;
      // 两个节点都没有记录即可停止，避免无谓等待。
      if (misses >= 2) break;
    } catch {
      // 节点不可用，按既定顺序尝试下一个。
    }
  }
  return { status: misses > 0 ? "missing" : "unreachable", network };
}

/* ------------------------------------------------------------------ */
/* 5. revert 数据解析                                                  */
/* ------------------------------------------------------------------ */

function findRevertData(value, depth = 0) {
  if (depth > 4 || value === null || value === undefined) return null;
  if (typeof value === "string") {
    const match = value.match(/0x[0-9a-fA-F]{8,}/);
    return match ? match[0] : null;
  }
  if (typeof value === "object") {
    for (const item of Object.values(value)) {
      const found = findRevertData(item, depth + 1);
      if (found) return found;
    }
  }
  return null;
}

function decodeRevert(data) {
  if (!data || data.length < 10) return null;
  const selector = data.slice(0, 10).toLowerCase();
  const body = data.slice(10);
  if (selector === "0x08c379a0") {
    try {
      const offset = Number(BigInt(`0x${body.slice(0, 64)}`)) * 2;
      const length = Number(BigInt(`0x${body.slice(offset, offset + 64)}`)) * 2;
      const hex = body.slice(offset + 64, offset + 64 + Math.min(length, 2000));
      const bytes = Uint8Array.from(hex.match(/../g) || [], (pair) => parseInt(pair, 16));
      return new TextDecoder().decode(bytes) || null;
    } catch {
      return null;
    }
  }
  if (selector === "0x4e487b71") {
    const code = toBig(`0x${body.slice(0, 64)}`);
    return `Panic(${code === null ? "未知" : `0x${code.toString(16)}`})`;
  }
  if (selector === "0xfb8f41b2") return "ERC20InsufficientAllowance";
  if (selector === "0xe450d38c") return "ERC20InsufficientBalance";
  return `自定义错误 ${selector}`;
}

async function replay(url, tx, receipt) {
  const block = toBig(receipt.blockNumber);
  if (!tx.to || block === null || block === 0n) return { state: "unavailable" };
  const call = { from: tx.from, to: tx.to, data: tx.input || tx.data || "0x", value: tx.value || "0x0", gas: tx.gas };
  try {
    await rpc(url, "eth_call", [call, `0x${(block - 1n).toString(16)}`]);
    return { state: "passed" };
  } catch (error) {
    if (!(error instanceof RpcError)) return { state: "unavailable" };
    const reason = decodeRevert(findRevertData(error.data));
    if (reason) return { state: "reverted", reason };
    if (/revert|out of gas/i.test(error.message) || error.code === 3) {
      return { state: "reverted", reason: error.message };
    }
    return { state: "unavailable" };
  }
}

/* ------------------------------------------------------------------ */
/* 6. 诊断                                                             */
/* ------------------------------------------------------------------ */

function classify(text) {
  return RULES.find((rule) => rule.patterns.some((pattern) => pattern.test(text))) || null;
}

function makeChart(ruleId, options = {}) {
  const rule = RULE_BY_ID.get(ruleId);
  return {
    id: rule.id,
    level: options.level || rule.level,
    certainty: options.certainty || "unknown",
    certaintyText: options.certaintyText || CERTAINTY[options.certainty || "unknown"],
    title: options.title || rule.title,
    symptom: options.symptom || rule.title,
    cause: options.cause || rule.cause,
    evidence: options.evidence || [],
    steps: options.steps || rule.steps,
    recheck: options.recheck || rule.recheck,
    rx: rule.rx ? RX[rule.rx] : null,
    network: options.network || "unspecified",
    time: new Date()
  };
}

function diagnoseText(text, networkKey) {
  const rule = classify(text);
  const network = NETWORKS[networkKey];
  const evidence = [
    `依据：你提供的文字“${sanitize(text)}”。`,
    "这段文字没有经过链上核对；如有交易哈希，可以再次提交以取得链上证据。"
  ];
  if (network) evidence.push(`你选择的网络：${network.name}（Chain ID ${network.chainId}）。`);
  if (!rule) {
    return makeChart("unmatched", {
      symptom: "提交的内容没有匹配到已知报错。",
      evidence,
      network: networkKey
    });
  }
  return makeChart(rule.id, {
    certainty: rule.id === "reverted" ? "unknown" : "likely",
    symptom: `你描述的情况或报错：“${sanitize(text, 90)}”`,
    evidence,
    network: networkKey
  });
}

function contractLabel(network, address) {
  if (!address) return "新建合约";
  const entries = Object.entries(KNOWN_CONTRACTS[network.key]);
  const known = entries.find(([item]) => item.toLowerCase() === address.toLowerCase());
  return known ? `${known[1]}（${maskHex(address)}）` : `${maskHex(address)}（不在本站已核实名单内）`;
}

function methodLabel(input) {
  if (!input || input === "0x") return "无调用数据（原生代币转账）";
  const selector = input.slice(0, 10).toLowerCase();
  return METHODS[selector] ? `${METHODS[selector]}，签名 ${selector}` : `未收录的函数，签名 ${selector}`;
}

function readDeadline(input) {
  const index = DEADLINE_INDEX[(input || "").slice(0, 10).toLowerCase()];
  if (index === undefined) return null;
  const word = input.slice(10 + index * 64, 10 + (index + 1) * 64);
  return word.length === 64 ? toBig(`0x${word}`) : null;
}

function isUnlimitedApproval(input) {
  if (!input || input.slice(0, 10).toLowerCase() !== "0x095ea7b3" || input.length < 138) return false;
  const amount = toBig(`0x${input.slice(74, 138)}`);
  return amount !== null && amount >= 1n << 95n;
}

async function diagnosePending(found, evidence) {
  const { tx, url, network } = found;
  const shared = { network: network.key, evidence };
  const count = toBig(await optionalRpc(url, "eth_getTransactionCount", [tx.from, "latest"]));
  const nonce = toBig(tx.nonce);
  evidence.push("eth_getTransactionReceipt 返回空值：节点目前没有回执。");
  if (count !== null && nonce !== null) {
    evidence.push(`交易序号 ${nonce}；该地址下一个可用序号 ${count}。`);
    if (count > nonce) {
      return makeChart("nonce", {
        ...shared,
        certainty: "likely",
        title: "同一序号可能已被另一笔交易使用",
        symptom: "能查到交易，但没有回执，而且它的序号已经用过。",
        cause: "这笔交易很可能已被加速、取消或其他交易替换。也可能是节点刚好还没同步回执，稍后应再查一次。"
      });
    }
    if (count < nonce) {
      return makeChart("pending", {
        ...shared,
        certainty: "confirmed",
        title: "前面还有交易没有确认",
        symptom: "交易在排队，没有回执。",
        cause: `这笔交易的序号是 ${nonce}，但链上还在等待序号 ${count}。更早的交易确认之前，它不会执行。`
      });
    }
  }
  return makeChart("pending", {
    ...shared,
    certainty: "confirmed",
    certaintyText: "等待已证实 · 原因为推测",
    symptom: "能查到交易，但还没有回执。"
  });
}

async function diagnoseFailure(found, evidence, timestamp) {
  const { tx, receipt, url, network } = found;
  const input = tx.input || tx.data || "0x";
  const symptom = `交易已在 ${network.name} 上链，但执行失败。交易内的代币转移已回滚，已消耗的 Gas 不会退回。`;
  const shared = { network: network.key, evidence, symptom };
  const likely = { certainty: "likely", certaintyText: "失败已证实 · 病因为推测" };

  const deadline = readDeadline(input);
  if (deadline !== null && timestamp !== null && BigInt(timestamp) > deadline) {
    evidence.push(`调用数据中的截止时间早于区块时间 ${(BigInt(timestamp) - deadline).toString()} 秒。`);
    return makeChart("expired", { ...shared, certainty: "confirmed" });
  }

  const result = await replay(url, tx, receipt);
  if (result.state === "reverted") {
    evidence.push(`用 eth_call 在前一区块状态重放，得到：“${sanitize(result.reason)}”。重放状态可能与实际执行时略有差异。`);
    const rule = classify(result.reason);
    if (rule && rule.id !== "reverted") return makeChart(rule.id, { ...shared, ...likely });
  } else if (result.state === "passed") {
    evidence.push("用 eth_call 在前一区块状态重放时没有失败，说明病因可能与同一区块内的状态变化有关，例如价格变动。");
  } else {
    evidence.push("节点不提供该区块的历史状态，无法重放取得失败原因。");
  }

  if (network.key === "polygon" && tx.to && tx.to.toLowerCase() === BURN_GATEWAY) {
    evidence.push("目标合约是 gLGNS 销毁入口：单次至少 500 LGNS，每日总额度 84,000 LGNS。");
    return makeChart("burn", { ...shared, ...likely });
  }

  const used = toBig(receipt.gasUsed);
  const limit = toBig(tx.gas);
  if (used !== null && limit !== null && limit > 0n && used * 1000n >= limit * 985n) {
    evidence.push("Gas 使用量达到上限的 98.5% 以上，符合 Gas 耗尽的特征。");
    return makeChart("oog", { ...shared, ...likely });
  }

  return makeChart("reverted", {
    ...shared,
    certainty: "unknown",
    certaintyText: "失败已证实 · 病因无法判断",
    title: "交易执行失败，现有证据不足以确定病因"
  });
}

async function diagnoseFound(found, hash) {
  const { tx, receipt, url, network } = found;
  const input = tx.input || tx.data || "0x";
  const evidence = [
    `交易 ${maskHex(hash)}，网络 ${network.name}（Chain ID ${network.chainId}），数据来自 ${hostOf(url)}。`,
    `目标：${contractLabel(network, tx.to)}。`,
    `调用：${methodLabel(input)}。`
  ];

  if (!receipt) return diagnosePending(found, evidence);

  const [block, code] = await Promise.all([
    optionalRpc(url, "eth_getBlockByNumber", [receipt.blockNumber, false]),
    optionalRpc(url, "eth_getCode", [tx.from, "latest"])
  ]);
  const timestamp = block && block.timestamp ? Number(block.timestamp) : null;
  const used = toBig(receipt.gasUsed);
  const limit = toBig(tx.gas);
  const ratio = used !== null && limit ? `（${(Number((used * 10000n) / limit) / 100).toFixed(2)}%）` : "";

  evidence.push(`回执状态：${receipt.status || "未提供"}；区块 ${formatInt(toBig(receipt.blockNumber))}${timestamp === null ? "" : `，${formatUtc(timestamp)}`}。`);
  evidence.push(`Gas 使用量 / 上限：${formatInt(used)} / ${formatInt(limit)}${ratio}。`);

  const delegated = typeof code === "string" && code.toLowerCase().startsWith("0xef0100");
  if (delegated) {
    evidence.push(`发送地址当前存在 EIP-7702 委托，委托合约 ${maskHex(`0x${code.slice(8)}`)}。请核对是否由你本人开启。`);
  }

  const status = toBig(receipt.status);
  if (status === 0n) return diagnoseFailure(found, evidence, timestamp);
  if (status !== 1n) {
    return makeChart("unmatched", {
      network: network.key,
      evidence,
      title: "回执没有提供可识别的执行状态",
      symptom: "交易已上链，但节点没有返回标准状态。",
      cause: "缺少 status 字段时，无法可靠判断交易成功还是失败。",
      steps: ["稍后重新查询一次。", "在链上浏览器中核对交易状态和代币转移记录。", "确认结果之前，不要重复发起操作。"],
      recheck: "取得 0x0 或 0x1 的明确状态。"
    });
  }

  const success = { network: network.key, evidence, symptom: `交易已在 ${network.name} 成功执行。` };
  const is7702 = toBig(tx.type) === 4n;
  if (is7702 || delegated) {
    if (is7702) evidence.push("交易类型为 0x4，即包含 EIP-7702 授权列表的交易。");
    return makeChart("eip7702", {
      ...success,
      level: "orange",
      certainty: "confirmed",
      certaintyText: "7702 痕迹已证实 · 是否恶意无法判断",
      title: "交易成功，但请核对 EIP-7702 委托"
    });
  }
  if (isUnlimitedApproval(input)) {
    evidence.push(`被授权合约：${contractLabel(network, `0x${input.slice(34, 74)}`)}。`);
    return makeChart("unlimited", { ...success, certainty: "confirmed" });
  }

  const logs = Array.isArray(receipt.logs) ? receipt.logs : [];
  const transfers = logs.filter((log) => log.topics && log.topics[0] && log.topics[0].slice(2).toLowerCase() === TRANSFER_TOPIC);
  evidence.push(transfers.length > 0 ? `回执中有 ${transfers.length} 条代币 Transfer 记录。` : "回执中没有代币 Transfer 记录。");
  const contracts = [...new Set(transfers.map((log) => log.address.toLowerCase()))].slice(0, 4);
  if (contracts.length > 0) {
    evidence.push(`涉及代币：${contracts.map((address) => contractLabel(network, address)).join("；")}。`);
  }
  return makeChart("success", { ...success, certainty: "confirmed" });
}

async function diagnoseHash(hash, networkKey) {
  const targets = NETWORKS[networkKey] ? [NETWORKS[networkKey]] : [NETWORKS.anubis, NETWORKS.polygon];
  const lookups = targets.map(async (network) => {
    const result = await findTransaction(network, hash);
    if (result.status !== "found") throw result;
    return result;
  });

  let found;
  try {
    found = await Promise.any(lookups);
  } catch (error) {
    const results = error instanceof AggregateError ? error.errors : [];
    const evidence = [`查询的交易：${maskHex(hash)}。`];
    for (const item of results) {
      if (!item || !item.network) continue;
      evidence.push(`${item.network.name}：${item.status === "missing" ? "节点有响应，但没有这笔交易的记录" : "没有取得有效响应"}。`);
    }
    const answered = results.some((item) => item && item.status === "missing");
    return makeChart(answered ? "notfound" : "rpcdown", {
      network: networkKey,
      evidence,
      symptom: answered ? "已响应的节点中查不到这个交易哈希。" : "所有相关节点都没有返回有效数据。"
    });
  }
  return diagnoseFound(found, hash);
}

/* ------------------------------------------------------------------ */
/* 7. 病历卡                                                           */
/* ------------------------------------------------------------------ */

let currentChart = null;

function fillList(id, items) {
  const list = $(id);
  if (!list) return;
  list.replaceChildren(...items.map((item) => {
    const li = document.createElement("li");
    li.textContent = item;
    return li;
  }));
}

function renderChart(chart) {
  const root = $("chart");
  if (!root) return;
  currentChart = chart;
  root.dataset.level = chart.level;
  const icon = $("chart-icon-use");
  if (icon) icon.setAttribute("href", `#i-${chart.level}`);
  setText("chart-level", LEVELS[chart.level]);
  setText("chart-certainty", chart.certaintyText);
  setText("chart-title", chart.title);
  setText("chart-symptom", chart.symptom);
  setText("chart-cause", chart.cause);
  fillList("chart-evidence", chart.evidence);
  fillList("chart-steps", chart.steps);
  setText("chart-recheck", chart.recheck);
  setText("chart-status", "");

  const rxBox = $("chart-rx");
  if (rxBox) rxBox.hidden = !chart.rx;
  if (chart.rx) {
    setText("chart-rx-text", `${chart.rx.text}${DISCLOSURE}`);
    const link = $("chart-rx-link");
    if (link) {
      link.href = chart.rx.href;
      link.textContent = chart.rx.label;
    }
  }

  const time = $("chart-time");
  if (time) {
    time.textContent = chart.time.toLocaleString("zh-CN", { hour12: false });
    if (time.tagName === "TIME") time.dateTime = chart.time.toISOString();
  }

  root.hidden = false;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  root.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
}

function hideChart() {
  const root = $("chart");
  if (root) root.hidden = true;
  currentChart = null;
}

function networkName(key) {
  return NETWORKS[key] ? NETWORKS[key].name : "未指定";
}

function shareUrl(chart) {
  const params = new URLSearchParams({ case: chart.id, c: chart.certainty });
  if (NETWORKS[chart.network]) params.set("net", chart.network);
  return `${window.location.origin}/#${params}`;
}

function chartToText(chart) {
  const lines = [
    "【TxTriage 链上急诊室 · 脱敏病历】",
    `分诊：${LEVELS[chart.level]}`,
    `判断：${chart.certaintyText}`,
    `网络：${networkName(chart.network)}`,
    `诊断：${chart.title}`,
    "",
    `症状：${chart.symptom}`,
    `病因：${chart.cause}`,
    "",
    "证据：",
    ...chart.evidence.map((item) => `- ${item}`),
    "",
    "处方：",
    ...chart.steps.map((item, index) => `${index + 1}. ${item}`),
    "",
    `复查：${chart.recheck}`
  ];
  if (chart.rx) lines.push("", `可选工具：${chart.rx.text}`, chart.rx.href, DISCLOSURE);
  lines.push("", `时间：${chart.time.toISOString()}`, "来源：https://txtriage.org/", "提醒：任何人索要私钥或助记词都是诈骗。");
  return lines.join("\n");
}

function chartToJson(chart) {
  return {
    source: "https://txtriage.org/",
    generated_at: chart.time.toISOString(),
    redacted: true,
    case_id: chart.id,
    network: chart.network,
    level: chart.level,
    level_label: LEVELS[chart.level],
    certainty: chart.certainty,
    certainty_label: chart.certaintyText,
    title: chart.title,
    symptom: chart.symptom,
    cause: chart.cause,
    evidence: chart.evidence,
    steps: chart.steps,
    recheck: chart.recheck,
    optional_tool: chart.rx ? { text: chart.rx.text, url: chart.rx.href, disclosure: DISCLOSURE } : null
  };
}

async function copyFromChart(text, success) {
  const ok = await copyText(text);
  const message = ok ? success : "复制失败，请长按或手动选择文字复制。";
  setText("chart-status", message);
  toast(message);
}

function exportChart() {
  if (!currentChart) return;
  const blob = new Blob([JSON.stringify(chartToJson(currentChart), null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `txtriage-${currentChart.id}-${currentChart.time.toISOString().slice(0, 19).replace(/[:T]/g, "-")}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  setText("chart-status", "已生成脱敏 JSON 文件。");
}

function renderSharedCase() {
  const params = new URLSearchParams(window.location.hash.slice(1));
  const id = params.get("case");
  if (!id || !RULE_BY_ID.has(id) || !$("chart")) return;
  const certainty = Object.hasOwn(CERTAINTY, params.get("c") || "") ? params.get("c") : "unknown";
  const net = params.get("net") || "";
  renderChart(makeChart(id, {
    certainty,
    certaintyText: `分享者的结果：${CERTAINTY[certainty]}`,
    network: Object.hasOwn(NETWORKS, net) ? net : "unspecified",
    symptom: "这是他人分享的脱敏病历，仅说明病因类别。",
    evidence: [
      "分享链接不包含交易哈希、钱包地址或报错原文，也无法证明原始诊断结果。",
      "如需核实，请粘贴交易哈希重新诊断。"
    ]
  }));
}

function clearCaseHash() {
  if (new URLSearchParams(window.location.hash.slice(1)).has("case")) {
    window.history.replaceState(null, "", window.location.pathname + window.location.search);
  }
}

/* ------------------------------------------------------------------ */
/* 8. 分诊表单                                                         */
/* ------------------------------------------------------------------ */

let runToken = 0;

function setBusy(busy) {
  const button = $("triage-submit");
  if (button) button.disabled = busy;
  const form = $("triage-form");
  if (form) form.setAttribute("aria-busy", String(busy));
}

function looksLikeSeedPhrase(text) {
  const words = text.trim().split(/\s+/);
  return [12, 15, 18, 21, 24].includes(words.length) && words.every((word) => /^[a-z]{3,8}$/i.test(word));
}

async function runTriage() {
  const input = $("triage-input");
  if (!input) return;
  const text = input.value.trim();
  const select = $("triage-network");
  const networkKey = select ? select.value : "auto";
  const token = ++runToken;
  setBusy(false);
  clearCaseHash();

  if (!text) {
    setText("triage-status", "请先粘贴交易哈希或报错原文。");
    input.focus();
    return;
  }
  if (looksLikeSeedPhrase(text)) {
    input.value = "";
    hideChart();
    setText("triage-status", "这段内容像助记词，已从输入框清除，没有发送到任何节点。请勿在任何网站粘贴助记词；如果曾在别处输入过，请尽快更换钱包。");
    return;
  }
  if (/^[0-9a-fA-F]{64}$/.test(text)) {
    input.value = "";
    hideChart();
    setText("triage-status", "这段内容缺少 0x 前缀，可能是私钥，已清除且没有发送。如果确实是交易哈希，请从钱包重新复制带 0x 的完整哈希。");
    return;
  }
  if (/^0x[0-9a-fA-F]{40}$/.test(text)) {
    hideChart();
    setText("triage-status", "这是地址，不是交易哈希。交易哈希为 0x 加 64 位字符，可以在钱包的活动记录中复制。");
    return;
  }
  if (/^0x[0-9a-fA-F]*$/.test(text) && text.length !== 66) {
    hideChart();
    setText("triage-status", `哈希长度不对：0x 后应有 64 位，当前是 ${text.length - 2} 位。请重新复制完整哈希。`);
    return;
  }

  const hashMatch = text.match(/0x[0-9a-fA-F]{64}(?![0-9a-fA-F])/);
  const onlyHash = hashMatch && (hashMatch[0] === text || /^https?:\/\/\S+$/i.test(text));
  if (!hashMatch || (!onlyHash && classify(text))) {
    renderChart(diagnoseText(text, networkKey));
    setText("triage-status", "已根据文字完成分诊。");
    return;
  }

  setBusy(true);
  hideChart();
  setText("triage-status", "正在从节点读取交易和回执，请稍候……");
  try {
    const chart = await diagnoseHash(hashMatch[0].toLowerCase(), networkKey);
    if (token !== runToken) return;
    renderChart(chart);
    setText("triage-status", "诊断完成。");
  } catch {
    if (token !== runToken) return;
    setText("triage-status", "节点返回了无法解析的数据，诊断没有完成。请稍后重试，或改为粘贴报错原文。");
  } finally {
    if (token === runToken) setBusy(false);
  }
}

function initTriage() {
  const form = $("triage-form");
  const input = $("triage-input");
  if (!form || !input) return;

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    runTriage();
  });
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey) && !event.isComposing) {
      event.preventDefault();
      runTriage();
    }
  });
  on("triage-clear", "click", (event) => {
    event.preventDefault();
    runToken += 1;
    setBusy(false);
    form.reset();
    input.value = "";
    hideChart();
    clearCaseHash();
    setText("triage-status", "已清空。");
    input.focus();
  });
  for (const button of document.querySelectorAll("[data-example]")) {
    button.addEventListener("click", (event) => {
      event.preventDefault();
      input.value = button.dataset.example || button.textContent.trim();
      runTriage();
    });
  }

  on("chart-share", "click", () => {
    if (currentChart) copyFromChart(shareUrl(currentChart), "已复制脱敏链接，其中只有病因类别。");
  });
  on("chart-copy", "click", () => {
    if (currentChart) copyFromChart(chartToText(currentChart), "已复制脱敏病历。");
  });
  on("chart-export", "click", exportChart);
  on("chart-print", "click", () => {
    if (currentChart) window.print();
  });

  window.addEventListener("hashchange", renderSharedCase);
  renderSharedCase();
}

/* ------------------------------------------------------------------ */
/* 9. Anubis 连接体检                                                  */
/* ------------------------------------------------------------------ */

const SLOW_MS = 1500;
const LAG_BLOCKS = 20;

function rpcRow(url, index) {
  const rows = [...document.querySelectorAll("#rpc-list [data-rpc]")];
  const exact = rows.find((row) => {
    const value = row.dataset.rpc.replace(/\/+$/, "");
    return value === url || value === hostOf(url);
  });
  return exact || rows[index] || null;
}

function updateRow(row, state, cells) {
  if (!row) return;
  row.dataset.state = state;
  for (const [name, value] of Object.entries(cells)) {
    const cell = row.querySelector(`[data-cell="${name}"]`);
    if (cell) cell.textContent = value;
  }
}

async function probe(url) {
  try {
    const chainId = Number(await rpc(url, "eth_chainId", [], 8000));
    const started = performance.now();
    const block = Number(await rpc(url, "eth_blockNumber", [], 8000));
    const latency = Math.round(performance.now() - started);
    if (!Number.isSafeInteger(chainId) || !Number.isSafeInteger(block)) throw new Error("响应格式无效");
    return { url, ok: true, chainId, block, latency };
  } catch (error) {
    return { url, ok: false, reason: error.message === "请求超时" ? "超时" : "连接失败" };
  }
}

function roleSuffix(url) {
  return url === FALLBACK_RPC ? "（末位兜底）" : "";
}

async function runRpcCheck() {
  const button = $("rpc-run");
  if (button) button.disabled = true;
  setText("rpc-summary", "正在从你的浏览器并发检测 4 条官方 RPC 和 1 条末位兜底……");

  try {
    const results = await Promise.all(ANUBIS_RPCS.map(async (url, index) => {
      const row = rpcRow(url, index);
      updateRow(row, "testing", { state: `检测中${roleSuffix(url)}`, latency: "…", block: "…", chain: "…" });
      const result = await probe(url);
      if (result.ok) {
        updateRow(row, "testing", {
          latency: `${result.latency} ms`,
          block: formatInt(result.block),
          chain: String(result.chainId)
        });
      } else {
        updateRow(row, "bad", { state: `${result.reason}${roleSuffix(url)}`, latency: "—", block: "—", chain: "—" });
      }
      return { ...result, row };
    }));

    const valid = results.filter((item) => item.ok && item.chainId === NETWORKS.anubis.chainId);
    const highest = valid.reduce((max, item) => Math.max(max, item.block), 0);

    for (const item of results) {
      if (!item.ok) continue;
      if (item.chainId !== NETWORKS.anubis.chainId) {
        updateRow(item.row, "bad", { state: `Chain ID 不符${roleSuffix(item.url)}` });
        continue;
      }
      const lag = highest - item.block;
      item.healthy = lag <= LAG_BLOCKS && item.latency <= SLOW_MS;
      const label = lag > LAG_BLOCKS ? "区块落后" : item.latency > SLOW_MS ? "偏慢" : "正常";
      updateRow(item.row, item.healthy ? "ok" : "slow", {
        state: `${label}${roleSuffix(item.url)}`,
        block: lag > 0 ? `${formatInt(item.block)}（落后 ${formatInt(lag)}）` : formatInt(item.block)
      });
    }

    const official = valid.filter((item) => item.url !== FALLBACK_RPC);
    const healthy = official.filter((item) => item.healthy);
    if (healthy.length > 0) {
      setText("rpc-summary", `4 条官方 RPC 中有 ${healthy.length} 条正常。按官方优先顺序，建议使用 ${healthy[0].url}（${healthy[0].latency} ms）。最高区块 ${formatInt(highest)}。`);
    } else if (official.length > 0) {
      setText("rpc-summary", `官方 RPC 可以连接，但偏慢或区块落后。可先使用 ${official[0].url}，稍后再测一次。`);
    } else if (valid.length > 0) {
      setText("rpc-summary", `从你的网络暂时连不上官方 RPC，仅末位兜底 ${FALLBACK_RPC} 可用。它由独立社区运营，官方节点恢复后建议换回。`);
    } else {
      setText("rpc-summary", "所有 RPC 都没有返回有效结果。请切换网络，或暂停广告拦截、代理后重试。这项结果只反映你当前的网络环境。");
    }
  } finally {
    if (button) button.disabled = false;
  }
}

/* ------------------------------------------------------------------ */
/* 10. 代币精度核对                                                    */
/* ------------------------------------------------------------------ */

function checkDecimals() {
  const token = $("dec-token");
  const input = $("dec-input");
  const output = $("dec-output");
  if (!token || !input || !output) return;

  const raw = input.value.trim();
  const correct = Number(token.value);
  const filled = Number(raw);
  if (!/^\d{1,3}$/.test(raw) || filled > 255 || !Number.isInteger(correct)) {
    output.dataset.level = "yellow";
    output.textContent = "请输入钱包中填写的精度，应为 0 到 255 的整数。";
    return;
  }

  const option = token.options ? token.options[token.selectedIndex] : null;
  const name = option ? option.textContent.trim() : "该代币";
  const shift = correct - filled;
  if (shift === 0) {
    output.dataset.level = "green";
    output.textContent = `精度正确：${name} 应为 ${correct} 位。如果余额仍不显示，请检查网络和合约地址。`;
    return;
  }
  output.dataset.level = "orange";
  const digits = Math.abs(shift);
  const effect = shift < 0
    ? `显示数量会缩小为实际的 10 的 ${digits} 次方分之一`
    : `显示数量会放大为实际的 10 的 ${digits} 次方倍`;
  output.textContent = `精度填错：${name} 应为 ${correct} 位，你填的是 ${filled} 位，${effect}。链上余额没有变化，删除该代币后按 ${correct} 位重新添加即可。`;
}

function initDecimals() {
  const form = $("dec-form");
  if (!form) return;
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    checkDecimals();
  });
  on("dec-token", "change", () => {
    const input = $("dec-input");
    if (input && input.value.trim()) checkDecimals();
  });
}

/* ------------------------------------------------------------------ */
/* 11. 通用复制按钮与启动                                              */
/* ------------------------------------------------------------------ */

function initCopyButtons() {
  document.addEventListener("click", async (event) => {
    const button = event.target instanceof Element ? event.target.closest("button[data-copy]") : null;
    if (!button) return;
    const value = button.dataset.copy;
    const source = value.startsWith("#") ? $(value.slice(1)) : null;
    const text = source ? source.textContent.trim() : value;
    if (!text) return;
    const ok = await copyText(text);
    toast(ok ? "已复制" : "复制失败，请手动选择文字复制。");
  });
}

initTriage();
initDecimals();
initCopyButtons();
on("rpc-run", "click", runRpcCheck);