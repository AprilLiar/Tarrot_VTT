import { btnDanger } from '../Dialog.jsx';
import { WandSparkles } from 'lucide-react';
import { SectionHeading } from '../Heading.jsx';
import { call } from '../../AppContext.jsx';
import { DURATION_LABELS } from '../../../../shared/effects.js';
import { effectSummary } from './effectText.js';
import { useT } from '../../i18n.jsx';
import { Glyph } from '../Glyph.jsx';

const card = 'group-card p-3';
const heading = 'grim-h mb-2 text-sm uppercase tracking-wide opacity-60';

// The Effects running on a character, on its sheet (next to the Statuses): what each does, how long it lasts, its uses.
export function ActiveEffects({ s }) {
  const t = useT();
  const list = s.sheet.effects ?? [];
  return (
    <section aria-label={t('Effects')}>
      <SectionHeading as="h2" icon={WandSparkles}>{t('Effects')}</SectionHeading>
      <div className="flex flex-col gap-2">
        {list.length === 0 && <p className="text-sm opacity-60">{t('No Effects running.')}</p>}
        {list.map((e) => (
          <div key={e.id} className={card} data-testid="active-effect" data-search-id={`effect:${e.id}`} data-name={e.name}>
            <div className="flex items-center gap-2">
              <div className="min-w-0 flex-1 font-medium leading-tight">{e.wound ? t(e.name) : e.name}</div>
              {e.wound && (
                <span className="rounded-full bg-red-500/25 px-2 py-0.5 text-xs" data-testid="active-effect-wound">
                  {t('Wound')}
                </span>
              )}
              <span className="rounded-full bg-white/10 px-2 py-0.5 text-xs" data-testid="active-effect-duration">
                {t(DURATION_LABELS[e.duration])}
                {e.duration === 'minute' ? ` (${t('{n} rounds left', { n: e.rounds })})` : ''}
              </span>
              {/* A wound's Effect goes when the wound is healed (see the Body section), never by hand. */}
              {!e.wound && (
                <button className={`${btnDanger} min-h-9 px-3`} aria-label={t('Remove {name}', { name: e.name })} data-testid="active-effect-remove" onClick={() => call('effect:remove', { characterId: s.characterId, id: e.id })}>
                  <Glyph name="x" />
                </button>
              )}
            </div>
            <p className="mt-1 text-sm leading-snug opacity-80">{effectSummary({ ...e, duration: e.duration }, t)}</p>
            {e.description && <p className="mt-1 whitespace-pre-wrap text-xs opacity-60">{e.wound ? t(e.description) : e.description}</p>}
          </div>
        ))}
      </div>
    </section>
  );
}

