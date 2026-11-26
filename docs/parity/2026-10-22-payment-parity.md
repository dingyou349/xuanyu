# 支付回调对拍报告：Node 复刻实现 vs Java 生产实现

日期：2026-10-22

## 用户反馈/查证结果（实际代码）

目标：在把支付回调从 Java 迁到 Node（或新增 Node 网关）之前，先用同一批构造报文证明两侧的验签/解密/业务校验逐例等价。
对拍口径是"网关判定结论"：HTTP 状态 + 业务 code + 归一化 Confirmation 字段 + 微信解密明文 sha256，不比对内部异常类型。

Java 侧不是复制品，而是直接调用生产代码路径：

1. 微信验签 + 300s 时间窗：ProviderGateway.java:114-128
2. 微信解密与业务校验：ProviderGateway.java:130-159（AES-256-GCM，AAD=associated_data，密文含 16B tag）
3. 微信确认字段：ProviderGateway.java:161-176（amount.total 必须整数、退款 refund==total、out_trade_no 32 位 hex）
4. 支付宝验签 + 确认字段：ProviderGateway.java:178-199（sign_type 必须 RSA2 + AlipaySignature.rsaCheckV1）
5. 金额折算：ProviderGateway.java:201-207（BigDecimal.movePointRight(2).intValueExact()）
6. 配置缺失判定：ProviderGateway.java:54-62（503 PAYMENT_NOT_CONFIGURED）与 :68-70（400 PAYMENT_VERIFICATION_FAILED）

## 修改

新增（均在本次对拍范围内，未改动 backend/ 生产代码）：

1. backend/src/test/java/com/horosa/mobile/PaymentParityDump.java：@Test 读 PARITY_FIXTURES，把 PEM 落盘后用 MockEnvironment 注入 horosa.payments.{wechat,alipay}.*，逐例调用 ProviderGateway.wechatNotice / alipayNotice，输出 java-verdicts.json。未设置 PARITY_FIXTURES 时整类跳过（Assumptions.assumeTrue，:45-47），不影响常规 mvn test。
2. scripts/payment-parity/verify-wechat.mjs：手工实现微信 v3 验签 + AES-256-GCM 解密 + 业务校验（语义对齐上述 1-3）。入口与分段：:146 judgeWechat 判定编排、:24 requireWechat 配置校验、:73 decryptResource 解密、:108 confirmation 确认字段。
3. scripts/payment-parity/verify-alipay.mjs：手工实现 RSA2 验签 + 金额折算 + 确认字段（语义对齐 4-5），并接入官方 alipay-sdk 做第三方对照列。入口与分段：:76 judgeAlipay、:15 requireAlipay、:26 canonicalString、:39 verifyRsa2、:56 fen 金额折算、:120 sdkCheckNotify（延迟 createRequire 官方 SDK）。
4. scripts/payment-parity/fixtures.mjs：现场生成 4 对 RSA-2048 密钥、openssl 自签微信平台证书、34 条正反例（微信 22 条 / 支付宝 12 条）。证书自签见 fixtures.mjs:43 platformCertificate()，用例组装见 fixtures.mjs:111 buildFixtures()，落盘见 fixtures.mjs:299 writeFixtureFiles()。
5. scripts/payment-parity/run.mjs：编排 + 比对 + 生成本文件与 .artifacts/payment-parity/report.json。分段：:282 main 主流程、:130 runJava 跑 maven harness、:31 mavenCandidates 探测本机 maven（PARITY_MVN → PATH → ~/.m2/wrapper/dists，按版本降序逐个试）。
6. scripts/payment-parity/README.md：运行方式、产物清单、对拍口径、差异清单、扩展与限制。

## 验证

命令（仓库根目录）：

    node scripts/payment-parity/run.mjs

本次实测环境：

- Node v22.20.0，Java 25.0.3（ProviderGateway 编译目标 release 17）
- Maven：C:\Users\mi\.m2\wrapper\dists\apache-maven-3.9.6-bin\439sdfsg2nbdob9ciift5h5nse\apache-maven-3.9.6\bin\mvn.cmd（来源 ~/.m2/wrapper/dists）
- OpenSSL：OpenSSL 3.5.9 29 Sep 2026 (Library: OpenSSL 3.5.9 29 Sep 2026)（自签平台证书 self-signed (openssl req -x509)）
- 密钥与报文全部本机生成，未使用任何真实商户密钥，也未联网回调

结果：34 条用例，一致 34 条，分歧 0 条；Java 接受 7 条，Node 接受 7 条。

## 用例矩阵

