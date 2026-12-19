import { computed, reactive } from 'vue';

export interface GitHubUser {
  login: string;
  name: string;
  avatar_url: string;
  email?: string;
}

interface TokenResponse {
  access_token?: string;
  token_type?: string;
  scope?: string;
  refresh_token?: string;
  expires_in?: number;
  error?: string;
}

interface StoredAuth {
  accessToken: string;
  refreshToken: string | null;
  expiresAt: number | null;
  user: GitHubUser;
}

const STORAGE_KEY = 'homepage_github_auth_v1';
const STATE_KEY = 'homepage_oauth_state';
const API_BASE = 'https://api.github.com';

const clientId = (import.meta.env.VITE_OAUTH_CLIENT_ID ?? '').trim();
const workerUrl = (import.meta.env.VITE_OAUTH_WORKER_URL ?? '').trim().replace(/\/+$/, '');
const explicitRedirectUri = (import.meta.env.VITE_OAUTH_REDIRECT_URI ?? '').trim();

/**
 * GitHub Actions Variables 里可能配置多个管理员（英文逗号分隔，与 Worker 的 ADMIN_USERS 对应）。
 * 但公开/私密卡片 Gist 只能由拥有它的同一个 GitHub 账号写入，因此取第一个用户名为“主管理员”：
 * 只有主管理员会看到 Settings 并负责发布；真正的服务端白名单校验仍在 Cloudflare Worker。
 */
export const ADMIN_GITHUB_LOGINS: readonly string[] = (import.meta.env.VITE_ADMIN_GITHUB_USER ?? 'GWen124')
  .split(',')
  .map((name) => name.trim().replace(/^@/, ''))
  .filter(Boolean);
export const ADMIN_GITHUB_LOGIN = ADMIN_GITHUB_LOGINS[0] || 'GWen124';

export const oauthConfig = {
  enabled: Boolean(clientId && workerUrl),
  clientId,
  workerUrl,
  redirectUri:
    explicitRedirectUri ||
    (typeof window === 'undefined' ? '' : `${window.location.origin}${window.location.pathname}`)
};

export const authState = reactive({
  accessToken: null as string | null,
  refreshToken: null as string | null,
  expiresAt: null as number | null,
  user: null as GitHubUser | null,
  isLoading: false,
  error: null as string | null
});

export const isAuthenticated = computed(() => Boolean(authState.accessToken && authState.user));
export const isAdmin = computed(
  () =>
    isAuthenticated.value &&
    Boolean(authState.user) &&
    authState.user!.login.toLowerCase() === ADMIN_GITHUB_LOGIN.toLowerCase()
);

function fetchWithTimeout(input: RequestInfo | URL, init: RequestInit = {}, timeout = 10000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  return fetch(input, { ...init, signal: controller.signal }).finally(() => clearTimeout(timer));
}

class AuthHttpError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'AuthHttpError';
    this.status = status;
  }
}

function mapWorkerError(raw: string): string {
  if (raw.startsWith('UNAUTHORIZED:')) {
    return `GitHub 账号 @${raw.slice('UNAUTHORIZED:'.length)} 不在本站管理员白名单中`;
  }
  return raw || 'GitHub 登录失败';
}

async function fetchGitHubUser(token: string): Promise<GitHubUser> {
  let response: Response;
  try {
    response = await fetchWithTimeout(`${API_BASE}/user`, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28'
      }
    });
  } catch {
    throw new AuthHttpError('无法连接 GitHub，请检查网络后重试', 0);
  }

  if (!response.ok) {
    throw new AuthHttpError(`获取 GitHub 用户信息失败（HTTP ${response.status}）`, response.status);
  }

  const data = (await response.json()) as Partial<GitHubUser> & { login?: string };
  if (!data.login) throw new AuthHttpError('GitHub 返回的用户信息无效', 400);

  return {
    login: data.login,
    name: data.name || data.login,
    avatar_url: data.avatar_url || '',
    email: data.email
  };
}

