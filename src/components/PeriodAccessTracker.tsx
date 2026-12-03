import { useEffect } from 'react';
import { savedSession } from '../portal/api';
import { recordPeriodVisit } from '../portal/periodAccess';

export function PeriodAccessTracker() {
  useEffect(() => {
    let timer: number | undefined;
    let disposed = false;
    const schedule = (delay = 1200, retries = 2) => {
      if (document.visibilityState === 'hidden' || timer !== undefined) return;
      timer = window.setTimeout(() => {
        timer = undefined;
        const session = savedSession();
        void recordPeriodVisit(session).then((recorded) => {
          if (!disposed && !recorded && retries > 0 && savedSession() === session) schedule(20_000 + Math.random() * 10_000, retries - 1);
        });
      }, delay);
    };
    const visit = () => schedule();
    // A tab left untouched across lessons does not count as a new visit.
    const events = ['pointerdown', 'keydown', 'focus', 'hashchange', 'g-card-session-changed'];
    events.forEach(name => window.addEventListener(name, visit, { passive: true }));
    document.addEventListener('visibilitychange', visit);
    schedule(3500);
    return () => {
      disposed = true; window.clearTimeout(timer);
      events.forEach(name => window.removeEventListener(name, visit));
      document.removeEventListener('visibilitychange', visit);
    };
  }, []);
  return null;
}
