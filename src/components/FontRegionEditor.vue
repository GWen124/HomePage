<template>
  <div class="font-region">
    <div class="font-region-head">
      <strong>{{ title }}</strong>
      <span v-if="note">{{ note }}</span>
    </div>

    <div class="font-pair-grid" :class="{ 'single-column': showEnglish === false }">
      <select
        class="font-control"
        :value="matchFontPreset(modelValue.fontA, CN_FONT_PRESETS)"
        :disabled="disabled"
        aria-label="快速选择中文字体"
        @change="onPresetChange('fontA', $event, CN_FONT_PRESETS)"
      >
        <option value="__custom__" disabled>当前为自定义（见下方输入框）</option>
        <option v-for="preset in CN_FONT_PRESETS" :key="preset.label" :value="preset.value">{{ preset.label }}</option>
      </select>

      <select
        v-if="showEnglish !== false"
        class="font-control"
        :value="matchFontPreset(modelValue.fontB, EN_FONT_PRESETS)"
        :disabled="disabled"
        aria-label="快速选择英文数字字体"
        @change="onPresetChange('fontB', $event, EN_FONT_PRESETS)"
      >
        <option value="__custom__" disabled>当前为自定义（见下方输入框）</option>
        <option v-for="preset in EN_FONT_PRESETS" :key="preset.label" :value="preset.value">{{ preset.label }}</option>
      </select>

      <input
        class="font-control"
        type="text"
        :value="modelValue.fontA"
        :disabled="disabled"
        placeholder="自定义中文字体名，或 Google Fonts CSS / 字体文件直链"
        autocomplete="off"
        spellcheck="false"
        aria-label="中文字体名或直链"
        @input="setField('fontA', $event)"
      />

      <input
        v-if="showEnglish !== false"
        class="font-control"
        type="text"
        :value="modelValue.fontB"
        :disabled="disabled"
        placeholder="自定义英文/数字字体名，或 Google Fonts CSS / 字体文件直链"
        autocomplete="off"
        spellcheck="false"
        aria-label="英文数字字体名或直链"
        @input="setField('fontB', $event)"
      />
    </div>

    <div class="font-region-preview" :style="{ fontFamily: previewFamily }">
      {{ previewText || 'Hello World! Orbitron 0123456789 · 中文预览' }}
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import {
  CN_FONT_PRESETS,
  EN_FONT_PRESETS,
  buildFontFamilyStack,
  matchFontPreset,
  type FontPairConfig
} from '../services/fontSettings';

const props = withDefaults(
  defineProps<{
    modelValue: FontPairConfig;
    title: string;
    note?: string;
    region: string;
    previewText?: string;
    showEnglish?: boolean;
    disabled?: boolean;
  }>(),
  // Vue 对未传入的 Boolean prop 默认转成 false，这里必须显式默认 true，否则英文/数字字体选择器不会显示
  { showEnglish: true }
);

const emit = defineEmits<{ 'update:modelValue': [value: FontPairConfig] }>();

const previewFamily = computed(() =>
  buildFontFamilyStack(props.modelValue.fontA, props.modelValue.fontB, props.region)
);

function setField(field: 'fontA' | 'fontB', event: Event) {
  const value = (event.target as HTMLInputElement).value;
  emit('update:modelValue', { ...props.modelValue, [field]: value });
}

function onPresetChange(
  field: 'fontA' | 'fontB',
  event: Event,
  presets: readonly { label: string; value: string }[]
) {
  const selected = (event.target as HTMLSelectElement).value;
  if (!presets.some((preset) => preset.value === selected)) return;
  emit('update:modelValue', { ...props.modelValue, [field]: selected });
}
</script>

<style scoped>
.font-region {
  padding: 16px 0 2px;
  border-top: 1px solid var(--border-color);
}

.font-region:first-child {
  padding-top: 2px;
  border-top: 0;
}

.font-region + .font-region {
  margin-top: 14px;
}

.font-region-head {
  display: flex;
  flex-direction: column;
  gap: 3px;
  margin-bottom: 10px;
}

.font-region-head strong {
  color: var(--text-color);
  font-family: var(--global-font);
  font-size: 13px;
  font-weight: 650;
  line-height: 1.45;
}

.font-region-head span {
  color: var(--text-muted);
  font-family: var(--global-font);
  font-size: 11.5px;
  line-height: 1.55;
}

.font-pair-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 9px 12px;
}

.font-pair-grid.single-column {
  grid-template-columns: minmax(0, 1fr);
}

.font-control {
  appearance: auto;
  -webkit-appearance: auto;
  box-sizing: border-box;
  width: 100%;
  height: 38px;
  min-width: 0;
  padding: 0 11px;
  color: var(--text-color);
  background: var(--card-bg);
  border: 1px solid var(--border-color);
  border-radius: 9px;
  font: inherit;
  font-family: var(--global-font);
  font-size: 13px;
  line-height: 1.4;
  outline: none;
  transition: border-color 0.2s ease, box-shadow 0.2s ease;
}

select.font-control {
  cursor: pointer;
}

.font-control::placeholder {
  color: var(--text-muted);
  opacity: 0.72;
}

.font-control:hover:not(:disabled) {
  border-color: var(--text-muted);
}

.font-control:focus {
  border-color: var(--text-muted);
  box-shadow: 0 0 0 3px rgba(128, 128, 128, 0.16);
}

.font-control:focus-visible {
  outline: 2px solid var(--text-color);
  outline-offset: 2px;
}

.font-control:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.font-region-preview {
  margin-top: 10px;
  padding: 11px 12px;
  color: var(--text-color);
  background: var(--card-bg);
  border: 1px dashed var(--border-color);
  border-radius: 10px;
  text-align: center;
  font-size: 18px;
  line-height: 1.5;
  overflow-wrap: anywhere;
}

@media (max-width: 640px) {
  .font-pair-grid {
    grid-template-columns: 1fr;
  }

  .font-region-preview {
    font-size: 15px;
  }
}
</style>
