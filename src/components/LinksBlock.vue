<template>
  <section class="site-links" aria-label="站点链接">
    <div class="container">
      <div
        ref="viewport"
        class="links-viewport"
        :class="{ 'is-dragging': dragging }"
        @pointerdown="handlePointerDown"
        @pointermove="handlePointerMove"
        @pointerup="handlePointerUp"
        @pointercancel="handlePointerCancel"
        @lostpointercapture="handleLostPointerCapture"
        @dragstart.prevent
        @wheel="handleWheel"
      >
        <div class="links-track" :style="{ transform: `translateX(calc(-${page * 100}% + ${dx}px))` }">
          <div
            v-for="(group, gi) in paged"
            :key="gi"
            class="grid"
            :style="{ gridTemplateColumns: `repeat(${currentColumns}, 1fr)` }"
            :inert="gi !== page"
            :aria-hidden="gi !== page"
          >
            <template
              v-for="(item, idx) in group"
              :key="item.isPlaceholder ? `placeholder-${gi}-${idx}` : `${item.link}-${idx}`"
            >
              <div v-if="item.isPlaceholder" class="link-card is-placeholder" aria-hidden="true"></div>
              <a
                v-else
                class="link-card"
                :href="item.link"
                target="_blank"
                rel="noopener noreferrer"
                @click="handleCardClick"
              >
                <span class="link-card-icon" aria-hidden="true">
                  <Icon size="24">
                    <component :is="resolveCardIcon(item.icon)" />
                  </Icon>
                </span>
                <h3>{{ item.name }}</h3>
                <p>{{ item.description }}</p>
                <span class="link-card-arrow" aria-hidden="true">
                  <Icon size="12"><ExternalLinkAlt /></Icon>
                </span>
              </a>
            </template>
          </div>
        </div>
      </div>

      <p v-if="links.length === 0" class="links-empty">暂无链接</p>

      <nav v-if="totalPages > 1" class="links-dots" aria-label="链接分页">
        <button
          type="button"
          class="page-arrow"
          :disabled="page === 0"
          aria-label="上一页"
          title="上一页"
          @click="go(page - 1)"
        >
          <Icon size="16"><ChevronLeft /></Icon>
        </button>
        <button
          v-for="n in totalPages"
          :key="n"
          type="button"
          class="dot"
          :class="{ active: n - 1 === page }"
          :aria-label="`第 ${n} 页，共 ${totalPages} 页`"
          :aria-current="n - 1 === page ? 'page' : undefined"
          @click="go(n - 1)"
        ></button>
        <button
          type="button"
          class="page-arrow"
          :disabled="page === totalPages - 1"
          aria-label="下一页"
          title="下一页"
          @click="go(page + 1)"
        >
          <Icon size="16"><ChevronRight /></Icon>
        </button>
      </nav>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { Icon } from '@vicons/utils';
import { cardsState, type SiteLinkItem } from '../services/cards';
import { isAdmin } from '../services/auth';
import { resolveCardIcon } from '../utils/cardIcons';
import { ChevronLeft, ChevronRight, ExternalLinkAlt } from '@vicons/fa';

type LinkItem = SiteLinkItem & { isPlaceholder?: boolean };
type Layout = { columns: number; pageSize: number };

// 初始为构建内置卡片；启动后替换为公开 Gist 里的已发布公开卡片。
// 管理员登录后额外使用完整列表（公开 + 仅管理员可见）；退出后自动回到公开列表。
const links = computed<readonly SiteLinkItem[]>(() =>
  isAdmin.value && cardsState.adminLoaded && cardsState.adminLinks
    ? cardsState.adminLinks
    : cardsState.links
);
const page = ref(0);
const dx = ref(0);
const dragging = ref(false);
const viewport = ref<HTMLElement | null>(null);
const viewportWidth = ref(typeof window === 'undefined' ? 1024 : window.innerWidth);

/**
 * 唯一的分页/列数断点来源。
 * CSS 只负责样式，不再单独用另一套媒体查询决定列数。
 */
const layout = computed<Layout>(() => {
  const width = viewportWidth.value;
  if (width <= 480) return { columns: 1, pageSize: 3 };
  if (width <= 768) return { columns: 2, pageSize: 4 };
  return { columns: 3, pageSize: 6 };
});

const currentColumns = computed(() => layout.value.columns);
const pageSize = computed(() => layout.value.pageSize);

