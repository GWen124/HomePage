# HomePage GitHub OAuth Worker 部署说明

这个 Worker 只做三件事：用服务端密钥把 GitHub 授权码换成 token、校验 GitHub 用户名是否在管理员白名单、续期 token。它**不保存卡片**，不提供游客/注册/多用户功能；卡片由登录后的管理员写入 GitHub：公开卡片进 public Gist（所有访客匿名读取），勾选「仅管理员可见」的卡片只进不公开列出的 secret Gist（访客页面不会请求或展示）。Worker 不需要为私密卡片增加任何变量或存储。

## 1. 创建 GitHub OAuth App

GitHub → `Settings → Developer settings → OAuth Apps → New OAuth App`：

| 字段 | 线上值示例 | 说明 |
| --- | --- | --- |
| Application name | `HomePage Admin` | 任意 |
| Homepage URL | `https://gw124.com/` | 站点地址 |
| Authorization callback URL | `https://gw124.com/` | **必须与前端 `VITE_OAUTH_REDIRECT_URI` 完全一致**；填站点根地址，不是 Worker 地址 |

记下 `Client ID`，再生成一个 `Client secret`。Secret 只配置到 Cloudflare，不要写进前端 `.env` 或提交到 Git。

> 本地开发 `http://localhost:5173/` 的回调与线上不同，建议再建一个仅用于本地的 OAuth App，或在本地不启用登录/设置。

## 2. 部署 Worker

需要 Cloudflare 账号及 Wrangler 登录（`npx wrangler login`）。在项目根目录：

```bash
cd cloudflare-worker
npx wrangler deploy
npx wrangler secret put GITHUB_CLIENT_SECRET
```

在 Cloudflare Dashboard → 对应 Worker → `Settings → Variables and Secrets` 配置普通变量（也可以在 `wrangler.toml` 的 `[vars]` 中填写后重新部署）：

| 变量 | 示例 | 说明 |
| --- | --- | --- |
| `GITHUB_CLIENT_ID` | `Ov23...` | 与前端 `VITE_OAUTH_CLIENT_ID` 一致 |
| `GITHUB_CLIENT_SECRET` | —— | **Secret**，绝不进前端 |
| `ALLOWED_ORIGINS` | `https://gw124.com,http://localhost:5173` | 精确 Origin，带协议、不带结尾 `/` |
| `ADMIN_USERS` | `GWen124` | 唯一允许登录的后台管理员 GitHub 用户名（逗号分隔可多个） |

不需要 KV、D1、Durable Objects。Worker 免费额度足够个人站点使用。

部署后访问 `https://<你的-worker>.workers.dev/health` 应返回 `{"status":"ok"}`（该接口只表示 Worker 在运行，不检查密钥）。

## 3. 配置前端环境变量

在项目根目录创建 `.env.local`（本地）或 `.env.production.local`（线上构建用，已被 `.gitignore` 忽略）：

```dotenv
VITE_OAUTH_CLIENT_ID=你的 OAuth App Client ID
VITE_OAUTH_WORKER_URL=https://homepage-oauth.<你的子域>.workers.dev
VITE_OAUTH_REDIRECT_URI=https://gw124.com/
VITE_ADMIN_GITHUB_USER=GWen124

# 可选：公开 Gist 的拥有者，默认取管理员用户名
VITE_CARDS_GIST_OWNER=GWen124
# 可选：首次保存后可在 Gist 地址栏看到 ID，填这里可让访客少调用一次发现接口
VITE_CARDS_GIST_ID=
```

这些 `VITE_` 变量都会进入前端构建产物，只能放公开值（Client ID、Worker URL、站点地址、用户名）。**不要放 `GITHUB_CLIENT_SECRET`。**

重新 `npm run build` 并部署后，Footer 第二行会出现 `Login`。

## 4. 首次发布卡片

1. 打开站点，点击 Footer 的 `Login`，使用 `ADMIN_USERS` 中的 GitHub 账号授权。
2. 登录成功后 Footer 出现 `Settings` 与 `Exit`，点击 `Settings`。
3. 添加/修改/删除/排序卡片，点击「保存并发布」。
4. 第一次保存会自动创建一个 **public Gist**：描述为 `HomePage Public Cards`，文件为 `homepage-cards.json`，其中只包含公开卡片。之后每次保存都 PATCH 同一个 Gist（ID 保持不变）。
5. 如果有勾选「仅管理员可见」的卡片，会另外创建/更新一个 **secret Gist**：描述为 `HomePage Private Cards`，文件为 `homepage-cards-private.json`，保存完整列表（公开 + 仅管理员）。这些卡片绝不会写入 public Gist；管理员登录后才会用 token 发现并加载它，退出后从页面内存清除。GitHub secret Gist 不是加密保险箱，不要存放密码/Token。
6. 面板会先用访客使用的 raw 地址 + 匿名 Gist API 校验公开版本可读，并用管理员 token 校验私密版本；都通过才提示发布成功。

此时**任何访客**（未登录、无痕窗口、其他设备）刷新站点都只能读取公开 Gist，看不到仅管理员卡片。仓库内置的 `src/data/siteLinks.json` 只是 Gist 尚未创建/网络异常时的兜底。

## 5. 排查

| 现象 | 检查 |
| --- | --- |
| Footer 没有 Login | 构建时是否设置了 `VITE_OAUTH_CLIENT_ID` 与 `VITE_OAUTH_WORKER_URL`，改完是否重新构建 |
| 登录后提示不在白名单 | `ADMIN_USERS` 是否为 GitHub 用户名（不是昵称），前端 `VITE_ADMIN_GITHUB_USER` 是否一致 |
| 浏览器 CORS 错误 | `ALLOWED_ORIGINS` 是否包含当前页面完整 Origin，带协议、无路径、无结尾 `/` |
| 登录跳转 `redirect_uri` 错误 | OAuth App 的 Authorization callback URL 与前端 `VITE_OAUTH_REDIRECT_URI` 必须一致 |
| 提示不是公开 Gist | 不要手工把 `VITE_CARDS_GIST_ID` 指向 secret Gist；清空该配置重新保存会自动创建公开 Gist |
| 修改成功但访客看不到 | 确认提示「发布成功」；在无痕窗口刷新；确认 `VITE_CARDS_GIST_OWNER` 是发布者用户名；不要只在 localStorage 里看 |
