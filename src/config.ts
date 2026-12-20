/**
 * 站点配置。
 *
 * 这里显式声明字段类型（而不是只使用 as const），这样把某个字段留空时，
 * 它的类型仍然是 string，不会在类型检查时被收窄成 never。
 */
export interface SiteConfig {
  // ==================== 页面标题 ====================
  /** 浏览器标签页显示的标题 */
  PAGE_TITLE: string;

  // ==================== 头部导航 ====================
  /**
   * Logo 标识，格式为 "图标名称|品牌文字"。
   * - 有分隔符：前半部分按图标名查找（不区分大小写），后半部分作为文字
   * - 没有分隔符：整段都作为文字，不显示图标
   * 例如：'Pushed|人生寂寞，知己难求。'、'Wen Home'
   * 图标名不区分大小写，可直接使用 src/utils/xicons.ts 中的任意图标；历史 Pushed 由 src/IconMap.ts 兼容，未找到时回退到 Server 图标。
   */
  HEADER_BRAND: string;

  // ==================== 首页介绍 ====================
  INTRO_TITLE: string;
  INTRO_SUBTITLE: string;

  // ==================== 页脚信息 ====================
  /**
   * 建站日期，用于计算版权年份，支持 '2024'、'2024-01-01'、'2024/01/01'。
   * 只比较年份：建站当年只显示当前年份，跨年后显示 "建站年份-当前年份"。
   * 无法解析时回退为当前年份。
   */
  SITE_FOUNDED_DATE: string;
  FOOTER_SITE: string;
  FOOTER_SITE_URL: string;
  FOOTER_SOCIAL_ENABLED: boolean;

  // ==================== 字体配置 ====================
  /**
   * 字体文件放在 public/fonts/ 下，文件名与配置值一致（不含扩展名）。
   * 支持 woff2、woff、ttf、otf；同一字体有多个格式时按上述顺序优先使用。
   * 留空使用系统字体栈；加载失败也自动回退，不会阻塞页面。
   */
  GLOBAL_FONT: string;

  // ==================== 专用字体配置 ====================
  // 留空或加载失败时回退到 GLOBAL_FONT。专用字体优先于全局字体。
  HEADER_FONT: string;
  INTRO_TITLE_FONT: string;
  INTRO_SUBTITLE_FONT: string;
  /** 页脚站点名称（GW124.COM）字体。留空时依次回退到页脚链接/版权/全局字体 */
  FOOTER_SITE_FONT: string;

  // ==================== 页脚专用字体配置 ====================
  /** 页脚文字链接字体（站点名和 Powered By Wen），优先级最高 */
  FOOTER_LINKS_FONT: string;
  /** 页脚版权信息字体（© 年份文字及未单独指定字体的链接） */
  FOOTER_COPYRIGHT_FONT: string;
  /** 页脚社交模块字体（社交链接图标和文字） */
  FOOTER_SOCIAL_FONT: string;
}

export const SITE_CONFIG: Readonly<SiteConfig> = {
  // ==================== 页面标题 ====================
  PAGE_TITLE: 'Wen｜主页',

  // ==================== 头部导航 ====================
  HEADER_BRAND: 'Pushed|人生寂寞，知己难求。',

  // ==================== 首页介绍 ====================
  INTRO_TITLE: 'Hello World !',
  INTRO_SUBTITLE: '一个建立于 21 世纪的小站，存活于互联网的边缘。',

  // ==================== 页脚信息 ====================
  SITE_FOUNDED_DATE: '2025-10-01',
  FOOTER_SITE: 'GW124.COM',
  FOOTER_SITE_URL: 'https://gw124.com/',
  FOOTER_SOCIAL_ENABLED: true,

  // ==================== 字体配置 ====================
  GLOBAL_FONT: '',

  // ==================== 专用字体配置 ====================
  HEADER_FONT: '',
  INTRO_TITLE_FONT: 'brand',
  INTRO_SUBTITLE_FONT: '',
  FOOTER_SITE_FONT: '',

  // ==================== 页脚专用字体配置 ====================
  FOOTER_LINKS_FONT: '',
  FOOTER_COPYRIGHT_FONT: 'brand',
  FOOTER_SOCIAL_FONT: 'brand'
};