const paged = computed<LinkItem[][]>(() => {
  const size = pageSize.value;
  const result: LinkItem[][] = [];

  for (let i = 0; i < links.value.length; i += size) {
    result.push(links.value.slice(i, i + size));
  }

  // 最后一页用不可见占位项补齐，保持分页时卡片区域高度稳定。
  const last = result[result.length - 1];
  if (last && last.length < size) {
    const placeholders: LinkItem[] = Array.from({ length: size - last.length }, () => ({
      icon: '',
      name: '',
      description: '',
      link: '',
      visibility: 'public',
      isPlaceholder: true
    }));
    result[result.length - 1] = last.concat(placeholders);
  }

  return result;
});

const totalPages = computed(() => paged.value.length);

// 远端卡片数量变化（首次读取完成或管理员刚发布）后，把页码夹回有效范围。
watch(totalPages, (count) => {
  if (count === 0) {
    page.value = 0;
    dx.value = 0;
  } else if (page.value >= count) {
    page.value = count - 1;
    dx.value = 0;
  }
});

function go(index: number) {
  if (index >= 0 && index < totalPages.value) {
    page.value = index;
    dx.value = 0;
  }
}

/* ------------------------------ 响应式布局 ------------------------------ */

function releaseCapture(pointerId: number) {
  const el = viewport.value;
  if (!el) return;
  try {
    if (el.hasPointerCapture(pointerId)) el.releasePointerCapture(pointerId);
  } catch {
    // 指针可能已经失效，忽略即可
  }
}

function cancelActiveDrag() {
  if (activePointerId !== null) {
    const pointerId = activePointerId;
    activePointerId = null;
    releaseCapture(pointerId);
  }
  dragDirection = null;
  dragging.value = false;
  dx.value = 0;
}

function syncLayout() {
  const firstVisibleIndex = page.value * pageSize.value;

  cancelActiveDrag();
  viewportWidth.value = window.innerWidth;

  const newPageSize = pageSize.value;
  const lastPage = Math.max(0, totalPages.value - 1);

  // 断点切换后仍停留在原来那批链接附近，而不是跳回第一页。
  page.value = firstVisibleIndex > 0 ? Math.min(Math.floor(firstVisibleIndex / newPageSize), lastPage) : 0;
}

let resizeFrame = 0;
function handleResize() {
  if (resizeFrame) return;
  resizeFrame = requestAnimationFrame(() => {
    resizeFrame = 0;
    syncLayout();
  });
}

/* ------------------------------ 指针拖拽翻页 ------------------------------ */

// 只用 Pointer Events 一套逻辑：鼠标、触摸、触控笔走同一条路径。
const DRAG_START_DISTANCE = 8; // 超过该位移才判定为拖拽，避免点击被吃掉
const WHEEL_GESTURE_GAP = 200; // 两次滚轮手势之间超过该时间视为新手势
const WHEEL_FLIP_DISTANCE = 50; // 累计横向滚动超过该值翻一页

let activePointerId: number | null = null;
let dragDirection: 'horizontal' | null = null;
let startX = 0;
let startY = 0;
let dragStartedAt = 0;
let suppressClickUntil = 0;

function edgeResistance(delta: number): number {
  const atFirstPage = page.value <= 0 && delta > 0;
  const atLastPage = page.value >= totalPages.value - 1 && delta < 0;
  return atFirstPage || atLastPage ? delta * 0.25 : delta;
}

function handlePointerDown(event: PointerEvent) {
  // 只响应主键/主触点；多指时忽略后续手指。
  if (event.pointerType === 'mouse' && event.button !== 0) return;
  if (activePointerId !== null) return;
  if (totalPages.value <= 1) return;

  activePointerId = event.pointerId;
  dragDirection = null;
  startX = event.clientX;
  startY = event.clientY;
  dragStartedAt = performance.now();
  dragging.value = false;
  dx.value = 0;
}

function handlePointerMove(event: PointerEvent) {
  if (event.pointerId !== activePointerId) return;

  const deltaX = event.clientX - startX;
  const deltaY = event.clientY - startY;

  if (dragDirection === null) {
    if (Math.abs(deltaX) < DRAG_START_DISTANCE && Math.abs(deltaY) < DRAG_START_DISTANCE) return;

    // 纵向手势交给浏览器滚动页面，不进入横向拖拽。
    if (Math.abs(deltaY) > Math.abs(deltaX)) {
      activePointerId = null;
      dragging.value = false;
      dx.value = 0;
      suppressClickUntil = performance.now() + 300;
      return;
    }

    dragDirection = 'horizontal';
    dragging.value = true;
    dragStartedAt = performance.now();
    try {
      viewport.value?.setPointerCapture(event.pointerId);
    } catch {
      // 某些环境不支持指针捕获时仍然可以在元素内拖动
    }
  }

  event.preventDefault();
  dx.value = edgeResistance(deltaX);
}

