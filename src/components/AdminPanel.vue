<template>
  <Teleport to="body">
    <div v-if="open" class="admin-overlay" @click.self="requestClose">
      <section class="admin-panel" role="dialog" aria-modal="true" aria-labelledby="admin-title">
        <header class="admin-header">
          <div>
            <h2 id="admin-title">主页设置</h2>
            <p class="admin-subtitle">管理主页卡片与 Footer 展示；保存并发布后，所有访客刷新页面都会看到最新设置。</p>
          </div>
          <button ref="closeButton" type="button" class="icon-btn" aria-label="关闭设置" @click="requestClose">
            <Icon size="18"><Times /></Icon>
          </button>
        </header>

        <div class="admin-meta" aria-live="polite">
          <span class="meta-dot" :class="{ online: cardsState.source === 'published' }"></span>
          <span>当前数据：{{ sourceLabel }}</span>
          <span v-if="updatedLabel"> · 最近发布：{{ updatedLabel }}</span>
          <span v-if="authState.user"> · 登录账号：@{{ authState.user.login }}</span>
        </div>

        <div class="admin-tabs" role="tablist" aria-label="设置分类">
          <button
            type="button"
            role="tab"
            class="admin-tab"
            :class="{ active: activeTab === 'cards' }"
            :aria-selected="activeTab === 'cards'"
            @click="activeTab = 'cards'"
          >卡片管理</button>
          <button
            type="button"
            role="tab"
            class="admin-tab"
            :class="{ active: activeTab === 'footer' }"
            :aria-selected="activeTab === 'footer'"
            @click="activeTab = 'footer'"
          >Footer 设置</button>
          <button
            type="button"
            role="tab"
            class="admin-tab"
            :class="{ active: activeTab === 'fonts' }"
            :aria-selected="activeTab === 'fonts'"
            @click="activeTab = 'fonts'"
          >字体设置</button>
          <button
            type="button"
            role="tab"
            class="admin-tab"
            :class="{ active: activeTab === 'site' }"
            :aria-selected="activeTab === 'site'"
            @click="activeTab = 'site'"
          >站点设置</button>
        </div>

        <div class="admin-body">
          <div v-if="notice" class="admin-notice success" role="status">
            <span>{{ notice }}</span>
          </div>
          <div v-if="errorMessages.length > 0" class="admin-notice error" role="alert">
            <Icon size="18"><ExclamationTriangle /></Icon>
            <div>
              <strong>没有发布成功</strong>
              <p v-for="(message, index) in errorMessages" :key="index">{{ message }}</p>
            </div>
          </div>

          <template v-if="activeTab === 'cards'">
          <div class="list-heading">
            <div>
              <strong>卡片列表</strong>
              <span class="count-badge">
                {{ draft.length }} 张<template v-if="adminOnlyCount > 0"> · {{ adminOnlyCount }} 张仅管理员可见</template>
              </span>
            </div>
            <button type="button" class="btn btn-add" :disabled="saving || !cardsState.adminLoaded" @click="addCard">
              <Icon size="16"><Plus /></Icon>
              添加卡片
            </button>
          </div>

          <div v-if="!cardsState.adminLoaded" class="empty-state">
            <p>{{ cardsState.adminLoading ? '正在读取管理员卡片…' : '暂时无法加载卡片数据' }}</p>
            <span>需要同时读取公开卡片与你的私密卡片（仅管理员可见），避免保存时漏掉私密卡片。</span>
          </div>

          <div v-else-if="draft.length === 0" class="empty-state">
            <p>当前没有卡片。</p>
            <span>点击「添加卡片」创建第一张；保存并发布后页面会同步清空。</span>
          </div>

          <div v-else class="card-list">
            <article
              v-for="(item, index) in draft"
              :key="item._key"
              class="edit-card"
              :class="{ 'admin-only-card': item.visibility === 'admin' }"
            >
              <div class="edit-card-head">
                <div class="card-head-left">
                  <span class="card-index">#{{ index + 1 }}</span>
                  <label class="visibility-toggle" :class="{ checked: item.visibility === 'admin' }">
                    <input
                      type="checkbox"
                      class="visibility-checkbox"
                      :checked="item.visibility === 'admin'"
                      :disabled="saving"
                      @change="setVisibility(item, $event)"
                    />
                    <Icon size="13" aria-hidden="true">
                      <component :is="item.visibility === 'admin' ? Lock : Eye" />
                    </Icon>
                    <span>{{ item.visibility === 'admin' ? '仅管理员可见' : '所有访客可见' }}</span>
                  </label>
                </div>
                <div class="card-actions">
                  <button
                    type="button"
                    class="icon-btn small"
                    :disabled="saving || index === 0"
                    :aria-label="`上移第 ${index + 1} 张卡片`"
                    title="上移"
                    @click="moveCard(index, -1)"
                  >
                    <Icon size="15"><ArrowUp /></Icon>
                  </button>
                  <button
                    type="button"
                    class="icon-btn small"
                    :disabled="saving || index === draft.length - 1"
                    :aria-label="`下移第 ${index + 1} 张卡片`"
                    title="下移"
                    @click="moveCard(index, 1)"
                  >
                    <Icon size="15"><ArrowDown /></Icon>
                  </button>
                  <button
                    type="button"
                    class="icon-btn small danger"
                    :disabled="saving"
                    :aria-label="`删除第 ${index + 1} 张卡片`"
                    title="删除"
                    @click="removeCard(index)"
                  >
                    <Icon size="15"><TrashAlt /></Icon>
                  </button>
                </div>
              </div>

              <div class="fields">
                <div class="field icon-field">
                  <span>图标（xicon）</span>
                  <IconPicker v-model="item.icon" :disabled="saving" />
                </div>

                <label class="field">
                  <span>名称</span>
                  <input
                    v-model="item.name"
                    class="control"
                    type="text"
                    maxlength="100"
                    placeholder="例如：博客"
                    autocomplete="off"
                    :disabled="saving"
                  />
                </label>

                <label class="field wide">
                  <span>链接</span>
                  <input
                    v-model="item.link"
                    class="control"
                    type="url"
                    inputmode="url"
                    maxlength="2048"
                    placeholder="https://example.com/"
                    autocomplete="off"
                    spellcheck="false"
                    :disabled="saving"
                  />
                </label>

                <label class="field wide">
                  <span>描述</span>
                  <input
                    v-model="item.description"
                    class="control"
                    type="text"
                    maxlength="300"
                    placeholder="一句话介绍这个站点"
                    autocomplete="off"
                    :disabled="saving"
                  />
                </label>
              </div>
            </article>
          </div>
          </template>

          <div v-else-if="activeTab === 'footer'" class="footer-settings">
            <section class="settings-card">
              <div class="settings-card-head">
                <h3>Footer 信息</h3>
                <p>位于版权第一行的站点文本与链接。作者 Powered by Wen 与 NavHub 一样保持固定，不提供修改。</p>
              </div>
              <div class="footer-form-grid">
                <label class="field">
                  <span>网站文本</span>
                  <input
                    v-model="footerDraft.websiteText"
                    class="control"
                    type="text"
                    maxlength="100"
                    placeholder="例如：GW124.COM"
                    autocomplete="off"
                    :disabled="saving"
                  />
                </label>
                <label class="field">
                  <span>网站链接</span>
                  <input
                    v-model="footerDraft.websiteUrl"
                    class="control"
                    type="url"
                    inputmode="url"
                    maxlength="2048"
                    placeholder="https://gw124.com/"
                    autocomplete="off"
                    spellcheck="false"
                    :disabled="saving"
                  />
                </label>
              </div>
            </section>

            <section class="settings-card">
              <div class="settings-card-head">
                <h3>Footer 第二行链接</h3>
                <p>与 NavHub 相同：支持显示/隐藏、上移/下移、删除和修改链接，图标从内置 xicon 图标库选择。发布后所有访客都会看到更新。</p>
              </div>

              <label class="footer-line-toggle">
                <input v-model="footerDraft.secondLineEnabled" type="checkbox" :disabled="saving" />
                <span>显示 Footer 第二行公开链接</span>
              </label>
              <p class="settings-hint">关闭后只隐藏公开社交链接；未登录时的 Login 与登录后的 Settings / Exit 入口始终保留，避免管理员无法再次进入设置。</p>

              <div class="footer-links-manager">
                <div
                  v-for="(link, index) in footerDraft.links"
                  :key="link._key"
                  class="footer-edit-item"
                  :class="{ 'is-hidden-link': !link.enabled }"
                >
                  <div class="footer-edit-head">
                    <div class="footer-edit-title">
                      <span class="footer-link-index">{{ index + 1 }}</span>
                      <span class="footer-edit-name">{{ link.name || '未命名链接' }}</span>
                      <span v-if="!link.enabled" class="footer-hidden-badge">已隐藏</span>
                    </div>
                    <div class="footer-edit-controls">
                      <label class="footer-switch-label" :title="link.enabled ? '点击在主页隐藏' : '点击在主页显示'">
                        <input
                          type="checkbox"
                          class="footer-switch-input"
                          :checked="link.enabled"
                          :disabled="saving"
                          @change="setFooterLinkEnabled(link, $event)"
                        />
                        <span class="footer-switch-track"><span class="footer-switch-thumb"></span></span>
                        <span class="footer-switch-text">{{ link.enabled ? '显示' : '隐藏' }}</span>
                      </label>
                      <button
                        type="button"
                        class="icon-btn small"
                        :disabled="saving || index === 0"
                        :aria-label="`上移 Footer 第 ${index + 1} 个链接`"
                        title="上移"
                        @click="moveFooterLink(index, -1)"
                      >
                        <Icon size="15"><ArrowUp /></Icon>
                      </button>
                      <button
                        type="button"
                        class="icon-btn small"
                        :disabled="saving || index === footerDraft.links.length - 1"
                        :aria-label="`下移 Footer 第 ${index + 1} 个链接`"
                        title="下移"
                        @click="moveFooterLink(index, 1)"
                      >
                        <Icon size="15"><ArrowDown /></Icon>
                      </button>
                      <button
                        type="button"
                        class="icon-btn small danger"
                        :disabled="saving"
                        :aria-label="`删除 Footer 第 ${index + 1} 个链接`"
                        title="删除"
                        @click="removeFooterLink(index)"
                      >
                        <Icon size="15"><TrashAlt /></Icon>
                      </button>
                    </div>
                  </div>

                  <div class="footer-edit-fields">
                    <label class="field">
                      <span>名称</span>
                      <input
                        v-model="link.name"
                        class="control"
                        type="text"
                        maxlength="100"
                        placeholder="例如：Github"
                        autocomplete="off"
                        :disabled="saving"
                      />
                    </label>
                    <label class="field">
                      <span>URL</span>
                      <input
                        v-model="link.url"
                        class="control"
                        type="text"
                        inputmode="url"
                        maxlength="2048"
                        placeholder="https://example.com/ 或 mailto:name@example.com"
                        autocomplete="off"
                        spellcheck="false"
                        :disabled="saving"
                      />
                    </label>
                    <div class="field">
                      <span>图标（xicon）</span>
                      <IconPicker v-model="link.icon" :disabled="saving" />
                    </div>
                  </div>
                </div>

                <div v-if="footerDraft.links.length === 0" class="footer-empty">
                  还没有 Footer 第二行链接，点击下方按钮添加。
                </div>
                <button
                  type="button"
                  class="btn btn-add footer-add-btn"
                  :disabled="saving || footerDraft.links.length >= 50"
                  @click="addFooterLink"
                >
                  <Icon size="16"><Plus /></Icon>
                  添加链接
                </button>
              </div>
            </section>
          </div>

          <div v-else-if="activeTab === 'fonts'" class="font-settings">
            <section class="settings-card font-settings-card">
              <div class="font-settings-head">
                <div class="settings-card-head">
                  <h3>区域字体设置</h3>
                  <p>参照 NavHub 的字体配置方式，只保留主页实际使用的区域：站点标题栏（左上角标题）、顶部主标题、副标题、卡片、底部信息。每个区域都可选择 Google 在线字体或自定义字体直链；也可以打开「使用专用字体」开关，勾选后该区域不采用在线字体，改用 src/config.ts 中为该区域专门配置的字体（主标题即 INTRO_TITLE_FONT 的 brand.ttf，站点标题栏即 HEADER_FONT）。</p>
                </div>
                <button type="button" class="btn font-preview-btn" :disabled="saving" @click="previewFontsNow">
                  <Icon size="16"><Eye /></Icon>
                  立即预览字体
                </button>
              </div>
              <p class="settings-hint font-settings-tip">
                「立即预览」只在当前浏览器临时应用，方便查看效果；点击底部「保存并发布」后才会写入公开配置，所有访客刷新都会使用新字体。关闭面板或撤销修改会恢复已发布字体。
              </p>

              <div class="font-regions">
                <FontRegionEditor
                  v-model="fontsDraft.brand"
                  title="站点标题栏字体（左上角标题）"
                  note="控制左上角站点标题「人生寂寞，知己难求。」及图标旁文字（SITE_CONFIG.HEADER_BRAND）；勾选开关后改用专用字体 HEADER_FONT"
                  region="brand"
                  dedicated-font-family="var(--header-font, var(--global-font))"
                  preview-text="人生寂寞，知己难求。 My Site 0123456789"
                  :disabled="saving"
                />
                <FontRegionEditor
                  v-model="fontsDraft.header"
                  title="顶部主标题字体（中文 / 英文数字）"
                  note="控制首页大标题 Hello World!；勾选开关后改用 SITE_CONFIG.INTRO_TITLE_FONT（当前 brand.ttf）"
                  region="header"
                  dedicated-font-family="var(--intro-title-font, var(--global-font))"
                  :disabled="saving"
                />
                <FontRegionEditor
                  v-model="fontsDraft.subtitle"
                  title="副标题字体（中文 / 英文数字）"
                  note="主标题下面的小字描述；勾选开关后改用 SITE_CONFIG.INTRO_SUBTITLE_FONT"
                  region="subtitle"
                  dedicated-font-family="var(--intro-subtitle-font, var(--global-font))"
                  preview-text="一个建立于 21 世纪的小站，存活于互联网的边缘。 0123456789"
                  :disabled="saving"
                />
                <FontRegionEditor
                  v-model="fontsDraft.cards"
                  title="卡片字体（中文 / 英文数字）"
                  note="主页所有卡片的名称与描述文字统一使用；勾选开关后改用全局 GLOBAL_FONT / 系统字体"
                  region="cards"
                  dedicated-font-family="var(--global-font)"
                  preview-text="博客 Blog · GitHub Proxy · 个人博客，分享美好生活。 0123456789"
                  :disabled="saving"
                />
                <FontRegionEditor
                  v-model="fontsDraft.footer"
                  title="底部信息字体（中文 / 英文数字）"
                  note="Footer 第一行与第二行链接；勾选开关后改用 SITE_CONFIG 的 FOOTER_* 专用字体（默认 brand）"
                  region="footer"
                  dedicated-font-family="var(--footer-copyright-font, var(--global-font))"
                  preview-text="Copyright © 2025-2026 GW124.COM • Powered by Wen · 0123456789"
                  :disabled="saving"
                />
              </div>
            </section>
          </div>

          <div v-else class="site-settings">
            <section class="settings-card site-favicon-card">
              <div class="settings-card-head">
                <h3>浏览器标签页图标（Favicon）</h3>
                <p>自定义浏览器标签页、收藏夹中显示的小图标。填写图片链接后保存发布，所有访客刷新页面即可看到新图标；留空保存会恢复内置默认图标。</p>
              </div>

              <div class="favicon-setting-row">
                <div class="favicon-preview-box" aria-hidden="true">
                  <img
                    v-if="!faviconPreviewFailed"
                    :src="faviconPreviewUrl"
                    alt=""
                    @load="faviconPreviewFailed = false"
                    @error="faviconPreviewFailed = true"
                  />
                  <span v-else class="favicon-preview-fallback">!</span>
                </div>
                <div class="favicon-input-area">
                  <label for="site-favicon-url">图标链接</label>
                  <input
                    id="site-favicon-url"
                    v-model="faviconDraft"
                    class="control favicon-url-input"
                    type="text"
                    inputmode="url"
                    autocomplete="off"
                    spellcheck="false"
                    placeholder="https://example.com/favicon.ico"
                    :disabled="saving"
                    @input="faviconPreviewFailed = false"
                  />
                  <p class="settings-hint">
                    支持 https:// 或 http:// 图片直链，也支持以 / 开头的站内路径。建议使用正方形 SVG、PNG 或 ICO，例如 64×64；留空保存恢复默认图标。当前链接：{{ faviconPreviewUrl }}
                  </p>
                </div>
              </div>
            </section>
          </div>
        </div>

        <footer class="admin-footer">
          <div class="footer-left">
            <button type="button" class="btn ghost" :disabled="saving || !cardsState.adminLoaded" @click="restoreBundled">
              {{ activeTab === 'cards' ? '填入内置默认' : activeTab === 'footer' ? '恢复默认 Footer' : activeTab === 'fonts' ? '恢复默认字体' : '恢复默认图标' }}
            </button>
            <button type="button" class="btn ghost" :disabled="saving || !cardsState.adminLoaded" @click="reloadDraft">撤销修改</button>
          </div>
          <div class="footer-right">
            <button type="button" class="btn" :disabled="saving" @click="requestClose">关闭</button>
            <button type="button" class="btn primary" :disabled="saving || !cardsState.adminLoaded || cardsState.adminLoading" @click="save">
              <Icon size="16"><Save /></Icon>
              {{ saving ? '正在发布…' : '保存并发布' }}
            </button>
          </div>
        </footer>
      </section>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import { Icon } from '@vicons/utils';
