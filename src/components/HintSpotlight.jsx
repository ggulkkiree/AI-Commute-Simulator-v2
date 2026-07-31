export default function HintSpotlight({
  open,
  children,
  className = '',
  label = '현재 도움 위치',
}) {
  return (
    <div className={`hint-spotlight-host ${className}`}>
      {children}
      {open ? (
        <>
          <span className="hint-spotlight__target" aria-hidden="true" />
          <span className="sr-only" role="status">
            {label}
          </span>
        </>
      ) : null}
    </div>
  );
}
