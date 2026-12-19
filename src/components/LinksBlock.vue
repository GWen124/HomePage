<template>
  <section class="site-links" aria-label="站点链接">
    <div class="container">
      <div
        ref="viewport"
        class="links-viewport"
        :class="{ 'is-dragging': dragging, 'is-scrolling': scrolling }"
        @pointerdown="handlePointerDown"
        @pointermove="handlePointerMove"
        @pointerup="handlePointerUp"
        @pointercancel="handlePointerCancel"
        @lostpointercapture="handleLostPointerCapture"
        @dragstart.prevent
        @wheel.passive="handleUserInterrupt"
        @touchstart.passive="handleUserInterrupt"
      >
        <div class="links-track">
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
                draggable="false"
                @click="handleCardClick"
              >
                <Icon size="44">
                  <component :is="resolveCardIcon(item.icon)" />
                </Icon>
                <h3>{{ item.name }}</h3>
                <p>{{ item.description }}</p>
              </a>
            </template>
          </div>
        </div>
      </div>

      <p v-if="links.length === 0" class="links-empty">暂无链接</p>

      <nav v-if="totalPages > 1" class="links-dots" aria-label="链接分页">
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
      </nav>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import { Icon } from '@vicons/utils';
import { cardsState, type SiteLinkItem } from '../services/cards';
import { isAdmin } from '../services/auth';
import { resolveCardIcon } from '../utils/cardIcons';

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
const dragging = ref(false);
const scrolling = ref(false);
const viewport = ref<HTMLElement | null>(null);
const viewportWidth = ref(typeof window === 'undefined' ? 1024 : window.innerWidth);

// 与 CSS .links-track 的 column-gap 保持一致。
const PAGE_GAP = 24;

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

function clampPage(index: number): number {
  return Math.max(0, Math.min(totalPages.value - 1, index));
}

function pageStep(): number {
  const el = viewport.value;
  return (el?.clientWidth ?? Math.max(1, viewportWidth.value - 48)) + PAGE_GAP;
}

function preferredBehavior(): ScrollBehavior {
  if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return 'auto';
  return 'smooth';
}

/**
 * 翻页分为两段，全部交给浏览器原生滚动：
 * 1) 手势/惯性阶段：overflow-x:auto 让触控板、触摸屏直接在合成线程原生滚动，JS 不逐帧写样式；
 * 2) 手势停止约 110ms 后：根据滚动位移/峰值速度决定目标页，用原生 scrollTo({behavior:'smooth'}) 吸附。
 * 这样既有原生触控板惯性，又保证轻扫也能稳定前进一页。
 */
type ScrollMode = 'idle' | 'user' | 'programmatic';

let scrollMode: ScrollMode = 'idle';
let programmaticTarget = 0;
let programmaticTimer: number | null = null;
let nativeIdleTimer: number | null = null;
let userStartScroll = 0;
let userLastScroll = 0;
let userLastTime = 0;
let userPeakVelocity = 0;
let scrollRaf: number | null = null;
let scrollingTimer: number | null = null;
const NATIVE_IDLE_DELAY = 110;

function clearProgrammaticTimer() {
  if (programmaticTimer !== null) {
    window.clearTimeout(programmaticTimer);
    programmaticTimer = null;
  }
}

function clearNativeIdleTimer() {
  if (nativeIdleTimer !== null) {
    window.clearTimeout(nativeIdleTimer);
    nativeIdleTimer = null;
  }
}

function updatePageFromScroll() {
  const el = viewport.value;
  if (!el || totalPages.value === 0) return;
  const index = clampPage(Math.round(el.scrollLeft / pageStep()));
  if (index !== page.value) page.value = index;
}

function schedulePageUpdate() {
  if (scrollRaf !== null) return;
  scrollRaf = window.requestAnimationFrame(() => {
    scrollRaf = null;
    updatePageFromScroll();
  });
}