function persistAuth() {
  if (!authState.accessToken || !authState.user) return;
  try {
    const value: StoredAuth = {
      accessToken: authState.accessToken,
      refreshToken: authState.refreshToken,
      expiresAt: authState.expiresAt,
      user: authState.user
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
  } catch {
    // 存储不可用时仅保留本次会话的内存登录状态
  }
}

function restoreAuth() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const saved = JSON.parse(raw) as Partial<StoredAuth>;
    if (
      typeof saved.accessToken !== 'string' ||
      !saved.accessToken ||
      !saved.user ||
      typeof saved.user.login !== 'string'
    ) {
      localStorage.removeItem(STORAGE_KEY);
      return;
    }

    authState.accessToken = saved.accessToken;
    authState.refreshToken = typeof saved.refreshToken === 'string' ? saved.refreshToken : null;
    authState.expiresAt = typeof saved.expiresAt === 'number' ? saved.expiresAt : null;
    authState.user = saved.user;
  } catch {
    // 损坏的本地登录信息直接忽略
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* ignore */
    }
  }
}

function clearAuthStorage() {
  try {
    localStorage.removeItem(STORAGE_KEY);
    sessionStorage.removeItem(STATE_KEY);
  } catch {
    // ignore
  }
}

export function logout() {
  authState.accessToken = null;
  authState.refreshToken = null;
  authState.expiresAt = null;
  authState.user = null;
  authState.error = null;
  authState.isLoading = false;
  clearAuthStorage();
}

async function applyTokenResponse(tokenData: TokenResponse, previousRefreshToken?: string | null) {
  if (!tokenData.access_token) throw new Error('GitHub 未返回访问令牌');

  const user = await fetchGitHubUser(tokenData.access_token);
  if (user.login.toLowerCase() !== ADMIN_GITHUB_LOGIN.toLowerCase()) {
    throw new Error(`当前 GitHub 账号 @${user.login} 不是本站管理员`);
  }

  authState.accessToken = tokenData.access_token;
  authState.refreshToken = tokenData.refresh_token || previousRefreshToken || null;
  authState.expiresAt =
    typeof tokenData.expires_in === 'number' ? Date.now() + tokenData.expires_in * 1000 : null;
  authState.user = user;
  authState.error = null;
  persistAuth();
}

