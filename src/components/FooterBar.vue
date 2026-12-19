<template>
  <footer class="site-footer">
    <div class="footer-content footer-copyright">
      <span class="footer-copy-group">
        Copyright © {{ copyrightYear }}
        <a
          :href="footer.websiteUrl"
          target="_blank"
          rel="noopener noreferrer"
          class="clickable footer-inline-link footer-site-link"
        >{{ footer.websiteText }}</a>
      </span>
      <span class="footer-sep" aria-hidden="true">•</span>
      <span class="footer-power-group">
        Powered by
        <a
          href="https://github.com/GWen124/HomePage"
          target="_blank"
          rel="noopener noreferrer"
          class="clickable footer-inline-link footer-powered-link"
        >Wen</a>
      </span>
    </div>

    <nav v-if="showSecondLine" class="footer-second-line" aria-label="页脚链接与账户">
      <template v-if="footer.secondLineEnabled">
        <a
          v-for="item in visibleFooterLinks"
          :key="`${item.name}-${item.url}`"
          :href="item.url"
          target="_blank"
          rel="noopener noreferrer"
          class="clickable footer-link"
        >
          <Icon size="18" class="footer-link-icon" aria-hidden="true">
            <component :is="resolveCardIcon(item.icon)" />
          </Icon>
          <span>{{ item.name }}</span>
        </a>
      </template>

      <!-- 不提供游客设置：只有登录并通过 Worker 管理员白名单校验后才出现 Settings -->
      <button
        v-if="isAdmin"
        type="button"
        class="footer-link footer-action"
        title="管理主页卡片与 Footer 设置"
        @click="showAdminPanel = true"
      >
        <Icon size="18" class="footer-link-icon" aria-hidden="true"><Cog /></Icon>
        <span>Settings</span>
      </button>

      <button
        v-if="oauthConfig.enabled && !isAuthenticated"
        type="button"
        class="footer-link footer-action"
        title="使用 GitHub 管理员账号登录"
        :disabled="authState.isLoading"
        @click="handleLogin"
      >
        <Icon size="18" class="footer-link-icon" aria-hidden="true"><SignInAlt /></Icon>
        <span>{{ authState.isLoading ? 'Logging in…' : 'Login' }}</span>
      </button>

      <button
        v-if="isAuthenticated"
        type="button"
        class="footer-link footer-action"
        title="退出管理员登录"
        @click="handleLogout"
      >
        <Icon size="18" class="footer-link-icon" aria-hidden="true"><SignOutAlt /></Icon>
        <span>Exit</span>
      </button>
    </nav>

    <AdminPanel :open="showAdminPanel" @close="showAdminPanel = false" />
  </footer>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { Icon } from '@vicons/utils';
import { Cog, SignInAlt, SignOutAlt } from '@vicons/fa';
import AdminPanel from './AdminPanel.vue';
import { SITE_CONFIG as cfg } from '../config';
import { cardsState } from '../services/cards';
import { resolveCardIcon } from '../utils/cardIcons';
import {
  authState,
  isAdmin,
  isAuthenticated,
  loginWithGitHub,
  logout,
  oauthConfig
} from '../services/auth';

const showAdminPanel = ref(false);
const footer = computed(() => cardsState.footer);
const visibleFooterLinks = computed(() => cardsState.footer.links.filter((item) => item.enabled));

// 登录/设置入口始终保留，避免在后台隐藏公开链接后管理员自己无法再次进入设置。
const showSecondLine = computed(
  () =>
    oauthConfig.enabled ||
    isAuthenticated.value ||
    (cardsState.footer.secondLineEnabled && visibleFooterLinks.value.length > 0)
);

function handleLogin() {
  loginWithGitHub();
  if (authState.error) window.alert(authState.error);
}

function handleLogout() {
  if (!window.confirm('确定退出管理员登录吗？')) return;
  showAdminPanel.value = false;
  logout();
}

