import { useApp } from '../../AppContext.jsx';
import { useT } from '../../i18n.jsx';
import { humanGlyph, placeholderText, SCRIPT_LABELS } from '../../../../shared/scripts.js';

// A name in a race script (see the README, "Race scripts"). Regular: the name as typed. Otherwise every screen shows the name in the
// script (Human: the claw-scratched glyphs, drawn at 1.6 times the text height; Elven and Dwarven: placeholder symbols for now), and
// the GM's screen adds the real name in brackets after it, so the GM always knows who it is.
export function ScriptName({ name, script = 'regular' }) {
  const { identity } = useApp();
  if (!script || script === 'regular') return <span>{name}</span>;
  const gm = identity?.role === 'gm';
  return (
    <span data-testid="script-name" data-script={script} className="inline-flex flex-wrap items-end justify-center gap-x-[0.3em]">
      <Written name={name} script={script} />
      {gm && (
        <span data-testid="script-real-name" className="script-real opacity-80">
          ({name})
        </span>
      )}
    </span>
  );
}

function Written({ name, script }) {
  const t = useT();
  if (script !== 'human') return <span className="script-written font-mono">{placeholderText(script, name)}</span>;
  return (
    <span className="script-written inline-flex flex-wrap items-end justify-center gap-x-[0.18em] py-[0.1em] align-[-0.45em]" role="img" aria-label={t(SCRIPT_LABELS.human)} data-testid="script-glyphs">
      {[...name].map((ch, i) => {
        const g = humanGlyph(ch);
        if (!g) return <span key={i} className="inline-block w-[0.4em]" />;
        return (
          <svg key={i} viewBox="-1.5 -1.5 13 19" className="inline-block h-[1.6em] w-auto" aria-hidden="true">
            {g.map((stroke, j) => (
              <polyline key={j} points={stroke.map(([x, y]) => `${x},${y}`).join(' ')} fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="square" strokeLinejoin="miter" />
            ))}
          </svg>
        );
      })}
    </span>
  );
}
