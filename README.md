# HomePage - 个人主页

一个基于 Vue 3 + TypeScript + Vite 的静态个人主页：配置驱动的品牌/文案/字体、明暗主题、卡片分页和响应式布局，构建后可直接部署到 GitHub Pages 或任意静态托管。

可选启用 **GitHub 管理员登录 + 在线卡片管理**：管理员在 Footer 的 `Settings` 里修改卡片并发布，**之后所有访客（未登录、无痕窗口、其他设备）刷新页面都能看到同一份最新公开内容**。支持把单张卡片勾选为「仅管理员可见」：这类卡片不会进入公开数据，只写入管理员 token 才能读取的 secret Gist。不提供游客设置、注册或多用户。

## ✨ 特性

- **界面**：坚持黑白极简配色与简洁排版；卡片式导航、明暗主题（日间 / 夜间 / 跟随系统）、响应式排版，内容不足一屏时撑满，超出时自然纵向滚动。大尺寸卡片直接“镶嵌”在背景里：桌面端约 451–477×184px（1440px 屏幕约 451px 宽、1920px 屏幕约 477px 宽）、圆角 20px、更大的图标与标题/描述字号，浅色用更浅的 `#fafafa` 底+内凹阴影，深色用略亮的 `#181818` 并用内凹暗影/细边线形成嵌入感；不使用外投影悬浮、彩色渐变、发光或入场动画。仅保留克制的可用性优化：1520px 居中内容宽度、中性细边框的移动端主题按钮与可点击的细横杠分页、手机 Footer 更自然的分组换行。
- **交互**：触屏与触控板都使用浏览器原生 `overflow-x:auto` 横向惯性滚动（合成线程直接处理）；手势停止约 110ms 后按最终位移/峰值速度判定目标页，再用原生 `scrollTo({behavior:'smooth'})` 吸附，轻扫可前进一页、小幅误触会回弹。鼠标/触控笔可拖拽 `scrollLeft`，分页横杠可点击/键盘操作；纵向触摸仍走页面原生滚动。相邻两页保留 `24px` 间隙不会粘连，滚动期间冻结卡片 hover 位移/阴影过渡，减少重绘干扰。
- **类型安全**：`npm run build` 会先执行 `vue-tsc` 类型检查，再交给 Vite 构建。
- **字体**：参照 NavHub 的在线字体设置方式，只保留主页实际使用的区域——站点标题栏（左上角标题）、顶部主标题、副标题、卡片、底部信息 Footer；每个区域支持中文/英文数字两组字体，并有独立的「使用专用字体（不采用自定义在线字体）」开关。内置 Google Fonts 预设（默认 Noto Sans SC + Orbitron），也支持自定义字体名、Google Fonts CSS 链接和 `.ttf/.woff2/.woff/.otf` 直链。顶部主标题默认勾选专用字体，恢复 `SITE_CONFIG.INTRO_TITLE_FONT` 专门配置的 `brand.ttf`；左上角站点标题栏单独可调。
- **浏览器标签页图标（Favicon）**：`Settings → 站点设置` 可填写新的图标图片链接，支持 `https://` / `http://` 直链或以 `/` 开头的站内路径（SVG / PNG / ICO 等，建议正方形）；留空保存恢复默认 `/favicon.svg`。设置随公开 Gist 的 `favicon` 字段同步，保存后当前页面立即替换 `<link rel="icon">`，访客刷新后生效。
- **Footer 设置**：后台可修改 Footer 第一行站点文本/链接、第二行链接的显示/隐藏/排序/删除/新增与 xicon 图标；保存后写入公开 Gist，所有访客共享。
- **可访问性**：语义化按钮/导航、ARIA 标签、键盘焦点样式；主题在首屏绘制前设置，避免闪白。
- **共享卡片数据**：公开页面从固定公开 Gist 读取管理员已发布的公开卡片，仓库内置 JSON 仅作兜底；游客无需登录。
- **仅管理员可见卡片**：每张卡片可单独勾选可见范围；admin 卡片只存 secret Gist，访客页面不请求、不渲染、不缓存。
- **xicon 图标库**：卡片图标选择器内置与 NavHub 同源的 224 个 xicon 图标，支持中文/英文搜索、可视化预览；同时兼容旧版 IconMap 图标。
- **NavHub 风格 Footer**：第一行版权/站点/作者，第二行公开社交链接 +（仅管理员）`Settings` + `Login` / `Exit`；8px 紧凑留白、85% 渐隐分割线、居中下划线动画、高对比柔和白/沉稳黑配色，默认使用在线 Orbitron 英文数字 + Noto Sans SC 中文。

