import { useEffect, useRef } from 'react';
import './visibleEffects.css';

const nodes = new Set<HTMLElement>();
let observer: IntersectionObserver | undefined;
function syncVisibility() { document.documentElement.classList.toggle('effects-paused', document.hidden); }

// One observer for all card effects rather than one observer per particle/card.
export function observeVisibleEffects(node: HTMLElement): () => void {
  node.dataset.effectsManaged = 'true';
  if (!nodes.size) {
    document.addEventListener('visibilitychange', syncVisibility);
    syncVisibility();
    if (typeof IntersectionObserver !== 'undefined') observer = new IntersectionObserver((entries) => {
      for (const entry of entries) (entry.target as HTMLElement).dataset.effectsOffscreen = String(!entry.isIntersecting);
    }, { rootMargin: '80px' });
  }
  nodes.add(node);
  if (observer) { node.dataset.effectsOffscreen = 'true'; observer.observe(node); }
  return () => {
    observer?.unobserve(node);
    nodes.delete(node);
    delete node.dataset.effectsManaged;
    delete node.dataset.effectsOffscreen;
    if (!nodes.size) {
      observer?.disconnect(); observer = undefined;
      document.removeEventListener('visibilitychange', syncVisibility);
      document.documentElement.classList.remove('effects-paused');
    }
  };
}

export function useVisibleEffects<T extends HTMLElement>(enabled = true, container?: string) {
  const ref = useRef<T>(null);
  useEffect(() => {
    if (enabled && ref.current) return observeVisibleEffects(container ? ref.current.closest<HTMLElement>(container) ?? ref.current : ref.current);
  }, [enabled, container]);
  return ref;
}
