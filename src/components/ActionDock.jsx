export default function ActionDock({
  children,
  className = '',
  align = 'end',
  floating = false,
}) {
  const alignClass =
    align === 'center'
      ? 'justify-center'
      : align === 'between'
        ? 'justify-between'
        : 'justify-end';

  return (
    <div
      className={`action-dock flex min-h-[76px] items-center gap-3 ${alignClass} ${
        floating
          ? 'rounded-[1.6rem] border-2 border-white/80 bg-white/88 px-[1.4%] py-[0.7%] shadow-xl backdrop-blur'
          : ''
      } ${className}`}
    >
      {children}
    </div>
  );
}
