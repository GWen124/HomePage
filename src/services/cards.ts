import { reactive } from 'vue';
import bundledLinks from '../data/siteLinks.json';
import {
  ADMIN_GITHUB_LOGIN,
  authState,
  getValidAccessToken,
  refreshAccessToken
} from './auth';
import {
  bundledFooterSettings,
  cloneFooterSettings,
  validateAndNormalizeFooterSettings,
  type FooterSettings
} from './footerSettings';
import {
  bundledFontSettings,
  cloneSiteFonts,
  validateAndNormalizeFonts,
  type SiteFontSettings
} from './fontSettings';
import { DEFAULT_SITE_FAVICON, validateAndNormalizeFavicon } from './faviconSettings';

export type CardVisibility = 'public' | 'admin';

export interface SiteLinkItem {
  icon: string;
  name: string;
  description: string;
  link: string;
  /** public：所有访客可见；admin：仅登录的管理员可见（只保存在 secret Gist） */
  visibility: CardVisibility;
}

export interface PublishedCardsDocument {
  version: 1;
  updatedAt: string;
  siteLinks: SiteLinkItem[];
  /** 所有访客共享的 Footer 设置（文本、第二行链接） */
  footer: FooterSettings;
  /** 全站字体设置（站点标题栏 / 顶部主标题 / 副标题 / 卡片 / 底部信息 Footer；每个区域含专用字体开关） */
  fonts: SiteFontSettings;
  /** 浏览器标签页图标链接（空值在保存时恢复默认 /favicon.svg） */
  favicon: string;
}

export type CardsSource = 'default' | 'cache' | 'published';

interface StoredGistRef {
  owner: string;
  id: string;
}

interface CachedCards {
  owner: string;
  document: PublishedCardsDocument;
}

export class CardsValidationError extends Error {
  issues: string[];

  constructor(issues: string[]) {
    super(issues.join('；'));
    this.name = 'CardsValidationError';
    this.issues = issues;
  }
}

export const PUBLISHED_GIST_DESCRIPTION = 'HomePage Public Cards';
export const PUBLISHED_GIST_FILENAME = 'homepage-cards.json';
export const PRIVATE_GIST_DESCRIPTION = 'HomePage Private Cards';
export const PRIVATE_GIST_FILENAME = 'homepage-cards-private.json';

const GIST_REF_KEY = 'homepage_cards_gist_ref_v1';
const CARDS_CACHE_KEY = 'homepage_cards_published_cache_v1';
const GIST_API = 'https://api.github.com';
const GIST_RAW = 'https://gist.githubusercontent.com';

const MAX_CARDS = 100;
const MAX_NAME_LENGTH = 100;
const MAX_DESCRIPTION_LENGTH = 300;
const MAX_ICON_LENGTH = 100;
const MAX_LINK_LENGTH = 2048;

const CONFIGURED_GIST_ID = (import.meta.env.VITE_CARDS_GIST_ID ?? '').trim();
// 公开/私密 Gist 的拥有者。未显式配置时使用主管理员（VITE_ADMIN_GITHUB_USER 的第一项），
// 不能直接把可能包含多个用户名的原始变量当作 GitHub 用户名。
const GIST_OWNER = (import.meta.env.VITE_CARDS_GIST_OWNER || ADMIN_GITHUB_LOGIN).trim().replace(/^@/, '');

function cloneLinks(items: readonly SiteLinkItem[]): SiteLinkItem[] {
  return items.map((item) => ({ ...item }));
}

type BundledLink = Omit<SiteLinkItem, 'visibility'> & { visibility?: CardVisibility };

// 构建时打包的默认值：Gist 尚未创建 / 网络失败时的兜底，同时供设置面板“恢复默认”使用。
// 内置默认卡片永远属于公开卡片。
export const bundledSiteLinks: readonly SiteLinkItem[] = Object.freeze(
  (bundledLinks as BundledLink[]).map((item) =>
    Object.freeze({ ...item, visibility: item.visibility === 'admin' ? 'admin' : 'public' } as SiteLinkItem)
  )
);

