import { useEffect, useState } from 'react';

/** Current time, refreshed every 30 s so queues and "due in" stay live. */
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(t);
  }, []);
  return now;
}