import {
  ArrowDown,
  ArrowUp,
  ExclamationTriangle,
  Eye,
  Lock,
  Plus,
  Save,
  Times,
  TrashAlt
} from '@vicons/fa';
import IconPicker from './IconPicker.vue';
import FontRegionEditor from './FontRegionEditor.vue';
import { authState } from '../services/auth';
import {
  CardsValidationError,
  bundledSiteLinks,
  cardsState,
  loadAdminCards,
  publishCards,
  type SiteLinkItem
} from '../services/cards';
import {
  FooterValidationError,
  bundledFooterSettings,
  cloneFooterSettings,
  type FooterLinkItem,
  type FooterSettings
} from '../services/footerSettings';
import {
  FontValidationError,
  applySiteFonts,
  bundledFontSettings,
  cloneSiteFonts,
  preloadSiteFonts,
  type SiteFontSettings
} from '../services/fontSettings';
import {
  DEFAULT_SITE_FAVICON,
  FaviconValidationError,
  validateAndNormalizeFavicon
} from '../services/faviconSettings';

type DraftLink = SiteLinkItem & { _key: string };
type DraftFooterLink = FooterLinkItem & { _key: string };
type DraftFooterSettings = Omit<FooterSettings, 'links'> & { links: DraftFooterLink[] };