## 🚀 快速开始

环境要求：Node.js >= 18（CI 使用 Node 20）、npm。

```bash
npm install        # 安装依赖
npm run dev        # 开发模式
npm run type-check # 仅做类型检查
npm run build      # 类型检查 + 生产构建到 dist/
npm run preview    # 本地预览构建结果
```

不配置任何环境变量时站点照常运行：Footer 不显示登录入口，卡片使用 `src/data/siteLinks.json` 内置数据。

## 📁 项目结构

```
HomePage/
├── .env.example                 # 前端公开环境变量示例（复制为 .env.local / .env.production.local）
├── .github/workflows/pages.yml  # 类型检查/构建 → 部署 Web 分支 → Release
├── cloudflare-worker/           # 独立 OAuth Worker（换取 token + 管理员白名单）
│   ├── index.js / wrangler.toml / README.md
├── public/
│   ├── CNAME                    # GitHub Pages 自定义域名（默认 gw124.com）
│   ├── .nojekyll
│   ├── favicon.svg
│   └── fonts/                   # 字体文件（brand.ttf 等）
├── src/
│   ├── App.vue
│   ├── main.ts                  # 入口、字体加载、恢复登录、读取已发布卡片
│   ├── config.ts                # 站点配置（标题/品牌/文案/页脚/字体）
│   ├── IconMap.ts               # 可用的 Font Awesome 图标映射
│   ├── env.d.ts                 # Vite / 字体清单 / 环境变量类型
│   ├── style.css                # 全局样式、主题变量、响应式排版
│   ├── data/
│   │   ├── siteLinks.json       # 卡片内置默认值 / 网络失败兜底
│   │   └── socialLinks.json     # Footer 第二行公开社交链接（只读、随构建打包）
│   ├── services/
│   │   ├── auth.ts              # GitHub OAuth 登录、state 校验、token 续期、管理员判定
│   │   ├── cards.ts             # 公开/私密 Gist 读取与发布、可见范围、校验、缓存
│   │   ├── footerSettings.ts    # Footer 第一行/第二行链接设置、校验与默认值
│   │   ├── faviconSettings.ts   # 浏览器标签页图标链接校验、默认值与运行时替换
│   ├── utils/
│   │   ├── xicons.ts            # NavHub 同款内置 xicon 图标库（224 个 + 中文搜索别名）
│   │   ├── cardIcons.ts         # 图标解析/搜索（兼容旧 IconMap，Footer 也复用）
│   │   └── fontSettings.ts      # NavHub 同款全站在线字体预设/直链加载/校验
│   └── components/
│       ├── HeaderBar.vue        # 品牌标识 + 主题切换
│       ├── IntroBlock.vue       # 首页介绍
│       ├── LinksBlock.vue       # 链接卡片分页 / 拖拽 / 滚轮
│       ├── FooterBar.vue        # 版权、社交链接、Settings / Login / Exit
│       ├── AdminPanel.vue       # 主页设置面板：卡片管理 / Footer 设置 / 字体设置 / 站点设置
│       ├── FontRegionEditor.vue # 字体区域编辑器（预设下拉 + 自定义输入 + 即时预览）
│       └── IconPicker.vue       # xicon 图标选择弹窗（搜索 + 预览）
├── index.html
├── package.json / package-lock.json
├── tsconfig.json / tsconfig.node.json
└── vite.config.ts
```

## ⚙️ 配置说明

### 站点配置 `src/config.ts`

所有可配置项都有类型注解和注释，主要包括：

- `PAGE_TITLE`、`HEADER_BRAND`、`INTRO_TITLE`、`INTRO_SUBTITLE`
- `SITE_FOUNDED_DATE`、`FOOTER_SITE`、`FOOTER_SITE_URL`、`FOOTER_SOCIAL_ENABLED`
- `GLOBAL_FONT` 及各模块专用字体：`HEADER_FONT`、`INTRO_TITLE_FONT`、`INTRO_SUBTITLE_FONT`、`FOOTER_SITE_FONT`、`FOOTER_LINKS_FONT`、`FOOTER_COPYRIGHT_FONT`、`FOOTER_SOCIAL_FONT`

`HEADER_BRAND` 格式：

- `'Pushed|人生寂寞，知己难求。'`：前半部分是图标名，后半部分是文字；图标名不区分大小写。
- `'Wen Home'`：没有 `|`，整段作为文字，不显示图标。

