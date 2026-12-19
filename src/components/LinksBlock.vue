<template>
  <section class="site-links" aria-label="站点链接">
    <div class="container">
      <div
        ref="viewport"
        class="links-viewport"
        :class="{ 'is-dragging': dragging, 'is-wheel-snapping': wheelSnapping }"
        @pointerdown="handlePointerDown"
        @pointermove="handlePointerMove"
        @pointerup="handlePointerUp"
        @pointercancel="handlePointerCancel"
        @lostpointercapture="handleLostPointerCapture"
        @dragstart.prevent
        @wheel="handleWheel"
      >
        <div
          class="links-track"
          :style="{ transform: `translateX(calc(-${page * 100}% - ${page * PAGE_GAP}px + ${dx}px))` }"
        >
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
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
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
const dx = ref(0);
const dragging = ref(false);
const wheelSnapping = ref(false);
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
  activeTouchId = null;
  dragDirection = null;
  if (wheelEndTimer !== null) {
    window.clearTimeout(wheelEndTimer);
    wheelEndTimer = null;
  }
  if (wheelSnapTimer !== null) {
    window.clearTimeout(wheelSnapTimer);
    wheelSnapTimer = null;
  }
  if (wheelRaf !== null) {
    window.cancelAnimationFrame(wheelRaf);
    wheelRaf = null;
  }
  wheelGestureActive = false;
  wheelSnapping.value = false;
  wheelRawX = 0;
  wheelPeakVelocity = 0;
  wheelLastTime = 0;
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

// 鼠标/触控笔走 Pointer Events，触屏走独立 Touch Events，触控板横向滚动走连续跟手 + 吸附。
const DRAG_START_DISTANCE = 8; // 超过该位移才判定为拖拽，避免点击被吃掉
const PAGE_GAP = 24; // 相邻两页之间的滑动留白（px），避免翻页过程中前后页卡片贴在一起

let activePointerId: number | null = null;
// 触屏单独使用 Touch Events：iOS Safari / Android WebView 对触摸的隐式 pointer capture 行为差异较大，
// 原生 touchmove 配合非 passive 监听和 preventDefault 更稳定。
let activeTouchId: number | null = null;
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
  // 触摸走下方独立、稳定的 Touch Events 路径，避免各浏览器 pointer capture 实现差异。
  if (event.pointerType === 'touch') return;
  // 只响应主键/主触点；多指时忽略后续手指。
  if (event.pointerType === 'mouse' && event.button !== 0) return;
  if (activePointerId !== null || wheelGestureActive || wheelSnapping.value) return;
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
    // 触屏/触控笔在 pointerdown 时已经有浏览器的隐式指针捕获（目标可能是卡片链接本身），
    // 此时再对 viewport 调 setPointerCapture 会抢走捕获并触发 lostpointercapture，导致滑动第一帧后被重置。
    // 仅桌面鼠标需要显式捕获，保证拖出 viewport 后仍能收到 pointermove / pointerup。
    if (event.pointerType === 'mouse') {
      try {
        viewport.value?.setPointerCapture(event.pointerId);
      } catch {
        // 某些环境不支持指针捕获时仍然可以在元素内拖动
      }
    }
  }

  event.preventDefault();
  dx.value = edgeResistance(deltaX);
}

function completeDrag(rawDelta: number, elapsed: number, wasHorizontalDrag: boolean, commit: boolean) {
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

  completeDrag(rawDelta, elapsed, wasHorizontalDrag, commit);
  releaseCapture(pointerId);
}

function handlePointerUp(event: PointerEvent) {
  finishPointer(event, true);
}

function handlePointerCancel(event: PointerEvent) {
  finishPointer(event, false);
}

function handleLostPointerCapture(event: PointerEvent) {
  // 只处理 viewport 自己丢失捕获的情况。触屏拖动时事件目标可能是卡片等子元素，
  // 子元素捕获变化产生的 lostpointercapture 会冒泡到 viewport，不能因此取消正在进行的滑动。
  if (event.target !== viewport.value) return;
  // 拖动过程中被系统夺走捕获：回弹，不翻页。
  if (event.pointerId === activePointerId) {
    activePointerId = null;
    dragDirection = null;
    dragging.value = false;
    dx.value = 0;
  }
}

/* ------------------------------ 触屏专用 Touch Events 滑动 ------------------------------ */

function findTouch(list: TouchList, identifier: number): Touch | null {
  for (let i = 0; i < list.length; i++) {
    const item = list[i];
    if (item && item.identifier === identifier) return item;
  }
  return null;
}

function handleTouchStart(event: TouchEvent) {
  if (activeTouchId !== null || totalPages.value <= 1) return;
  if (wheelGestureActive || wheelSnapping.value) return;
  const touch = event.touches[0];
  if (!touch) return;

  activeTouchId = touch.identifier;
  dragDirection = null;
  startX = touch.clientX;
  startY = touch.clientY;
  dragStartedAt = performance.now();
  dragging.value = false;
  dx.value = 0;
}