async function postWorker(path: string, body: Record<string, unknown>): Promise<Response> {
  try {
    return await fetchWithTimeout(
      `${workerUrl}${path}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      },
      12000
    );
  } catch {
    throw new Error('无法连接登录服务，请检查网络或 Worker 配置');
  }
}

class WorkerAuthError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'WorkerAuthError';
    this.status = status;
  }
}

async function readWorkerJson(response: Response): Promise<TokenResponse> {
  const data = (await response.json().catch(() => null)) as TokenResponse | null;
  if (!response.ok || !data || data.error) {
    throw new WorkerAuthError(mapWorkerError(data?.error || `登录服务返回 HTTP ${response.status}`), response.status);
  }
  return data;
}

async function exchangeCode(code: string) {
  const response = await postWorker('/callback', {
    code,
    redirect_uri: oauthConfig.redirectUri
  });
  const tokenData = await readWorkerJson(response);
  await applyTokenResponse(tokenData);
}

export async function refreshAccessToken(): Promise<boolean> {
  if (!oauthConfig.enabled || !authState.refreshToken) return false;

  const previousRefreshToken = authState.refreshToken;
  try {
    const response = await postWorker('/refresh', { refresh_token: previousRefreshToken });
    const tokenData = await readWorkerJson(response);
    await applyTokenResponse(tokenData, previousRefreshToken);
    return true;
  } catch (error) {
    const message = error instanceof Error ? error.message : '刷新登录状态失败';
    // 被白名单拒绝、refresh token 失效等明确的认证错误：清除本地登录。
    // 网络不可达 / Worker 或 GitHub 暂时性 5xx：保留本地登录，稍后还可以重试。
    const authRejected =
      (error instanceof WorkerAuthError && [400, 401, 403].includes(error.status)) ||
      (error instanceof AuthHttpError && error.status === 401);
    if (authRejected) {
      logout();
      authState.error = message;
    }
    console.warn('[auth] 刷新 GitHub 令牌失败：', message);
    return false;
  }
}

/** 返回可用的 access token；即将过期时先刷新。 */
export async function getValidAccessToken(): Promise<string | null> {
  if (!authState.accessToken) return null;

  if (
    authState.expiresAt &&
    authState.refreshToken &&
    Date.now() + 60 * 1000 >= authState.expiresAt
  ) {
    const refreshed = await refreshAccessToken();
    if (!refreshed) return null;
  }

  return authState.accessToken;
}

function generateState(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function cleanOAuthParams() {
  const url = new URL(window.location.href);
  ['code', 'state', 'error', 'error_description', 'error_uri'].forEach((key) => url.searchParams.delete(key));
  window.history.replaceState({}, document.title, `${url.pathname}${url.search}${url.hash}`);
}

/** 跳转到 GitHub 授权页。state 存在 sessionStorage，回调时必须完全一致。 */
export function loginWithGitHub() {
  if (!oauthConfig.enabled) {
    authState.error = '尚未配置 GitHub 登录（缺少 Client ID 或 Worker URL）';
    return;
  }

  const state = generateState();
  try {
    sessionStorage.setItem(STATE_KEY, state);
  } catch {
    authState.error = '浏览器禁止了 sessionStorage，无法安全发起登录';
    return;
  }

  const params = new URLSearchParams({
    client_id: oauthConfig.clientId,
    redirect_uri: oauthConfig.redirectUri,
    scope: 'read:user gist',
    state,
    allow_signup: 'false'
  });
  window.location.assign(`https://github.com/login/oauth/authorize?${params.toString()}`);
}

let initPromise: Promise<void> | null = null;

async function handleOAuthCallback(): Promise<boolean> {
  const params = new URLSearchParams(window.location.search);
  const code = params.get('code');
  const state = params.get('state');
  const oauthError = params.get('error');
  if (!code && !state && !oauthError) return false;

  let savedState: string | null = null;
  try {
    savedState = sessionStorage.getItem(STATE_KEY);
  } catch {
    savedState = null;
  }

  cleanOAuthParams();
  try {
    sessionStorage.removeItem(STATE_KEY);
  } catch {
    /* ignore */
  }

  if (oauthError) {
    throw new Error(params.get('error_description') || `GitHub 授权失败：${oauthError}`);
  }
  if (!code || !state || !savedState || state !== savedState) {
    throw new Error('登录状态校验失败，请重新点击 Login');
  }

  authState.isLoading = true;
  try {
    await exchangeCode(code);
  } finally {
    authState.isLoading = false;
  }
  return true;
}

/**
 * 应用启动时调用：恢复本地登录、处理 OAuth 回调、校验/续期已有令牌。
 * 失败信息会写入 authState.error，并由应用入口弹出一次提示。
 */
export function initializeAuth(): Promise<void> {
  if (initPromise) return initPromise;

  initPromise = (async () => {
    if (!oauthConfig.enabled) return;

    restoreAuth();

    try {
      const handled = await handleOAuthCallback();
      if (handled) return;
    } catch (error) {
      logout();
      authState.error = error instanceof Error ? error.message : 'GitHub 登录失败';
      return;
    }

    if (!authState.accessToken) return;

    // 令牌有明确过期时间且即将过期：优先走 refresh token。
    if (
      authState.expiresAt &&
      authState.refreshToken &&
      Date.now() + 5 * 60 * 1000 >= authState.expiresAt
    ) {
      if (await refreshAccessToken()) return;
      if (!authState.accessToken) return;
    }

    try {
      const user = await fetchGitHubUser(authState.accessToken);
      if (user.login.toLowerCase() !== ADMIN_GITHUB_LOGIN.toLowerCase()) {
        logout();
        authState.error = `当前 GitHub 账号 @${user.login} 不是本站管理员`;
        return;
      }
      authState.user = user;
      authState.error = null;
      persistAuth();
    } catch (error) {
      const status = error instanceof AuthHttpError ? error.status : 0;
      if (status === 401) {
        if (authState.refreshToken && (await refreshAccessToken())) return;
        logout();
        authState.error = 'GitHub 登录已过期，请重新登录';
      } else if (status !== 0) {
        logout();
        authState.error = error instanceof Error ? error.message : '校验 GitHub 登录失败';
      } else {
        // 网络暂时不可用时保留本地登录，稍后发布失败会给出明确提示。
        console.warn('[auth] 暂时无法校验 GitHub 登录：', error);
      }
    }
  })().finally(() => {
    // 允许在页面生命周期内再次显式调用 initializeAuth 进行重试
    initPromise = null;
  });

  return initPromise;
}
