import { SITE_CONFIG } from '../config';
import socialLinksData from '../data/socialLinks.json';

export interface FooterLinkItem {
  name: string;
  url: string;
  icon: string;
  /** false = 在主页 Footer 隐藏，但仍保留在后台列表中 */
  enabled: boolean;
}

export interface FooterSettings {
  /** 第一行网站显示文本 */
  websiteText: string;
  /** 第一行网站链接 */
  websiteUrl: string;
  /** 是否显示 Footer 第二行的公开链接；管理员登录/Settings 入口不受此开关影响 */
  secondLineEnabled: boolean;
  links: FooterLinkItem[];
}

export class FooterValidationError extends Error {
  issues: string[];

  constructor(issues: string[]) {
    super(issues.join('；'));
    this.name = 'FooterValidationError';
    this.issues = issues;
  }
}

export const bundledFooterSettings: Readonly<FooterSettings> = Object.freeze({
  websiteText: SITE_CONFIG.FOOTER_SITE,
  websiteUrl: SITE_CONFIG.FOOTER_SITE_URL,
  secondLineEnabled: SITE_CONFIG.FOOTER_SOCIAL_ENABLED,
  links: Object.freeze(
    (socialLinksData as Array<{ name: string; icon: string; url: string }>).map((item) =>
      Object.freeze({ name: item.name, url: item.url, icon: item.icon, enabled: true })
    )
  ) as unknown as FooterLinkItem[]
});

export function cloneFooterSettings(value: FooterSettings): FooterSettings {
  return { ...value, links: value.links.map((link) => ({ ...link })) };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function isAllowedFooterUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    if (!['http:', 'https:', 'mailto:'].includes(parsed.protocol)) return false;
    if ((parsed.protocol === 'http:' || parsed.protocol === 'https:') && (parsed.username || parsed.password)) return false;
    return true;
  } catch {
    return false;
  }
}

/** 校验并规范化 Footer 设置；任何一项不合法都整体拒绝，避免发布半截数据 */
export function validateAndNormalizeFooterSettings(input: unknown): FooterSettings {
  if (!isRecord(input)) throw new FooterValidationError(['Footer 设置格式无效']);

  const issues: string[] = [];

  const websiteText = typeof input.websiteText === 'string' ? input.websiteText.trim() : '';
  const websiteUrl = typeof input.websiteUrl === 'string' ? input.websiteUrl.trim() : '';
  if (!websiteText) issues.push('Footer：网站文本不能为空');
  else if (websiteText.length > 100) issues.push('Footer：网站文本不能超过 100 个字符');
  if (!websiteUrl) issues.push('Footer：网站链接不能为空');
  else if (websiteUrl.length > 2048) issues.push('Footer：网站链接过长');
  else {
    try {
      const parsed = new URL(websiteUrl);
      if ((parsed.protocol !== 'http:' && parsed.protocol !== 'https:') || parsed.username || parsed.password) {
        issues.push('Footer：网站链接必须是有效的 http:// 或 https:// 地址');
      }
    } catch {
      issues.push('Footer：网站链接不是有效的完整链接');
    }
  }

  if (typeof input.secondLineEnabled !== 'boolean') {
    issues.push('Footer：第二行显示开关必须是布尔值');
  }

  const links: FooterLinkItem[] = [];
  if (!Array.isArray(input.links)) {
    issues.push('Footer：链接列表必须是数组');
  } else if (input.links.length > 50) {
    issues.push('Footer：第二行链接最多 50 个');
  } else {
    input.links.forEach((raw, index) => {
      const label = `Footer 第 ${index + 1} 个链接`;
      if (!isRecord(raw)) {
        issues.push(`${label}：格式无效`);
        return;
      }
      const name = typeof raw.name === 'string' ? raw.name.trim() : '';
      const url = typeof raw.url === 'string' ? raw.url.trim() : '';
      const icon = typeof raw.icon === 'string' ? raw.icon.trim() : '';
      const enabled = typeof raw.enabled === 'undefined' ? true : raw.enabled;

      if (!name) issues.push(`${label}：名称不能为空`);
      else if (name.length > 100) issues.push(`${label}：名称不能超过 100 个字符`);
      if (!url) issues.push(`${label}：URL 不能为空`);
      else if (url.length > 2048) issues.push(`${label}：URL 过长`);
      else if (!isAllowedFooterUrl(url)) issues.push(`${label}：URL 只允许 http://、https:// 或 mailto:`);
      if (icon.length > 100) issues.push(`${label}：图标名不能超过 100 个字符`);
      if (typeof enabled !== 'boolean') issues.push(`${label}：显示开关必须是布尔值`);

      if (typeof enabled === 'boolean') links.push({ name, url, icon, enabled });
    });
  }

  if (issues.length > 0) throw new FooterValidationError(issues);

  return {
    websiteText,
    websiteUrl,
    secondLineEnabled: input.secondLineEnabled as boolean,
    links
  };
}
