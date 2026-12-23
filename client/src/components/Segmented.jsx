// A segmented control (see the README, "Phone sheet look"): one rounded track, the chosen segment lifted on a sliding pill, like an
// iPhone's. `options`: [[value, label, Icon?]]. Each segment is a tab (role="tab"), so the chosen one is aria-selected.
export function Segmented({ options, value, onChange, label, className = '', testPrefix = 'view' }) {
  const i = Math.max(0, options.findIndex(([v]) => v === value));
  const n = options.length;
  return (
    <div className={`relative grid rounded-xl bg-white/10 p-1 ${className}`} style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }} role="tablist" aria-label={label}>
      <span
        aria-hidden="true"
        className="segmented-pill absolute bottom-1 top-1 rounded-[0.6rem]"
        style={{ left: 4, width: `calc((100% - 8px) / ${n})`, transform: `translateX(${i * 100}%)` }}
      />
      {options.map(([v, text, Icon]) => (
        <button
          key={v}
          type="button"
          role="tab"
          aria-selected={v === value}
          data-testid={`${testPrefix}-${v}`}
          className={`relative z-[1] flex min-h-9 items-center justify-center rounded-[0.6rem] px-1 ${n > 3 ? 'gap-1 text-xs sm:gap-1.5 sm:text-sm' : 'gap-1.5 text-sm'} sm:px-2 font-medium transition-colors ${v === value ? 'text-white' : 'text-white/65'}`}
          onClick={() => onChange(v)}
        >
          {Icon && <Icon className={`shrink-0 ${n > 3 ? 'h-3.5 w-3.5 sm:h-4 sm:w-4' : 'h-4 w-4'}`} aria-hidden="true" />}
          <span className="min-w-0 text-center leading-tight [overflow-wrap:anywhere]">{text}</span>
        </button>
      ))}
    </div>
  );
}
