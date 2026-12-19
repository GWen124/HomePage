<template>
  <header class="site-header">
    <div class="container">
      <button type="button" class="header-content" aria-label="回到顶部" @click="goHome">
        <Icon v-if="headerIcon" size="18" class="header-icon" aria-hidden="true">
          <component :is="headerIconComponent" />
        </Icon>
        <strong>{{ headerText }}</strong>
      </button>

      <div class="theme-switcher">
        <!-- 桌面端主题切换：鼠标悬停、键盘聚焦都可以展开 -->
        <div
          class="theme-dropdown desktop-only"
          @mouseenter="openDropdown"
          @mouseleave="closeDropdown"
          @focusin="openDropdown"
          @focusout="handleFocusOut"
          @keydown.esc="closeDropdownNow"
        >
          <div class="theme-menu-container" :class="{ expanded: isDropdownOpen }" role="group" aria-label="主题模式">
            <button
              v-for="(mode, index) in themeModes"
              :key="mode.value"
              type="button"
              class="theme-menu-item"
              :class="{ 'is-active': themeMode === mode.value }"
              :title="mode.label"
              :aria-label="mode.label"
              :aria-pressed="themeMode === mode.value"
              :tabindex="isDropdownOpen || themeMode === mode.value ? 0 : -1"
              :aria-hidden="!isDropdownOpen && themeMode !== mode.value"
              :style="{ '--delay': `${index * 0.1}s` }"
              @click="selectTheme(mode.value)"
            >
              <Icon size="16" aria-hidden="true">
                <component :is="mode.icon" />
              </Icon>
            </button>
          </div>
        </div>

        <!-- 移动端主题切换：点击在 日间 → 夜间 → 跟随系统 之间循环 -->
        <div class="mobile-theme-switcher mobile-only">
          <button
            type="button"
            class="mobile-theme-btn"
            :title="themeTitle"
            :aria-label="`主题模式：${themeTitle}，点击切换`"
            @click="toggleMobileTheme"
          >
            <Icon size="18" aria-hidden="true">
              <component :is="themeIcon" />
            </Icon>
          </button>
        </div>
      </div>
    </div>
  </header>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, type Component } from 'vue';
import { SITE_CONFIG as cfg } from '../config';
import { Icon } from '@vicons/utils';
import { Server, Sun, Moon, Adjust } from '@vicons/fa';
import { siteIcon as iconMap } from '../IconMap';

type ThemeMode = 'light' | 'dark' | 'auto';
type ThemeOption = { value: ThemeMode; label: string; icon: Component };

const themeMode = ref<ThemeMode>(readStoredTheme());
const isDropdownOpen = ref(false);

const themeModes: readonly ThemeOption[] = [
  { value: 'light', label: '日间模式', icon: Sun },
  { value: 'auto', label: '跟随系统', icon: Adjust },
  { value: 'dark', label: '夜间模式', icon: Moon }
];

function isThemeMode(value: unknown): value is ThemeMode {
  return value === 'light' || value === 'dark' || value === 'auto';
}

/** localStorage 在隐私模式/禁用存储时可能抛异常，统一回退到跟随系统 */
function readStoredTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem('theme-mode');
    return isThemeMode(saved) ? saved : 'auto';
  } catch {
    return 'auto';
  }
}

function persistTheme(mode: ThemeMode) {
  try {
    localStorage.setItem('theme-mode', mode);
  } catch {
    // 无法持久化时仅本次会话生效
  }
}

// 图标名不区分大小写：统一转成小写后查找，找不到再回退 Server。
const iconLookup = new Map(Object.entries(iconMap).map(([name, icon]) => [name.toLowerCase(), icon]));

// 解析品牌标识："图标名称|品牌文字"。没有 "|" 时整段都是文字，不显示图标。
const headerParts = computed(() => {
  const raw = cfg.HEADER_BRAND.trim();
  const separatorIndex = raw.indexOf('|');

  if (separatorIndex === -1) {
    return { icon: '', text: raw };
  }

  return {
    icon: raw.slice(0, separatorIndex).trim(),
    text: raw.slice(separatorIndex + 1).trim()
  };
});

const headerIcon = computed(() => headerParts.value.icon);
const headerText = computed(() => headerParts.value.text);
const headerIconComponent = computed<Component>(() => {
  if (!headerIcon.value) return Server;
  return iconLookup.get(headerIcon.value.toLowerCase()) ?? Server;
});

const themeIcon = computed<Component>(() => {
  switch (themeMode.value) {
    case 'light':
      return Sun;
    case 'dark':
      return Moon;
    default:
      return Adjust;
  }
});

const themeTitle = computed(() => {
  switch (themeMode.value) {
    case 'light':
      return '日间模式';
    case 'dark':
      return '夜间模式';
    default:
      return '跟随系统';
  }
});

