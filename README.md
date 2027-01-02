# 月光茧官网 (mooncocoon-web)

## Google Play 内部分享固定入口

海外版固定入口为 `https://www.lunakoru.com/overseas/android-test/`。每次在 Google Play Console 的 Internal app sharing 上传新版后，将新生成的完整下载链接填入 `overseas/android-test/target.json` 的 `url` 字段并发布该文件。页面每次访问都请求最新配置，然后跳转到 Google Play；网络或配置异常时留在官网提示稍后重试。不要在分享链接中添加本页的任意跳转参数。

该入口只更新用户最终打开的下载链接，不会让 Google Play 的旧分享链接自动更新，也不会解除每条内部分享链接的下载人数和有效期限制。目标版本应先在 Play Console 确认可下载，再切换官网配置。

## iPhone 微信回跳

回跳入口为 `https://www.lunakoru.com/wechat/`，官网的浏览器提示页位于 `wechat/index.html`。域名关联 JSON 只覆盖 `/wechat/*`，供 iPhone 将微信回跳交给月光茧。

更新关联配置时，从官网仓库根目录单独上传 JSON，保留本地 `.json` 后缀以供 CloudBase CLI 推断 MIME 类型。公网对象名采用 Apple 规定的无后缀路径。

```sh
tcb hosting deploy .well-known/apple-app-site-association.json .well-known/apple-app-site-association -e cloud1-0gqgocyif5e12142
```

发布后对无后缀路径执行 HTTPS GET，核对无重定向、HTTP 200、`Content-Type: application/json` 和预期 App ID。

## 日本官网与パートナーカード

日区首页的滚动演出和日文字幕见[日区演出说明](docs/impl/jp-journey.md)。本地完整预览需要单独的日本站成品资源包。在仓库根目录执行 `node tests/jp-release.mjs` 校验资源与发布范围。

