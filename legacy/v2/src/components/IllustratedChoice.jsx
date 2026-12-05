import IllustrationIcon from './IllustrationIcon.jsx';

export default function IllustratedChoice({
  icon,
  title,
  description,
  selected = false,
  completed = false,
  disabled = false,
  onClick,
  className = '',
  children,
  ...props
}) {
  const stateClass = completed
    ? 'border-emerald-500 bg-emerald-50 ring-4 ring-emerald-100'
    : selected
      ? 'border-blue-500 bg-sky-50 ring-4 ring-sky-100'
      : 'border-amber-200 bg-white hover:-translate-y-1 hover:border-sky-300';

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`relative min-h-16 rounded-[1.55rem] border-[3px] p-[clamp(10px,1vw,18px)] text-left shadow-md transition focus-visible:outline-none focus-visible:ring-4 disabled:cursor-not-allowed disabled:opacity-55 ${stateClass} ${className}`}
      aria-pressed={selected || completed}
      {...props}
    >
      {children ?? (
        <div className="flex h-full items-center gap-[clamp(10px,1vw,18px)]">
          {icon ? <IllustrationIcon name={icon} size="lg" decorative /> : null}
          <span className="min-w-0">
            <strong className="block text-[clamp(16px,1.35vw,24px)] font-black leading-tight text-slate-950">
              {title}
            </strong>
            {description ? (
              <span className="mt-1 block text-[clamp(11px,.85vw,15px)] font-bold leading-snug text-slate-600">
                {description}
              </span>
            ) : null}
          </span>
        </div>
      )}
      {completed ? (
        <span className="absolute right-2 top-2 rounded-full bg-emerald-600 px-2.5 py-1 text-xs font-black text-white">
          완료
        </span>
      ) : null}
    </button>
  );
}