export const cardsState = reactive({
  /** 所有访客可见的已发布公开卡片（localStorage 也只缓存这一份） */
  links: cloneLinks(bundledSiteLinks) as SiteLinkItem[],
  /** 当前生效的 Footer 设置（来自已发布公开文档） */
  footer: cloneFooterSettings(bundledFooterSettings),
  /** 当前生效的全站字体设置（默认与 NavHub 一致：Noto Sans SC + Orbitron 在线字体） */
  fonts: cloneSiteFonts(bundledFontSettings),
  /** 当前生效的浏览器标签页图标链接 */
  favicon: DEFAULT_SITE_FAVICON,
  source: 'default' as CardsSource,
  updatedAt: null as string | null,
  isLoading: false,
  error: null as string | null,

  /** 管理员登录后加载的完整列表（公开 + 仅管理员可见）；仅保存在内存中，不写 localStorage */
  adminLinks: null as SiteLinkItem[] | null,
  adminLoaded: false,
  adminLoading: false,
  adminError: null as string | null
});

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function normalizeSingleLink(raw: unknown, index: number, issues: string[]): SiteLinkItem | null {
  const label = `第 ${index + 1} 张卡片`;
  if (!isRecord(raw)) {
    issues.push(`${label}：格式无效`);
    return null;
  }

  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  const description = typeof raw.description === 'string' ? raw.description.trim() : '';
  const icon = typeof raw.icon === 'string' ? raw.icon.trim() : '';
  const link = typeof raw.link === 'string' ? raw.link.trim() : '';

  if (!name) issues.push(`${label}：名称不能为空`);
  else if (name.length > MAX_NAME_LENGTH) issues.push(`${label}：名称不能超过 ${MAX_NAME_LENGTH} 个字符`);

  if (typeof raw.description !== 'undefined' && typeof raw.description !== 'string') {
    issues.push(`${label}：描述必须是文本`);
  }
  if (description.length > MAX_DESCRIPTION_LENGTH) {
    issues.push(`${label}：描述不能超过 ${MAX_DESCRIPTION_LENGTH} 个字符`);
  }

  if (typeof raw.icon !== 'undefined' && typeof raw.icon !== 'string') {
    issues.push(`${label}：图标名称必须是文本`);
  }
  if (icon.length > MAX_ICON_LENGTH) {
    issues.push(`${label}：图标名称不能超过 ${MAX_ICON_LENGTH} 个字符`);
  }

  if (!link) {
    issues.push(`${label}：链接不能为空`);
  } else if (link.length > MAX_LINK_LENGTH) {
    issues.push(`${label}：链接不能超过 ${MAX_LINK_LENGTH} 个字符`);
  } else {
    try {
      const parsed = new URL(link);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        issues.push(`${label}：链接只允许 http:// 或 https://`);
      }
      if (parsed.username || parsed.password) {
        issues.push(`${label}：链接中不能包含账号密码`);
      }
    } catch {
      issues.push(`${label}：不是有效的完整链接`);
    }
  }

  let visibility: CardVisibility = 'public';
  if (typeof raw.visibility !== 'undefined') {
    if (raw.visibility === 'public' || raw.visibility === 'admin') {
      visibility = raw.visibility;
    } else {
      issues.push(`${label}：可见范围只能是 public 或 admin`);
    }
  }

  return { icon, name, description, link, visibility };
}

/**
 * 校验并规范化待发布/远端读取的卡片列表。
 * 任何一张卡片不合法都会整体拒绝，避免把半截数据发布给所有访客。
 */
export function validateAndNormalizeLinks(input: unknown): SiteLinkItem[] {
  if (!Array.isArray(input)) {
    throw new CardsValidationError(['卡片数据必须是数组']);
  }
  if (input.length > MAX_CARDS) {
    throw new CardsValidationError([`卡片数量不能超过 ${MAX_CARDS} 张`]);
  }

  const issues: string[] = [];
  const normalized: SiteLinkItem[] = [];

  input.forEach((raw, index) => {
    const item = normalizeSingleLink(raw, index, issues);
    if (item) normalized.push(item);
  });

  if (issues.length > 0) throw new CardsValidationError(issues);
  return normalized;
}

/**
 * 解析发布文档。
 * - 默认按“公开数据”解析：即便文档里混入了 visibility=admin 的条目也会被过滤，访客永远看不到。
 * - 只有管理员使用 token 读取自己的 secret Gist 时才传 { includeAdmin: true }。
 */
