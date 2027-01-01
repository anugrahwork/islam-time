// src/hooks/useNow.js
// The current time, updated on every whole second (so the countdown ticks
// in step with the clock) and immediately when the tab becomes visible
// again, since hidden tabs run timers slowly.

import { useEffect, useState } from 'react';

export default function useNow() {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    let timer = 0;
    const schedule = () => {
      timer = setTimeout(tick, 1000 - (Date.now() % 1000) + 5);
    };
    const tick = () => {
      setNow(new Date());
      schedule();
    };
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      clearTimeout(timer);
      tick();
    };
    schedule();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  return now;
}