function scrollToPage(index: number, behavior: ScrollBehavior = preferredBehavior()) {
  const el = viewport.value;
  if (!el) return;
  const target = clampPage(index);
  const targetLeft = target * pageStep();
  clearProgrammaticTimer();

  if (behavior === 'auto') {
    programmaticTarget = target;
    scrollMode = 'programmatic';
    page.value = target;
    el.scrollLeft = targetLeft;
    programmaticTimer = window.setTimeout(() => {
      programmaticTimer = null;
      if (scrollMode === 'programmatic') scrollMode = 'idle';
      updatePageFromScroll();
    }, 100);
    return;
  }

  if (Math.abs(el.scrollLeft - targetLeft) < 1) {
    page.value = target;
    return;
  }

  programmaticTarget = target;
  scrollMode = 'programmatic';
  page.value = target;
  el.scrollTo({ left: targetLeft, behavior });

  // 正常会在 handleScroll 中检测到到达目标后清除；超时仅作为浏览器不派发最终事件的兜底。
  programmaticTimer = window.setTimeout(() => {
    programmaticTimer = null;
    if (scrollMode === 'programmatic') {
      scrollMode = 'idle';
      updatePageFromScroll();
    }
  }, 900);
}

function go(index: number) {
  if (index < 0 || index >= totalPages.value) return;
  scrollToPage(index);
}

function markScrolling() {
  scrolling.value = true;
  if (scrollingTimer !== null) window.clearTimeout(scrollingTimer);
  scrollingTimer = window.setTimeout(() => {
    scrollingTimer = null;
    scrolling.value = false;
  }, 160);
}

/** wheel / touchstart 表示用户发起了新的原生滚动，可打断还在进行的程序化吸附。 */
function handleUserInterrupt() {
  if (scrollMode === 'programmatic') {
    scrollMode = 'idle';
    clearProgrammaticTimer();
  }
  markScrolling();
}

function finishNativeScroll() {
  nativeIdleTimer = null;
  if (scrollMode !== 'user' || dragging.value) return;
  const el = viewport.value;
  if (!el) return;

  const step = pageStep();
  const position = el.scrollLeft;
  const startIndex = clampPage(Math.round(userStartScroll / step));
  const nearest = clampPage(Math.round(position / step));
  const displacement = position - userStartScroll;
  let target = nearest;

  // 原生惯性停在半页以内时，根据实际位移/峰值速度判断用户是否明确想翻页。
  const distanceThreshold = Math.min(72, Math.max(36, step * 0.045));
  if (target === startIndex && Math.abs(displacement) >= distanceThreshold) {
    target = clampPage(startIndex + (displacement > 0 ? 1 : -1));
  } else if (target === startIndex && Math.abs(displacement) >= 20 && userPeakVelocity >= 0.45) {
    target = clampPage(startIndex + (displacement > 0 ? 1 : -1));
  }

  scrollMode = 'idle';
  scrollToPage(target, 'smooth');
}

function handleScroll() {
  markScrolling();
  const el = viewport.value;
  if (!el || totalPages.value === 0) return;
  const position = el.scrollLeft;
  const now = performance.now();

  if (scrollMode === 'programmatic') {
    const targetLeft = programmaticTarget * pageStep();
    if (Math.abs(position - targetLeft) < 1.5) {
      scrollMode = 'idle';
      clearProgrammaticTimer();
    }
    return;
  }

  if (dragging.value) {
    schedulePageUpdate();
    return;
  }

  if (scrollMode !== 'user') {
    scrollMode = 'user';
    userStartScroll = position;
    userLastScroll = position;
    userLastTime = now;
    userPeakVelocity = 0;
  } else {
    const dt = Math.max(now - userLastTime, 1);
    const velocity = Math.abs(position - userLastScroll) / dt;
    if (velocity > userPeakVelocity) userPeakVelocity = velocity;
    userLastScroll = position;
    userLastTime = now;
  }

  schedulePageUpdate();
  clearNativeIdleTimer();
  nativeIdleTimer = window.setTimeout(finishNativeScroll, NATIVE_IDLE_DELAY);
}

// 远端卡片数量变化（首次读取完成或管理员刚发布）后，把页码夹回有效范围并对齐滚动位置。
watch(totalPages, (count) => {
  if (count === 0) {
    page.value = 0;
    scrollToPage(0, 'auto');
  } else if (page.value >= count) {
    page.value = count - 1;
    nextTick(() => scrollToPage(page.value, 'auto'));
  }
});