export function parsePublishedDocument(
  input: unknown,
  options: { includeAdmin?: boolean } = {}
): PublishedCardsDocument {
  let normalized: SiteLinkItem[];
  let updatedAt = '';

  if (Array.isArray(input)) {
    // 兼容直接发布数组的旧格式
    normalized = validateAndNormalizeLinks(input);
  } else {
    if (!isRecord(input)) {
      throw new CardsValidationError(['发布数据格式无效']);
    }
    if (typeof input.version !== 'undefined' && input.version !== 1) {
      throw new CardsValidationError([`不支持的发布数据版本：${String(input.version)}`]);
    }
    normalized = validateAndNormalizeLinks(input.siteLinks);
    updatedAt = typeof input.updatedAt === 'string' ? input.updatedAt : '';
  }

  const siteLinks = options.includeAdmin
    ? normalized
    : normalized.filter((item) => item.visibility !== 'admin');

  let footer: FooterSettings;
  if (!Array.isArray(input) && typeof input.footer !== 'undefined') {
    footer = validateAndNormalizeFooterSettings(input.footer);
  } else {
    // 旧版公开文档 / 旧缓存没有 footer 字段：使用内置 NavHub 风格默认 Footer
    footer = cloneFooterSettings(bundledFooterSettings);
  }

  let fonts: SiteFontSettings;
  if (!Array.isArray(input) && typeof input.fonts !== 'undefined') {
    fonts = validateAndNormalizeFonts(input.fonts);
  } else {
    // 旧版公开文档 / 旧缓存没有 fonts 字段：使用 NavHub 同款默认在线字体
    fonts = cloneSiteFonts(bundledFontSettings);
  }

  let favicon = DEFAULT_SITE_FAVICON;
  if (!Array.isArray(input) && typeof input.favicon !== 'undefined') {
    favicon = validateAndNormalizeFavicon(input.favicon);
  }

  return { version: 1, updatedAt, siteLinks, footer, fonts, favicon };
}

/* ------------------------------ 本地缓存 ------------------------------ */

