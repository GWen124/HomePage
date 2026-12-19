<template>
  <Teleport to="body">
    <div v-if="open" class="admin-overlay" @click.self="requestClose">
      <section class="admin-panel" role="dialog" aria-modal="true" aria-labelledby="admin-title">
        <header class="admin-header">
          <div>
            <h2 id="admin-title">主页卡片管理</h2>
            <p class="admin-subtitle">公开卡片发布后所有访客可见；勾选「仅管理员可见」的卡片只保存在私密 Gist，访客拿不到。</p>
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
        </div>

        <footer class="admin-footer">
          <div class="footer-left">
            <button type="button" class="btn ghost" :disabled="saving || !cardsState.adminLoaded" @click="restoreBundled">填入内置默认</button>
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
import { authState } from '../services/auth';
import {
  CardsValidationError,
  bundledSiteLinks,
  cardsState,
  loadAdminCards,
  publishCards,
  type SiteLinkItem
} from '../services/cards';

type DraftLink = SiteLinkItem & { _key: string };

const props = defineProps<{ open: boolean }>();
const emit = defineEmits<{ close: [] }>();

const draft = ref<DraftLink[]>([]);
const saving = ref(false);
const notice = ref('');
const errorMessages = ref<string[]>([]);
const closeButton = ref<HTMLButtonElement | null>(null);

let draftKeySeed = 0;

function toDraft(item: SiteLinkItem): DraftLink {
  draftKeySeed += 1;
  return { ...item, _key: `draft-${draftKeySeed}` };
}

const adminOnlyCount = computed(() => draft.value.filter((item) => item.visibility === 'admin').length);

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
  notice.value = '';
  errorMessages.value = [];
}

watch(
  () => props.open,
  async (isOpen) => {
    if (isOpen) {
      draft.value = [];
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
  notice.value = '已恢复为当前页面正在使用的卡片。';
}

function restoreBundled() {
  draft.value = bundledSiteLinks.map(toDraft);
  errorMessages.value = [];
  notice.value = '已填入内置默认卡片，点击「保存并发布」后所有访客才会看到这次修改。';
}

async function save() {
  if (saving.value) return;
  saving.value = true;
  notice.value = '';
  errorMessages.value = [];

  try {
    const adminCount = draft.value.filter((item) => item.visibility === 'admin').length;
    const totalCount = draft.value.length;
    const result = await publishCards(draft.value);
    draft.value = result.adminLinks.map(toDraft);
    notice.value =
      `发布成功：共 ${totalCount} 张卡片，其中 ${totalCount - adminCount} 张所有访客可见，${adminCount} 张仅管理员可见。` +
      '公开页面读取的是公开 Gist，私密卡片不会进入访客可读的数据；所有访客刷新后即可看到最新公开卡片。';
  } catch (error) {
    errorMessages.value =
      error instanceof CardsValidationError
        ? [...error.issues]
        : [error instanceof Error ? error.message : '发布失败，请稍后重试'];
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

:global(.dark) .admin-notice.success {
  color: #86efac;
  background: rgba(22, 163, 74, 0.14);
}

:global(.dark) .admin-notice.error {
  color: #fca5a5;
  background: rgba(220, 38, 38, 0.14);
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
</style>