const props = defineProps<{ open: boolean }>();
const emit = defineEmits<{ close: [] }>();

const draft = ref<DraftLink[]>([]);
const activeTab = ref<'cards' | 'footer' | 'fonts' | 'site'>('cards');
const saving = ref(false);
const notice = ref('');
const errorMessages = ref<string[]>([]);
const closeButton = ref<HTMLButtonElement | null>(null);

let draftKeySeed = 0;
let footerKeySeed = 0;

function toDraft(item: SiteLinkItem): DraftLink {
  draftKeySeed += 1;
  return { ...item, _key: `draft-${draftKeySeed}` };
}

function toFooterDraft(value: FooterSettings): DraftFooterSettings {
  const cloned = cloneFooterSettings(value);
  return {
    ...cloned,
    links: cloned.links.map((link) => {
      footerKeySeed += 1;
      return { ...link, _key: `footer-draft-${footerKeySeed}` };
    })
  };
}

const footerDraft = ref<DraftFooterSettings>(toFooterDraft(bundledFooterSettings));
const fontsDraft = ref<SiteFontSettings>(cloneSiteFonts(bundledFontSettings));
const faviconDraft = ref(DEFAULT_SITE_FAVICON);
const faviconPreviewFailed = ref(false);
const faviconPreviewUrl = computed(() => {
  const raw = faviconDraft.value.trim();
  if (!raw) return DEFAULT_SITE_FAVICON;
  try {
    return validateAndNormalizeFavicon(raw);
  } catch {
    return raw;
  }
});
const adminOnlyCount = computed(() => draft.value.filter((item) => item.visibility === 'admin').length);