let closeTimer: ReturnType<typeof setTimeout> | undefined;

function clearCloseTimer() {
  if (closeTimer !== undefined) {
    clearTimeout(closeTimer);
    closeTimer = undefined;
  }
}

function openDropdown() {
  clearCloseTimer();
  isDropdownOpen.value = true;
}

function closeDropdown() {
  clearCloseTimer();
  closeTimer = setTimeout(() => {
    isDropdownOpen.value = false;
    closeTimer = undefined;
  }, 80);
}

function closeDropdownNow() {
  clearCloseTimer();
  isDropdownOpen.value = false;
}

/** 焦点仍在主题菜单内部时保持展开，移出后延迟收起 */
function handleFocusOut(event: FocusEvent) {
  const menu = event.currentTarget as HTMLElement | null;
  const nextTarget = event.relatedTarget as Node | null;
  if (!menu || !nextTarget || !menu.contains(nextTarget)) {
    closeDropdown();
  }
}

function toggleMobileTheme() {
  const modes: ThemeMode[] = ['light', 'dark', 'auto'];
  const nextIndex = (modes.indexOf(themeMode.value) + 1) % modes.length;
  selectTheme(modes[nextIndex]);
}

function selectTheme(mode: ThemeMode) {
  themeMode.value = mode;
  closeDropdownNow();
  persistTheme(mode);
  applyTheme();
}

const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');

function applyTheme() {
  const root = document.documentElement;
  const isDark = themeMode.value === 'dark' || (themeMode.value === 'auto' && mediaQuery.matches);

  root.classList.toggle('dark', isDark);
  root.classList.toggle('light', !isDark);
  root.style.colorScheme = isDark ? 'dark' : 'light';
}

function handleSystemThemeChange() {
  if (themeMode.value === 'auto') applyTheme();
}