function readGistRef(): StoredGistRef | null {
  try {
    const raw = localStorage.getItem(GIST_REF_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredGistRef>;
    if (
      typeof parsed.owner === 'string' &&
      parsed.owner &&
      typeof parsed.id === 'string' &&
      /^[a-f0-9]+$/i.test(parsed.id)
    ) {
      return { owner: parsed.owner, id: parsed.id };
    }
  } catch {
    /* ignore */
  }
  return null;
}

function writeGistRef(ref: StoredGistRef) {
  try {
    localStorage.setItem(GIST_REF_KEY, JSON.stringify(ref));
  } catch {
    /* ignore */
  }
}

function clearGistRef() {
  try {
    localStorage.removeItem(GIST_REF_KEY);
  } catch {
    /* ignore */
  }
}

function readCachedCards(): PublishedCardsDocument | null {
  try {
    const raw = localStorage.getItem(CARDS_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedCards>;
    if (!parsed || parsed.owner?.toLowerCase() !== GIST_OWNER.toLowerCase()) return null;
    return parsePublishedDocument(parsed.document);
  } catch {
    try {
      localStorage.removeItem(CARDS_CACHE_KEY);
    } catch {
      /* ignore */
    }
    return null;
  }
}

function writeCachedCards(document: PublishedCardsDocument) {
  try {
    const value: CachedCards = { owner: GIST_OWNER, document };
    localStorage.setItem(CARDS_CACHE_KEY, JSON.stringify(value));
  } catch {
    /* ignore */
  }
}

function applyPublishedDocument(document: PublishedCardsDocument, source: CardsSource = 'published') {
  cardsState.links = cloneLinks(document.siteLinks);
  cardsState.footer = cloneFooterSettings(document.footer);
  cardsState.fonts = cloneSiteFonts(document.fonts);
  cardsState.favicon = document.favicon || DEFAULT_SITE_FAVICON;
  cardsState.updatedAt = document.updatedAt || null;
  cardsState.source = source;
  cardsState.error = null;
}

/* ------------------------------ 公共读取（所有访客） ------------------------------ */

async function fetchWithTimeout(input: RequestInfo | URL, init: RequestInit = {}, timeout = 10000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function publicGistRawUrl(owner: string, id: string, bustCache: boolean): string {
  const base = `${GIST_RAW}/${encodeURIComponent(owner)}/${encodeURIComponent(id)}/raw/${encodeURIComponent(PUBLISHED_GIST_FILENAME)}`;
  return bustCache ? `${base}?t=${Date.now()}` : base;
}

function githubHeaders(token?: string): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28'
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

async function fetchPublishedRaw(owner: string, id: string): Promise<PublishedCardsDocument> {
  const response = await fetchWithTimeout(publicGistRawUrl(owner, id, true), {
    headers: { Accept: 'application/json' },
    cache: 'no-store'
  });
  if (!response.ok) throw new Error(`读取已发布卡片失败（HTTP ${response.status}）`);

  let data: unknown;
  try {
    data = await response.json();
  } catch {
    throw new Error('已发布卡片不是有效的 JSON');
  }
  return parsePublishedDocument(data);
}

interface GistSummary {
  id?: unknown;
  description?: unknown;
  public?: unknown;
  files?: unknown;
  owner?: { login?: unknown };
}

function gistHasFile(gist: GistSummary, filename: string): boolean {
  return (
    isRecord(gist.files) &&
    Object.prototype.hasOwnProperty.call(gist.files, filename)
  );
}

function gistFileContent(gist: GistSummary, filename: string): string {
  const file = isRecord(gist.files) ? gist.files[filename] : undefined;
  return isRecord(file) && typeof file.content === 'string' ? file.content : '';
}

/** 公开仓库必须 public===true；私密仓库必须是 secret Gist（public!==true） */
function matchesCardsGist(
  gist: GistSummary,
  description: string,
  filename: string,
  visibility: 'public' | 'private'
): boolean {
  const visibilityMatches = visibility === 'public' ? gist.public === true : gist.public !== true;
  return (
    gist.description === description &&
    visibilityMatches &&
    gistHasFile(gist, filename) &&
    typeof gist.id === 'string'
  );
}

function matchesPublishedGist(gist: GistSummary): boolean {
  return matchesCardsGist(gist, PUBLISHED_GIST_DESCRIPTION, PUBLISHED_GIST_FILENAME, 'public');
}

/** 游客/未配置 Gist ID 时：从管理员的公开 Gist 列表里找到固定发布文件。 */
async function discoverPublicGist(owner: string): Promise<string | null> {
  for (let page = 1; page <= 5; page += 1) {
    const response = await fetchWithTimeout(
      `${GIST_API}/users/${encodeURIComponent(owner)}/gists?per_page=100&page=${page}`,
      { headers: githubHeaders(), cache: 'no-store' }
    );
    if (!response.ok) throw new Error(`查询公开 Gist 失败（HTTP ${response.status}）`);
    const list: unknown = await response.json();
    if (!Array.isArray(list)) return null;
    const found = (list as GistSummary[]).find(matchesPublishedGist);
    if (found && typeof found.id === 'string') return found.id;
    if (list.length < 100) break;
  }
  return null;
}

let loadPromise: Promise<void> | null = null;

/**
 * 读取全局已发布卡片：
 * 1. 先用上次成功读取的缓存（仅作快速显示/离线兜底）
 * 2. 优先使用 VITE_CARDS_GIST_ID；否则使用已记录的 Gist ID 或从管理员公开 Gist 列表发现
 * 3. 读取成功后所有访客都会使用同一份远端数据
 * 4. 没有发布过或网络失败时保留缓存/构建内置数据，不让页面白屏
 */
export function loadPublishedCards(force = false): Promise<void> {
  if (loadPromise) return loadPromise;
  if (!force && cardsState.source === 'published') return Promise.resolve();

  loadPromise = (async () => {
    const cached = readCachedCards();
    if (cached) applyPublishedDocument(cached, 'cache');

    cardsState.isLoading = true;
    cardsState.error = null;

    try {
      let ref: StoredGistRef | null = null;

      if (CONFIGURED_GIST_ID) {
        ref = { owner: GIST_OWNER, id: CONFIGURED_GIST_ID };
      } else {
        const stored = readGistRef();
        if (stored && stored.owner.toLowerCase() === GIST_OWNER.toLowerCase()) ref = stored;
      }

      let document: PublishedCardsDocument | null = null;

      if (ref) {
        try {
          document = await fetchPublishedRaw(ref.owner, ref.id);
        } catch (error) {
          // 非显式配置的缓存 ID 可能已过期/被删除，允许重新发现
          if (!CONFIGURED_GIST_ID) clearGistRef();
          if (CONFIGURED_GIST_ID) throw error;
        }
      }

      if (!document) {
        const id = await discoverPublicGist(GIST_OWNER);
        if (id) {
          writeGistRef({ owner: GIST_OWNER, id });
          document = await fetchPublishedRaw(GIST_OWNER, id);
        }
      }

      if (document) {
        applyPublishedDocument(document, 'published');
        writeCachedCards(document);
      }
    } catch (error) {
      cardsState.error = error instanceof Error ? error.message : '读取已发布卡片失败';
      console.warn('[cards] 读取共享卡片失败，继续使用缓存或内置默认值：', error);
    } finally {
      cardsState.isLoading = false;
      loadPromise = null;
    }
  })();

  return loadPromise;
}

/* ------------------------------ 管理员发布（写公开 Gist） ------------------------------ */

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

class GitHubRequestError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'GitHubRequestError';
    this.status = status;
  }
}

async function readGitHubError(response: Response): Promise<GitHubRequestError> {
  let detail = '';
  try {
    const data = (await response.json()) as { message?: unknown };
    if (typeof data?.message === 'string') detail = data.message;
  } catch {
    /* ignore */
  }
  return new GitHubRequestError(detail || `GitHub API 返回 HTTP ${response.status}`, response.status);
}

/** 带登录令牌的 GitHub API 请求：401 自动续期，409/429/5xx 指数退避重试。 */
async function authorizedGitHubFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const method = (init.method || 'GET').toUpperCase();
  const retryableStatus = new Set([409, 429, 500, 502, 503, 504]);
  const maxAttempts = 4;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const token = await getValidAccessToken();
    if (!token) throw new Error('GitHub 登录已失效，请重新登录');

    let response: Response;
    try {
      response = await fetchWithTimeout(url, {
        ...init,
        headers: {
          ...githubHeaders(token),
          ...(init.body ? { 'Content-Type': 'application/json' } : {}),
          ...(init.headers || {})
        }
      });
    } catch (error) {
      // POST 创建 Gist 如果网络中断结果未知，不自动重试，避免重复创建；下次保存会先查找已创建的 Gist。
      if (method !== 'POST' && attempt < maxAttempts - 1) {
        await sleep(400 * 2 ** attempt);
        continue;
      }
      throw new Error('无法连接 GitHub，请检查网络后重试');
    }

    if (response.status === 401) {
      if (attempt < maxAttempts - 1 && authState.refreshToken && (await refreshAccessToken())) {
        continue;
      }
      throw new Error('GitHub 登录已失效，请重新登录');
    }

    if (retryableStatus.has(response.status) && attempt < maxAttempts - 1) {
      await sleep(400 * 2 ** attempt);
      continue;
    }

    return response;
  }

  throw new Error('GitHub 请求多次失败，请稍后再试');
}