// 设置面板里切换任何字体区域时预先加载对应的在线字体（仅预览，不提前改动线上 CSS 变量）。
watch(
  fontsDraft,
  (fonts) => preloadSiteFonts(fonts),
  { deep: true, immediate: true }
);

const sourceLabel = computed(() => {
  if (cardsState.adminError && !cardsState.adminLoaded) return '管理员数据读取失败';
  if (cardsState.source === 'published') return '已发布共享数据';
  if (cardsState.source === 'cache') return cardsState.isLoading ? '正在检查已发布更新…' : '上次同步缓存';
  return cardsState.isLoading ? '正在获取已发布数据…' : '内置默认卡片';
});

const updatedLabel = computed(() => {
  if (!cardsState.updatedAt) return '';
  const date = new Date(cardsState.updatedAt);
  if (Number.isNaN(date.getTime())) return cardsState.updatedAt;
  return date.toLocaleString('zh-CN', { hour12: false });
});

function resetDraft() {
  const source = cardsState.adminLinks ?? cardsState.links;
  draft.value = source.map(toDraft);
  footerDraft.value = toFooterDraft(cardsState.footer);
  fontsDraft.value = cloneSiteFonts(cardsState.fonts);
  faviconDraft.value = cardsState.favicon || DEFAULT_SITE_FAVICON;
  faviconPreviewFailed.value = false;
  notice.value = '';
  errorMessages.value = [];
}