在仓库根目录运行 `python3 preview_server.py --port 8769`，访问[日站](http://127.0.0.1:8769/jp/)或[五题测评](http://127.0.0.1:8769/jp/who-i-love/)。商品、其他区域和兑换仍按各自入口验证。日区邮箱演示使用默认回环模式，勿加 `--test`。

- 首页导航和主视觉使用品牌方提供的透明字标 `images/lunakoru-moon.png`，测评导图与商品页仍使用原字标。首页主视觉和下方示例区的「恋愛診断」打开[测评弹窗](http://127.0.0.1:8769/jp/#quiz)，答题、翻卡、编辑与导出在原页面完成。分享的问卷地址也可单独打开。空白创作保留在测评页，三种口吻示例移到功能区下方。
- 「事前登録」直接打开[邮箱弹窗](http://127.0.0.1:8769/jp/#preregister)。填写 `name@example.com` 并勾选用途同意，点「認証コードを送る」。点「テストメール」自动填入六位码，点「認証して事前登録する」登记。码有效期 10 分钟，60 秒后可重发，错 5 次需重新发码。已验证地址再次验证显示「登録済みです」。成功后可进入测评，或回到之前的卡面。点「登録を解除」并确认可取消。
- 默认预览（8769 或 8770）仅接受同源模拟请求，验证码返回模拟收件箱，记录仅在进程内存中，重启清空。使用示例邮箱即可。无真实发信、正式登记、发奖、硬件提醒或国内预约调用。真实测试另见下文。
- 首屏礼盒打开[特典预览](http://127.0.0.1:8769/jp/#benefits)。仅回环地址展示国服三件套示例。其他主机显示日区特典未定，未载入样品图。日区内容、领取规则和商店链接待确认，不显示预约人数，网页不发奖。
- 三张示例原图来自 iOS `82c7d542`。目录 `images/reservation/` 中的 `jp-title.png` 是通用成就称号底板 `achievement_reward_title_plate`，日文「月の約束」为暂译。`jp-necklace.png` 与 `jp-denim.png` 复用深色图标索引的项链样式 6 与 bottom_004，名称与日语资源一致。
- 日本站导航只显示「性格と見た目」「彼の一日」「次元を越えて」和 FAQ。移除独立 PV 区块，保留一起看的原片。`#modules` 的日文说明、12 个标签、27 段视频和封面与中文站按顺序对应，复用原版视频，片内界面与音轨保持原样。视频区进入视口后静音预览当前片段，支持点选、滑动和切换声音。原站视频更新时同步核对两份 `moduleData`。
- 翻卡时按中文原版匹配 13 位人物，使用原立绘、日文介绍与台词。「カードを保存」导出人物图，不含 App 导入码或个人设定。选 A／C／A／A／B 可对照江叙。
- 「自由に編集する」打开 `jp/who-i-love/model.js` 根据五题生成的可改写设定，姓名等由用户自填。原始答案、手改标记和当前进度只存在本标签页的会话草稿中。导出不上传。私人图不含二维码，邀请图只使用固定的日语问卷链接和答题短评。中文页继续独立运行。
- 定向检查用 `node --test tests/jp-*.test.mjs tests/region-selector.test.mjs` 和 `python3 -B -m unittest discover -s tests -p 'test_preview_server.py'`。浏览器测试需要 Playwright 及其 Chromium、WebKit 运行时，用 `node --test tests/jp-creation.browser.cjs` 和 `node --test --test-name-pattern='Regional home and product' tests/redeem.browser.cjs`。两组浏览器测试都拦截请求，使用本地静态文件。
- 公网发布另行确认。发布后核验 `/jp` 与 `/jp/`、日版问卷和二维码目标，以及 X 和 LINE 内置浏览器。核验前不投放邀请图。

### 日区 App 邮件测试

在仓库根目录运行 `python3 -B preview_server.py --jp-test --port 8771`，访问[测试预约弹窗](http://127.0.0.1:8771/jp/#preregister)。只允许本机回环访问。用自己的测试代号加 `@jp-mail.invalid`，例如 `sora@jp-mail.invalid`。代号可用 1 至 32 个半角英文字母、数字、连字符或下划线。此域名只投递到管理后台「测试收件箱」，不向外部邮箱发信。只有完成验证才会登记到测试环境。请勿在工单、日志或截图中附上邮箱、验证码或带令牌的链接。

1. 用户主动同意接收验证码、商店预约开始和日版配信开始邮件。发码会带上 `consentVersion=jp-app-v1`。来源仅取 `utm_source=x` 或 `utm_source=line`，其他情况按测评入口 `quiz` 或一般页面 `jp_website` 记录。答卷和卡片不随邮件请求发送。
2. 登录管理后台，从「测试收件箱」取六位码，10 分钟内回到网页手动填写。网页不显示验证码。验证通过后，弹窗显示「事前登録完了」或「登録済みです」和脱敏地址。除主动重发外，预约过程只收一封验证码。若外部邮箱暂不可用，请改用上述测试地址。
3. 在成功弹窗点「登録を解除」并确认即可取消。另可通过后续通知邮件的 `/jp/app-unsubscribe/#token=…` 退订。网页先移除地址栏令牌，点「配信を停止する」才提交退订。此流程只针对日版 App，独立于硬件的 `/jp/unsubscribe/`。

测试代理仅接受同源、带 `X-JP-App-Test: 1` 的 JSON POST，固定转发至已有 TEST 的 `/api/jp-preregistration/{send,verify,cancel,unsubscribe}`。不得与国内短信的 `--test` 或政策审阅模式混用。每次操作最多发起一次请求，无轮询或自动重试。邮件收发和后台查询需要对应测试 API、数据库及邮件服务已就绪。仓库自动化测试拦截接口，不实际发信。

### 日区 App 正式预约

官网首页、独立问卷和 App 退订页的 HTML 根元素已标记 `data-jp-mail="release"`。仅 `https://www.lunakoru.com` 的发布版可请求固定生产 API。查询参数和浏览器存储不能切换环境。本机预览服务器移除或替换该标记，国内短信模式禁用 App 邮件。

打开首页、测评或邮件中的退订链接都不会自动提交。勾选用途同意并主动发码后，凭六位码完成预约。验证结果只在原弹窗提示，不另发成功邮件。弹窗及测试代理只依赖 `status`、`maskedEmail` 和 `manageToken`，忽略旧字段 `confirmationSent`。可在成功弹窗解除登记，或从后续通知邮件打开 `/jp/app-unsubscribe/#token=…` 后确认配信停止。用户疑问由 `support@lunakoru.com` 接收。网页邮箱预约不会自动完成商店预约或安装。

上线前核对生产 API 和邮件服务。官网向 `/api/jp-preregistration/{send,verify,cancel,unsubscribe}` 发起跨域 JSON POST，不携带 Cookie。生产服务需允许官网 HTTPS Origin 和 Content-Type 请求头。发布时同步更新三份 HTML 及带版本参数的 `registration.js`、`registration.css`。发布与实际收件验证需另行授权。

## 我爱的角色测评

页面入口为 `/who-i-love/`。发布时将整个 `who-i-love/` 目录放入官网静态托管根目录。在本地运行 `python3 preview_server.py --port 8769` 后，访问 [测评预览](http://127.0.0.1:8769/who-i-love/)。

答题、匹配和人设卡 PNG 在浏览器中生成。结果页可下载人设卡、访问官网首页，也可分享或复制官网测评链接。邀请按钮上方的二维码指向同一入口，可截图转发。

## 预约回归

- 基础检查：`node --test tests/reservation.test.mjs`。
- Cookie 兼容回归：在已安装 `playwright` 及其 WebKit runtime 的环境运行 `node --test tests/reservation-cookie.browser.cjs`。使用真实 HTML/交互和 iPhone 视口，全部网络请求由合成响应拦截，不发送短信或访问生产数据；覆盖无 Cookie 成功、验证码错误、失败重试、响应丢失/持续无响应超时恢复、重复提交和弹窗关闭竞态。
- 官网使用 `/api/reservation-gift/reserve-with-code` 同请求校验短信并保存预约，后端必须先于官网发布。该接口返回公开预约回执，不签发或暴露会话 Token。领奖登录继续使用既有 Cookie 流程，本次不改变其部署域名要求。
- 同 Wi-Fi 手机测试：`python3 preview_server.py --test --host <电脑局域网IPv4> --port 8879`，在手机打开打印的地址。显式绑定 RFC1918 私网地址，仅允许匹配 Host/Origin；页面强制走固定测试 API 代理并显示测试提示，静态入口不提供源码配置/隐藏文件。默认仍只监听 127.0.0.1，未加 `--test` 时只能只读活动查询。路由回归：`python3 -m unittest discover -s tests -p 'test_preview_server.py'`。

## 相关链接

- **飞书设计方案文档**：https://feishu.cn/docx/AgdjdWXJloI1LJxRoZrc8SU7nwe
- **Figma 线框原型**：https://www.figma.com/design/iO27mrD2V65fuP6S2DGiLH
- **GitHub Pages 在线预览**：https://xinqi-tech.github.io/mooncocoon-web/
- **飞书设计方案文档**：https://feishu.cn/docx/AgdjdWXJloI1LJxRoZrc8SU7nwe
- **Figma 线框原型**：https://www.figma.com/design/iO27mrD2V65fuP6S2DGiLH
- **飞书原始需求文档**：https://pcni5ldjg9t4.feishu.cn/wiki/NXIZwPrCCihYQKkcYeecfPaTnig

## 目录结构

```
├── index.html          # 主页面
├── images/             # 图片素材
└── videos/             # 视频素材（按模块分类）
    ├── 01_persona_setup/
    ├── 02_appearance_customization/
    ├── 03_intimate_interaction/
    ├── 04_boyfriend_daily/
    ├── 05_dream_theater/
    └── 06_skill_system/
```

## 独立充值页本地预览

### 支付开通审核材料

- 公开审核路径：`https://www.lunakoru.com/recharge/review/`。仅在正式发布并回读验证后作为可访问链接交付。
- 审核页沿用充值页样式，纯静态、无 JavaScript、无表单，不登录、不收集手机号、不访问 API，不展示虚假付款或到账成功。CSP 禁止脚本、接口请求和表单提交。
- 示例档位来自本地演示数据，全部明确标注不可购买；不代表实际价格、优惠或已获支付许可。交易入口 `/recharge/` 继续 fail-closed，并链接审核页。
- 定向检查：`node --test tests/recharge.test.mjs tests/recharge-review.test.mjs`。官网 staging 由后端维护的 `tools/deploy_lunakoru_tcb.py` 的 `prepare_staging()` 生成；当前按名称排除 `tests/`、`preview_server.py`、`README.md`、`CHANGELOG.md`、`designe-html.md`、`.env` 和 Git/编辑器缓存目录。该过滤不按文档或压缩包后缀排除文件，合法下载资源会保留；发布前以该脚本实际过滤项和 staging 清单为准。

### 本地验证

充值页位于 `recharge/`，生产 HTML 不引用测试夹具。页面来源先绑定预期环境，再要求服务端 `/api/web-recharge/config` 返回相同的 `environment`；服务器响应、查询参数和浏览器存储都不能切换环境。安全态和内存接口状态可通过仅监听 loopback 的预览服务检查：

```bash
node tests/recharge-preview-server.mjs --port 8908
```

- `http://127.0.0.1:8908/recharge/`：原始页面，不注入夹具；固定连接本机 9000 端口并要求 `sandbox` 配置，没有可信配置服务时会锁定登录、短信和支付。
- `http://127.0.0.1:8908/fixture/`：内存登录、钱包与档位接口，不发送真实短信或网络请求。
- `http://127.0.0.1:8908/fixture/pending/`：内存待确认订单，依次进入待付款、已付款、已到账。
- `http://127.0.0.1:8908/fixture/mobile/`：用 390×844 iframe 固定手机视口，便于不支持调整 viewport 的浏览器验收。

页面仅在 `http://127.0.0.1`、`http://localhost` 或 `http://[::1]` 下选择本机 `127.0.0.1:9000`；`https://www.lunakoru.com` 固定连接官网既有正式 SCF API，并要求服务端返回 `environment=production`。正式 API 地址复用 `reservation.js` 与 `preview_server.py` 已维护的生产入口，不从服务器响应推导。其他公网来源默认无 API 基址并 fail-closed，避免 GitHub Pages、镜像站或恶意域名接入正式接口。

支付宝支付地址按环境精确限制为对应的 HTTPS `gateway.do`，拒绝沙箱/正式串用、非标准端口、userinfo、fragment、重复或错误的 `method`；订单查询也必须返回当前环境的准确 channel。会话和待确认记录以环境及 API host 隔离，待确认记录再按 UID 隔离。

正式手机网站支付已开通；后端正式启用前保持 `available=false`：页面不展示本地虚构档位，也不允许首次访问者发短信或登录。浏览器中的 pending 只用于提供 requestId 和恢复线索，不能自行解锁入口：正常登录由服务端签发绑定 UID、环境和通道的 `resumeExchangeCredential`；建单响应丢失时，前端用它与 requestId 调用 `POST /api/web-recharge/resume`，服务端按真实非终态订单换发固定期限的 `resumeCredential`。该凭证还绑定订单号，并且 `/config`、短信和登录三个请求都必须携带 `X-Web-Recharge-Resume`；只有服务端再次验证后返回 `loginAvailable=true` 才开放恢复认证。伪造、过期、终态、跨 UID、跨环境及网络未知结果全部 fail-closed，不允许浏览器存储、URL 或配置响应选择环境、UID 或支付通道。

生产配置与密钥核对后，按后端发布流程启用 `available` 并进行真实小额验收。服务端 CORS 白名单需允许官网 Origin 使用 `X-Web-Recharge-Resume`，但不得放宽 Origin；未来测试站发布必须由受控构建同时固定 `recharge/recharge.js` 的 `DEPLOYED_TEST_API_BASE` 与 `DEPLOYED_TEST_SITE_HOST`，并保留 `environment=sandbox` 二次校验；不得改为 query、localStorage 或任意运行时输入。

当前充值页是中国大陆站，所有接口固定携带 `X-App-Market: CN`，并显式使用 `credentials: 'omit'`，防止浏览器残留 Cookie 参与鉴权。服务端跨域白名单需精确包含实际测试站域名；本地预览仅用于内存夹具验收，不会请求云端接口。

充值页的完整 CSS/JS 同时内联在 `recharge/index.html`，供移动浏览器直接随 HTML 加载。修改 `recharge.css` 或 `recharge.js` 后须同步内联副本；`node --test tests/recharge.test.mjs` 会检查两份内容完全一致。
## 本地预约预览

运行 `python preview_server.py`，打开 http://127.0.0.1:8769/。预约面板直接展示，PV 位于预约首屏之后；开放状态以后台活动配置为准。预览服务器只代理真实活动状态 GET 请求，避免 localhost 被线上 CORS 拒绝；不转发短信、登录或预约写请求。生产仍直连原 API。普通静态服务器无法提供这个本地代理。

### 真实测试环境预览

运行 `python preview_server.py --test` 后打开 http://127.0.0.1:8769/，预约面板直接显示。此模式仅连接固定测试 API；短信实际发送，预约写入测试库。未配置上线提醒模板时隐藏订阅选项。

代理只允许预约所需的指定接口，写请求须来自本机同源页面；不代理 App 发奖和管理接口。为支持本机 HTTP，测试会话 Cookie 的本地副本移除 Secure/Domain 并设为 SameSite=Lax，保留 HttpOnly；上游配置不变。默认启动方式仍只读生产活动状态。

## 独立兑换页（未部署）

- `/redeem/` 可直达，仅支持 fragment 参数 `#code=` 预填并先做 NFKC、再去空格/连字符和转大写，读取后从地址栏移除码；片段不会进入首个文档 GET。`region/lang` 可继续放非敏感 query，例如 `/redeem/?region=jp&lang=ja#code=<code>`。query 中的 `code` 不再作为预填来源，不能靠脚本清理撤销已发送的初始 URL。日本、新加坡、美国站导航带受限的 `region` 值，设定默认国家码和语言。显式 `region` 优先于地区域名和浏览器。国家码只依据首选 locale：支持的 zh/ja/en 中，CN/JP/SG/US 地区子标签对应 +86/+81/+65/+1；没有受支持的地区子标签时按 zh/ja/en 分别回退 +86/+81/+1，因此 `en-GB`、`en-AU` 和 `en` 默认 +1。ko、zh-TW 和不支持的首选语言回退 +86，国家码不扫描次选语言。显示语言独立按显式 `lang` → 地区站点语言 → 浏览器语言列表中第一个受支持的语言 → 中文选择，例如 `fr-FR, ja-JP` 显示日文但国家码仍 +86。`lang` 与页面五语选择器只改变显示语言；用户仍可手动修改国家码。中文首页入口随预约有礼接线后续开发。
- 页面不登录、不发送短信、不查询账号资料、不保存手机号。两次手机号各自在本地使用与后端 `PhoneNumbers.normalize` 相同版本的 Google libphonenumber **9.0.39** 校验国家码、有效号段和号码类型，只接受 `MOBILE` / `FIXED_LINE_OR_MOBILE`；+86 继续使用 11 位存量号码约束。支持本地写法、匹配所选国家码的 `+` 国际写法、无 `+` 的 86/81 国际写法及号码库规定的国内干线前缀；其他手填国家码也走同一元数据，拒绝未知国家码、仅能识别为固话的号码、免费电话、未分配号段、错误或重复 `+` 前缀。日本 60/70/80/90 按后端 9.0.39 规则处理。两栏分别转为规范本地号码再比较，接口仍提交 `{countryCode,phoneNumber,code}`。无效或不一致不打开确认且不发送兑换请求。格式和类型校验不证明号码存在、归属或实际短信可达。提交前由用户输入本地生成打码确认。所有账号结果统一为“已提交”，奖励内容由 `data.rewardItems` 提供。
- `POST /api/redeem-code/web-redeem` 请求 `{countryCode,phoneNumber,code}`；生产只使用固定 `https://api.lunakoru.com`，不支持通过 query 或存储覆盖。不会自动重试兑换写入。离页会取消请求并使当前请求代际失效；BFCache 恢复新建代际，旧成功/失败/超时/埋点/清理回调都不能覆盖或解锁新提交。
- 定向验证：`node --test tests/redeem.test.cjs tests/redeem-lifecycle.test.cjs tests/redeem-preview.test.mjs`；真实浏览器合成回归需 Playwright 与对应 Chromium/WebKit runtime：`node --test tests/redeem.browser.cjs`。五语词典平价由定向测试覆盖；工作区通用 parity gate 不解析本站字典。
- 只读静态/本地合成预览：`node tests/redeem-preview-server.mjs`，访问打印的 loopback 地址。合成成功响应与账号状态归并只是 mock 验证，不代表真实测试库发奖验收。
- 经授权的真实测试环境联调：`node tests/redeem-preview-server.mjs --test`；仅将兑换与匿名埋点 POST 转发至现有官网预览工具同一固定测试后端，页面显示测试横幅。服务只绑定 loopback、校验 Host/Origin、限制请求大小、不记录请求体/URL查询/上游错误内容，不提供任意代理。当前维护的官网 staging 按名称排除 `tests/` 与 `preview_server.py`，保留 `/redeem/` 运行资源；Workspace 发布 skill 另排除根及嵌套 `node_modules/`，离线校验库及许可直接存放 `redeem/`，不会受此过滤影响；此过滤修复随 [后端 PR #2887](https://github.com/xinqi-tech/Aildo-JAVA/pull/2887) 交付，发布须使用包含该修复的维护脚本。没有按 `.zip` 等后缀一概排除下载资源。后端必须先于官网上线。


### 2026-11-12 实际 TEST 联调记录

官网行为源码为 `8644793c1039f2ec676c8a29c8840044edcb929c`；本节为后续文档记录，官网静态资源没有部署到生产或测试站。真实 Chromium 页面通过 loopback 固定 TEST 代理验收，最终两阶段实际后端 source 为 `315f48930119c1274d7e40678843e44408ae83e5`；只接受经逐项验证的源码家族，未验证的新 SHA 会停止执行。

| PRD §16 验收项 | 真实 TEST 结果 |
|---|---|
| 第7项：码状态 | PAUSED、NOT_STARTED、EXPIRED 各独立一次真实请求，均 HTTP 200，数字错误码分别 260003/260004/260005，后端与网页中文提示逐字一致，表单保持可用、未进入已提交结果页。 |
| 第12项：官网四态 | 成功、未注册、已兑、不符合条件四次完整 HTTP 状态/响应体与结果文本完全相同；六行奖励包包含称号。成功新增一条兑换记录、五条非称号 ledger 且资产增量符合奖励包；其余三态的七张兑换表、目标码/批次/日额度、记录、ledger 与指定账号资产聚合前后全部不变。两次手机号不同不发请求；确认仅本地打码，不显示昵称、头像或 UID。 |
| 第13项：官网部分 | Android 已完成首码成功后，官网实际提交同批余四码，四次均为已提交；选定表、计数、记录、ledger 与资产聚合全部保持不变，没有额外发奖或记录。Android 余码的 App 表现由其报告单独验收。 |
| 第15项：参数预填 | 真页面采用 fragment `#code=` 预填，实际首个文档 GET 不含码；非敏感地区/语言参数保留。 |

四态四次与余码四次共八次业务请求，没有重放。最后业务请求为 `2026-11-12T19:02:12.784Z`。原先遇到共享 TEST 前滚至未验证 SHA 的预检在零业务请求处停止，保留失败证据，完成源码/配置与存量码兼容验证后以新 attempt 继续，没有放开来源校验。

本次真实网页验收将 analytics 在本地拦截，并阻断所有外部资源请求：不代表埋点实际落库或奖励图标 CDN 加载已验收。网页结果与后端资产聚合已核；App 背包页面展示由 Android 独立确认。没有短信、注册动作、填表截图、HAR、trace 或生产请求；只保留不含输入的 HTTP/结果文本和只读聚合证据，截图仅为空输入态。

操作员接受多次提交可通过 USED/SOLD_OUT 推断状态的限制，保留消费规则（PRD §14/17）；本页仅承诺单次账号相关结果统一。此前五语、窄屏、超时/重复锁和生命周期回归证据继续有效，本次只补真实 TEST 验收与文档，没有重复未变套件。


### 2026-11-12 Review 修复验证

- 三个地区商品页刷新共享样式缓存版本；日本首页及商品导航文字保持单行。实际 Chromium/WebKit 覆盖三个地区首页/商品页的 320/390/768/1280px 视口、控制项边界与兑换链接点击。
- +86 本地号码前缀/长度、格式规范化、两次输入与浏览器 locale/显式地区优先级均有定向测试；所有浏览器请求使用本地合成响应，无真实短信、兑换或生产访问。
- 官网部署排除契约以维护脚本的名称过滤及其合成 staging 回归为准，不把文档陈述当成已执行发布；本站仍未部署。


### 2026-11-13 第二轮 Review 修复

- 国家码与显示语言的回退规则分开测试；保留 `en-GB` → +1 的既有代码约定。国际号码验证、两栏各自带匹配国家码的输入、日本国内前导 0、全角码输入/fragment 预填均有回归。
- 英文到账指引用 App 的 **Bag**；错误提示保留 `role=alert` 的隐式播报，移除冲突的 `aria-live=polite`。兑换页 CSS、逻辑及五语字典使用同一个 `?v=` 版本，后续修改运行资源时同步更新。
- 本轮验证命令、RED/GREEN、号码规则来源及限制见 [兑换页实现记录](docs/impl/redeem-code.md)。本轮仅本地合成回归，没有重放历史真实 TEST 请求、发奖或部署。


### 2026-11-13 手机号与后端规范对齐

- 兑换页直接同源加载由 Google 官方 `v9.0.39` 源码编译的离线校验库，替代手写四地区正则和其他国家码仅校验长度的逻辑。无 CDN、额外接口或 `node_modules` 运行依赖；资源缓存版本统一为 `20261113-phone3`。精确来源、构建和校验摘要见 [实现记录](docs/impl/redeem-code.md#2026-11-13-手机号与后端规范对齐)。
- 已先观察 Node / Chromium / WebKit 的未分配号段回归失败，再修复；53 类合成向量及 245 地区、2019 项官方示例 corpus 与实际后端 `PhoneNumbers.java` + JDK 11 + Maven `9.0.39` jar 对照一致。仅输出 case ID/统计，无号码日志。本轮没有短信、真实兑换或部署。

## 海外 App 协议

日文用户协议和隐私政策自 2026-12-31 生效。在官网根目录运行 `python3 preview_server.py`，访问[日文用户协议](http://127.0.0.1:8769/user-agreement/ja/)和[日文隐私政策](http://127.0.0.1:8769/privacy-policy/ja/)。两页互链，与中文协议共用样式。

- 本次发布文件为 `user-agreement/policy.css`、`user-agreement/ja/index.html` 和 `privacy-policy/ja/index.html`。先发布样式，再发布正文。发布后检查 HTTPS 状态、日文正文、生效日期、页内联系入口及两页互链。
- 用 `python3 preview_server.py --policy-review` 可打开[英文隐私政策审阅稿](http://127.0.0.1:8769/privacy-policy/en/)及[英文用户协议审阅稿](http://127.0.0.1:8769/user-agreement/en/)。`tests/` 由官网整站打包工具排除，现有公开英文隐私政策继续使用既有正文。
- 日本站页脚和海外 App 沿用两条日语地址。日本商城的交易披露、充值说明和发售通知政策独立维护。详见 [Workspace 交接清单](https://github.com/xinqi-tech/aildo-claude-workspace/blob/main/docs/impl/user/overseas-social-login.md#海外-app-协议)。