`SITE_FOUNDED_DATE` 支持 `'2025'`、`'2025-10-01'`、`'2025/10/01'`，只比较年份：建站当年显示单年，之后显示 `建站年份-当前年份`。

> 修改 `PAGE_TITLE` 等页面级文案后，`document.title` 会在运行时更新；`index.html` 里的 `<title>` 和 description 是未执行 JS / 搜索引擎抓取时的静态回退，建议同步修改。

### 链接数据

- **线上公开卡片（所有访客可见）**：管理员在 `Settings` 面板编辑并发布到公开 Gist 的 `homepage-cards.json`。这里只包含 `visibility: public` 的卡片，页面启动时匿名读取；读取成功会写入本机缓存加速下次打开。
- **仅管理员可见卡片**：勾选后 `visibility: admin`，只写入描述为 `HomePage Private Cards` 的 secret Gist（`homepage-cards-private.json`）。访客没有 token，既发现不了也读取不到；管理员登录后首页和管理面板会额外加载并显示这些卡片。
- **内置默认 / 兜底**：`src/data/siteLinks.json`。Gist 尚未创建、网络异常或数据非法时使用。
- **Footer 设置**：第一行网站文本/链接、第二行显示开关与链接列表（名称/URL/图标/显示状态/顺序）随公开文档的 `footer` 字段发布；`src/data/socialLinks.json` 只是首次默认值。

站点卡片结构：

```json
[
  {
    "icon": "Blog",
    "name": "博客",
    "description": "个人博客，分享美好生活。",
    "link": "https://blog.gw124.com/",
    "visibility": "public"
  }
]
```

内置默认 `src/data/siteLinks.json` 可以省略 `visibility`（默认按 `public` 处理）。`icon` 可填 `src/utils/xicons.ts` 中的任意 xicon 名称（也兼容 `xicon:图标名` 前缀和旧 `IconMap.ts` 里的图标名），找不到时回退 `Link`；社交链接回退 `Envelope`。每页卡片数量由窗口宽度决定：≤480px 为 1 列 3 张，481–768px 为 2 列 4 张，>768px 为 3 列 6 张；窗口缩放或设备旋转后实时更新并尽量停留在原来的那一批链接。

在线发布时会校验：名称必填且 ≤100 字、描述 ≤300 字、图标名 ≤100 字、链接必须是完整的 `http://` 或 `https://` 地址且不含账号密码、可见范围只能是 `public` / `admin`、最多 100 张卡片。任何一张不合法都会整体拒绝发布。

> 隐私边界：`admin` 卡片不进入公开 Gist、匿名 API 和前端缓存，访客页面拿不到；但 GitHub 的 secret Gist 属于“不公开列出”，并不是端到端加密存储，拿到链接且未登录 GitHub 的极少数情况下仍可能被读取。请不要把密码、Token 等高敏凭据写进卡片。

### 管理员登录与在线发布卡片

此功能需要三类公开配置（前端）和两个外部资源（GitHub OAuth App、Cloudflare Worker）。前端变量示例见 `.env.example`，Worker 部署详见 [`cloudflare-worker/README.md`](./cloudflare-worker/README.md)。

**数据流：**

1. 管理员点击 Footer 的 `Login` → GitHub OAuth 授权。
2. 浏览器把授权码交给 Cloudflare Worker，由 Worker 用服务端 Secret 换 token 并校验 GitHub 用户名在 `ADMIN_USERS` 白名单中。
3. 登录后 Footer 出现 `Settings` / `Exit`；`Settings` 面板包含「卡片管理 / Footer 设置 / 字体设置 / 站点设置」四个标签页，修改后统一点击「保存并发布」。
4. 前端按可见范围拆分：`public` 卡片写入固定 **public Gist**（描述 `HomePage Public Cards`、文件 `homepage-cards.json`），同一文档还保存 `footer`（Footer 文案、显示开关、第二行链接）、`fonts`（站点标题栏、顶部主标题、副标题、卡片、底部信息五组字体设置及各自的专用字体开关）与 `favicon`（浏览器标签页图标链接）；完整列表（含 `admin` 卡片）写入 **secret Gist**（描述 `HomePage Private Cards`、文件 `homepage-cards-private.json`）。公开 Gist 永远不包含 `visibility=admin` 的卡片。
5. 第一次保存自动创建对应 Gist，之后始终 PATCH 同一个 Gist。保存后校验公开匿名读取和私密 token 读取都已拿到新版本，才提示成功并更新当前页面。
6. 任意访客打开站点时匿名读取公开 Gist，**不需要登录、不读取管理员的 localStorage**。localStorage 仅保存管理员自己的 token 与已发布的公开缓存，不缓存私密卡片。管理员退出后内存中的私密卡片立即清除，首页回到公开视图。

