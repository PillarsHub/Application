import { useEffect, useState } from 'react';

export default function useDeadline(deadline) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const current = Date.now();
    setNow(current);
    if (!deadline || deadline <= current) return;
    const interval = setInterval(() => {
      const time = Date.now();
      setNow(time);
      if (time >= deadline) clearInterval(interval);
    }, 1000);
    return () => clearInterval(interval);
  }, [deadline]);
  return Math.max(0, Math.ceil(((deadline || 0) - now) / 1000));
}