/* ------------------------------ 鼠标 / 触控笔拖拽（触屏完全走原生滚动） ------------------------------ */

const DRAG_START_DISTANCE = 8; // 超过该位移才判定为拖拽，避免点击被吃掉

let activePointerId: number | null = null;
let dragDirection: 'horizontal' | null = null;
let startX = 0;
let startY = 0;
let startScrollLeft = 0;
let dragStartedAt = 0;
let suppressClickUntil = 0;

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
}

function handlePointerDown(event: PointerEvent) {
  // 触摸由原生 overflow 横向滚动 + scroll-snap 接管，触摸板 wheel 也完全交给浏览器。
  if (event.pointerType === 'touch') return;
  if (event.pointerType === 'mouse' && event.button !== 0) return;
  if (activePointerId !== null || totalPages.value <= 1) return;
  const el = viewport.value;
  if (!el) return;

  if (scrollMode === 'programmatic') {
    scrollMode = 'idle';
    clearProgrammaticTimer();
  }
  clearNativeIdleTimer();

  activePointerId = event.pointerId;
  dragDirection = null;
  startX = event.clientX;
  startY = event.clientY;
  startScrollLeft = el.scrollLeft;
  dragStartedAt = performance.now();
  dragging.value = false;
}

function handlePointerMove(event: PointerEvent) {
  if (event.pointerId !== activePointerId) return;
  const el = viewport.value;
  if (!el) return;

  const deltaX = event.clientX - startX;
  const deltaY = event.clientY - startY;

  if (dragDirection === null) {
    if (Math.abs(deltaX) < DRAG_START_DISTANCE && Math.abs(deltaY) < DRAG_START_DISTANCE) return;

    // 纵向手势交给页面，不进入横向拖拽。
    if (Math.abs(deltaY) > Math.abs(deltaX)) {
      activePointerId = null;
      dragging.value = false;
      suppressClickUntil = performance.now() + 300;
      return;
    }

    dragDirection = 'horizontal';
    dragging.value = true;
    dragStartedAt = performance.now();
    try {
      el.setPointerCapture(event.pointerId);
    } catch {
      // 不支持捕获时仍然可以在元素内拖动
    }
  }

  if (event.cancelable) event.preventDefault();

  // 直接驱动原生 scrollLeft；.is-dragging 会临时关闭 scroll-snap，松手后再原生吸附。
  const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
  const desired = startScrollLeft - deltaX;
  el.scrollLeft = Math.max(0, Math.min(maxScroll, desired));
}

function finishPointer(event: PointerEvent, commit: boolean) {
  if (event.pointerId !== activePointerId) return;
  const el = viewport.value;
  const pointerId = event.pointerId;
  const rawDelta = event.clientX - startX;
  const elapsed = Math.max(performance.now() - dragStartedAt, 1);
  const wasHorizontalDrag = dragDirection === 'horizontal' && dragging.value;

  activePointerId = null;
  dragDirection = null;
  dragging.value = false;

  if (wasHorizontalDrag) {
    suppressClickUntil = performance.now() + 300;

    if (el && commit) {
      const velocity = Math.abs(rawDelta) / elapsed; // px/ms
      const distanceThreshold = Math.min(80, Math.max(40, viewportWidth.value * 0.12));
      const threshold = velocity > 0.6 ? 24 : distanceThreshold;
      const step = pageStep();
      const startIndex = clampPage(Math.round(startScrollLeft / step));
      let target = startIndex;

      if (Math.abs(rawDelta) >= threshold) {
        if (rawDelta < 0) target = startIndex + 1;
        else if (rawDelta > 0) target = startIndex - 1;
      }
      scrollToPage(clampPage(target));
    } else if (el) {
      // 取消拖动或位移不足：回到当前最近的整页。
      scrollToPage(clampPage(Math.round(el.scrollLeft / pageStep())));
    }
  }

  releaseCapture(pointerId);
}

function handlePointerUp(event: PointerEvent) {
  finishPointer(event, true);
}

function handlePointerCancel(event: PointerEvent) {
  finishPointer(event, false);
}

