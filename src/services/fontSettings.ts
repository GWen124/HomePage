/**
 * 全站字体设置（参照 NavHub ConfigPanel 的在线字体设置）
 *
 * 每个区域都有一对字体：
 * - fontA：中文字体优先
 * - fontB：英文/数字/符号优先（放在字体栈最前面；Orbitron 只覆盖 Latin/数字，中文自动回退 fontA）
 *
 * 支持三类取值：
 * 1. 内置预设名（自动加载 Google Fonts，例如 Orbitron / Noto Sans SC）
 * 2. 完整 Google Fonts CSS 链接（fonts.googleapis.com/css...）
 * 3. 自定义字体名，或 .ttf / .woff2 / .woff / .otf 字体文件直链
 */

export interface FontPairConfig {
  fontA: string;
  fontB: string;
}

export interface SiteFontSettings {
  /** 顶部主题：页眉品牌 + 首页主标题/副标题 */
  header: FontPairConfig;
  /** 卡片：主页所有卡片的名称与描述文字 */
  cards: FontPairConfig;
  /** 底部信息：Footer 两行全部文字 */
  footer: FontPairConfig;
}

export class FontValidationError extends Error {
  issues: string[];

  constructor(issues: string[]) {
    super(issues.join('；'));
    this.name = 'FontValidationError';
    this.issues = issues;
  }
}

export const CN_FONT_PRESETS = [
  { label: '思源黑体可变（Noto Sans SC，推荐）', value: 'Noto Sans SC' },
  { label: '站酷庆科黄油体（ZCOOL QingKe HuangYou）', value: 'ZCOOL QingKe HuangYou' },
  { label: '马善政楷体（Ma Shan Zheng）', value: 'Ma Shan Zheng' },
  { label: '霞鹜文楷（LXGW WenKai TC）', value: 'LXGW WenKai TC' },
  { label: '系统默认中文字体', value: '' }
] as const;

export const EN_FONT_PRESETS = [
  { label: 'Orbitron（科幻几何，推荐）', value: 'Orbitron' },
  { label: 'Inter（现代极简）', value: 'Inter' },
  { label: 'Roboto（通用耐看）', value: 'Roboto' },
  { label: 'JetBrains Mono（等宽科技）', value: 'JetBrains Mono' },
  { label: 'Montserrat（时尚几何）', value: 'Montserrat' },
  { label: 'Poppins（圆润清爽）', value: 'Poppins' },
  { label: '跟随中文字体 / 系统默认', value: '' }
] as const;

const GOOGLE_FONT_URLS: Record<string, string> = {
  'Noto Sans SC': 'https://fonts.googleapis.com/css2?family=Noto+Sans+SC:wght@100..900&display=swap',
  'ZCOOL QingKe HuangYou': 'https://fonts.googleapis.com/css2?family=ZCOOL+QingKe+HuangYou&display=swap',
  'Ma Shan Zheng': 'https://fonts.googleapis.com/css2?family=Ma+Shan+Zheng&display=swap',
  'LXGW WenKai TC': 'https://fonts.googleapis.com/css2?family=LXGW+WenKai+TC:wght@300;400;700&display=swap',
  Orbitron: 'https://fonts.googleapis.com/css2?family=Orbitron:wght@400..900&display=swap',
  Inter: 'https://fonts.googleapis.com/css2?family=Inter:wght@300..800&display=swap',
  Roboto: 'https://fonts.googleapis.com/css2?family=Roboto:wght@300;400;500;700&display=swap',
  'JetBrains Mono': 'https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;700&display=swap',
  Montserrat: 'https://fonts.googleapis.com/css2?family=Montserrat:wght@300..800&display=swap',
  Poppins: 'https://fonts.googleapis.com/css2?family=Poppins:wght@300;400;500;600;700&display=swap'
};

const SYSTEM_FALLBACK = [
  '"PingFang SC"',
  '"Hiragino Sans GB"',
  '"Microsoft YaHei"',
  'system-ui',
  '-apple-system',
  'BlinkMacSystemFont',
  'sans-serif'
];

export const bundledFontSettings: Readonly<SiteFontSettings> = Object.freeze({
  header: Object.freeze({ fontA: 'Noto Sans SC', fontB: 'Orbitron' }),
  cards: Object.freeze({ fontA: 'Noto Sans SC', fontB: 'Orbitron' }),
  footer: Object.freeze({ fontA: 'Noto Sans SC', fontB: 'Orbitron' })
});

