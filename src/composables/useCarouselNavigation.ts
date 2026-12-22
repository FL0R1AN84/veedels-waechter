import { nextTick, ref, watch, type Ref } from 'vue';

export function useCarouselNavigation(pageCount: Ref<number>) {
  const carousel = ref<HTMLDivElement | null>(null);
  const activePage = ref(0);
  let touchStart: { x: number; y: number } | null = null;

  watch(pageCount, () => {
    activePage.value = 0;
    void nextTick(() => {
      if (carousel.value) carousel.value.scrollLeft = 0;
    });
  });

  const updateActivePage = (event: Event) => {
    const element = event.currentTarget;
    if (!(element instanceof HTMLDivElement)) return;
    activePage.value = Math.min(
      pageCount.value - 1,
      Math.max(0, Math.round(element.scrollLeft / element.clientWidth))
    );
  };

  const scrollToPage = (pageIndex: number) => {
    const element = carousel.value;
    if (!element || pageIndex < 0 || pageIndex >= pageCount.value) return;
    activePage.value = pageIndex;
    element.scrollTo({ left: pageIndex * element.clientWidth, behavior: 'smooth' });
  };

  const handleWheel = (event: WheelEvent) => {
    if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
    const nextPage = activePage.value + (event.deltaY > 0 ? 1 : -1);
    if (nextPage < 0 || nextPage >= pageCount.value) return;
    event.preventDefault();
    scrollToPage(nextPage);
  };

  const handleTouchStart = (event: TouchEvent) => {
    const touch = event.changedTouches[0];
    touchStart = touch ? { x: touch.clientX, y: touch.clientY } : null;
  };

  const handleTouchMove = (event: TouchEvent) => {
    const touch = event.changedTouches[0];
    if (!touch || !touchStart) return;
    const deltaX = touch.clientX - touchStart.x;
    const deltaY = touch.clientY - touchStart.y;
    if (Math.abs(deltaY) <= Math.abs(deltaX) || Math.abs(deltaY) < 10) return;
    const nextPage = activePage.value + (deltaY < 0 ? 1 : -1);
    if (nextPage >= 0 && nextPage < pageCount.value) event.preventDefault();
  };

  const handleTouchEnd = (event: TouchEvent) => {
    const touch = event.changedTouches[0];
    if (!touch || !touchStart) return;
    const deltaX = touch.clientX - touchStart.x;
    const deltaY = touch.clientY - touchStart.y;
    touchStart = null;
    if (Math.abs(deltaY) <= Math.abs(deltaX) || Math.abs(deltaY) < 40) return;
    scrollToPage(activePage.value + (deltaY < 0 ? 1 : -1));
  };

  const resetTouch = () => {
    touchStart = null;
  };

  return {
    carousel,
    activePage,
    updateActivePage,
    scrollToPage,
    handleWheel,
    handleTouchStart,
    handleTouchMove,
    handleTouchEnd,
    resetTouch,
  };
}
