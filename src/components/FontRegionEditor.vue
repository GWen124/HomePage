<template>
  <div class="font-region" :class="{ 'is-dedicated': modelValue.useDedicated }">
    <div class="font-region-head">
      <div class="font-region-title">
        <strong>{{ title }}</strong>
        <span v-if="note">{{ note }}</span>
      </div>
      <label class="dedicated-toggle" :class="{ checked: modelValue.useDedicated }">
        <input
          type="checkbox"
          :checked="modelValue.useDedicated"
          :disabled="disabled"
          @change="setDedicated"
        />
        <span class="dedicated-track"><span class="dedicated-thumb"></span></span>
        <span class="dedicated-text">使用专用字体（不采用自定义在线字体）</span>
      </label>
    </div>

    <div class="font-pair-grid" :class="{ 'single-column': showEnglish === false }">
      <select
        class="font-control"
        :value="matchFontPreset(modelValue.fontA, CN_FONT_PRESETS)"
        :disabled="disabled || modelValue.useDedicated"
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
        :disabled="disabled || modelValue.useDedicated"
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
        :disabled="disabled || modelValue.useDedicated"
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
        :disabled="disabled || modelValue.useDedicated"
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
  type FontRegionConfig
} from '../services/fontSettings';

const props = withDefaults(
  defineProps<{
    modelValue: FontRegionConfig;
    dedicatedFontFamily?: string;
    title: string;
    note?: string;
    region: string;
    previewText?: string;
    showEnglish?: boolean;
    disabled?: boolean;
  }>(),
  // Vue 对未传入的 Boolean prop 默认转成 false，这里必须显式默认 true，否则英文/数字字体选择器不会显示
  { showEnglish: true, dedicatedFontFamily: '' }
);

const emit = defineEmits<{ 'update:modelValue': [value: FontRegionConfig] }>();

const previewFamily = computed(() => {
  if (props.modelValue.useDedicated && props.dedicatedFontFamily) return props.dedicatedFontFamily;
  return buildFontFamilyStack(props.modelValue.fontA, props.modelValue.fontB, props.region);
});

function setField(field: 'fontA' | 'fontB', event: Event) {
  const value = (event.target as HTMLInputElement).value;
  emit('update:modelValue', { ...props.modelValue, [field]: value });
}

function setDedicated(event: Event) {
  emit('update:modelValue', {
    ...props.modelValue,
    useDedicated: (event.target as HTMLInputElement).checked
  });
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
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 10px;
}

.font-region-title {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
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

.dedicated-toggle {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  flex: none;
  max-width: 100%;
  padding: 4px 9px;
  color: var(--text-muted);
  background: transparent;
  border: 1px solid var(--border-color);
  border-radius: 999px;
  font-family: var(--global-font);
  font-size: 11px;
  line-height: 1.4;
  cursor: pointer;
  user-select: none;
  transition: color 0.2s ease, border-color 0.2s ease, background-color 0.2s ease;
}

.dedicated-toggle:hover {
  border-color: var(--text-muted);
}

.dedicated-toggle.checked {
  color: var(--text-color);
  border-color: var(--accent, var(--text-color));
  background: var(--accent-soft, rgba(128, 128, 128, 0.12));
}

.dedicated-toggle input {
  position: absolute;
  width: 0;
  height: 0;
  opacity: 0;
}

.dedicated-track {
  position: relative;
  display: inline-block;
  flex: none;
  width: 28px;
  height: 16px;
  border-radius: 999px;
  background: rgba(128, 128, 128, 0.38);
  transition: background-color 0.2s ease;
}

.dedicated-thumb {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 12px;
  height: 12px;
  border-radius: 999px;
  background: #f8fafc;
  transition: transform 0.2s ease;
}

.dedicated-toggle input:checked + .dedicated-track {
  background: var(--accent, #222222);
}

.dedicated-toggle input:checked + .dedicated-track .dedicated-thumb {
  transform: translateX(12px);
  background: var(--bg-color, #ffffff);
}

.dedicated-toggle input:focus-visible + .dedicated-track {
  outline: 2px solid var(--text-color);
  outline-offset: 2px;
}

.font-region.is-dedicated .font-pair-grid {
  opacity: 0.45;
}

.font-region.is-dedicated .font-region-preview {
  border-style: solid;
  border-color: var(--accent, var(--border-color));
  background: var(--accent-soft, var(--card-bg));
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
  .font-region-head {
    flex-direction: column;
    gap: 8px;
  }

  .dedicated-toggle {
    white-space: normal;
  }

  .font-pair-grid {
    grid-template-columns: 1fr;
  }

  .font-region-preview {
    font-size: 15px;
  }
}
</style>