export function cloneFontPair(value: FontPairConfig): FontPairConfig {
  return { fontA: value.fontA, fontB: value.fontB };
}

export function cloneSiteFonts(value: SiteFontSettings): SiteFontSettings {
  return {
    header: cloneFontPair(value.header),
    cards: cloneFontPair(value.cards),
    footer: cloneFontPair(value.footer)
  };
}

/** 下拉框快速选择：当前值不在预设中时显示 __custom__，保留下方自定义输入 */
export function matchFontPreset(
  value: string | undefined,
  presets: readonly { label: string; value: string }[]
): string {
  const val = (value || '').trim().toLowerCase();
  const matched = presets.find((preset) => preset.value.toLowerCase() === val);
  return matched ? matched.value : '__custom__';
}

function findPresetName(value: string): string | null {
  const lower = value.toLowerCase();
  return Object.keys(GOOGLE_FONT_URLS).find((name) => name.toLowerCase() === lower) || null;
}

function isGoogleCssUrl(value: string): boolean {
  if (!value.includes('fonts.googleapis.com/css')) return false;
  try {
    const url = new URL(value);
    return (url.protocol === 'https:' || url.protocol === 'http:') &&
      url.hostname === 'fonts.googleapis.com' &&
      url.pathname.startsWith('/css');
  } catch {
    return false;
  }
}

function isFontFileUrl(value: string): boolean {
  if (!/^https?:\/\/.+/i.test(value)) return false;
  try {
    const url = new URL(value);
    return (url.protocol === 'https:' || url.protocol === 'http:') &&
      /\.(ttf|woff2?|otf)(\?.*)?$/i.test(url.pathname + url.search);
  } catch {
    return false;
  }
}

function normalizeFontValue(raw: unknown, label: string, issues: string[]): string {
  if (typeof raw !== 'string') {
    issues.push(`${label}：必须是文本`);
    return '';
  }
  const value = raw.trim();
  if (!value) return '';
  if (value.length > 500) {
    issues.push(`${label}：字体名或链接过长`);
    return '';
  }

  const preset = findPresetName(value);
  if (preset) return preset;
  if (isGoogleCssUrl(value)) return value;
  if (/^https?:\/\//i.test(value)) {
    if (isFontFileUrl(value)) return value;
    issues.push(`${label}：字体链接只支持 Google Fonts CSS 或 .ttf/.woff/.woff2/.otf 字体文件直链`);
    return '';
  }
  // 自定义字体名：不允许引号/分号/大括号等破坏 CSS font-family 的字符
  if (/^[A-Za-z0-9\u3400-\u9fff _.\-]+$/.test(value)) return value;

  issues.push(`${label}：自定义字体名包含不支持的字符`);
  return '';
}

function normalizePair(raw: unknown, label: string, issues: string[]): FontPairConfig {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    issues.push(`${label}：字体配置格式无效`);
    return { fontA: '', fontB: '' };
  }
  const item = raw as Record<string, unknown>;
  return {
    fontA: normalizeFontValue(item.fontA, `${label}中文/主字体`, issues),
    fontB: normalizeFontValue(item.fontB, `${label}英文数字字体`, issues)
  };
}

/** 校验并规范化全部字体设置；非法值（含注入字符）整体拒绝 */
export function validateAndNormalizeFonts(input: unknown): SiteFontSettings {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new FontValidationError(['字体设置格式无效']);
  }
  const raw = input as Record<string, unknown>;
  const issues: string[] = [];

  // 新结构只有 header / cards / footer。兼容读取旧结构中 fonts.content.site（卡片名称）作为卡片字体；
  // 旧 content.category 与 sidebar 不再保留，HomePage 没有侧边栏，也不再把卡片拆成两套字体。
  let cardsInput: unknown = raw.cards;
  if (typeof cardsInput === 'undefined' && raw.content && typeof raw.content === 'object' && !Array.isArray(raw.content)) {
    const legacyContent = raw.content as Record<string, unknown>;
    cardsInput = legacyContent.site ?? legacyContent.category;
  }

  const normalized: SiteFontSettings = {
    header: normalizePair(raw.header, '顶部主题字体', issues),
    cards: normalizePair(cardsInput, '卡片字体', issues),
    footer: normalizePair(raw.footer, '底部信息 / Footer 字体', issues)
  };

  if (issues.length > 0) throw new FontValidationError(issues);
  return normalized;
}