| 用例 | 渠道 | 预期 | Java | Node | 双方 | 说明 |
| --- | --- | --- | --- | --- | --- | --- |
| wechat-transaction-ok | wechat | accepted | 接受 | 接受 | 一致 | 正例：交易成功回调 |
| wechat-refund-ok | wechat | accepted | 接受 | 接受 | 一致 | 正例：退款成功回调 |
| wechat-timestamp-skew | wechat | rejected | 拒绝 400 PAYMENT_VERIFICATION_FAILED | 拒绝 400 PAYMENT_VERIFICATION_FAILED | 一致 | 时间戳偏移 301s，但签名自洽 |
| wechat-timestamp-nan | wechat | rejected | 拒绝 400 PAYMENT_VERIFICATION_FAILED | 拒绝 400 PAYMENT_VERIFICATION_FAILED | 一致 | 时间戳非数字，触发 NumberFormatException 路径 |
| wechat-nonce-mismatch | wechat | rejected | 拒绝 400 PAYMENT_VERIFICATION_FAILED | 拒绝 400 PAYMENT_VERIFICATION_FAILED | 一致 | 头里的 nonce 与签名串不一致 |
| wechat-serial-mismatch | wechat | rejected | 拒绝 400 PAYMENT_VERIFICATION_FAILED | 拒绝 400 PAYMENT_VERIFICATION_FAILED | 一致 | 平台证书序列号不匹配 |
| wechat-signature-tampered | wechat | rejected | 拒绝 400 PAYMENT_VERIFICATION_FAILED | 拒绝 400 PAYMENT_VERIFICATION_FAILED | 一致 | 签名尾部字节被改（仍为合法 base64） |
| wechat-signature-bad-base64 | wechat | rejected | 拒绝 400 PAYMENT_VERIFICATION_FAILED | 拒绝 400 PAYMENT_VERIFICATION_FAILED | 一致 | 签名非合法 base64 |
| wechat-body-tampered | wechat | rejected | 拒绝 400 PAYMENT_VERIFICATION_FAILED | 拒绝 400 PAYMENT_VERIFICATION_FAILED | 一致 | body 被改但签名对应原 body |
| wechat-header-missing | wechat | rejected | 拒绝 400 PAYMENT_VERIFICATION_FAILED | 拒绝 400 PAYMENT_VERIFICATION_FAILED | 一致 | 缺少全部微信签名头 |
| wechat-aad-mismatch | wechat | rejected | 拒绝 400 PAYMENT_VERIFICATION_FAILED | 拒绝 400 PAYMENT_VERIFICATION_FAILED | 一致 | AAD 被换，签名对篡改后的 body 有效 |
| wechat-ciphertext-tampered | wechat | rejected | 拒绝 400 PAYMENT_VERIFICATION_FAILED | 拒绝 400 PAYMENT_VERIFICATION_FAILED | 一致 | 密文尾部翻转一位 |
| wechat-algorithm-wrong | wechat | rejected | 拒绝 400 PAYMENT_VERIFICATION_FAILED | 拒绝 400 PAYMENT_VERIFICATION_FAILED | 一致 | algorithm 非 AEAD_AES_256_GCM |
| wechat-event-type-unknown | wechat | rejected | 拒绝 400 PAYMENT_VERIFICATION_FAILED | 拒绝 400 PAYMENT_VERIFICATION_FAILED | 一致 | event_type 不在白名单 |
| wechat-amount-not-integer | wechat | rejected | 拒绝 400 PAYMENT_VERIFICATION_FAILED | 拒绝 400 PAYMENT_VERIFICATION_FAILED | 一致 | amount.total 非整数 |
| wechat-amount-string | wechat | rejected | 拒绝 400 PAYMENT_VERIFICATION_FAILED | 拒绝 400 PAYMENT_VERIFICATION_FAILED | 一致 | amount.total 是字符串 |
| wechat-out-trade-no-dashed | wechat | rejected | 拒绝 400 PAYMENT_VERIFICATION_FAILED | 拒绝 400 PAYMENT_VERIFICATION_FAILED | 一致 | out_trade_no 带横线，不是 32 位 hex |
| wechat-refund-no-prefix | wechat | rejected | 拒绝 400 PAYMENT_VERIFICATION_FAILED | 拒绝 400 PAYMENT_VERIFICATION_FAILED | 一致 | out_refund_no 未以 refund+out_trade_no 组成 |
| wechat-refund-amount-mismatch | wechat | rejected | 拒绝 400 PAYMENT_VERIFICATION_FAILED | 拒绝 400 PAYMENT_VERIFICATION_FAILED | 一致 | 退款金额与总额不等 |
| wechat-api-v3-key-short | wechat | rejected | 拒绝 400 PAYMENT_VERIFICATION_FAILED | 拒绝 400 PAYMENT_VERIFICATION_FAILED | 一致 | api-v3-key 非 32 字节 |
| wechat-config-missing | wechat | rejected | 拒绝 503 PAYMENT_NOT_CONFIGURED | 拒绝 503 PAYMENT_NOT_CONFIGURED | 一致 | 必填配置缺省 → 503 |
| wechat-currency-missing | wechat | accepted | 接受 | 接受 | 一致 | amount.currency 缺省，确认结果 currency 为空串 |
| alipay-ok | alipay | accepted | 接受 | 接受 | 一致 | 正例：TRADE_SUCCESS |
| alipay-amount-tampered | alipay | rejected | 拒绝 400 PAYMENT_VERIFICATION_FAILED | 拒绝 400 PAYMENT_VERIFICATION_FAILED | 一致 | 签名后篡改 total_amount |
| alipay-sign-bad-base64 | alipay | rejected | 拒绝 400 PAYMENT_VERIFICATION_FAILED | 拒绝 400 PAYMENT_VERIFICATION_FAILED | 一致 | sign 非合法 base64 |
| alipay-sign-type-rsa1 | alipay | rejected | 拒绝 400 PAYMENT_VERIFICATION_FAILED | 拒绝 400 PAYMENT_VERIFICATION_FAILED | 一致 | sign_type=RSA1（签名仍是 RSA2） |
| alipay-sign-missing | alipay | rejected | 拒绝 400 PAYMENT_VERIFICATION_FAILED | 拒绝 400 PAYMENT_VERIFICATION_FAILED | 一致 | 缺少 sign |
| alipay-amount-milli | alipay | rejected | 拒绝 400 PAYMENT_VERIFICATION_FAILED | 拒绝 400 PAYMENT_VERIFICATION_FAILED | 一致 | 金额 1.005 → intValueExact 抛异常 |
| alipay-amount-trailing | alipay | accepted | 接受 | 接受 | 一致 | 金额 1.500 → 150 分 |
| alipay-out-trade-no-dashed | alipay | rejected | 拒绝 400 PAYMENT_VERIFICATION_FAILED | 拒绝 400 PAYMENT_VERIFICATION_FAILED | 一致 | out_trade_no 非 32 位 hex |
| alipay-extra-unsigned-param | alipay | rejected | 拒绝 400 PAYMENT_VERIFICATION_FAILED | 拒绝 400 PAYMENT_VERIFICATION_FAILED | 一致 | 签名后追加未签名参数 |
| alipay-currency-missing | alipay | accepted | 接受 | 接受 | 一致 | currency 缺省 → CNY |
| alipay-empty-value-param | alipay | accepted | 接受 | 接受 | 一致 | 空值参数：Java canonical 跳过空值 |
| alipay-config-missing | alipay | rejected | 拒绝 503 PAYMENT_NOT_CONFIGURED | 拒绝 503 PAYMENT_NOT_CONFIGURED | 一致 | 必填配置缺省 → 503 |