watch(
  () => props.open,
  async (isOpen) => {
    if (isOpen) {
      activeTab.value = 'cards';
      draft.value = [];
      footerDraft.value = { ...cloneFooterSettings(bundledFooterSettings), links: [] };
      fontsDraft.value = cloneSiteFonts(bundledFontSettings);
      faviconDraft.value = DEFAULT_SITE_FAVICON;
      faviconPreviewFailed.value = false;
      notice.value = '';
      errorMessages.value = [];
      document.body.style.overflow = 'hidden';
      await nextTick();
      closeButton.value?.focus();

      if (cardsState.adminLoaded) {
        resetDraft();
        return;
      }

      // 必须先把公开 + 私密完整列表读出来，避免用不完整草稿覆盖私密卡片。
      await loadAdminCards();
      if (cardsState.adminLoaded) {
        resetDraft();
      } else {
        errorMessages.value = [
          `无法读取管理员卡片数据：${cardsState.adminError || '请检查网络或重新登录'}。为避免丢失私密卡片，已禁止保存。`
        ];
      }
    } else {
      document.body.style.overflow = '';
      // 丢弃未保存的字体预览，恢复当前已发布的字体设置
      applySiteFonts(cardsState.fonts);
    }
  }
);

function requestClose() {
  if (saving.value) return;
  emit('close');
}

function addCard() {
  draftKeySeed += 1;
  draft.value.push({
    _key: `draft-${draftKeySeed}`,
    icon: 'Link',
    name: '',
    description: '',
    link: 'https://',
    visibility: 'public'
  });
  notice.value = '';
  errorMessages.value = [];
}

function setVisibility(item: DraftLink, event: Event) {
  item.visibility = (event.target as HTMLInputElement).checked ? 'admin' : 'public';
  notice.value = '';
  errorMessages.value = [];
}

function removeCard(index: number) {
  draft.value.splice(index, 1);
  notice.value = '';
  errorMessages.value = [];
}

function moveCard(index: number, offset: -1 | 1) {
  const target = index + offset;
  if (target < 0 || target >= draft.value.length) return;
  const [item] = draft.value.splice(index, 1);
  if (item) draft.value.splice(target, 0, item);
  notice.value = '';
  errorMessages.value = [];
}

function reloadDraft() {
  resetDraft();
  notice.value = '已恢复为当前页面正在使用的设置，未保存的修改已丢弃。';
}

function restoreBundled() {
  errorMessages.value = [];
  if (activeTab.value === 'site') {
    faviconDraft.value = DEFAULT_SITE_FAVICON;
    faviconPreviewFailed.value = false;
    notice.value = '已填入默认浏览器标签页图标（/favicon.svg），点击「保存并发布」后才会对所有访客生效。';
    return;
  }
  if (activeTab.value === 'fonts') {
    fontsDraft.value = cloneSiteFonts(bundledFontSettings);
    notice.value = '已填入默认字体（顶部主标题启用专用 brand 字体；站点标题栏、副标题、卡片、底部信息为 Noto Sans SC + Orbitron），点击「保存并发布」后才会对所有访客生效。';
    return;
  }
  if (activeTab.value === 'footer') {
    footerDraft.value = toFooterDraft(bundledFooterSettings);
    notice.value = '已填入内置默认 Footer（Orbitron + Noto Sans SC、默认站点文本与社交链接），点击「保存并发布」后才会对所有访客生效。';
    return;
  }
  draft.value = bundledSiteLinks.map(toDraft);
  notice.value = '已填入内置默认卡片，点击「保存并发布」后所有访客才会看到这次修改。';
}

function previewFontsNow() {
  applySiteFonts(fontsDraft.value);
  errorMessages.value = [];
  notice.value = '已在当前页面临时预览字体效果（尚未发布，访客看不到；关闭或撤销会恢复已发布字体）。确认效果后请点击「保存并发布」。';
}

/* ------------------------------ Footer 设置草稿操作 ------------------------------ */

function setFooterLinkEnabled(link: DraftFooterLink, event: Event) {
  link.enabled = (event.target as HTMLInputElement).checked;
  notice.value = '';
  errorMessages.value = [];
}

function addFooterLink() {
  if (footerDraft.value.links.length >= 50) return;
  footerKeySeed += 1;
  footerDraft.value.links.push({
    _key: `footer-draft-${footerKeySeed}`,
    name: '',
    url: 'https://',
    icon: 'Link',
    enabled: true
  });
  notice.value = '';
  errorMessages.value = [];
}

function removeFooterLink(index: number) {
  footerDraft.value.links.splice(index, 1);
  notice.value = '';
  errorMessages.value = [];
}

function moveFooterLink(index: number, offset: -1 | 1) {
  const target = index + offset;
  if (target < 0 || target >= footerDraft.value.links.length) return;
  const [item] = footerDraft.value.links.splice(index, 1);
  if (item) footerDraft.value.links.splice(target, 0, item);
  notice.value = '';
  errorMessages.value = [];
}

async function save() {
  if (saving.value) return;
  saving.value = true;
  notice.value = '';
  errorMessages.value = [];

  try {
    const adminCount = draft.value.filter((item) => item.visibility === 'admin').length;
    const totalCount = draft.value.length;
    const result = await publishCards(draft.value, footerDraft.value, fontsDraft.value, faviconDraft.value);
    draft.value = result.adminLinks.map(toDraft);
    footerDraft.value = toFooterDraft(result.footer);
    fontsDraft.value = cloneSiteFonts(result.fonts);
    faviconDraft.value = result.favicon;
    faviconPreviewFailed.value = false;
    notice.value =
      `发布成功：共 ${totalCount} 张卡片（${totalCount - adminCount} 张公开、${adminCount} 张仅管理员可见）。` +
      `Footer 已同步：${result.footer.links.length} 个第二行链接；字体设置已同步（Footer 英文/数字：${result.fonts.footer.fontB || '跟随中文/系统'}）；浏览器标签页图标已同步。` +
      '所有访客刷新后即可看到最新公开内容。';
  } catch (error) {
    if (
      error instanceof CardsValidationError ||
      error instanceof FooterValidationError ||
      error instanceof FontValidationError ||
      error instanceof FaviconValidationError
    ) {
      errorMessages.value = [...error.issues];
    } else {
      errorMessages.value = [error instanceof Error ? error.message : '发布失败，请稍后重试'];
    }
  } finally {
    saving.value = false;
  }
}