function finishPointer(event: PointerEvent, commit: boolean) {
  if (event.pointerId !== activePointerId) return;

  const pointerId = event.pointerId;
  const rawDelta = event.clientX - startX;
  const elapsed = Math.max(performance.now() - dragStartedAt, 1);
  const wasHorizontalDrag = dragDirection === 'horizontal' && dragging.value;

  activePointerId = null;
  dragDirection = null;
  dragging.value = false;

  if (wasHorizontalDrag) {
    suppressClickUntil = performance.now() + 300;

    if (commit) {
      const velocity = Math.abs(rawDelta) / elapsed; // px/ms
      const distanceThreshold = Math.min(80, Math.max(40, viewportWidth.value * 0.12));
      const threshold = velocity > 0.6 ? 24 : distanceThreshold;

      if (Math.abs(rawDelta) >= threshold) {
        if (rawDelta < 0 && page.value < totalPages.value - 1) page.value++;
        else if (rawDelta > 0 && page.value > 0) page.value--;
      }
    }
  }

  dx.value = 0;
  releaseCapture(pointerId);
}

function handlePointerUp(event: PointerEvent) {
  finishPointer(event, true);
}

function handlePointerCancel(event: PointerEvent) {
  finishPointer(event, false);
}

function handleLostPointerCapture(event: PointerEvent) {
  // 拖动过程中被系统夺走捕获：回弹，不翻页。
  if (event.pointerId === activePointerId) {
    activePointerId = null;
    dragDirection = null;
    dragging.value = false;
    dx.value = 0;
  }
}

function handleCardClick(event: MouseEvent) {
  // 拖拽松手后浏览器仍可能派发一次 click，这里把它吞掉，避免误开链接。
  if (dragging.value || performance.now() < suppressClickUntil) {
    event.preventDefault();
    event.stopPropagation();
  }
}

/* ------------------------------ 横向滚轮翻页 ------------------------------ */

let wheelAccumulated = 0;
let wheelLastTime = 0;
let wheelFiredInGesture = false;

function handleWheel(event: WheelEvent) {
  if (Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;

  event.preventDefault();
  if (totalPages.value <= 1) return;

  const now = performance.now();
  if (now - wheelLastTime > WHEEL_GESTURE_GAP) {
    wheelAccumulated = 0;
    wheelFiredInGesture = false;
  }
  wheelLastTime = now;

  // 一次手势（包括触控板惯性滚动）只翻一页。
  if (wheelFiredInGesture) return;

  wheelAccumulated += event.deltaX;
  if (Math.abs(wheelAccumulated) < WHEEL_FLIP_DISTANCE) return;

  wheelFiredInGesture = true;
  if (wheelAccumulated > 0 && page.value < totalPages.value - 1) page.value++;
  else if (wheelAccumulated < 0 && page.value > 0) page.value--;
  wheelAccumulated = 0;
  dx.value = 0;
}

onMounted(() => {
  window.addEventListener('resize', handleResize, { passive: true });
});

onUnmounted(() => {
  window.removeEventListener('resize', handleResize);
  if (resizeFrame) cancelAnimationFrame(resizeFrame);
  cancelActiveDrag();
});
</script>

<style scoped>
.links-viewport {
  width: 100%;
  overflow: hidden;
  cursor: grab;
  touch-action: pan-y; /* 纵向页面滚动仍由浏览器处理，横向手势用于翻页 */
  user-select: none;
  -webkit-user-select: none;
  -webkit-user-drag: none;
}

.links-viewport.is-dragging {
  cursor: grabbing;
}

.links-viewport.is-dragging .links-track {
  transition: none;
}

.links-track {
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: 100%;
  transition: transform 0.55s cubic-bezier(0.4, 0, 0.2, 1);
  will-change: transform;
}

.grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 20px;
  width: 100%;
  align-items: stretch;
  justify-items: stretch;
}

