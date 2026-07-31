const variantClasses = {
  primary:
    'border-2 border-amber-200 bg-gradient-to-b from-amber-300 via-orange-400 to-orange-500 text-white shadow-orange-300/40 hover:from-amber-200 hover:to-orange-600 focus:ring-amber-200',
  secondary:
    'border-2 border-sky-200 bg-white text-sky-800 shadow-sky-200/60 hover:bg-sky-50 focus:ring-sky-200',
  blue:
    'border-2 border-blue-300 bg-gradient-to-b from-sky-400 to-blue-600 text-white shadow-blue-300/50 hover:from-sky-300 hover:to-blue-700 focus:ring-sky-200',
  success:
    'border-2 border-emerald-300 bg-gradient-to-b from-emerald-400 to-emerald-600 text-white shadow-emerald-300/50 hover:from-emerald-300 hover:to-emerald-700 focus:ring-emerald-200',
};

export default function PrimaryButton({
  children,
  type = 'button',
  variant = 'primary',
  className = '',
  ...buttonProps
}) {
  const classes = variantClasses[variant] ?? variantClasses.primary;

  return (
    <button
      type={type}
      className={`primary-button inline-flex min-h-16 items-center justify-center gap-3 rounded-full px-7 py-3 text-[clamp(16px,1.3vw,23px)] font-black shadow-lg transition hover:-translate-y-0.5 focus:outline-none focus:ring-4 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-200 disabled:bg-none disabled:text-slate-500 disabled:opacity-75 disabled:shadow-none disabled:hover:translate-y-0 disabled:hover:bg-slate-200 ${classes} ${className}`}
      {...buttonProps}
    >
      {children}
    </button>
  );
}