function handleLostPointerCapture(event: PointerEvent) {
  if (event.target !== viewport.value) return;
  if (event.pointerId === activePointerId) {
    activePointerId = null;
    dragDirection = null;
    dragging.value = false;
    scrollToPage(clampPage(Math.round((viewport.value?.scrollLeft ?? 0) / pageStep())));
  }
}

function handleCardClick(event: MouseEvent) {
  // 拖拽松手后浏览器仍可能派发一次 click，这里把它吞掉，避免误开链接。
  if (dragging.value || performance.now() < suppressClickUntil) {
    event.preventDefault();
    event.stopPropagation();
  }
}

/* ------------------------------ 响应式布局 ------------------------------ */

function syncLayout() {
  const firstVisibleIndex = page.value * pageSize.value;

  cancelActiveDrag();
  clearNativeIdleTimer();
  clearProgrammaticTimer();
  scrollMode = 'idle';
  viewportWidth.value = window.innerWidth;

  const newPageSize = pageSize.value;
  const lastPage = Math.max(0, totalPages.value - 1);

  // 断点切换后仍停留在原来那批链接附近，而不是跳回第一页。
  page.value = firstVisibleIndex > 0 ? Math.min(Math.floor(firstVisibleIndex / newPageSize), lastPage) : 0;
  const targetPage = page.value;

  // 等 Vue 更新列数/页面宽度后再按新步长对齐原生 scrollLeft。
  nextTick(() => {
    window.requestAnimationFrame(() => {
      scrollToPage(targetPage, 'auto');
    });
  });
}

let resizeFrame = 0;
function handleResize() {
  if (resizeFrame) return;
  resizeFrame = window.requestAnimationFrame(() => {
    resizeFrame = 0;
    syncLayout();
  });
}

onMounted(() => {
  window.addEventListener('resize', handleResize, { passive: true });
  const el = viewport.value;
  if (el) {
    el.addEventListener('scroll', handleScroll, { passive: true });
    // 初始化时确保原生滚动位置与当前页码一致。
    el.scrollLeft = page.value * pageStep();
  }
});

onUnmounted(() => {
  window.removeEventListener('resize', handleResize);
  if (resizeFrame) cancelAnimationFrame(resizeFrame);
  if (scrollRaf !== null) cancelAnimationFrame(scrollRaf);
  if (scrollingTimer !== null) window.clearTimeout(scrollingTimer);
  clearNativeIdleTimer();
  clearProgrammaticTimer();
  const el = viewport.value;
  if (el) el.removeEventListener('scroll', handleScroll);
  cancelActiveDrag();
});
</script>

<style scoped>
.links-viewport {
  width: 100%;
  overflow-x: auto;
  overflow-y: hidden;
  /* 触屏与触控板都使用浏览器原生惯性滚动，合成线程直接处理；手势停止后由原生 smooth scrollTo 吸附。 */
  -webkit-overflow-scrolling: touch;
  overscroll-behavior-x: contain;
  scrollbar-width: none;
  -ms-overflow-style: none;
  cursor: grab;
  touch-action: pan-x pan-y; /* 横向原生翻页，纵向仍滚动整个页面 */
  user-select: none;
  -webkit-user-select: none;
  -webkit-user-drag: none;
  -webkit-touch-callout: none;
}

.links-viewport::-webkit-scrollbar {
  display: none;
}

.links-viewport.is-dragging {
  cursor: grabbing;
}


.links-track {
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: 100%;
  /* 与 script 中 PAGE_GAP 一致：相邻两页之间保留独立留白，滑动时不会贴合粘连。 */
  column-gap: 24px;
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
  box-sizing: border-box;
  width: 100%;
  min-height: 120px;
  padding: 24px 20px;
  border: 1px solid var(--card-border);
  border-radius: 16px;
  background: var(--card-bg);
  box-shadow: var(--shadow);
  color: var(--text-color);
  text-align: center;
  text-decoration: none;
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  cursor: pointer;
  transition: border-color 0.2s ease, background-color 0.2s ease, transform 0.3s ease, box-shadow 0.3s ease;
}

.link-card.is-placeholder {
  visibility: hidden;
  pointer-events: none;
}

.link-card:focus-visible {
  outline: 2px solid var(--text-color);
  outline-offset: 3px;
}