function hashString(value: string): string {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

/** 与 NavHub 一致：Google Fonts CSS 取 family 名，字体文件直链生成 region-font-type 名称 */
export function getRuntimeFontName(fontPath: string, region: string, type: 'a' | 'b'): string {
  const value = (fontPath || '').trim();
  if (!value) return '';
  const preset = findPresetName(value);
  if (preset) return preset;

  if (isGoogleCssUrl(value)) {
    const match = value.match(/family=([^:&]+)/);
    if (match && match[1]) {
      try {
        return decodeURIComponent(match[1]).replace(/\+/g, ' ');
      } catch {
        return match[1].replace(/\+/g, ' ');
      }
    }
  }
  if (/^https?:\/\//i.test(value)) {
    return `${region}-font-${type}-${hashString(value)}`;
  }
  return value;
}

function quoteFontName(name: string): string {
  return `"${name.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

/** 生成区域字体栈：英文/数字字体置前，其次中文/主字体，最后系统中文字体回退 */
export function buildFontFamilyStack(fontA: string, fontB: string, region: string): string {
  const families: string[] = [];
  const nameB = getRuntimeFontName(fontB, region, 'b');
  const nameA = getRuntimeFontName(fontA, region, 'a');
  if (nameB) families.push(quoteFontName(nameB));
  if (nameA) families.push(quoteFontName(nameA));
  families.push(...SYSTEM_FALLBACK);
  return families.join(', ');
}

/* ------------------------------ 在线字体动态加载 ------------------------------ */

function hasFontStylesheet(key: string): boolean {
  return Array.from(document.querySelectorAll<HTMLLinkElement>('link[data-site-font]')).some((link) =>
    (link.dataset.siteFont || '').split('|').includes(key)
  );
}

function addFontStylesheet(key: string, href: string) {
  if (hasFontStylesheet(key)) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = href;
  link.dataset.siteFont = key;
  document.head.appendChild(link);
}

const fontFaceLoads = new Map<string, Promise<void>>();

function loadFontFace(family: string, url: string) {
  if (!family || fontFaceLoads.has(family)) return;
  const task = (async () => {
    try {
      const face = new FontFace(family, `url("${url.replace(/"/g, '%22')}")`);
      await face.load();
      document.fonts.add(face);
    } catch (error) {
      console.warn(`[fonts] 字体文件加载失败：${family}`, error);
    }
  })();
  fontFaceLoads.set(family, task);
}

function ensureFontLoaded(fontPath: string, region: string, type: 'a' | 'b') {
  const value = (fontPath || '').trim();
  if (!value || typeof document === 'undefined') return;
  const preset = findPresetName(value);
  if (preset) {
    addFontStylesheet(preset, GOOGLE_FONT_URLS[preset]!);
    return;
  }
  if (isGoogleCssUrl(value)) {
    addFontStylesheet(`url:${value}`, value);
    return;
  }
  if (isFontFileUrl(value)) {
    loadFontFace(getRuntimeFontName(value, region, type), value);
  }
  // 其他自定义字体名：假定为已安装/系统字体，直接写入 font-family
}

export function preloadSiteFonts(fonts: SiteFontSettings) {
  if (typeof document === 'undefined') return;
  ensureFontLoaded(fonts.header.fontA, 'header', 'a');
  ensureFontLoaded(fonts.header.fontB, 'header', 'b');
  ensureFontLoaded(fonts.cards.fontA, 'cards', 'a');
  ensureFontLoaded(fonts.cards.fontB, 'cards', 'b');
  ensureFontLoaded(fonts.footer.fontA, 'footer', 'a');
  ensureFontLoaded(fonts.footer.fontB, 'footer', 'b');
}

/** 应用全部区域的字体 CSS 变量（主站启动/发布成功后调用；设置面板“立即预览”也调用） */
export function applySiteFonts(fonts: SiteFontSettings) {
  if (typeof document === 'undefined') return;
  preloadSiteFonts(fonts);
  const root = document.documentElement.style;
  root.setProperty('--header-font-family', buildFontFamilyStack(fonts.header.fontA, fonts.header.fontB, 'header'));
  root.setProperty('--card-font-family', buildFontFamilyStack(fonts.cards.fontA, fonts.cards.fontB, 'cards'));
  root.setProperty('--footer-font-family', buildFontFamilyStack(fonts.footer.fontA, fonts.footer.fontB, 'footer'));
  // 清除旧版可能残留的区域变量，避免旧预览值影响新三区域字体体系
  root.removeProperty('--content-category-font-family');
  root.removeProperty('--content-site-font-family');
  root.removeProperty('--sidebar-font-family');
}
