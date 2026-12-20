// 历史兼容：Pushed 是最初主页品牌使用的图标，不在内置 224 个 xicon 中。
// HeaderBar 会把它与内置 xicons 合并查找；其他历史图标名均已包含在 src/utils/xicons.ts，无需重复维护。
import { Pushed } from '@vicons/fa';
import type { Component } from 'vue';

export const siteIcon: Record<string, Component> = {
  Pushed
};
