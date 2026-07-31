import SafeImage from './SafeImage.jsx';

const toneClasses = {
  sky: 'from-sky-100 via-sky-50 to-amber-50',
  evening: 'from-indigo-200 via-violet-100 to-amber-100',
  morning: 'from-amber-100 via-orange-50 to-sky-100',
  commute: 'from-sky-200 via-emerald-50 to-amber-100',
  result: 'from-sky-100 via-white to-amber-100',
  teacher: 'from-slate-100 via-white to-sky-50',
};

export default function SceneFrame({
  children,
  background,
  backgroundLabel = '',
  tone = 'sky',
  className = '',
  contentClassName = '',
  testId,
}) {
  return (
    <section
      className={`scene-frame bg-gradient-to-br ${toneClasses[tone] ?? toneClasses.sky} ${className}`}
      data-testid={testId}
    >
      {background ? (
        <SafeImage
          src={background}
          label={backgroundLabel}
          decorative={!backgroundLabel}
          className="pointer-events-none absolute inset-0 -z-20 h-full w-full select-none object-cover"
          fallbackClassName={`pointer-events-none absolute inset-0 -z-20 bg-gradient-to-br ${toneClasses[tone] ?? toneClasses.sky}`}
        />
      ) : null}
      <div className="scene-frame__wash" aria-hidden="true" />
      <div className={`relative h-full w-full ${contentClassName}`}>{children}</div>
    </section>
  );
}
