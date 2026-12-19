<template>
  <div class="icon-picker">
    <button
      type="button"
      class="picker-trigger"
      :disabled="disabled"
      aria-haspopup="dialog"
      :aria-expanded="open"
      :aria-label="`当前图标 ${currentName || '未选择'}，点击选择图标`"
      @click="openPicker"
    >
      <span class="picker-preview" aria-hidden="true">
        <Icon size="18"><component :is="resolveCardIcon(modelValue)" /></Icon>
      </span>
      <span class="picker-name">{{ currentName || '选择图标' }}</span>
      <span class="picker-caret" aria-hidden="true">▾</span>
    </button>

    <Teleport to="body">
      <div v-if="open" class="icon-picker-overlay" @click.self="closePicker">
        <section class="icon-picker-dialog" role="dialog" aria-modal="true" aria-labelledby="icon-picker-title">
          <header class="picker-header">
            <div>
              <h3 id="icon-picker-title">选择图标</h3>
              <p>内置 NavHub 同款 xicon 图标库，支持中文 / 英文搜索</p>
            </div>
            <button type="button" class="picker-icon-btn" aria-label="关闭图标选择" @click="closePicker">
              <Icon size="18"><Times /></Icon>
            </button>
          </header>

          <div class="picker-search">
            <span class="search-icon" aria-hidden="true"><Icon size="16"><Search /></Icon></span>
            <input
              ref="searchInput"
              v-model="query"
              type="search"
              class="search-input"
              placeholder="搜索图标，例如：博客、github、音乐、home、设置"
              aria-label="搜索图标"
              autocomplete="off"
              spellcheck="false"
            />
            <span class="result-count" aria-live="polite">{{ filteredIcons.length }} / {{ totalCount }}</span>
          </div>

          <div class="icon-grid" role="listbox" aria-label="可用图标">
            <button
              v-for="name in filteredIcons"
              :key="name"
              type="button"
              class="icon-option"
              :class="{ selected: name === currentName }"
              role="option"
              :aria-selected="name === currentName"
              :title="name"
              @click="chooseIcon(name)"
            >
              <Icon size="22"><component :is="resolveCardIcon(name)" /></Icon>
              <span class="icon-name">{{ name }}</span>
            </button>
          </div>

          <div v-if="filteredIcons.length === 0" class="no-result">
            没有找到匹配「{{ query }}」的图标，试试中文别名，例如「首页」「邮箱」「音乐」「设置」。
          </div>

          <footer class="picker-footer">
            <span>共 {{ totalCount }} 个可选图标，选中后以纯图标名保存</span>
            <button type="button" class="picker-cancel" @click="closePicker">取消</button>
          </footer>
        </section>
      </div>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref, watch } from 'vue';
import { Icon } from '@vicons/utils';
import { Search, Times } from '@vicons/fa';
import { cardIconNames, getCardIconName, resolveCardIcon, searchCardIcons } from '../utils/cardIcons';

const props = defineProps<{ modelValue: string; disabled?: boolean }>();
const emit = defineEmits<{ 'update:modelValue': [value: string] }>();

const open = ref(false);
const query = ref('');
const searchInput = ref<HTMLInputElement | null>(null);

const currentName = computed(() => getCardIconName(props.modelValue));
const totalCount = cardIconNames.length;
const filteredIcons = computed(() => searchCardIcons(query.value));

async function openPicker() {
  if (props.disabled) return;
  query.value = '';
  open.value = true;
  await nextTick();
  searchInput.value?.focus();
}

function closePicker() {
  open.value = false;
}

function chooseIcon(name: string) {
  emit('update:modelValue', name);
  open.value = false;
}

function handleKeydown(event: KeyboardEvent) {
  if (open.value && event.key === 'Escape') {
    event.preventDefault();
    event.stopImmediatePropagation();
    closePicker();
  }
}

watch(open, (isOpen) => {
  if (isOpen) window.addEventListener('keydown', handleKeydown, true);
  else window.removeEventListener('keydown', handleKeydown, true);
});

onUnmounted(() => window.removeEventListener('keydown', handleKeydown, true));
</script>

<style scoped>
.icon-picker {
  width: 100%;
  min-width: 0;
}

.picker-trigger {
  appearance: none;
  -webkit-appearance: none;
  display: flex;
  align-items: center;
  gap: 8px;
  box-sizing: border-box;
  width: 100%;
  height: 38px;
  padding: 0 9px 0 4px;
  color: var(--text-color);
  background: var(--card-bg);
  border: 1px solid var(--border-color);
  border-radius: 9px;
  font: inherit;
  font-size: 13px;
  cursor: pointer;
  outline: none;
  transition: border-color 0.2s ease, box-shadow 0.2s ease, background-color 0.2s ease;
}

.picker-trigger:hover:not(:disabled) {
  border-color: var(--text-muted);
}

.picker-trigger:focus-visible {
  outline: 2px solid var(--text-color);
  outline-offset: 2px;
}

