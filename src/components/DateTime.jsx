import { useEffect, useState } from 'react';

export default function DateTime() {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const date = new Intl.DateTimeFormat('es-ES', { day: '2-digit', month: 'long' }).format(now);
  const time = new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit', hour12: true }).format(now);

  return (
    <div className="date-time">
      <span>{date}</span>
      <i />
      <span className="muted">{time}</span>
    </div>
  );
}