function handleKeydown(event: KeyboardEvent) {
  if (props.open && event.key === 'Escape') {
    event.preventDefault();
    requestClose();
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleKeydown);
});

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown);
  document.body.style.overflow = '';
  applySiteFonts(cardsState.fonts);
});
</script>

<style scoped>
.admin-overlay {
  position: fixed;
  inset: 0;
  z-index: 5000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  background: rgba(0, 0, 0, 0.55);
  backdrop-filter: blur(4px);
  -webkit-backdrop-filter: blur(4px);
}

.admin-panel {
  width: min(920px, 100%);
  max-height: min(88dvh, 900px);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  color: var(--text-color);
  background: var(--card-bg);
  border: 1px solid var(--card-border);
  border-radius: 18px;
  box-shadow: 0 24px 70px rgba(0, 0, 0, 0.32);
  font-family: var(--global-font);
}

.admin-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  flex-shrink: 0;
  padding: 22px 24px 14px;
}

.admin-header h2 {
  margin: 0;
  font-size: 21px;
  line-height: 1.3;
  font-weight: 750;
}

.admin-subtitle {
  margin: 6px 0 0;
  color: var(--text-muted);
  font-size: 13px;
  line-height: 1.5;
}

.admin-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px 6px;
  flex-shrink: 0;
  padding: 0 24px 14px;
  color: var(--text-muted);
  font-size: 12px;
  border-bottom: 1px solid var(--border-color);
}

.meta-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #d97706;
  box-shadow: 0 0 0 3px rgba(217, 119, 6, 0.14);
}

.meta-dot.online {
  background: #16a34a;
  box-shadow: 0 0 0 3px rgba(22, 163, 74, 0.14);
}

.admin-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 18px 24px 24px;
  overscroll-behavior: contain;
}

.admin-notice {
  display: flex;
  gap: 10px;
  padding: 11px 14px;
  margin-bottom: 14px;
  border-radius: 11px;
  font-size: 13px;
  line-height: 1.55;
}

.admin-notice svg {
  flex: none;
  margin-top: 1px;
}

.admin-notice strong {
  display: block;
  margin-bottom: 2px;
}

.admin-notice p {
  margin: 0;
}

.admin-notice.success {
  color: #166534;
  background: rgba(22, 163, 74, 0.12);
  border: 1px solid rgba(22, 163, 74, 0.28);
}

.admin-notice.error {
  color: #b91c1c;
  background: rgba(220, 38, 38, 0.1);
  border: 1px solid rgba(220, 38, 38, 0.28);
}

.list-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
  font-size: 14px;
}

.count-badge {
  display: inline-block;
  margin-left: 8px;
  padding: 1px 8px;
  border-radius: 999px;
  color: var(--text-muted);
  background: rgba(128, 128, 128, 0.13);
  font-size: 12px;
}

.empty-state {
  padding: 42px 20px;
  text-align: center;
  color: var(--text-muted);
  border: 1px dashed var(--border-color);
  border-radius: 14px;
}

.empty-state p {
  margin: 0 0 6px;
  color: var(--text-color);
  font-weight: 650;
}

.empty-state span {
  font-size: 13px;
}

.card-list {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.edit-card {
  padding: 14px 16px 16px;
  border: 1px solid var(--border-color);
  border-radius: 14px;
  background: var(--bg-color);
}

.edit-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 12px;
}

.card-head-left {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 10px;
  min-width: 0;
}

.card-index {
  color: var(--text-muted);
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.04em;
}

.edit-card.admin-only-card {
  border-color: var(--text-muted);
}

.visibility-toggle {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 9px;
  color: var(--text-muted);
  border: 1px solid var(--border-color);
  border-radius: 999px;
  font-size: 11px;
  line-height: 1.45;
  cursor: pointer;
  user-select: none;
  transition: color 0.2s ease, border-color 0.2s ease, background-color 0.2s ease;
}

.visibility-toggle:hover {
  border-color: var(--text-muted);
}

.visibility-toggle.checked {
  color: var(--text-color);
  border-color: var(--text-muted);
  background: rgba(128, 128, 128, 0.13);
}

.visibility-checkbox {
  width: 13px;
  height: 13px;
  margin: 0;
  padding: 0;
  accent-color: var(--text-color);
  cursor: pointer;
}

.visibility-checkbox:focus-visible {
  outline: 2px solid var(--text-color);
  outline-offset: 2px;
}

.visibility-checkbox:disabled {
  cursor: not-allowed;
}

.card-actions {
  display: flex;
  align-items: center;
  gap: 6px;
}

.fields {
  display: grid;
  grid-template-columns: minmax(150px, 0.7fr) minmax(0, 1.3fr);
  gap: 11px 14px;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
  color: var(--text-muted);
  font-size: 12px;
}

.field.wide {
  grid-column: 1 / -1;
}

.control {
  box-sizing: border-box;
  width: 100%;
  height: 38px;
  padding: 0 11px;
  color: var(--text-color);
  background: var(--card-bg);
  border: 1px solid var(--border-color);
  border-radius: 9px;
  font: inherit;
  font-size: 13px;
  line-height: 1.4;
  outline: none;
  transition: border-color 0.2s ease, box-shadow 0.2s ease;
}

.control::placeholder {
  color: var(--text-muted);
  opacity: 0.7;
}