.picker-trigger:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.picker-preview {
  flex: none;
  width: 28px;
  height: 28px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--text-color);
  background: rgba(128, 128, 128, 0.1);
  border-radius: 7px;
}

.picker-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  text-align: left;
}

.picker-caret {
  flex: none;
  color: var(--text-muted);
  font-size: 12px;
  line-height: 1;
}

.icon-picker-overlay {
  position: fixed;
  inset: 0;
  z-index: 6000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  background: rgba(0, 0, 0, 0.5);
  backdrop-filter: blur(3px);
  -webkit-backdrop-filter: blur(3px);
}

.icon-picker-dialog {
  display: flex;
  flex-direction: column;
  width: min(720px, 100%);
  max-height: min(82dvh, 680px);
  overflow: hidden;
  color: var(--text-color);
  background: var(--card-bg);
  border: 1px solid var(--card-border);
  border-radius: 16px;
  box-shadow: 0 24px 70px rgba(0, 0, 0, 0.32);
  font-family: var(--global-font);
}

.picker-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
  padding: 18px 20px 12px;
}

.picker-header h3 {
  margin: 0;
  font-size: 18px;
  font-weight: 700;
}

.picker-header p {
  margin: 5px 0 0;
  color: var(--text-muted);
  font-size: 12px;
  line-height: 1.5;
}

.picker-icon-btn {
  appearance: none;
  -webkit-appearance: none;
  flex: none;
  width: 34px;
  height: 34px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  color: var(--text-color);
  background: transparent;
  border: 1px solid transparent;
  border-radius: 9px;
  cursor: pointer;
}

.picker-icon-btn:hover {
  background: rgba(128, 128, 128, 0.12);
  border-color: var(--border-color);
}

.picker-icon-btn:focus-visible,
.picker-cancel:focus-visible,
.icon-option:focus-visible {
  outline: 2px solid var(--text-color);
  outline-offset: 2px;
}

.picker-search {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0 20px 12px;
  padding: 0 11px;
  height: 40px;
  border: 1px solid var(--border-color);
  border-radius: 10px;
  background: var(--bg-color);
}

.picker-search:focus-within {
  border-color: var(--text-muted);
  box-shadow: 0 0 0 3px rgba(128, 128, 128, 0.14);
}

.search-icon {
  flex: none;
  display: inline-flex;
  color: var(--text-muted);
}

.search-input {
  flex: 1;
  min-width: 0;
  height: 100%;
  padding: 0;
  border: 0;
  outline: none;
  background: transparent;
  color: var(--text-color);
  font: inherit;
  font-size: 13px;
}

.search-input::placeholder {
  color: var(--text-muted);
  opacity: 0.75;
}

.search-input::-webkit-search-cancel-button {
  cursor: pointer;
}

.result-count {
  flex: none;
  color: var(--text-muted);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}

.icon-grid {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(88px, 1fr));
  gap: 8px;
  padding: 4px 20px 16px;
  overscroll-behavior: contain;
}

.icon-option {
  appearance: none;
  -webkit-appearance: none;
  min-width: 0;
  height: 68px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 7px;
  padding: 6px 4px;
  color: var(--text-color);
  background: transparent;
  border: 1px solid transparent;
  border-radius: 10px;
  cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease;
}

.icon-option:hover {
  background: rgba(128, 128, 128, 0.12);
  border-color: var(--border-color);
}

.icon-option.selected {
  border-color: var(--text-color);
  background: rgba(128, 128, 128, 0.13);
}

.icon-name {
  display: block;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 11px;
  line-height: 1.2;
  color: var(--text-muted);
}

.icon-option.selected .icon-name {
  color: var(--text-color);
  font-weight: 650;
}

.no-result {
  margin: 0;
  padding: 24px 20px 28px;
  text-align: center;
  color: var(--text-muted);
  font-size: 13px;
  line-height: 1.6;
}

.picker-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 11px 20px;
  color: var(--text-muted);
  font-size: 12px;
  border-top: 1px solid var(--border-color);
}

.picker-cancel {
  appearance: none;
  -webkit-appearance: none;
  flex: none;
  min-height: 32px;
  padding: 0 14px;
  color: var(--text-color);
  background: transparent;
  border: 1px solid var(--border-color);
  border-radius: 8px;
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}

.picker-cancel:hover {
  background: rgba(128, 128, 128, 0.12);
}

@media (max-width: 640px) {
  .icon-picker-overlay {
    padding: 10px;
  }

  .icon-picker-dialog {
    max-height: calc(100dvh - 20px);
    border-radius: 14px;
  }

  .picker-header {
    padding: 16px 14px 10px;
  }

  .picker-search {
    margin: 0 14px 10px;
  }

  .icon-grid {
    grid-template-columns: repeat(auto-fill, minmax(74px, 1fr));
    gap: 6px;
    padding: 4px 14px 14px;
  }

  .icon-option {
    height: 64px;
  }

  .picker-footer {
    padding: 10px 14px;
  }

  .picker-footer > span {
    font-size: 11px;
  }
}
</style>
