import { useEffect, useState } from 'react';

const tones = {
  blue: 'border-sky-300 bg-sky-900/92 text-white',
  green: 'border-emerald-300 bg-emerald-900/92 text-white',
  orange: 'border-amber-300 bg-amber-900/92 text-white',
  rose: 'border-rose-300 bg-rose-900/92 text-white',
};

export default function ActionFeedback({
  message,
  timeDelta = 0,
  tone = 'blue',
  nonce = 0,
  className = '',
}) {
  const [visible, setVisible] = useState(Boolean(message));

  useEffect(() => {
    if (!message) return undefined;
    setVisible(true);
    const timeout = window.setTimeout(() => setVisible(false), 2400);
    return () => window.clearTimeout(timeout);
  }, [message, nonce]);

  if (!message || !visible) return null;

  return (
    <div
      className={`action-feedback ${tones[tone] ?? tones.blue} ${className}`}
      role="status"
      aria-live="polite"
    >
      <strong>{message}</strong>
      {timeDelta > 0 ? <span>+{timeDelta}분</span> : null}
    </div>
  );
}