.control:focus {
  border-color: var(--text-muted);
  box-shadow: 0 0 0 3px rgba(128, 128, 128, 0.16);
}

.control:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.btn,
.icon-btn {
  appearance: none;
  -webkit-appearance: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  color: var(--text-color);
  background: transparent;
  border: 1px solid var(--border-color);
  cursor: pointer;
  font: inherit;
  transition: background-color 0.2s ease, border-color 0.2s ease, opacity 0.2s ease, transform 0.2s ease;
}

.btn {
  min-height: 36px;
  padding: 0 14px;
  border-radius: 9px;
  font-size: 13px;
  font-weight: 600;
  white-space: nowrap;
}

.btn:hover:not(:disabled),
.icon-btn:hover:not(:disabled) {
  background: rgba(128, 128, 128, 0.12);
  border-color: var(--text-muted);
}

.btn:active:not(:disabled),
.icon-btn:active:not(:disabled) {
  transform: translateY(1px);
}

.btn:focus-visible,
.icon-btn:focus-visible,
.control:focus-visible {
  outline: 2px solid var(--text-color);
  outline-offset: 2px;
}

.btn:disabled,
.icon-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.btn.primary {
  min-width: 132px;
  color: var(--bg-color);
  background: var(--text-color);
  border-color: var(--text-color);
}

.btn.primary:hover:not(:disabled) {
  background: var(--text-color);
  opacity: 0.86;
}

.btn.ghost {
  border-color: transparent;
  color: var(--text-muted);
}

.btn-add {
  border-style: dashed;
}

.icon-btn {
  width: 36px;
  height: 36px;
  padding: 0;
  border-radius: 9px;
  flex: none;
}

.icon-btn.small {
  width: 30px;
  height: 30px;
  border-radius: 8px;
  color: var(--text-muted);
}

.icon-btn.small.danger:hover:not(:disabled) {
  color: #dc2626;
  border-color: rgba(220, 38, 38, 0.45);
  background: rgba(220, 38, 38, 0.08);
}

.admin-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  flex-shrink: 0;
  padding: 14px 24px;
  border-top: 1px solid var(--border-color);
  background: var(--card-bg);
}

.footer-left,
.footer-right {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

@media (max-width: 640px) {
  .admin-overlay {
    padding: 10px;
  }

  .admin-panel {
    max-height: calc(100dvh - 20px);
    border-radius: 14px;
  }

  .admin-header {
    padding: 18px 16px 12px;
  }

  .admin-header h2 {
    font-size: 18px;
  }

  .admin-meta {
    padding: 0 16px 12px;
  }

  .admin-body {
    padding: 14px 16px 18px;
  }

  .fields {
    grid-template-columns: 1fr;
  }

  .field.wide {
    grid-column: auto;
  }

  .admin-footer {
    padding: 12px 16px;
  }

  .footer-left {
    width: 100%;
    justify-content: space-between;
  }

  .footer-right {
    width: 100%;
  }

  .footer-right .btn {
    flex: 1;
  }
}

/* ==================== 设置分类 Tabs ==================== */
.admin-tabs {
  display: flex;
  align-items: stretch;
  gap: 4px;
  flex-shrink: 0;
  min-height: 42px;
  padding: 0 24px;
  overflow-x: auto;
  overflow-y: hidden;
  border-bottom: 1px solid var(--border-color);
  background: var(--card-bg);
}

.admin-tab {
  appearance: none;
  -webkit-appearance: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  min-height: 42px;
  margin: 0 0 -1px;
  padding: 10px 14px;
  color: var(--text-muted);
  background: transparent;
  border: 0;
  border-bottom: 2px solid transparent;
  font: inherit;
  font-size: 13px;
  font-weight: 650;
  line-height: 1.4;
  white-space: nowrap;
  cursor: pointer;
  transition: color 0.2s ease, border-color 0.2s ease;
}

.admin-tab:hover {
  color: var(--text-color);
}

.admin-tab.active {
  color: var(--text-color);
  border-bottom-color: var(--text-color);
}

.admin-tab:focus-visible {
  outline: 2px solid var(--text-color);
  outline-offset: -3px;
  border-radius: 6px;
}

/* ==================== Footer 设置 ==================== */
.footer-settings {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.settings-card {
  padding: 16px;
  background: var(--bg-color);
  border: 1px solid var(--border-color);
  border-radius: 14px;
}

.settings-card-head h3 {
  margin: 0;
  color: var(--text-color);
  font-size: 15px;
  font-weight: 700;
  line-height: 1.4;
}

.settings-card-head p {
  margin: 5px 0 0;
  color: var(--text-muted);
  font-size: 12px;
  line-height: 1.6;
}

.footer-form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px 14px;
  margin-top: 14px;
}

.select-control {
  appearance: auto;
  -webkit-appearance: auto;
  cursor: pointer;
}

.select-control:disabled {
  cursor: not-allowed;
}

.font-preview {
  margin-top: 14px;
  padding: 14px 12px;
  color: var(--text-color);
  background: var(--card-bg);
  border: 1px dashed var(--border-color);
  border-radius: 10px;
  text-align: center;
  font-size: 18px;
  line-height: 1.5;
  overflow-wrap: anywhere;
  transition: border-color 0.2s ease;
}

.font-preview span {
  display: block;
  margin-top: 3px;
  color: var(--text-muted);
  font-size: 0.72em;
  line-height: 1.5;
}

.footer-line-toggle {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin-top: 14px;
  color: var(--text-color);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  user-select: none;
}

.footer-line-toggle input {
  width: 15px;
  height: 15px;
  margin: 0;
  accent-color: var(--text-color);
  cursor: pointer;
}

.footer-line-toggle input:focus-visible {
  outline: 2px solid var(--text-color);
  outline-offset: 2px;
}

.settings-hint {
  margin: 6px 0 0;
  color: var(--text-muted);
  font-size: 12px;
  line-height: 1.6;
}

.footer-links-manager {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-top: 14px;
}

.footer-edit-item {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px 14px;
  background: var(--card-bg);
  border: 1px solid var(--border-color);
  border-radius: 12px;
  transition: opacity 0.2s ease, border-color 0.2s ease;
}

.footer-edit-item.is-hidden-link {
  opacity: 0.56;
  border-style: dashed;
}

.footer-edit-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.footer-edit-title {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.footer-link-index {
  width: 22px;
  height: 22px;
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 999px;
  background: rgba(128, 128, 128, 0.16);
  color: var(--text-color);
  font-size: 12px;
  font-weight: 650;
}

.footer-edit-name {
  max-width: 220px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--text-color);
  font-size: 14px;
  font-weight: 600;
}

.footer-hidden-badge {
  padding: 2px 7px;
  border-radius: 999px;
  color: var(--text-muted);
  background: rgba(128, 128, 128, 0.15);
  border: 1px solid var(--border-color);
  font-size: 11px;
  line-height: 1.4;
}

.footer-edit-controls {
  display: flex;
  align-items: center;
  gap: 6px;
}

/* NavHub 风格显示/隐藏开关 */
.footer-switch-label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-right: 6px;
  cursor: pointer;
  user-select: none;
}

