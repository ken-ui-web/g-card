import { afterEach, expect, it, vi } from 'vitest';
import { observeVisibleEffects } from './useVisibleEffects';
afterEach(() => vi.unstubAllGlobals());
it('shares one observer, pauses offscreen effects and resumes them on return', () => {
  let notify: IntersectionObserverCallback = () => {};
  const observe = vi.fn(), unobserve = vi.fn(), disconnect = vi.fn(), toggle = vi.fn();
  const add = vi.fn(), remove = vi.fn();
  vi.stubGlobal('document', { hidden: false, documentElement: { classList: { toggle, remove: vi.fn() } }, addEventListener: add, removeEventListener: remove });
  const constructor = vi.fn();
  vi.stubGlobal('IntersectionObserver', class {
    constructor(callback: IntersectionObserverCallback) { constructor(); notify = callback; }
    observe = observe; unobserve = unobserve; disconnect = disconnect;
  });
  const a = { dataset: {} } as HTMLElement, b = { dataset: {} } as HTMLElement;
  const stopA = observeVisibleEffects(a), stopB = observeVisibleEffects(b);
  expect(constructor).toHaveBeenCalledTimes(1);
  expect(a.dataset.effectsOffscreen).toBe('true');
  notify([{ target: a, isIntersecting: true }] as unknown as IntersectionObserverEntry[], {} as IntersectionObserver);
  expect(a.dataset.effectsOffscreen).toBe('false');
  expect(b.dataset.effectsOffscreen).toBe('true');
  stopA(); expect(disconnect).not.toHaveBeenCalled();
  stopB(); expect(disconnect).toHaveBeenCalledTimes(1);
  expect(remove).toHaveBeenCalledWith('visibilitychange', expect.any(Function));
});
