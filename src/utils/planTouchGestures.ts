import { useEffect, useRef } from 'react';

const clampZoom = (zoom: number) => Math.max(1, Math.min(2.5, zoom));

/** Zoom the displayed plan with a touch pinch or a vertical mouse drag. */
function bindPlanGestures(
  viewport: HTMLElement,
  getZoom: () => number,
  setZoom: (zoom: number) => void,
) {
  const points = new Map<number, {x: number; y: number}>();
  let startDistance = 0;
  let startZoom = 1;
  let moved = false;
  let mouseDrag: { pointerId: number; startY: number; zoom: number } | null = null;
  const distance = () => {
    const [a, b] = [...points.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };
  const down = (event: PointerEvent) => {
    if (event.pointerType === 'mouse') {
      if (event.button !== 0) return;
      moved = false;
      if (event.target instanceof Element && event.target.closest('a, button, input, select')) return;
      mouseDrag = { pointerId: event.pointerId, startY: event.clientY, zoom: getZoom() };
      viewport.setPointerCapture(event.pointerId);
      return;
    }
    if (event.pointerType !== 'touch') return;
    if (!points.size) moved = false;
    points.set(event.pointerId, {x: event.clientX, y: event.clientY});
    if (points.size === 2) {startDistance = distance(); startZoom = getZoom(); moved = true;}
  };
  const move = (event: PointerEvent) => {
    if (mouseDrag?.pointerId === event.pointerId) {
      const travel = mouseDrag.startY - event.clientY;
      if (!moved && Math.abs(travel) < 4) return;
      moved = true;
      event.preventDefault();
      setZoom(clampZoom(mouseDrag.zoom * Math.exp(travel / 240)));
      return;
    }
    const previous = points.get(event.pointerId);
    if (!previous) return;
    const dx = previous.x - event.clientX;
    const dy = previous.y - event.clientY;
    points.set(event.pointerId, {x: event.clientX, y: event.clientY});
    if (Math.abs(dx) + Math.abs(dy) > 2) moved = true;
    if (points.size >= 2 && startDistance > 0) {
      event.preventDefault();
      setZoom(clampZoom(startZoom * distance() / startDistance));
    } else if (getZoom() > 1) {
      event.preventDefault();
      viewport.scrollLeft += dx;
      viewport.scrollTop += dy;
    } else {
      // At fit size, a one-finger swipe continues to scroll the page.
      viewport.ownerDocument.defaultView?.scrollBy(0, dy);
    }
  };
  const up = (event: PointerEvent) => {
    if (mouseDrag?.pointerId === event.pointerId) mouseDrag = null;
    points.delete(event.pointerId);
    if (points.size < 2) startDistance = 0;
  };
  const keydown = (event: KeyboardEvent) => {
    if (event.target !== viewport || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === '+' || event.key === '=') setZoom(clampZoom(getZoom() * 1.25));
    else if (event.key === '-') setZoom(clampZoom(getZoom() / 1.25));
    else if (event.key === '0') {
      setZoom(1);
      viewport.scrollLeft = 0;
      viewport.scrollTop = 0;
    } else return;
    event.preventDefault();
  };
  const click = (event: MouseEvent) => {
    if (moved) {event.preventDefault(); event.stopPropagation(); moved = false;}
  };
  viewport.addEventListener('pointerdown', down);
  viewport.addEventListener('pointermove', move, {passive: false});
  viewport.addEventListener('pointerup', up);
  viewport.addEventListener('pointercancel', up);
  viewport.addEventListener('lostpointercapture', up);
  viewport.addEventListener('keydown', keydown);
  viewport.addEventListener('click', click, true);
  return () => {
    viewport.removeEventListener('pointerdown', down);
    viewport.removeEventListener('pointermove', move);
    viewport.removeEventListener('pointerup', up);
    viewport.removeEventListener('pointercancel', up);
    viewport.removeEventListener('lostpointercapture', up);
    viewport.removeEventListener('keydown', keydown);
    viewport.removeEventListener('click', click, true);
    points.clear();
  };
}

export function usePlanGestures(
  ref: {current: HTMLElement | null}, zoom: number,
  onZoom: ((zoom: number) => void) | undefined, attachmentKey: string,
) {
  const current = useRef({zoom, onZoom});
  current.current = {zoom, onZoom};
  useEffect(() => {
    if (!ref.current || !current.current.onZoom) return;
    return bindPlanGestures(ref.current, () => current.current.zoom,
      value => {current.current.zoom = value; current.current.onZoom?.(value);});
  }, [ref, attachmentKey, !!onZoom]);
}