function handleTouchMove(event: TouchEvent) {
  if (activeTouchId === null) return;
  const touch = findTouch(event.touches, activeTouchId);
  if (!touch) return;

  const deltaX = touch.clientX - startX;
  const deltaY = touch.clientY - startY;

  if (dragDirection === null) {
    if (Math.abs(deltaX) < DRAG_START_DISTANCE && Math.abs(deltaY) < DRAG_START_DISTANCE) return;

    // 纵向滑动完全交给浏览器原生滚动页面，不拦截、不翻页。
    if (Math.abs(deltaY) > Math.abs(deltaX)) {
      activeTouchId = null;
      dragging.value = false;
      dx.value = 0;
      suppressClickUntil = performance.now() + 300;
      return;
    }

    dragDirection = 'horizontal';
    dragging.value = true;
    dragStartedAt = performance.now();
  }

  // touchmove 监听器以 passive:false 注册，横滑时阻止页面/链接的默认拖动行为。
  if (event.cancelable) event.preventDefault();
  dx.value = edgeResistance(deltaX);
}

function handleTouchEnd(event: TouchEvent) {
  if (activeTouchId === null) return;
  const touch = findTouch(event.changedTouches, activeTouchId);
  if (!touch) return;

  const rawDelta = touch.clientX - startX;
  const elapsed = Math.max(performance.now() - dragStartedAt, 1);
  const wasHorizontalDrag = dragDirection === 'horizontal' && dragging.value;

  activeTouchId = null;
  dragDirection = null;
  dragging.value = false;

  // 横向滑动已经由脚本接管，阻止 touchend 再合成一次链接点击。
  if (wasHorizontalDrag && event.cancelable) event.preventDefault();
  completeDrag(rawDelta, elapsed, wasHorizontalDrag, true);
}

function handleTouchCancel(event: TouchEvent) {
  if (activeTouchId === null) return;
  if (!findTouch(event.changedTouches, activeTouchId)) return;

  activeTouchId = null;
  dragDirection = null;
  dragging.value = false;
  dx.value = 0;
}

function handleCardClick(event: MouseEvent) {
  // 拖拽松手后浏览器仍可能派发一次 click，这里把它吞掉，避免误开链接。
  if (dragging.value || performance.now() < suppressClickUntil) {
    event.preventDefault();
    event.stopPropagation();
  }
}

/* ------------------------------ 触控板横向滚动：连续跟手 + 松手吸附 ------------------------------ */

const WHEEL_END_DELAY = 110; // 连续 wheel 事件间隔超过该时间，视为一次滑动手势结束
const WHEEL_SNAP_MS = 240; // 松手后吸附动画时长，与 CSS .is-wheel-snapping 保持一致

let wheelGestureActive = false;
let wheelRawX = 0;
let wheelPeakVelocity = 0;
let wheelLastTime = 0;
let wheelGestureStartedAt = 0;
let wheelEndTimer: number | null = null;
let wheelSnapTimer: number | null = null;
// 高频触控板事件合并到每帧最多提交一次 dx，避免同一帧内多次触发 Vue 更新与样式计算。
let wheelRaf: number | null = null;
let wheelPendingDx = 0;

function scheduleWheelDx(value: number) {
  wheelPendingDx = value;
  if (wheelRaf !== null) return;
  wheelRaf = window.requestAnimationFrame(() => {
    wheelRaf = null;
    dx.value = wheelPendingDx;
  });
}

function finishWheelGesture() {
  if (wheelEndTimer !== null) {
    window.clearTimeout(wheelEndTimer);
    wheelEndTimer = null;
  }
  if (!wheelGestureActive) return;

  wheelGestureActive = false;
  dragging.value = false;
  if (wheelRaf !== null) {
    window.cancelAnimationFrame(wheelRaf);
    wheelRaf = null;
  }

  const raw = wheelRawX;
  const distance = Math.abs(raw);
  // 跟手位移松开后是否足够翻页：累计距离超过阈值，或短促轻扫达到速度阈值。
  const distanceThreshold = Math.min(56, Math.max(32, viewportWidth.value * 0.035));
  const averageVelocity = distance / Math.max(performance.now() - wheelGestureStartedAt, 1);
  const shouldFlip =
    distance >= distanceThreshold ||
    (distance >= 16 && (averageVelocity >= 0.55 || wheelPeakVelocity >= 0.55));

  let changed = false;
  if (shouldFlip) {
    if (raw > 0 && page.value < totalPages.value - 1) {
      page.value++;
      changed = true;
    } else if (raw < 0 && page.value > 0) {
      page.value--;
      changed = true;
    }
  }

  wheelRawX = 0;
  wheelPeakVelocity = 0;
  wheelLastTime = 0;
  dx.value = 0;

  // 用较短的吸附动画收尾；期间忽略新的横向滚动，避免在过渡中重新抓取造成跳位。
  wheelSnapping.value = true;
  if (wheelSnapTimer !== null) window.clearTimeout(wheelSnapTimer);
  wheelSnapTimer = window.setTimeout(() => {
    wheelSnapTimer = null;
    wheelSnapping.value = false;
  }, changed ? WHEEL_SNAP_MS + 20 : WHEEL_SNAP_MS);
}