// 只比较年份：建站当年显示单年，跨年后显示范围。
// 直接取年份数字，避免 new Date('YYYY-MM-DD') 按 UTC 解析后在西半球时区被算成前一年。
const copyrightYear = computed(() => {
  const currentYear = new Date().getFullYear();
  const match = /(^|\D)(\d{4})(\D|$)/.exec(cfg.SITE_FOUNDED_DATE.trim());
  const foundedYear = match ? Number(match[2]) : NaN;

  if (!Number.isInteger(foundedYear) || foundedYear >= currentYear) {
    return String(currentYear);
  }

  return `${foundedYear}-${currentYear}`;
});
</script>

<style scoped>
/*
 * Footer 视觉参照 NavHub：
 * - 第一行版权 / 网站 / 作者，0.9rem，站点名和作者半粗
 * - 第二行社交链接 + Settings / Login / Exit，16px 常规字重
 * - 全 Footer 使用在线字体栈（Orbitron 英文数字优先 + Noto Sans SC 中文回退）
 * - 居中下划线由 0 展开到 100%，细线分割 + 上下两行紧凑间距
 */
.site-footer {
  color: var(--footer-color, #1e293b);
}

.footer-content {
  font-family: var(--footer-font-family, 'Orbitron', 'Noto Sans SC', system-ui, sans-serif);
  font-size: 0.9rem;
  max-width: 80vw;
  margin: 0 auto;
  padding: 0 24px;
  text-align: center;
  color: var(--footer-color, #1e293b);
  transition: color 0.4s ease;
}

.footer-copyright {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  column-gap: 7px;
  row-gap: 2px;
  margin-bottom: 1px;
}

.footer-copy-group,
.footer-power-group {
  white-space: nowrap;
}

.footer-inline-link,
.footer-link {
  color: inherit;
  text-decoration: none;
  position: relative;
  display: inline-flex;
  align-items: center;
  font-family: inherit;
  transition: color 0.4s ease;
}

.footer-inline-link {
  font-size: inherit;
  font-weight: 600;
  border: 0;
  background: transparent;
}

.footer-inline-link::after,
.footer-link::after {
  content: '';
  position: absolute;
  bottom: -2px;
  left: 50%;
  width: 0;
  height: 1px;
  background-color: currentColor;
  transition: all 0.3s ease;
  transform: translateX(-50%);
}

.footer-inline-link:hover::after,
.footer-inline-link:focus-visible::after,
.footer-link:hover::after,
.footer-link:focus-visible::after {
  width: 100%;
}

.footer-inline-link:focus-visible,
.footer-link:focus-visible {
  outline: 2px solid var(--footer-color, currentColor);
  outline-offset: 3px;
  border-radius: 3px;
}

.footer-second-line {
  display: flex;
  justify-content: center;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 32px;
  /* 第二行与第一行使用同一套在线字体栈：Orbitron 英文/数字优先，中文回退 Noto Sans SC */
  font-family: var(--footer-font-family, 'Orbitron', 'Noto Sans SC', system-ui, sans-serif);
}

.footer-second-line .footer-link {
  font-size: 16px;
  font-weight: 400;
}

.footer-link {
  appearance: none;
  -webkit-appearance: none;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  cursor: pointer;
}

.footer-link:disabled {
  opacity: 0.55;
  cursor: wait;
}

.footer-link-icon {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  margin-right: 6px;
  font-size: 18px;
}

.footer-link-icon :deep(svg) {
  width: 18px;
  height: 18px;
}

@media (max-width: 768px) {
  .footer-content {
    padding: 0 16px;
  }

  .footer-second-line {
    gap: 6px 16px;
  }

  .footer-second-line .footer-link {
    font-size: 14px;
  }

  .footer-link-icon {
    width: 16px;
    height: 16px;
    font-size: 16px;
  }

  .footer-link-icon :deep(svg) {
    width: 16px;
    height: 16px;
  }
}

@media (max-width: 480px) {
  .footer-copyright {
    column-gap: 0;
    row-gap: 3px;
    font-size: 0.84rem;
  }

  .footer-sep {
    display: none;
  }

  .footer-second-line {
    gap: 4px 12px;
  }

  .footer-second-line .footer-link {
    font-size: 12px;
  }

  .footer-link-icon {
    width: 14px;
    height: 14px;
    font-size: 14px;
    margin-right: 5px;
  }

  .footer-link-icon :deep(svg) {
    width: 14px;
    height: 14px;
  }
}
</style>
