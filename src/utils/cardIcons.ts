import type { Component } from 'vue';
import { Link } from '@vicons/fa';
import { siteIcon } from '../IconMap';
import { searchXicons, xiconMap } from './xicons';

/**
 * 卡片图标使用 NavHub 同一套内置 xicon 图标库（224 个 Font Awesome 图标）。
 * 同时兼容旧版自定义 IconMap：有些历史卡片/品牌图标只存在于 siteIcon 中。
 */
const xiconNames = Object.keys(xiconMap);
const legacyNames = Object.keys(siteIcon).filter((name) => !(name in xiconMap));

export const cardIconNames: readonly string[] = [...new Set([...xiconNames, ...legacyNames])].sort((a, b) =>
  a.localeCompare(b)
);

/** 去掉 NavHub 风格的 xicon:/fa: 前缀，得到纯图标名 */
export function getCardIconName(icon: string): string {
  return icon.trim().replace(/^(xicon:|fa:)/i, '');
}

/** 根据卡片里保存的图标名解析出真正的图标组件，找不到时回退 Link */
export function resolveCardIcon(icon: string): Component {
  const name = getCardIconName(icon);
  if (!name) return Link;
  return xiconMap[name] ?? siteIcon[name] ?? Link;
}

/** 中英文搜索（中文别名来自 xicons.ts），额外兼容仅存在于旧 IconMap 的图标名 */
export function searchCardIcons(query: string): string[] {
  const matched = searchXicons(query);
  const seen = new Set(matched);
  const keyword = query.trim().toLowerCase();
  for (const name of legacyNames) {
    if (!keyword || name.toLowerCase().includes(keyword)) {
      matched.push(name);
      seen.add(name);
    }
  }
  return [...new Set(matched)].filter((name) => seen.has(name));
}
