const paths = {
  home: <><path d="M8 21v-8h8v8"/><path d="m3 12 9-8 9 8"/><path d="M5 10v11h14V10"/></>,
  bus: <><rect x="4" y="3" width="16" height="16" rx="4"/><path d="M7 8h10M7 12h10M7 19v2M17 19v2"/><circle cx="8" cy="16" r="1"/><circle cx="16" cy="16" r="1"/></>,
  stop: <><circle cx="9" cy="6" r="3"/><path d="M9 9v12M14 5h6v9h-6zM14 10h6"/></>,
  office: <><path d="M5 21V4h14v17M9 8h2M14 8h1M9 12h2M14 12h1M9 16h2M14 16h1M3 21h18"/></>,
  clock: <><circle cx="12" cy="12" r="9"/><path d="M12 7v6l4 2"/></>,
  target: <><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/></>,
  weather: <><circle cx="8" cy="8" r="3"/><path d="M8 2v2M8 12v2M2 8h2M12 8h2M5 5 3.5 3.5M11 5l1.5-1.5"/><path d="M8 19h10a3 3 0 0 0 0-6 5 5 0 0 0-9-2 4 4 0 0 0-1 8Z"/></>,
  umbrella: <><path d="M4 12a8 8 0 0 1 16 0H4Z"/><path d="M12 4v13a3 3 0 0 0 6 0"/></>,
  card: <><rect x="3" y="5" width="18" height="14" rx="3"/><path d="M3 10h18M7 15h4"/></>,
  phone: <><rect x="6" y="2" width="12" height="20" rx="3"/><path d="M10 5h4M11 18h2"/></>,
  bottle: <><path d="M9 3h6M10 3v4l-2 3v9a2 2 0 0 0 2 2h4a2 2 0 0 0 2-2v-9l-2-3V3M8 12h8"/></>,
  fan: <><circle cx="12" cy="12" r="2"/><path d="M12 10c-5-4-8-1-6 2 1 2 4 1 6 0M14 12c4-5 1-8-2-6-2 1-1 4 0 6M12 14c5 4 8 1 6-2-1-2-4-1-6 0M10 12c-4 5-1 8 2 6 2-1 1-4 0-6"/></>,
  coat: <><path d="m8 5 4-2 4 2 4 5-3 2v9H7v-9l-3-2 4-5Z"/><path d="M10 4v5h4V4"/></>,
  bag: <><rect x="5" y="7" width="14" height="14" rx="4"/><path d="M9 7V5a3 3 0 0 1 6 0v2M8 12h8M12 12v6"/></>,
  alarm: <><circle cx="12" cy="13" r="7"/><path d="M12 9v5l3 2M6 4 3 7M18 4l3 3M8 21l-1 2M16 21l1 2"/></>,
  moon: <path d="M19 15a8 8 0 0 1-10-10 8 8 0 1 0 10 10Z"/>,
  shower: <><path d="M5 9a5 5 0 0 1 10 0M15 9h4"/><path d="M16 12v1M19 12v1M14 15v1M17 15v1M20 15v1M16 18v1M19 18v1"/></>,
  meal: <><circle cx="12" cy="13" r="7"/><path d="M3 4v7M6 4v7M3 8h3M5 11v10M20 4v17M17 8c0-2 1-4 3-4"/></>,
  brush: <><path d="m5 19 11-11M15 5l4 4M4 20l2-5 3 3-5 2Z"/><path d="M16 4l1-1M19 7l1-1"/></>,
  clothes: <><path d="m8 4 4 2 4-2 5 4-3 4-2-2v11H8V10l-2 2-3-4 5-4Z"/></>,
  walk: <><circle cx="13" cy="4" r="2"/><path d="m10 21 2-7-3-3 3-4 4 3 3 1M12 14l4 2 2 5M7 14l-3 3"/></>,
  map: <><path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3V6Z"/><path d="M9 3v15M15 6v15"/><circle cx="15" cy="11" r="2"/></>,
  check: <><circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/></>,
  warning: <><path d="M12 3 2 21h20L12 3Z"/><path d="M12 9v5M12 18h.01"/></>,
  hint: <><path d="M9 18h6M10 22h4"/><path d="M8 14a6 6 0 1 1 8 0c-1 1-1 2-1 3H9c0-1 0-2-1-3Z"/></>,
  arrow: <path d="M5 12h14M14 7l5 5-5 5"/>,
  sparkles: <><path d="m12 3 1.5 4.5L18 9l-4.5 1.5L12 15l-1.5-4.5L6 9l4.5-1.5L12 3Z"/><path d="m5 15 .8 2.2L8 18l-2.2.8L5 21l-.8-2.2L2 18l2.2-.8L5 15Z"/></>,
  route: <><circle cx="5" cy="18" r="2"/><circle cx="19" cy="6" r="2"/><path d="M7 18h3c5 0 0-12 5-12h2"/></>,
  pause: <><path d="M8 5v14M16 5v14"/></>,
  play: <path d="m8 5 11 7-11 7V5Z"/>,
  bell: <><path d="M6 9a6 6 0 0 1 12 0v5l2 3H4l2-3V9Z"/><path d="M10 20h4"/></>,
  gear: <><circle cx="12" cy="12" r="3"/><path d="M19 13.5v-3l-2-.7-.7-1.7.9-1.9-2.1-2.1-1.9.9-1.7-.7L10.5 2h-3l-.7 2-1.7.7-1.9-.9L1.1 5.9 2 7.8l-.7 1.7-2 .7v3l2 .7.7 1.7-.9 1.9 2.1 2.1 1.9-.9 1.7.7.7 2h3l.7-2 1.7-.7 1.9.9 2.1-2.1-.9-1.9.7-1.7 2-.7Z" transform="translate(2) scale(.83)"/></>,
};

const sizes = {
  sm: 'h-7 w-7 p-1',
  md: 'h-10 w-10 p-2',
  lg: 'h-[clamp(48px,4.2vw,72px)] w-[clamp(48px,4.2vw,72px)] p-3',
  xl: 'h-[clamp(70px,6vw,104px)] w-[clamp(70px,6vw,104px)] p-4',
};

export default function IllustrationIcon({
  name,
  size = 'md',
  className = '',
  decorative = false,
  label,
}) {
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-[28%] border-2 border-white/90 bg-gradient-to-br from-white to-sky-100 text-blue-700 shadow-sm ${sizes[size] ?? sizes.md} ${className}`}
      role={decorative ? undefined : 'img'}
      aria-hidden={decorative ? 'true' : undefined}
      aria-label={decorative ? undefined : label ?? name}
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-full w-full"
      >
        {paths[name] ?? paths.sparkles}
      </svg>
    </span>
  );
}
