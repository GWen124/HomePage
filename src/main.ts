import { createApp, watch } from 'vue';
import App from './App.vue';
import './style.css';
import { SITE_CONFIG } from './config';
import { authState, initializeAuth, isAdmin } from './services/auth';
import { cardsState, clearAdminCards, loadAdminCards, loadPublishedCards } from './services/cards';
import { applySiteFonts } from './services/fontSettings';
import { applySiteFavicon } from './services/faviconSettings';

// 设置页面标题（index.html 中的标题是未执行 JS 时的静态回退）
if (SITE_CONFIG.PAGE_TITLE) {
  document.title = SITE_CONFIG.PAGE_TITLE;
}

const SYSTEM_FONT_STACK =
  "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";

// 所有可能引用字体的配置项。重复的字体名只会真正加载一次。
const FONT_FIELDS = [
  SITE_CONFIG.GLOBAL_FONT,
  SITE_CONFIG.HEADER_FONT,
  SITE_CONFIG.INTRO_TITLE_FONT,
  SITE_CONFIG.INTRO_SUBTITLE_FONT,
  SITE_CONFIG.FOOTER_SITE_FONT,
  SITE_CONFIG.FOOTER_LINKS_FONT,
  SITE_CONFIG.FOOTER_COPYRIGHT_FONT,
  SITE_CONFIG.FOOTER_SOCIAL_FONT
] as const;

const fontLoads = new Map<string, Promise<boolean>>();

/** 转成 CSS font-family 中安全的带引号字体名 */
function quoteFontFamily(name: string): string {
  const escaped = name.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/[\r\n]/g, ' ');
  return `"${escaped}"`;
}

/** 组合多个候选字体，最后总是回退到全局字体变量 */
function fontChain(...names: Array<string | null>): string {
  return [...names.filter((name): name is string => Boolean(name)).map(quoteFontFamily), 'var(--global-font)'].join(', ');
}

function fontUrl(fileName: string): string {
  const base = import.meta.env.BASE_URL.endsWith('/')
    ? import.meta.env.BASE_URL
    : `${import.meta.env.BASE_URL}/`;
  return `${base}fonts/${encodeURIComponent(fileName)}`;
}

/**
 * 加载一个自定义字体。实际格式由 vite.config.ts 扫描 public/fonts 生成的清单决定，
 * 同一字体名共享同一个加载 Promise，避免重复创建 FontFace。
 */
function loadFont(fontName: string): Promise<boolean> {
  const cached = fontLoads.get(fontName);
  if (cached) return cached;

  const task = (async () => {
    const fileName = __FONT_MANIFEST__[fontName];
    if (!fileName) {
      console.warn(`[fonts] 未在 public/fonts 中找到字体：${fontName}`);
      return false;
    }

    try {
      const fontFace = new FontFace(fontName, `url("${fontUrl(fileName)}")`, { display: 'swap' });
      await fontFace.load();
      document.fonts.add(fontFace);
      return true;
    } catch (error) {
      console.warn(`[fonts] 字体加载失败，已回退：${fontName}`, error);
      return false;
    }
  })();

  fontLoads.set(fontName, task);
  return task;
}

function pickLoaded(name: string, loaded: ReadonlySet<string>): string | null {
  const trimmed = name.trim();
  return trimmed && loaded.has(trimmed) ? trimmed : null;
}

async function initializeFonts(): Promise<void> {
  const uniqueNames = [...new Set(FONT_FIELDS.map((name) => name.trim()).filter(Boolean))];
  const loaded = new Set<string>();

  // 所有字体只加载一次；即使某个字体失败也不会阻塞其他字体或页面挂载。
  await Promise.all(
    uniqueNames.map(async (name) => {
      if (await loadFont(name)) loaded.add(name);
    })
  );

  const rootStyle = document.documentElement.style;
  const globalFont = pickLoaded(SITE_CONFIG.GLOBAL_FONT, loaded);

  // 全局字体：加载成功则使用自定义字体，否则使用系统字体栈。
  rootStyle.setProperty(
    '--global-font',
    globalFont ? `${quoteFontFamily(globalFont)}, ${SYSTEM_FONT_STACK}` : SYSTEM_FONT_STACK
  );

  // 各模块独立专用字体，留空或加载失败时都回退到 --global-font。
  rootStyle.setProperty('--header-font', fontChain(pickLoaded(SITE_CONFIG.HEADER_FONT, loaded)));
  rootStyle.setProperty('--intro-title-font', fontChain(pickLoaded(SITE_CONFIG.INTRO_TITLE_FONT, loaded)));
  rootStyle.setProperty('--intro-subtitle-font', fontChain(pickLoaded(SITE_CONFIG.INTRO_SUBTITLE_FONT, loaded)));

  const copyrightFont = pickLoaded(SITE_CONFIG.FOOTER_COPYRIGHT_FONT, loaded);
  const linksFont = pickLoaded(SITE_CONFIG.FOOTER_LINKS_FONT, loaded);
  const siteFont = pickLoaded(SITE_CONFIG.FOOTER_SITE_FONT, loaded);

  // 页脚规则（与 src/config.ts 的注释一致）：
  // - 版权区域：FOOTER_COPYRIGHT_FONT → 全局
  // - 文字链接：FOOTER_LINKS_FONT 优先级最高；未设置时 Powered By Wen 跟随版权字体
  // - 站点名链接：FOOTER_LINKS_FONT → FOOTER_SITE_FONT → FOOTER_COPYRIGHT_FONT → 全局
  // 这样默认配置下页脚仍全部使用 brand，单独修改任一配置项也都能生效。
  rootStyle.setProperty('--footer-copyright-font', fontChain(copyrightFont));
  rootStyle.setProperty('--footer-links-font', fontChain(linksFont, copyrightFont));
  rootStyle.setProperty('--footer-site-font', fontChain(linksFont, siteFont, copyrightFont));
  rootStyle.setProperty('--footer-social-font', fontChain(pickLoaded(SITE_CONFIG.FOOTER_SOCIAL_FONT, loaded)));
}

// 启动字体加载（不阻塞首屏挂载；加载完成后替换 CSS 变量）
void initializeFonts();

// 全站字体（NavHub 同款在线字体设置）：先应用默认 Noto Sans SC + Orbitron，发布新设置后自动更新 CSS 变量。
applySiteFonts(cardsState.fonts);
watch(() => cardsState.fonts, (fonts) => applySiteFonts(fonts), { deep: true });

// 浏览器标签页图标：先应用默认/缓存值，读取到公开 Gist 的 favicon 后动态替换。
applySiteFavicon(cardsState.favicon);
watch(() => cardsState.favicon, (favicon) => applySiteFavicon(favicon));

createApp(App).mount('#app');

// 恢复/校验 GitHub 管理员登录；回调失败时提示一次。
void initializeAuth().then(() => {
  if (authState.error) window.alert(authState.error);
});

// 所有访客（无论是否登录）都读取同一份公开 Gist 已发布卡片；失败自动保留缓存/内置数据。
void loadPublishedCards();

// 管理员登录后额外加载自己的 secret Gist（公开 + 仅管理员可见）；退出/失效时立即清除内存中的私密卡片。
watch(isAdmin, (admin) => {
  if (admin) void loadAdminCards();
  else clearAdminCards();
});
if (isAdmin.value) void loadAdminCards();