async function ensureOk(response: Response): Promise<void> {
  if (!response.ok) throw await readGitHubError(response);
}

async function findOwnCardsGist(
  description: string,
  filename: string,
  visibility: 'public' | 'private'
): Promise<string | null> {
  for (let page = 1; page <= 5; page += 1) {
    const response = await authorizedGitHubFetch(`${GIST_API}/gists?per_page=100&page=${page}`, {
      method: 'GET',
      cache: 'no-store'
    });
    await ensureOk(response);
    const list: unknown = await response.json();
    if (!Array.isArray(list)) return null;
    const found = (list as GistSummary[]).find((gist) =>
      matchesCardsGist(gist, description, filename, visibility)
    );
    if (found && typeof found.id === 'string') return found.id;
    if (list.length < 100) break;
  }
  return null;
}

async function readPrivateDocument(gistId: string): Promise<PublishedCardsDocument> {
  const response = await authorizedGitHubFetch(`${GIST_API}/gists/${encodeURIComponent(gistId)}?t=${Date.now()}`, {
    method: 'GET',
    cache: 'no-store'
  });
  await ensureOk(response);
  const gist = (await response.json()) as GistSummary;
  if (gist.public === true) {
    throw new Error('私密卡片仓库意外变成了公开 Gist，已拒绝读取；请立即检查该 Gist 并重新保存');
  }
  const content = gistFileContent(gist, PRIVATE_GIST_FILENAME);
  if (!content) throw new Error('私密 Gist 中缺少私密卡片文件');
  return parsePublishedDocument(JSON.parse(content), { includeAdmin: true });
}

