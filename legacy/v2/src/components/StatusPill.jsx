import IllustrationIcon from './IllustrationIcon.jsx';

const tones = {
  cream: 'border-amber-200 bg-amber-50 text-amber-950',
  blue: 'border-sky-200 bg-sky-50 text-sky-950',
  green: 'border-emerald-200 bg-emerald-50 text-emerald-950',
  rose: 'border-rose-200 bg-rose-50 text-rose-950',
};

export default function StatusPill({
  label,
  value,
  icon,
  tone = 'cream',
  className = '',
}) {
  return (
    <div
      className={`flex min-h-12 items-center gap-2 rounded-full border-2 px-3 py-1.5 shadow-sm ${tones[tone] ?? tones.cream} ${className}`}
    >
      {icon ? <IllustrationIcon name={icon} size="sm" decorative /> : null}
      <span className="text-[clamp(10px,.72vw,13px)] font-extrabold opacity-70">
        {label}
      </span>
      <strong className="text-[clamp(15px,1.2vw,22px)] font-black">{value}</strong>
    </div>
  );
}