> Gist 是公开的，只放本来就要展示的卡片链接；不要在里面放私密网址或凭据。`gist` scope 允许管理该 GitHub 账号的 Gist，token 保存在管理员浏览器 localStorage 中；请勿在站点引入不可信第三方脚本。

**前端环境变量（公开值）：**

| 变量 | 说明 |
| --- | --- |
| `VITE_OAUTH_CLIENT_ID` | GitHub OAuth App Client ID；留空则不启用登录 |
| `VITE_OAUTH_WORKER_URL` | Cloudflare Worker 地址，例如 `https://homepage-oauth.xxx.workers.dev` |
| `VITE_OAUTH_REDIRECT_URI` | OAuth 回调地址，必须与 OAuth App 的 Authorization callback URL 完全一致；留空取当前站点地址 |
| `VITE_ADMIN_GITHUB_USER` | 显示设置入口的管理员 GitHub 用户名，默认 `GWen124`（需与 Worker `ADMIN_USERS` 一致） |
| `VITE_CARDS_GIST_OWNER` | 公开 Gist 拥有者用户名，默认同管理员用户名 |
| `VITE_CARDS_GIST_ID` | 可选。首次保存后得到的固定 Gist ID；配置后访客直接读取它，不再调用匿名发现接口 |

`GITHUB_CLIENT_SECRET` 只保存在 Cloudflare Worker Secret 中，绝不能写进前端环境变量或仓库。

### 添加新图标

- **卡片图标**：使用 `Settings → 图标（xicon）` 弹出选择器，内置 224 个 NavHub 同源 xicon 图标，支持中文别名搜索（如「首页」「邮箱」「音乐」「火箭」「设置」）和英文名搜索。图标数据/中文别名维护在 `src/utils/xicons.ts`，卡片图标解析和旧 `siteIcon` 兼容在 `src/utils/cardIcons.ts`。若要在库中新增图标，按 `xicons.ts` 现有写法从 `@vicons/fa` 导入并登记到 `xiconMap`、导出列表及搜索别名。
- **品牌/页眉图标**：仍可在 `src/IconMap.ts` 的 `siteIcon` 中登记，供 `HEADER_BRAND` 使用；`IconMap.ts` 中不在 xicon 库里的旧图标也会作为卡片图标的兼容选项出现。

### Footer 设置（后台 → Footer 设置）

样式与配置项参照 NavHub，设置随公开 Gist 对所有访客生效：

- **Footer 信息**：修改第一行网站文本与网站链接；`Powered by Wen` 作者信息固定不可修改。
- **第二行链接**：与 NavHub 相同的卡片式管理，可显示/隐藏、上移/下移、删除、新增；每条可设置名称、URL、图标（复用内置 224 个 xicon 图标选择器）。
- **第二行显示开关**：关闭后只隐藏公开社交链接；`Login` / `Settings` / `Exit` 入口始终保留，避免管理员把自己锁在设置外。
- **视觉**：按 NavHub `app-footer / footer-content / footer-second-line / footer-link` 样式实现——0.9rem 版权行、16px 链接行、半粗站点/作者链接、居中展开下划线、细线渐变分割、8px 上下留白；深色用 `#f1f5f9`，浅色用 `#1e293b`。

### 全站字体设置（后台 → 字体设置）

参照 NavHub 的在线字体配置方式，只保留 HomePage 实际存在的区域。每个区域都有「中文 / 英文数字」两个在线字体输入：可从下拉菜单选择 Google Fonts 在线预设，也可以直接在文本框填自定义字体名或链接；同时每个区域右侧都有独立的「**使用专用字体（不采用自定义在线字体）**」开关。**没有侧边栏设置**。