function handleWheel(event: WheelEvent) {
  if (event.ctrlKey) return; // 触控板双指捏合缩放交给浏览器
  if (activePointerId !== null || activeTouchId !== null) return;
  if (totalPages.value <= 1) return;

  const absX = Math.abs(event.deltaX);
  const absY = Math.abs(event.deltaY);

  // 正在吸附回弹时忽略新的横向惯性事件，同时阻止浏览器滚动/侧滑返回。
  if (wheelSnapping.value) {
    if (absX > absY) event.preventDefault();
    return;
  }

  if (!wheelGestureActive) {
    // 只接管明确的横向手势；纵向滚动完全交给页面原生滚动。
    if (absX === 0 || absX <= absY * 1.05) return;
    wheelGestureActive = true;
    wheelRawX = 0;
    wheelPeakVelocity = 0;
    wheelLastTime = 0;
    wheelGestureStartedAt = performance.now();
    dragging.value = true;
  }

  if (event.cancelable) event.preventDefault();

  const now = performance.now();
  const dt = wheelLastTime > 0 ? Math.max(now - wheelLastTime, 8) : 16;
  wheelPeakVelocity = Math.max(wheelPeakVelocity, Math.abs(event.deltaX) / dt); // 手势中的峰值速度，用于识别短促轻扫
  wheelLastTime = now;
  wheelRawX += event.deltaX;

  // 卡片轨道实时跟手：触控板 deltaX > 0 表示向右滚动/下一张，所以内容应向左移动（dx 取负）。
  // 使用 tanh 软限幅：起始阶段接近 1:1 跟手，长惯性逐渐减速逼近上限，不会在固定 maxDrag 处硬停。
  const limit = viewportWidth.value * 0.82;
  const dragEquivalent = -wheelRawX;
  let followed = limit * Math.tanh(dragEquivalent / limit);
  const goingToPrevious = dragEquivalent > 0;
  const atBoundary = (page.value <= 0 && goingToPrevious) || (page.value >= totalPages.value - 1 && !goingToPrevious);
  if (atBoundary) followed *= 0.25;
  scheduleWheelDx(followed);

  if (wheelEndTimer !== null) window.clearTimeout(wheelEndTimer);

  // 较强的滑动越过提交距离后立即吸附，不等待整段惯性事件衰减完；余下惯性在吸附阶段被忽略。
  const commitDistance = Math.min(320, Math.max(160, viewportWidth.value * 0.2));
  if (Math.abs(wheelRawX) >= commitDistance && now - wheelGestureStartedAt >= 40) {
    finishWheelGesture();
    return;
  }

  wheelEndTimer = window.setTimeout(finishWheelGesture, WHEEL_END_DELAY);
}

onMounted(() => {
  window.addEventListener('resize', handleResize, { passive: true });
  const el = viewport.value;
  if (el) {
    el.addEventListener('touchstart', handleTouchStart, { passive: true });
    // 必须非 passive，横滑时才能 preventDefault 阻止浏览器接管手势。
    el.addEventListener('touchmove', handleTouchMove, { passive: false });
    el.addEventListener('touchend', handleTouchEnd, { passive: false });
    el.addEventListener('touchcancel', handleTouchCancel, { passive: true });
  }
});

onUnmounted(() => {
  window.removeEventListener('resize', handleResize);
  if (resizeFrame) cancelAnimationFrame(resizeFrame);
  const el = viewport.value;
  if (el) {
    el.removeEventListener('touchstart', handleTouchStart);
    el.removeEventListener('touchmove', handleTouchMove);
    el.removeEventListener('touchend', handleTouchEnd);
    el.removeEventListener('touchcancel', handleTouchCancel);
  }
  cancelActiveDrag();
});
</script>

<style scoped>
.links-viewport {
  width: 100%;
  overflow: hidden;
  cursor: grab;
  touch-action: pan-y; /* 纵向页面滚动仍由浏览器处理，横向手势用于翻页 */
  overscroll-behavior-x: none;
  user-select: none;
  -webkit-user-select: none;
  -webkit-user-drag: none;
  -webkit-touch-callout: none;
}

.links-viewport.is-dragging {
  cursor: grabbing;
}

.links-viewport.is-dragging .links-track {
  transition: none;
}

.links-viewport.is-wheel-snapping .links-track {
  transition: transform 0.24s cubic-bezier(0.22, 0.8, 0.32, 1);
  will-change: transform;
}

.links-track {
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: 100%;
  /* 页与页之间留出独立间隙；JS transform 按同一个 PAGE_GAP 像素值补偿页码偏移。 */
  column-gap: 24px;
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
.links-viewport.is-wheel-snapping .link-card {
  transition: none !important;
}

.links-viewport.is-dragging .link-card:not(.is-placeholder):hover,
.links-viewport.is-wheel-snapping .link-card:not(.is-placeholder):hover {
  transform: none;
  background: var(--link-card-bg, var(--card-bg));
  border-color: var(--link-card-border, var(--card-border));
  box-shadow: var(--link-card-shadow, none);
}
</style>
