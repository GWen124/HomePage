/** 浏览器标签页图标（Favicon）配置与运行时应用 */

export const DEFAULT_SITE_FAVICON = '/favicon.svg';
export const MAX_FAVICON_URL_LENGTH = 2048;

export class FaviconValidationError extends Error {
  issues: string[];

  constructor(issues: string[]) {
    super(issues.join('；'));
    this.name = 'FaviconValidationError';
    this.issues = issues;
  }
}

/**
 * 校验并规范化 favicon 链接：
 * - 空字符串 / 纯空白 = 恢复默认 /favicon.svg
 * - 允许 http:// 或 https:// 图片直链
 * - 允许以单个 / 开头的站内路径（例如 /icons/my-site.png）
 * 仅用于 <link rel="icon"> 的 href，不接受 javascript:、data: 等协议。
 */
export function validateAndNormalizeFavicon(input: unknown): string {
  if (typeof input !== 'string') {
    throw new FaviconValidationError(['浏览器标签页图标链接必须是文本']);
  }
  const value = input.trim();
  if (!value) return DEFAULT_SITE_FAVICON;
  if (value.length > MAX_FAVICON_URL_LENGTH) {
    throw new FaviconValidationError([`浏览器标签页图标链接不能超过 ${MAX_FAVICON_URL_LENGTH} 个字符`]);
  }
  if (/[\u0000-\u001f\u007f\s]/.test(value)) {
    throw new FaviconValidationError(['浏览器标签页图标链接不能包含空格或控制字符']);
  }

  // 站内绝对路径（禁止 //host 协议相对形式，确保仍在本站）
  if (value.startsWith('/') && !value.startsWith('//')) {
    return value;
  }

  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new FaviconValidationError(['请输入有效的图片链接，例如 https://example.com/favicon.ico，或留空恢复默认图标']);
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new FaviconValidationError(['图标链接仅支持 http:// 或 https:// 图片地址']);
  }
  return parsed.href;
}

/**
 * 立即替换页面 head 中的 favicon。浏览器标签页、收藏夹会加载新的图片；
 * 发布后由 main.ts 的 watch 自动调用，管理面板保存成功也会经 cardsState 触发。
 */
export function applySiteFavicon(input: string): void {
  if (typeof document === 'undefined') return;
  let href: string;
  try {
    href = validateAndNormalizeFavicon(input ?? DEFAULT_SITE_FAVICON);
  } catch {
    href = DEFAULT_SITE_FAVICON;
  }

  const head = document.head;
  head.querySelectorAll('link[rel~="icon"], link[rel="shortcut icon"]').forEach((node) => node.remove());

  const link = document.createElement('link');
  link.rel = 'icon';
  link.href = href;
  link.dataset.siteFavicon = 'dynamic';
  // 常见 SVG 明确声明类型，其他格式交给浏览器按响应头/内容嗅探（ICO/PNG/WebP 等均可）
  if (/\.svg(?:$|[?#])/i.test(href)) link.type = 'image/svg+xml';
  head.appendChild(link);
}