| 设置区域 | 勾选开关时（不采用在线字体） | 未勾选时（在线/自定义字体） | 默认开关 |
| --- | --- | --- | --- |
| 站点标题栏字体（`fonts.brand`） | 左上角站点标题「人生寂寞，知己难求。」及图标旁文字使用 `SITE_CONFIG.HEADER_FONT` | 左上角标题独立使用在线字体（默认 Noto Sans SC + Orbitron） | 未勾选（可自由调整） |
| 顶部主标题字体（`fonts.header`） | 首页大标题使用 `SITE_CONFIG.INTRO_TITLE_FONT`，即专门配置的 `brand.ttf` | 在线字体仅应用于主标题 | **已勾选**（恢复主标题专用字体） |
| 副标题字体（`fonts.subtitle`） | 主标题下方小字使用 `SITE_CONFIG.INTRO_SUBTITLE_FONT` | 独立使用副标题自己的中英文在线字体 | 未勾选（Noto Sans SC + Orbitron） |
| 卡片字体（`fonts.cards`） | 使用 `GLOBAL_FONT` / 系统全局字体 | 卡片名称与描述统一使用所选在线字体 | 未勾选（Noto Sans SC + Orbitron） |
| 底部信息字体（`fonts.footer`） | 使用 `SITE_CONFIG` 的 `FOOTER_*_FONT` 专用字体（默认 `brand`） | Footer 第一行与第二行全部文字使用所选在线字体 | 未勾选（Noto Sans SC + Orbitron） |

开关状态随区域字体配置一起保存在公开 Gist `fonts.<region>.useDedicated`。勾选后该区域的在线下拉框和输入框会禁用（配置值仍保留，取消勾选即可继续使用）；预览框立即切换为该区域的专用字体。

字体规则：

1. **英文/数字字体置前**（默认 Orbitron，仅覆盖 Latin/数字字符集），中文自动回退到中文/主字体（默认 Noto Sans SC 在线可变字体），再回退系统中文字体栈，因此中英文可混排。
2. **预设快速选择**：中文可选 Noto Sans SC / ZCOOL QingKe HuangYou / Ma Shan Zheng / LXGW WenKai TC；英文数字可选 Orbitron / Inter / Roboto / JetBrains Mono / Montserrat / Poppins。选预设会自动联网加载 Google Fonts，无需上传文件。
3. **自定义输入**：可填本机已安装字体名、完整 Google Fonts CSS 链接（`https://fonts.googleapis.com/css2?...`），或 `.ttf` / `.woff` / `.woff2` / `.otf` 字体文件直链（运行时用 FontFace 加载）。字体配置经过字符白名单校验，拒绝引号/分号/大括号等可能注入 CSS 的内容。
4. **立即预览字体**：面板顶部按钮，只在当前浏览器临时应用草稿字体方便查看；不会提前影响访客。关闭/撤销会恢复已发布字体，点击「保存并发布」后写入公开 Gist 的 `fonts` 字段。
5. 默认字体在 `index.html` 预连接并加载 Orbitron + Noto Sans SC；已发布设置变化时动态加载所选 Google Fonts。若 `fonts.googleapis.com` 无法访问会自动回退系统字体，不影响页面使用。主标题专用字体 `brand.ttf` 仍由 `public/fonts/` 清单与 `initializeFonts()` 加载。
6. 对应的 CSS 变量：`--header-font-family`（左上角站点标题栏）、`--intro-title-resolved-font`（首页主标题）、`--subtitle-font-family`、`--card-font-family`、`--footer-font-family`，由 `src/main.ts` 监听并调用 `applySiteFonts()` 统一应用。
7. **旧文档兼容**：升级前已发布的 `fonts` 没有 `brand` 时，站点标题栏沿用旧 `header` 的在线字体和开关（旧 `header.useDedicated=true` 时标题栏继续使用 `HEADER_FONT`）；更早只有 `header / cards / footer` 的文档读取时 `header.useDedicated` 自动补 `true` 恢复主标题的专用 `brand.ttf`，`subtitle` 自动继承旧 `header` 的在线字体配置；`cards/footer` 默认不启用专用字体。

> `src/config.ts` 的 `HEADER_FONT`、`INTRO_TITLE_FONT`、`INTRO_SUBTITLE_FONT`、`FOOTER_*_FONT`、`GLOBAL_FONT` 与 `public/fonts/` 自托管字体作为专用字体/底层回退保留。后台每个区域的「使用专用字体」开关决定该区域是采用这些原有专用字体，还是采用右侧的自定义在线字体。日常改字体请使用后台设置。

### 站点设置 → 浏览器标签页图标（Favicon）