.footer-switch-input {
  position: absolute;
  width: 0;
  height: 0;
  opacity: 0;
}

.footer-switch-track {
  position: relative;
  display: inline-block;
  width: 34px;
  height: 19px;
  flex: none;
  border-radius: 999px;
  background: rgba(128, 128, 128, 0.36);
  transition: background-color 0.2s ease;
}

.footer-switch-thumb {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 15px;
  height: 15px;
  border-radius: 999px;
  background: #f8fafc;
  transition: transform 0.2s ease;
}

.footer-switch-input:checked + .footer-switch-track {
  background: var(--text-color);
}

.footer-switch-input:checked + .footer-switch-track .footer-switch-thumb {
  transform: translateX(15px);
  background: var(--bg-color);
}

.footer-switch-input:focus-visible + .footer-switch-track {
  outline: 2px solid var(--text-color);
  outline-offset: 2px;
}

.footer-switch-input:disabled + .footer-switch-track {
  opacity: 0.5;
  cursor: not-allowed;
}

.footer-switch-text {
  min-width: 24px;
  color: var(--text-muted);
  font-size: 12px;
}

.footer-edit-fields {
  display: grid;
  grid-template-columns: minmax(120px, 0.65fr) minmax(0, 1.3fr) minmax(170px, 0.8fr);
  gap: 10px;
  align-items: end;
}

.footer-edit-fields .field {
  min-width: 0;
}

.footer-empty {
  padding: 22px 16px;
  color: var(--text-muted);
  text-align: center;
  font-size: 13px;
  border: 1px dashed var(--border-color);
  border-radius: 12px;
}

.footer-add-btn {
  align-self: flex-start;
  border-style: dashed;
}

@media (max-width: 640px) {
  .admin-tabs {
    padding: 0 16px;
  }

  .footer-form-grid,
  .footer-edit-fields {
    grid-template-columns: 1fr;
  }

  .font-preview {
    font-size: 15px;
  }

  .footer-edit-name {
    max-width: 150px;
  }

  .footer-switch-label {
    margin-right: 2px;
  }

  .footer-add-btn {
    align-self: stretch;
  }
}

/* ==================== 在线字体设置（NavHub 同款） ==================== */
.font-settings-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
}

.font-settings-head .settings-card-head {
  flex: 1;
  min-width: 0;
}

.font-preview-btn {
  flex: none;
  margin-top: 1px;
  white-space: nowrap;
}

.font-settings-tip {
  margin-top: 10px;
}

.font-regions {
  margin-top: 16px;
  padding-top: 14px;
  border-top: 1px solid var(--border-color);
}

@media (max-width: 640px) {
  .font-settings-head {
    flex-direction: column;
    gap: 10px;
  }

  .font-preview-btn {
    align-self: stretch;
  }
}

/* ==================== 站点设置：浏览器标签页图标 ==================== */
.site-settings {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.favicon-setting-row {
  display: flex;
  align-items: flex-start;
  gap: 16px;
  margin-top: 16px;
}

.favicon-preview-box {
  box-sizing: border-box;
  width: 64px;
  height: 64px;
  flex: none;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 12px;
  border: 1px solid var(--border-color);
  border-radius: 14px;
  background: var(--bg-color);
  overflow: hidden;
}

.favicon-preview-box img {
  display: block;
  width: 40px;
  height: 40px;
  object-fit: contain;
}

.favicon-preview-fallback {
  color: var(--text-muted);
  font-size: 22px;
  font-weight: 700;
}

.favicon-input-area {
  flex: 1;
  min-width: 0;
}

.favicon-input-area > label {
  display: block;
  margin-bottom: 6px;
  color: var(--text-color);
  font-size: 12px;
  font-weight: 650;
}

.favicon-url-input {
  width: 100%;
  box-sizing: border-box;
}

.favicon-input-area .settings-hint {
  margin-top: 8px;
  overflow-wrap: anywhere;
}

@media (max-width: 640px) {
  .favicon-setting-row {
    gap: 12px;
  }

  .favicon-preview-box {
    width: 54px;
    height: 54px;
    padding: 10px;
    border-radius: 12px;
  }

  .favicon-preview-box img {
    width: 34px;
    height: 34px;
  }
}
</style>