.link-card {
  position: relative;
  box-sizing: border-box;
  width: 100%;
  min-height: 146px;
  padding: 24px 22px;
  border: 1px solid var(--card-border);
  border-radius: 18px;
  background-color: var(--card-bg);
  background-image: var(--card-sheen);
  box-shadow: var(--shadow);
  color: var(--text-color);
  text-align: center;
  text-decoration: none;
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  cursor: pointer;
  overflow: hidden;
  transition: border-color 0.25s ease, transform 0.3s ease, box-shadow 0.3s ease, background-color 0.25s ease;
}

.link-card-icon {
  width: 48px;
  height: 48px;
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--accent-strong, var(--accent, var(--text-color)));
  background: var(--accent-soft);
  border: 1px solid var(--accent-border);
  border-radius: 14px;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.12);
  transition: transform 0.28s ease, background-color 0.25s ease, color 0.25s ease, border-color 0.25s ease, box-shadow 0.28s ease;
}

.link-card-icon :deep(svg) {
  width: 24px;
  height: 24px;
}

.link-card-arrow {
  position: absolute;
  top: 13px;
  right: 13px;
  width: 25px;
  height: 25px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--accent-strong, var(--text-color));
  background: var(--accent-soft);
  border-radius: 999px;
  opacity: 0;
  transform: translate(-4px, 4px);
  transition: opacity 0.25s ease, transform 0.25s ease, background-color 0.25s ease;
}

.link-card:hover .link-card-arrow,
.link-card:focus-visible .link-card-arrow {
  opacity: 1;
  transform: translate(0, 0);
}

.link-card.is-placeholder {
  visibility: hidden;
  pointer-events: none;
}

.link-card:focus-visible {
  outline: 2px solid var(--accent, var(--text-color));
  outline-offset: 3px;
}

.link-card h3 {
  margin: 10px 0 5px;
  font-family: var(--card-font-family, var(--global-font));
  font-size: 18px;
  font-weight: 700;
  line-height: 1.3;
  color: var(--text-color);
  overflow-wrap: anywhere;
}

.link-card p {
  margin: 0;
  font-family: var(--card-font-family, var(--global-font));
  font-size: 14px;
  line-height: 1.55;
  color: var(--text-muted);
  overflow-wrap: anywhere;
}

/* 仅在真正支持悬浮的设备上启用上浮效果，避免触摸设备留下 hover 状态 */
@media (hover: hover) and (pointer: fine) {
  .link-card:not(.is-placeholder):hover {
    transform: translateY(-4px);
    border-color: var(--accent-border);
    box-shadow: var(--shadow-hover);
  }

  .link-card:not(.is-placeholder):hover .link-card-icon {
    transform: translateY(-1px) scale(1.04);
    color: var(--accent-contrast);
    background: var(--accent-strong);
    border-color: transparent;
  }
}

.links-empty {
  margin: 24px 0;
  text-align: center;
  color: var(--text-muted);
}

/* 分页点：按钮本体有足够大的点击区域，视觉仍保持细长胶囊形 */
.links-dots {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 6px;
  margin-top: 15px;
  margin-bottom: 80px;
  position: relative;
  z-index: 200;
}

.links-dots .dot {
  appearance: none;
  -webkit-appearance: none;
  position: relative;
  width: 16px;
  height: 28px;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: pointer;
  transition: width 0.25s ease, transform 0.2s ease;
}

.links-dots .dot::before {
  content: '';
  position: absolute;
  left: 0;
  top: 50%;
  width: 100%;
  height: 6px;
  border-radius: 999px;
  background: var(--text-muted);
  opacity: 0.42;
  transform: translateY(-50%);
  transition: background 0.25s ease, opacity 0.25s ease, box-shadow 0.25s ease;
}

.links-dots .dot:hover::before {
  opacity: 0.8;
}

.links-dots .dot:hover {
  transform: scale(1.15);
}

.links-dots .dot.active {
  width: 26px;
}

.links-dots .dot.active::before {
  background: var(--accent, var(--text-color));
  opacity: 1;
  box-shadow: 0 0 12px var(--accent-border, rgba(56, 189, 248, 0.3));
}

.links-dots .dot:focus-visible {
  outline: 2px solid var(--accent, var(--text-color));
  outline-offset: 2px;
  border-radius: 999px;
}

.page-arrow {
  appearance: none;
  -webkit-appearance: none;
  width: 30px;
  height: 30px;
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  color: var(--text-muted);
  background: var(--surface-soft, transparent);
  border: 1px solid var(--border-color);
  border-radius: 999px;
  cursor: pointer;
  transition: color 0.2s ease, border-color 0.2s ease, background-color 0.2s ease, transform 0.2s ease, opacity 0.2s ease;
}

