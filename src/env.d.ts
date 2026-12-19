/// <reference types="vite/client" />

/**
 * 由 vite.config.ts 在构建/开发启动时生成：
 * public/fonts 下可用字体文件名（不含扩展名 → 实际文件名）的映射。
 */
declare const __FONT_MANIFEST__: Readonly<Record<string, string>>;

interface ImportMetaEnv {
  /** GitHub OAuth App Client ID（公开值，可打包进前端） */
  readonly VITE_OAUTH_CLIENT_ID?: string;
  /** Cloudflare OAuth Worker 地址（仅负责换取/刷新 token 与管理员白名单校验） */
  readonly VITE_OAUTH_WORKER_URL?: string;
  /** OAuth 回调地址，必须与 GitHub OAuth App 的 Authorization callback URL 一致；留空使用当前站点地址 */
  readonly VITE_OAUTH_REDIRECT_URI?: string;
  /** 唯一允许登录的后台管理员 GitHub 用户名，默认 GWen124 */
  readonly VITE_ADMIN_GITHUB_USER?: string;
  /** 公开 Gist 的拥有者（访客发现已发布卡片文件时使用），默认同管理员用户名 */
  readonly VITE_CARDS_GIST_OWNER?: string;
  /** 可选的固定公开 Gist ID；配置后访客直接读取该 Gist，不再调用发现接口 */
  readonly VITE_CARDS_GIST_ID?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