.link-card h3 {
  margin: 8px 0 6px;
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
  line-height: 1.4;
  color: var(--text-muted);
  overflow-wrap: anywhere;
}

/* 仅在真正支持悬浮的设备上启用上浮效果，避免触摸设备留下 hover 状态 */
@media (hover: hover) and (pointer: fine) {
  .link-card:not(.is-placeholder):hover {
    transform: translateY(-4px);
    background: var(--bg-color);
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
  gap: 10px;
  margin-top: 15px;
  margin-bottom: 80px;
  position: relative;
  z-index: 200;
}

.links-dots .dot {
  appearance: none;
  -webkit-appearance: none;
  position: relative;
  width: 15px;
  height: 24px;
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
  height: 3px;
  border-radius: 999px;
  background: var(--text-muted);
  transform: translateY(-50%);
  transition: background 0.25s ease;
}

.links-dots .dot:hover {
  transform: scale(1.25);
}

.links-dots .dot.active {
  width: 20px;
}

.links-dots .dot.active::before {
  background: var(--text-color);
}

.links-dots .dot:focus-visible {
  outline: 2px solid var(--text-color);
  outline-offset: 2px;
  border-radius: 3px;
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
    height: 2px;
  }

  .links-dots .dot.active {
    width: 18px;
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
    height: 2.5px;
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
    height: 2.5px;
  }

  .links-dots .dot.active {
    width: 16px;
  }
}


/* ==================== 大尺寸卡片：镶嵌背景的黑白内凹风格 ==================== */
.link-card {
  min-height: 184px;
  padding: 32px 24px;
  border-radius: 20px;
  border-color: var(--link-card-border, var(--card-border));
  background: var(--link-card-bg, var(--card-bg));
  box-shadow: var(--link-card-shadow, none);
  transition: border-color 0.22s ease, background-color 0.22s ease, transform 0.25s ease, box-shadow 0.25s ease;
}

.link-card h3 {
  margin: 14px 0 6px;
  font-size: 20px;
  line-height: 1.3;
}

.link-card p {
  font-size: 15px;
  line-height: 1.5;
}

.link-card:focus-visible {
  outline: 2px solid var(--text-color);
  outline-offset: 3px;
}

@media (hover: hover) and (pointer: fine) {
  .link-card:not(.is-placeholder):hover {
    transform: translateY(-1px);
    background: var(--link-card-bg-hover, var(--card-bg));
    border-color: var(--link-card-border-hover, var(--border-color));
    box-shadow: var(--link-card-shadow-hover, none);
  }
}

@media (max-width: 1024px) and (min-width: 769px) {
  .link-card {
    min-height: 174px;
    padding: 28px 20px;
    border-radius: 18px;
  }

  .link-card h3 {
    margin: 12px 0 5px;
    font-size: 19px;
  }

  .link-card p {
    font-size: 14px;
    line-height: 1.5;
  }
}

@media (max-width: 768px) and (min-width: 481px) {
  .link-card {
    min-height: 168px;
    padding: 26px 18px;
    border-radius: 18px;
  }

  .link-card h3 {
    margin: 12px 0 5px;
    font-size: 18px;
  }

  .link-card p {
    font-size: 14px;
    line-height: 1.5;
  }
}

@media (max-width: 480px) {
  .link-card {
    min-height: 156px;
    padding: 24px 20px;
    border-radius: 18px;
  }

  .link-card :deep(svg) {
    width: 40px;
    height: 40px;
  }

  .link-card h3 {
    margin: 10px 0 4px;
    font-size: 17px;
  }

  .link-card p {
    font-size: 13px;
    line-height: 1.5;
  }
}

/* 翻页移动期间冻结卡片自身的 hover 位移动画/阴影过渡，避免轨道经过指针下方时反复重绘造成掉帧 */
.links-viewport.is-dragging .link-card,
.links-viewport.is-scrolling .link-card {
  transition: none !important;
}

.links-viewport.is-dragging .link-card:not(.is-placeholder):hover,
.links-viewport.is-scrolling .link-card:not(.is-placeholder):hover {
  transform: none;
  background: var(--link-card-bg, var(--card-bg));
  border-color: var(--link-card-border, var(--card-border));
  box-shadow: var(--link-card-shadow, none);
}
</style>