.page-arrow:hover:not(:disabled) {
  color: var(--accent-strong, var(--accent, var(--text-color)));
  border-color: var(--accent-border, var(--accent));
  background: var(--accent-soft);
  transform: scale(1.06);
}

.page-arrow:active:not(:disabled) {
  transform: scale(0.96);
}

.page-arrow:focus-visible {
  outline: 2px solid var(--accent, var(--text-color));
  outline-offset: 2px;
}

.page-arrow:disabled {
  opacity: 0.28;
  cursor: default;
}

/* 响应式下保持新的强调色分页样式 */
@media (max-width: 1024px) and (min-width: 769px) {
  .links-dots .dot::before { height: 5px; }
  .links-dots .dot.active { width: 22px; }
}

@media (max-width: 768px) {
  .links-dots .dot::before { height: 5px; }
  .links-dots .dot.active { width: 20px; }
  .page-arrow { width: 28px; height: 28px; }
}

@media (max-width: 480px) {
  .links-dots .dot::before { height: 5px; }
  .links-dots .dot.active { width: 19px; }
  .page-arrow { width: 28px; height: 28px; }
}

/* 平板及以下：页面允许纵向滚动，卡片只调整尺寸，不在 CSS 里写死分页列数 */
@media (max-width: 1024px) and (min-width: 769px) {
  .grid {
    gap: 18px;
  }

  .link-card {
    min-height: 110px;
    padding: 16px 14px;
  }

  .link-card h3 {
    margin: 6px 0 4px;
    font-size: 15px;
  }

  .link-card p {
    font-size: 12px;
  }

  .links-dots {
    margin-top: 20px;
    margin-bottom: 24px;
  }

  .links-dots .dot {
    width: 10px;
  }

  .links-dots .dot::before {
    height: 3px;
  }

  .links-dots .dot.active {
    width: 16px;
  }
}

@media (max-width: 768px) and (min-width: 481px) {
  .grid {
    gap: 20px;
  }

  .link-card {
    min-height: 110px;
    padding: 18px 16px;
  }

  .link-card h3 {
    font-size: 16px;
  }

  .link-card p {
    font-size: 13px;
  }

  .links-dots {
    margin-top: 20px;
    margin-bottom: 24px;
  }

  .links-dots .dot {
    width: 12px;
  }

  .links-dots .dot::before {
    height: 4px;
  }

  .links-dots .dot.active {
    width: 18px;
  }
}

@media (max-width: 480px) {
  .grid {
    gap: 16px;
  }

  .link-card {
    min-height: 108px;
    padding: 16px 20px;
  }

  .link-card h3 {
    margin: 8px 0 6px;
    font-size: 15px;
  }

  .link-card p {
    font-size: 12px;
  }

  .links-dots {
    margin-top: 20px;
    margin-bottom: 20px;
  }

  .links-dots .dot {
    width: 10px;
  }

  .links-dots .dot::before {
    height: 4px;
  }

  .links-dots .dot.active {
    width: 16px;
  }
}

/* 卡片细节的移动端适配（覆盖上文旧尺寸） */
@media (max-width: 768px) {
  .link-card {
    min-height: 136px;
  }

  .link-card-icon {
    width: 44px;
    height: 44px;
    border-radius: 13px;
  }

  .link-card-icon :deep(svg) {
    width: 22px;
    height: 22px;
  }

  .link-card p {
    line-height: 1.55;
  }
}

@media (max-width: 480px) {
  .link-card {
    min-height: 126px;
    padding: 18px 20px;
  }

  .link-card p {
    font-size: 13px;
  }

  .link-card-arrow {
    top: 10px;
    right: 10px;
    width: 23px;
    height: 23px;
  }
}

/* 最终覆盖旧响应式分页尺寸，保持更清晰的大点击区与圆角强调胶囊 */
@media (max-width: 1024px) and (min-width: 769px) {
  .links-dots .dot { width: 13px; }
  .links-dots .dot::before { height: 5px; }
  .links-dots .dot.active { width: 22px; }
}

@media (max-width: 768px) and (min-width: 481px) {
  .links-dots .dot { width: 14px; }
  .links-dots .dot::before { height: 5px; }
  .links-dots .dot.active { width: 21px; }
}

@media (max-width: 480px) {
  .links-dots .dot { width: 14px; }
  .links-dots .dot::before { height: 5px; }
  .links-dots .dot.active { width: 20px; }
}
</style>
