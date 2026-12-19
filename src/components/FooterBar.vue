<template>
  <footer class="site-footer">
    <div class="container footer-copyright">
      <span v-if="cfg.FOOTER_SITE">
        Copyright © {{ copyrightYear }}
        <a
          :href="cfg.FOOTER_SITE_URL"
          target="_blank"
          rel="noopener noreferrer"
          class="clickable footer-inline-link footer-site-link"
        >{{ cfg.FOOTER_SITE }}</a>
      </span>
      <span v-if="cfg.FOOTER_SITE"> • </span>
      <span>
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
      <template v-if="cfg.FOOTER_SOCIAL_ENABLED">
        <a
          v-for="item in socials"
          :key="item.name"
          :href="item.url"
          target="_blank"
          rel="noopener noreferrer"
          class="clickable footer-link"
        >
          <Icon size="16" class="footer-link-icon" aria-hidden="true">
            <component :is="iconMap[item.icon] || Envelope" />
          </Icon>
          <span>{{ item.name }}</span>
        </a>
      </template>

      <!-- 不提供游客设置：只有登录并通过 Worker 管理员白名单校验后才出现 Settings -->
      <button
        v-if="isAdmin"
        type="button"
        class="footer-link footer-action"
        title="管理主页卡片"
        @click="showAdminPanel = true"
      >
        <Icon size="16" class="footer-link-icon" aria-hidden="true"><Cog /></Icon>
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
        <Icon size="16" class="footer-link-icon" aria-hidden="true"><SignInAlt /></Icon>
        <span>{{ authState.isLoading ? 'Logging in…' : 'Login' }}</span>
      </button>

      <button
        v-if="isAuthenticated"
        type="button"
        class="footer-link footer-action"
        title="退出管理员登录"
        @click="handleLogout"
      >
        <Icon size="16" class="footer-link-icon" aria-hidden="true"><SignOutAlt /></Icon>
        <span>Exit</span>
      </button>
    </nav>

    <AdminPanel :open="showAdminPanel" @close="showAdminPanel = false" />
  </footer>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { Icon } from '@vicons/utils';
import { Cog, Envelope, SignInAlt, SignOutAlt } from '@vicons/fa';
import AdminPanel from './AdminPanel.vue';
import { SITE_CONFIG as cfg } from '../config';
import { siteIcon as iconMap } from '../IconMap';
import socialLinksData from '../data/socialLinks.json';
import {
  authState,
  isAdmin,
  isAuthenticated,
  loginWithGitHub,
  logout,
  oauthConfig
} from '../services/auth';

type SocialLink = { name: string; icon: string; url: string };

// 构建期静态导入：社交链接始终是公开只读内容。
const socials: SocialLink[] = socialLinksData.map((item) => ({ ...item }));
const showAdminPanel = ref(false);

const showSecondLine = computed(
  () =>
    (cfg.FOOTER_SOCIAL_ENABLED && socials.length > 0) ||
    oauthConfig.enabled ||
    isAuthenticated.value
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
.site-footer .footer-copyright {
  font-family: var(--footer-copyright-font, var(--global-font));
  font-size: 15px;
  line-height: 1.55;
}

/* 第一行文字链接：站点名与作者各自独立的字体配置 */
.footer-inline-link {
  color: inherit;
  text-decoration: none;
  font-weight: 600;
  background-image: linear-gradient(currentColor, currentColor);
  background-repeat: no-repeat;
  background-position: center 100%;
  background-size: 0% 2px;
  transition: background-size 0.3s ease-out;
}

.footer-inline-link:hover {
  background-size: 100% 2px;
}

.footer-inline-link:focus-visible {
  outline: 2px solid var(--text-color);
  outline-offset: 3px;
  border-radius: 3px;
}

.footer-site-link {
  font-family: var(--footer-site-font, var(--global-font));
}

.footer-powered-link {
  font-family: var(--footer-links-font, var(--global-font));
}

/* 第二行：公开社交链接 +（仅管理员）Settings + Login/Exit */
.footer-second-line {
  display: flex;
  justify-content: center;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 30px;
  margin-top: 7px;
  color: var(--text-color);
  font-family: var(--footer-social-font, var(--global-font));
}

.footer-link {
  appearance: none;
  -webkit-appearance: none;
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: 16px;
  font-weight: 400;
  line-height: 1.5;
  text-decoration: none;
  cursor: pointer;
  transition: opacity 0.2s ease;
}

.footer-link::after {
  content: '';
  position: absolute;
  left: 50%;
  bottom: -2px;
  width: 0;
  height: 1px;
  background: currentColor;
  transform: translateX(-50%);
  transition: width 0.3s ease;
}

.footer-link:hover::after,
.footer-link:focus-visible::after {
  width: 100%;
}

.footer-link:focus-visible {
  outline: 2px solid var(--text-color);
  outline-offset: 3px;
  border-radius: 3px;
}

.footer-link:disabled {
  opacity: 0.55;
  cursor: wait;
}

.footer-link-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  flex: none;
}

.footer-link-icon :deep(svg) {
  width: 18px;
  height: 18px;
}

@media (max-width: 768px) {
  .site-footer .footer-copyright {
    font-size: 14px;
  }

  .footer-second-line {
    gap: 6px 16px;
  }

  .footer-link {
    font-size: 14px;
  }

  .footer-link-icon {
    width: 16px;
    height: 16px;
  }

  .footer-link-icon :deep(svg) {
    width: 16px;
    height: 16px;
  }
}

@media (max-width: 480px) {
  .site-footer .footer-copyright {
    font-size: 13px;
  }

  .footer-second-line {
    gap: 4px 12px;
  }

  .footer-link {
    font-size: 12px;
    gap: 5px;
  }

  .footer-link-icon {
    width: 14px;
    height: 14px;
  }

  .footer-link-icon :deep(svg) {
    width: 14px;
    height: 14px;
  }
}
</style>