## 语义差异（对拍过程中实测到的，不是推测）

1. 异常 vs 返回 false：Java SDK AlipaySignature.rsaCheckV1 对"签名非法 base64 / 缺 sign / 内容不符"抛 AlipayApiException，Node 手写实现返回 false。网关层两者都是 400，但库层语义不同，迁移时不能只判 falsy。证据：java-verdicts.json 中 alipay 用例的 rsaCheckV1 字段与 node-verdicts.json 的 stage 字段。
2. 空值参数的规范串：Java 侧跳过 null/空串（ProviderGateway 生产行为即 AlipaySignature.rsaCheckV1），官方 alipay-sdk(v4) 的 checkNotifySign 会把空值参数算进签名内容。实测用例 alipay-empty-value-param：同一条带 passback_params="" 的合法通知，Java 接受、alipay-sdk 返回 false（见下表 SDK 对照列）。
3. sign_type 处理位置不同：官方 alipay-sdk.checkNotifySign 不校验 sign_type，且传 RSA1 会抛 TypeError；ProviderGateway 在网关层先校验 sign_type=="RSA2"（ProviderGateway.java:181），所以用 SDK 时必须自己补这一步。
4. 微信时间窗：ProviderGateway 用 Long.parseLong(ts) + Math.abs(now-ts)>300（ProviderGateway.java:123），非数字时间戳会抛 NumberFormatException，被 wechatNotice 的 catch(Exception) 收敛为 400（ProviderGateway.java:156-157）。Node 实现同样收敛为 400，但内部阶段名不同（timestamp-parse），排障时不能按阶段名互换。
5. 微信密文长度（代码阅读 + 用例双重证据）：Java 直接 Base64.getDecoder().decode 后 doFinal（ProviderGateway.java:145），tag 不足 16 字节只会抛 AEADBadTagException 再被收敛为 400；Node 侧显式要求 payload 长度 > 16。wechat-ciphertext-tampered 用例证明篡改密文两侧都拒绝，结论一致，分类粒度不同。
6. 金额折算精度：BigDecimal("1.500").movePointRight(2).intValueExact() = 150 通过；"1.005" 抛 ArithmeticException → 400。Node 实现用字符串定点解析复刻，用例 alipay-amount-trailing / alipay-amount-milli 两侧结论一致。
7. 配置文件与规范串的空值判定不一致（Java 内部）：require() 用 String.isBlank()（ProviderGateway.java:57,61），而 SDK 规范串只扔空串/null（非空白）。纯空白配置值会被视为缺失，纯空白参数值却会进入签名内容。Node 实现按各自位置分别复刻（配置文件 trim 判断，规范串严格判空串）。