async function verifyPublicDocument(
  owner: string,
  id: string,
  expectedUpdatedAt: string
): Promise<PublishedCardsDocument> {
  let lastError = '';

  for (let attempt = 0; attempt < 5; attempt += 1) {
    // 优先校验访客真正使用的 raw 地址；其次用匿名 Gist API 交叉确认公开可见。
    try {
      const rawDoc = await fetchPublishedRaw(owner, id);
      if (rawDoc.updatedAt === expectedUpdatedAt) return rawDoc;
      lastError = '公开 raw 内容尚未更新';
    } catch (error) {
      lastError = error instanceof Error ? error.message : '读取公开 raw 失败';
    }

    try {
      const response = await fetchWithTimeout(`${GIST_API}/gists/${encodeURIComponent(id)}?t=${Date.now()}`, {
        headers: githubHeaders(),
        cache: 'no-store'
      });
      if (response.ok) {
        const gist = (await response.json()) as GistSummary;
        const content = gistFileContent(gist, PUBLISHED_GIST_FILENAME);
        if (gist.public === true && content) {
          // 公开读取永远过滤 admin 项：即使公开文件被误写入私密卡片，访客也看不到。
          const doc = parsePublishedDocument(JSON.parse(content));
          if (doc.updatedAt === expectedUpdatedAt) return doc;
          lastError = '公开 Gist API 内容尚未更新';
        } else {
          lastError = 'Gist 不是公开状态或缺少卡片文件';
        }
      } else {
        lastError = `匿名校验返回 HTTP ${response.status}`;
      }
    } catch (error) {
      lastError = error instanceof Error ? error.message : lastError;
    }

    if (attempt < 4) await sleep(300 * 2 ** attempt);
  }

  throw new Error(`保存请求已提交，但公开读取校验未通过（${lastError || '内容尚未更新'}），请稍后重试`);
}

async function verifyPrivateDocument(
  id: string,
  expectedUpdatedAt: string
): Promise<PublishedCardsDocument> {
  let lastError = '';

  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      const doc = await readPrivateDocument(id);
      if (doc.updatedAt === expectedUpdatedAt) return doc;
      lastError = '私密 Gist 内容尚未更新';
    } catch (error) {
      lastError = error instanceof Error ? error.message : '读取私密 Gist 失败';
    }
    if (attempt < 4) await sleep(300 * 2 ** attempt);
  }

  throw new Error(`私密卡片保存校验失败（${lastError || '内容尚未更新'}），请稍后重试`);
}

/* ------------------------------ 管理员完整列表（公开 + 仅管理员） ------------------------------ */

let adminLoadPromise: Promise<void> | null = null;
let adminLoadVersion = 0;

/**
 * 管理员登录后读取自己的 secret Gist（homepage-cards-private.json），拿到包含「仅管理员可见」的完整列表。
 * 私密 Gist 只会在带管理员 token 的请求中读取；访客页面永远不会调用它，也不会缓存到 localStorage。
 * 如果还没有私密 Gist，则完整列表就是当前的公开卡片。
 */
export function loadAdminCards(force = false): Promise<void> {
  if (!authState.user || !authState.accessToken) return Promise.resolve();
  if (cardsState.adminLoaded && !force) return Promise.resolve();
  if (adminLoadPromise) return adminLoadPromise;

  const version = adminLoadVersion;

  const task = (async () => {
    cardsState.adminLoading = true;
    cardsState.adminError = null;

    try {
      // 先保证公开数据已经读取完成，避免私密 Gist 不存在时拿到旧的兜底列表。
      await loadPublishedCards();
      if (version !== adminLoadVersion || !authState.user) return;

      const privateId = await findOwnCardsGist(
        PRIVATE_GIST_DESCRIPTION,
        PRIVATE_GIST_FILENAME,
        'private'
      );
      if (version !== adminLoadVersion || !authState.user) return;

      let fullLinks: SiteLinkItem[];
      if (privateId) {
        const privateDoc = await readPrivateDocument(privateId);
        fullLinks = privateDoc.siteLinks;
      } else {
        fullLinks = cloneLinks(cardsState.links).map((item) => ({ ...item, visibility: 'public' as const }));
      }

      if (version !== adminLoadVersion || !authState.user) return;
      cardsState.adminLinks = fullLinks;
      cardsState.adminLoaded = true;
    } catch (error) {
      if (version === adminLoadVersion) {
        cardsState.adminLinks = null;
        cardsState.adminLoaded = false;
        cardsState.adminError = error instanceof Error ? error.message : '加载管理员卡片失败';
      }
      console.warn('[cards] 读取管理员完整卡片列表失败：', error);
    } finally {
      // 只有仍然是同一代加载时才清理；clearAdminCards() 已递增版本并重置状态。
      if (version === adminLoadVersion) {
        adminLoadPromise = null;
        cardsState.adminLoading = false;
      }
    }
  })();

  adminLoadPromise = task;
  return task;
}

/** 退出登录 / 管理员身份失效时调用：从内存中清掉私密卡片，页面立即回到公开卡片视图 */
export function clearAdminCards() {
  adminLoadVersion += 1;
  adminLoadPromise = null;
  cardsState.adminLinks = null;
  cardsState.adminLoaded = false;
  cardsState.adminLoading = false;
  cardsState.adminError = null;
}