function goHome() {
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

onMounted(() => {
  // 首屏类名已由 index.html 中的内联脚本提前设置，这里负责同步状态和监听系统主题变化。
  themeMode.value = readStoredTheme();
  applyTheme();
  mediaQuery.addEventListener('change', handleSystemThemeChange);
});

onUnmounted(() => {
  clearCloseTimer();
  mediaQuery.removeEventListener('change', handleSystemThemeChange);
});
</script>

<style scoped>
.container {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.header-content {
  display: flex;
  align-items: center;
  gap: 2px;
  cursor: pointer;
  transition: opacity 0.2s ease;
  opacity: 1 !important;
}

.header-content:hover {
  opacity: 0.7;
}

.header-icon {
  color: var(--text-color) !important;
  margin: 0;
  padding: 0;
  line-height: 1;
  display: inline-flex;
  align-items: center;
}

.header-content strong {
  margin: 0 !important;
  padding: 0;
  line-height: 1;
  letter-spacing: 0;
  color: var(--text-color) !important;
  font-size: 18px !important;
  font-weight: 700 !important;
  font-family: var(--header-font-family, var(--header-font)) !important;
}

.theme-switcher {
  display: flex;
  align-items: center;
  position: relative;
  height: 36px; /* 固定高度 */
}

.theme-dropdown {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: 8px;
  background: transparent;
  transition: all 0.3s ease; /* 平滑过渡 */
  overflow: hidden; /* 隐藏溢出内容 */
  height: 36px; /* 匹配 switcher 高度 */
}


/* 主题菜单容器 - 中心扩散效果 */
.theme-menu-container {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
  width: 36px; /* 初始只显示中心按钮 */
  transition: width 0.3s cubic-bezier(0.4, 0, 0.2, 1);
}

/* 展开状态 - 容器变宽 */
.theme-menu-container.expanded {
  width: 120px;
}


.theme-menu-item {
  position: absolute;
  background: #ffffff;
  border: none;
  border-radius: 8px;
  padding: 8px;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #6b7280;
  width: 36px;
  height: 36px;
  box-shadow: none;
  transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
  transition-delay: var(--delay, 0s);
  opacity: 0;
  transform: scale(0.8) translateY(10px);
  left: 50%;
  top: 50%;
  margin-left: -18px;
  margin-top: -18px;
}

/* 展开时按钮从中心扩散 */
.theme-menu-container.expanded .theme-menu-item {
  opacity: 1;
  transform: scale(1) translateY(0);
}

/* 收回时按钮动画 - 解决闪烁问题 */
.theme-menu-container:not(.expanded) .theme-menu-item {
  opacity: 0;
  transform: scale(0.8) translateY(10px);
  transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
}

/* 按钮位置 - 中心扩散布局 */
.theme-menu-container.expanded .theme-menu-item:nth-child(1) {
  left: 0;
  margin-left: 0;
}

.theme-menu-container.expanded .theme-menu-item:nth-child(2) {
  left: 50%;
  margin-left: -18px;
}

.theme-menu-container.expanded .theme-menu-item:nth-child(3) {
  left: 100%;
  margin-left: -36px;
}

/* 当前激活的按钮始终显示在中心 */
.theme-menu-item.is-active {
  opacity: 1 !important;
  transform: scale(1) translateY(0) !important;
  z-index: 10;
  transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
}

.theme-menu-item:hover {
  background: #f3f4f6;
  color: #374151;
}

.theme-menu-item.is-active {
  background: transparent;
  color: #374151;
  border: none;
}


/* 移动端专用主题切换 */
.mobile-theme-switcher {
  display: none;
}

.mobile-theme-btn {
  background: #ffffff;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  padding: 8px;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #6b7280;
  width: 36px;
  height: 36px;
  transition: all 0.2s ease;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
}

.mobile-theme-btn:hover {
  background: #f9fafb;
  color: #374151;
  border-color: #d1d5db;
}

.mobile-theme-btn:active {
  transform: scale(0.95);
}


/* 响应式显示控制 */
@media (max-width: 768px) {
  .desktop-only {
    display: none !important;
  }
  
  .mobile-only {
    display: block !important;
  }
}

@media (min-width: 769px) {
  .desktop-only {
    display: flex !important;
  }
  
  .mobile-only {
    display: none !important;
  }
}

/* 可访问性与原生按钮重置 */
.header-content {
  appearance: none;
  -webkit-appearance: none;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
}

.header-content:focus-visible,
.theme-menu-item:focus-visible,
.mobile-theme-btn:focus-visible {
  outline: 2px solid var(--text-color);
  outline-offset: 2px;
}

/* 收起状态下不可见的选项不应拦截点击 */
.theme-menu-container:not(.expanded) .theme-menu-item:not(.is-active) {
  pointer-events: none;
}

/* ==================== UI 美化：品牌胶囊与玻璃主题按钮 ==================== */
.header-content {
  gap: 9px;
  padding: 4px 12px 4px 5px;
  border: 1px solid transparent;
  border-radius: 999px;
  background: transparent;
  opacity: 1 !important;
  transition: background-color 0.22s ease, border-color 0.22s ease, opacity 0.22s ease;
}

.header-content:hover {
  opacity: 1 !important;
  background: var(--accent-soft);
  border-color: var(--accent-border);
}

.header-content:focus-visible {
  outline: 2px solid var(--accent, var(--text-color));
  outline-offset: 2px;
  border-radius: 999px;
}

.header-icon {
  box-sizing: border-box;
  width: 32px;
  height: 32px;
  padding: 7px;
  border-radius: 11px;
  color: var(--accent-strong, var(--accent, var(--text-color))) !important;
  background: var(--accent-soft);
  border: 1px solid var(--accent-border);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.12);
  transition: transform 0.25s ease, background-color 0.25s ease, color 0.25s ease;
}

.header-content:hover .header-icon {
  transform: rotate(-4deg) scale(1.04);
  color: var(--accent-contrast, #fff) !important;
  background: var(--accent-strong, var(--accent));
}

.header-content strong {
  font-size: 20px !important;
  letter-spacing: 0.02em;
  color: var(--text-color) !important;
}

.theme-dropdown {
  box-sizing: border-box;
  height: 38px;
  border: 1px solid var(--border-color);
  border-radius: 12px;
  background: var(--surface-soft, transparent);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.06);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  transition: border-color 0.22s ease, background-color 0.22s ease, box-shadow 0.22s ease;
}

.theme-dropdown:hover {
  border-color: var(--accent-border);
  box-shadow: 0 0 0 4px var(--accent-soft);
}

.theme-menu-container {
  height: 36px;
  width: 36px;
}

.theme-menu-item {
  background: transparent !important;
  box-shadow: none !important;
  color: var(--text-muted) !important;
}

.theme-menu-item:hover {
  background: var(--accent-soft) !important;
  color: var(--accent-strong, var(--accent)) !important;
}

.theme-menu-item.is-active {
  background: transparent !important;
  color: var(--accent, var(--text-color)) !important;
}

.mobile-theme-btn {
  box-sizing: border-box;
  width: 38px;
  height: 38px;
  padding: 8px;
  border-radius: 12px;
  color: var(--accent-strong, var(--accent, var(--text-color))) !important;
  background: var(--surface-soft, transparent) !important;
  border: 1px solid var(--border-color) !important;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.06);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  transition: transform 0.22s ease, border-color 0.22s ease, background-color 0.22s ease, box-shadow 0.22s ease;
}

.mobile-theme-btn:hover {
  color: var(--accent-strong, var(--accent)) !important;
  background: var(--accent-soft) !important;
  border-color: var(--accent-border) !important;
  box-shadow: 0 0 0 4px var(--accent-soft);
  transform: translateY(-1px);
}

.mobile-theme-btn:active {
  transform: scale(0.95);
}
</style>