- 控制浏览器标签页、收藏夹中显示的站点图标；该功能对应 `index.html` 的 `<link rel="icon">`。
- 在输入框填写图标**图片直链**后点击「保存并发布」，写入公开 Gist 的 `favicon` 字段，与其他公开设置一起同步给所有访客。
- 支持 `https://`、`http://` 图片地址，以及 `/icons/my-site.png` 这样的站内绝对路径；为安全起见不接受 `javascript:`、`data:` 等协议或带空白的非法链接。
- 留空或点击「恢复默认图标」后保存，会恢复为仓库内置的 `/favicon.svg`。
- 管理面板提供即时图标预览；保存成功或访客读取到公开配置后，`main.ts` 监听到 `cardsState.favicon` 变化会调用 `applySiteFavicon()` 动态替换 `<link rel="icon">`。
- 旧版公开文档 / 缓存没有 `favicon` 字段时自动使用默认 `/favicon.svg`。

### 主题定制

颜色变量在 `src/style.css` 的 `:root` 与 `.dark` 中，浅色为纯白底/白卡片/黑灰文字，深色为纯黑底/深灰卡片/白灰文字：`--bg-color`、`--text-color`、`--text-muted`、`--border-color`、`--card-bg`、`--card-border`、`--shadow`、`--shadow-hover`，以及主页大卡片专用变量 `--link-card-bg`、`--link-card-bg-hover`、`--link-card-border`、`--link-card-border-hover`、`--link-card-shadow`、`--link-card-shadow-hover`。后台字体开关等控件复用的 `--accent`、`--accent-strong`、`--accent-soft`、`--accent-border`、`--accent-contrast` 均只映射黑白灰，不包含任何彩色。主题选择保存在 `localStorage` 的 `theme-mode`（`light` / `dark` / `auto`）。

## 📦 部署

`.github/workflows/pages.yml` 在 push 到 `main` 或手动触发时：

1. `npm ci` → `npm run build`（含类型检查）→ 上传 `dist/` 产物；
2. 部署 job 将**纯构建产物**整体替换到 `Web` 分支根目录并提交（不包含源码、`node_modules` 或重复的 `dist/` 目录）；
3. 发布 job 用同一份产物创建 `homepage-v<run_number>.zip` 并发布 GitHub Release（自动生成发布说明）。

首次使用需在仓库 `Settings → Pages` 选择 `Deploy from a branch`，分支选 `Web`、目录选 `/ (root)`。

**启用线上管理员功能：**

1. 按 [`cloudflare-worker/README.md`](./cloudflare-worker/README.md) 创建 GitHub OAuth App、部署 Worker，并配置 `GITHUB_CLIENT_SECRET`、`ADMIN_USERS`、`ALLOWED_ORIGINS`。
2. 在 GitHub 仓库 `Settings → Secrets and variables → Actions → Variables` 新建与 `.env.example` 同名的公开变量（`VITE_OAUTH_CLIENT_ID`、`VITE_OAUTH_WORKER_URL`、`VITE_OAUTH_REDIRECT_URI`、`VITE_ADMIN_GITHUB_USER`、`VITE_CARDS_GIST_OWNER`，`VITE_CARDS_GIST_ID` 可留到首次发布后再补）。Workflow 构建时会读取这些 Variables。
3. push 到 `main`，等待构建部署完成。Footer 应出现 `Login`。
4. 用管理员 GitHub 账号登录 → `Settings` → 添加/修改卡片 → `保存并发布`。首次保存自动创建公开 Gist；之后把它的 ID 填入 `VITE_CARDS_GIST_ID` 并重新运行部署可让访客少调用一次匿名发现接口。
5. 用无痕窗口（不登录）打开站点验证看到最新卡片。

- 本地开发也可以复制 `.env.example` 为 `.env.local` 填写，`npm run build` 时会打包进去（仅公开值）。
- `public/CNAME` 默认是 `gw124.com`，使用自己的域名请修改它；如果使用 `https://<user>.github.io/<repo>/` 项目页，请删除 `public/CNAME`，并用 `BASE_PATH=/<repo>/ npm run build` 构建（或在 workflow 的构建步骤设置 `BASE_PATH`）。
- `public/.nojekyll` 会随构建复制到 `Web` 分支。
- 本地手动部署：`npm run build` 后将 `dist/` 内容上传到静态服务器即可（构建时注入的环境变量会一起打包）。

## 🔧 技术栈

- Vue 3（Composition API + `<script setup>`）
- TypeScript 5.9 + vue-tsc
- Vite 5
- `@vicons/fa` / `@vicons/utils`
- CSS 变量 + Grid/Flex
- Cloudflare Workers（仅 OAuth token 交换/续期/白名单）
- GitHub Gist API（公开卡片存储）

## 📄 许可证

[MIT](./LICENSE)