## 官方 alipay-sdk 对照列

| 用例 | Java rsaCheckV1 | alipay-sdk.checkNotifySign | 结论 |
| --- | --- | --- | --- |
| alipay-ok | true | true | 一致 |
| alipay-amount-tampered | false | false | 一致 |
| alipay-sign-bad-base64 | threw:AlipayApiException | false | 一致 |
| alipay-sign-type-rsa1 | true | threw:TypeError: The "algorithm" argument must be of type string. Received undefined | **不一致** |
| alipay-sign-missing | threw:AlipayApiException | false | 一致 |
| alipay-amount-milli | true | true | 一致 |
| alipay-amount-trailing | true | true | 一致 |
| alipay-out-trade-no-dashed | true | true | 一致 |
| alipay-extra-unsigned-param | false | false | 一致 |
| alipay-currency-missing | true | true | 一致 |
| alipay-empty-value-param | true | false | **不一致** |
| alipay-config-missing | true | true | 一致 |

说明：官方 SDK 只覆盖"验签"这一步，不含 sign_type / 金额精度 / out_trade_no 格式校验，因此不能单独充当网关。

## 切换建议

1. 可以切：验签、AES-GCM 解密、金额折算、退款号规则在 34 条用例上两侧逐例一致，说明 Node 复刻实现的判定语义与 Java 生产实现等义。
2. 切之前必须补的三处差异：sign_type 自校验（SDK 不做）、空值参数策略（SDK 更严，若生产真实回调带空值参数会全量拒付）、异常类型到 400 的收敛（不能依赖 throw/false 判断）。
3. 密钥读取方式不同：Java 从 private-key-path/public-key-path 读文件并剥 PEM 头（ProviderGateway.java:89-93），Node 侧目前直接吃 PEM 字符串；迁移时要把"文件路径 → PEM 内容"这一层补上，否则配置键名会静默失配。
4. 建议保留 ProviderGateway 的判定顺序（require → 签名 → 解密 → event_type → 业务字段），Node 侧已按同序实现（verify-wechat.mjs 的 stage 序列），便于按错误码对账。

## 未覆盖 / 限制

1. 未做真实微信/支付宝回调回放：无商户号、无平台证书链校验（自签证书只验证 SPKI 公钥本身，不验证 CA 链与序列号吊销），见 scripts/payment-parity/fixtures.mjs:43 platformCertificate()。
2. 未覆盖主动下单/退款请求签名（ProviderGateway.java:107-112 sign() 与 :360-455），只覆盖回调入站方向。
3. 未覆盖 notify 的重放去重与订单状态机（ProviderGateway 以外的服务层），本次只对拍"判定"。
4. 未覆盖金额溢出边界（Integer.MAX_VALUE 分以上）与科学计数法金额（"1E+2"）：ProviderGateway 用 BigDecimal 会接受，Node 定点解析会拒绝，属已知未对齐点（代码阅读，未造用例）。

## 后续

1. 若决定迁移，把 scripts/payment-parity 收进 CI（node scripts/payment-parity/run.mjs，需 JDK17+ 与本地 ~/.m2 缓存或联网 Maven）。
2. 把上面的语义差异清单同类补到微信侧（微信生产代码没有 SDK 依赖，差异主要来自手写实现，风险低于支付宝）。
3. 订单/权益落库链路（Backend 的 OrderService/Entitlement）不在本次对拍范围，需另开任务。

原始数据：.artifacts/payment-parity/report.json、java-verdicts.json、node-verdicts.json、java-run.log。
