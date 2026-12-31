// The circle under a caster's token: gold, turning slowly for as long as the cast lasts (still when animations are off).
export function CastCircle({ cast }) {
  const spokes = Array.from({ length: 12 }, (_, i) => i * 30);
  return (
    <svg className="cast-circle pointer-events-none absolute" viewBox="-50 -50 100 100" data-testid="cast-circle" data-ready={cast.ready ? 'true' : 'false'} aria-hidden="true">
      <circle r="49" className="cast-glow" />
      <g fill="none" stroke="currentColor">
        <circle r="48" strokeWidth="1.2" />
        <circle r="44.5" strokeWidth="0.5" />
        <circle r="36" strokeWidth="0.8" />
        <path d="M0 -44.5L38.5 22.2L-38.5 22.2Z" strokeWidth="0.9" />
        <path d="M0 44.5L38.5 -22.2L-38.5 -22.2Z" strokeWidth="0.9" />
        {spokes.map((a) => (
          <path key={a} d={a % 90 ? 'M0 -47.5V-45' : 'M0 -47L1.8 -40.5L0 -37L-1.8 -40.5Z'} strokeWidth="1.1" transform={`rotate(${a})`} />
        ))}
      </g>
    </svg>
  );
}