export interface PublishResult {
  gistId: string;
  owner: string;
  /** 公开 Gist 的内容（仅 visibility=public） */
  document: PublishedCardsDocument;
  privateGistId: string | null;
  /** 管理员完整列表（公开 + 仅管理员可见），供面板保存成功后刷新草稿 */
  adminLinks: SiteLinkItem[];
  /** 已发布并校验通过的 Footer 设置 */
  footer: FooterSettings;
  /** 已发布并校验通过的字体设置 */
  fonts: SiteFontSettings;
  /** 已发布并校验通过的浏览器标签页图标链接 */
  favicon: string;
}

/**
 * 管理员点击“保存并发布”：
 * - 校验全部卡片，按 visibility 拆分公开 / 仅管理员两部分
 * - 公开卡片写入固定 public Gist（访客匿名读取）
 * - 含「仅管理员可见」时把完整列表写入 secret Gist（只有管理员 token 可读取/发现）
 * - 被标为 admin 的卡片绝不写入公开 Gist；从 admin 改回 public 后才进入公开数据
 * - 校验公开匿名读取和私密读取都已拿到新版本，成功后更新当前响应式状态
 */
export async function publishCards(
  input: unknown,
  footerInput?: unknown,
  fontsInput?: unknown,
  faviconInput?: unknown
): Promise<PublishResult> {
  if (!authState.user || !authState.accessToken) {
    throw new Error('请先使用管理员 GitHub 账号登录');
  }
  if (!cardsState.adminLoaded) {
    throw new Error('管理员卡片数据尚未加载完成，请先关闭设置面板后重试');
  }

  const normalized = validateAndNormalizeLinks(input);
  // footerInput 未传时保留当前已生效的 Footer 设置（兼容旧的只保存卡片调用）
  const footerSettings =
    typeof footerInput === 'undefined'
      ? cloneFooterSettings(cardsState.footer)
      : validateAndNormalizeFooterSettings(footerInput);
  // fontsInput 未传时保留当前字体设置（兼容旧的只保存卡片/Footer 调用）
  const fontSettings =
    typeof fontsInput === 'undefined'
      ? cloneSiteFonts(cardsState.fonts)
      : validateAndNormalizeFonts(fontsInput);
  // faviconInput 未传时保留当前 favicon（兼容旧调用）
  const favicon =
    typeof faviconInput === 'undefined'
      ? cardsState.favicon || DEFAULT_SITE_FAVICON
      : validateAndNormalizeFavicon(faviconInput);
  const publicLinks = normalized.filter((item) => item.visibility !== 'admin');
  const hasAdminOnlyCards = normalized.some((item) => item.visibility === 'admin');
  const login = authState.user.login;
  const updatedAt = new Date().toISOString();

  const publicDocument: PublishedCardsDocument = {
    version: 1,
    updatedAt,
    siteLinks: publicLinks,
    footer: footerSettings,
    fonts: fontSettings,
    favicon
  };
  const privateDocument: PublishedCardsDocument = {
    version: 1,
    updatedAt,
    siteLinks: normalized,
    footer: footerSettings,
    fonts: fontSettings,
    favicon
  };
  const publicContent = JSON.stringify(publicDocument, null, 2);
  const privateContent = JSON.stringify(privateDocument, null, 2);

  /* ---------- 1. 确定公开 Gist 目标（只写公开卡片） ---------- */
  let gistId: string | null = null;
  let owner = login;

  const stored = readGistRef();
  const candidateId =
    CONFIGURED_GIST_ID ||
    (stored && stored.owner.toLowerCase() === login.toLowerCase() ? stored.id : '');

  if (candidateId) {
    const check = await authorizedGitHubFetch(`${GIST_API}/gists/${encodeURIComponent(candidateId)}`, {
      method: 'GET',
      cache: 'no-store'
    });

    if (check.ok) {
      const gist = (await check.json()) as GistSummary;
      const gistOwner = typeof gist.owner?.login === 'string' ? gist.owner.login : '';
      if (gist.public !== true) {
        throw new Error('目标 Gist 不是公开 Gist，访客无法匿名读取；请取消该 Gist 配置后重新保存以创建公开 Gist');
      }
      if (gistOwner.toLowerCase() !== login.toLowerCase()) {
        throw new Error(`目标 Gist 属于 @${gistOwner || '未知用户'}，当前登录的是 @${login}，无法写入`);
      }
      gistId = candidateId;
      owner = gistOwner;
    } else if (check.status === 404) {
      if (CONFIGURED_GIST_ID) {
        throw new Error('VITE_CARDS_GIST_ID 指向的 Gist 不存在或已删除，请检查配置');
      }
      clearGistRef();
    } else {
      await ensureOk(check);
    }
  }

  if (!gistId) {
    gistId = await findOwnCardsGist(PUBLISHED_GIST_DESCRIPTION, PUBLISHED_GIST_FILENAME, 'public');
  }

  /* ---------- 2. 先写私密 Gist（完整列表）。已有私密 Gist 即使这次没有 admin 卡片也要更新，避免已删除/改公开的卡片下次登录又出现 ---------- */
  let privateGistId = await findOwnCardsGist(PRIVATE_GIST_DESCRIPTION, PRIVATE_GIST_FILENAME, 'private');
  let verifiedPrivate: PublishedCardsDocument | null = null;

  if (privateGistId) {
    const updateResponse = await authorizedGitHubFetch(`${GIST_API}/gists/${encodeURIComponent(privateGistId)}`, {
      method: 'PATCH',
      body: JSON.stringify({
        description: PRIVATE_GIST_DESCRIPTION,
        files: { [PRIVATE_GIST_FILENAME]: { content: privateContent } }
      })
    });
    await ensureOk(updateResponse);
    verifiedPrivate = await verifyPrivateDocument(privateGistId, updatedAt);
  } else if (hasAdminOnlyCards) {
    const createResponse = await authorizedGitHubFetch(`${GIST_API}/gists`, {
      method: 'POST',
      body: JSON.stringify({
        description: PRIVATE_GIST_DESCRIPTION,
        public: false,
        files: { [PRIVATE_GIST_FILENAME]: { content: privateContent } }
      })
    });
    await ensureOk(createResponse);
    const created = (await createResponse.json()) as GistSummary;
    if (typeof created.id !== 'string' || !created.id) {
      throw new Error('GitHub 未返回新建私密 Gist 的 ID');
    }
    privateGistId = created.id;
    verifiedPrivate = await verifyPrivateDocument(privateGistId, updatedAt);
  }

  /* ---------- 3. 写公开 Gist（仅 visibility=public 的卡片） ---------- */
  if (!gistId) {
    const createResponse = await authorizedGitHubFetch(`${GIST_API}/gists`, {
      method: 'POST',
      body: JSON.stringify({
        description: PUBLISHED_GIST_DESCRIPTION,
        public: true,
        files: { [PUBLISHED_GIST_FILENAME]: { content: publicContent } }
      })
    });
    await ensureOk(createResponse);
    const created = (await createResponse.json()) as GistSummary;
    if (typeof created.id !== 'string' || !created.id) {
      throw new Error('GitHub 未返回新建 Gist 的 ID');
    }
    gistId = created.id;
    owner = typeof created.owner?.login === 'string' ? created.owner.login : login;
  } else {
    const updateResponse = await authorizedGitHubFetch(`${GIST_API}/gists/${encodeURIComponent(gistId)}`, {
      method: 'PATCH',
      body: JSON.stringify({
        description: PUBLISHED_GIST_DESCRIPTION,
        files: { [PUBLISHED_GIST_FILENAME]: { content: publicContent } }
      })
    });
    await ensureOk(updateResponse);
    const updated = (await updateResponse.json()) as GistSummary;
    owner = typeof updated.owner?.login === 'string' ? updated.owner.login : owner;
  }

  // 先记录 ID：即使后续公开校验暂时超时，重试保存也会继续更新同一个 Gist，而不是重复创建。
  writeGistRef({ owner, id: gistId });

  const verifiedPublic = await verifyPublicDocument(owner, gistId, updatedAt);

  applyPublishedDocument(verifiedPublic, 'published');
  writeCachedCards(verifiedPublic);

  // 当前管理员的完整视图（公开 + 仅管理员）只保留在内存中；退出登录会被清除。
  const adminLinks = cloneLinks(verifiedPrivate?.siteLinks ?? normalized);
  cardsState.adminLinks = adminLinks;
  cardsState.adminLoaded = true;
  cardsState.adminError = null;

  return {
    gistId,
    owner,
    document: verifiedPublic,
    privateGistId: verifiedPrivate ? privateGistId : null,
    adminLinks,
    footer: cloneFooterSettings(verifiedPublic.footer),
    fonts: cloneSiteFonts(verifiedPublic.fonts),
    favicon: verifiedPublic.favicon || DEFAULT_SITE_FAVICON
  };
}
