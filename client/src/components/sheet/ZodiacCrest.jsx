import { useState } from 'react';
import Dialog, { btn } from '../Dialog.jsx';
import { useT } from '../../i18n.jsx';
import { stoneInfo } from '../../../../shared/spells.js';
import { isIarch } from '../../../../shared/races.js';
import { ZODIAC } from '../../../../shared/stances.js';

// A character's own Zodiac sign beside its name (see the README, "Zodiac sign"): a gilded crest that opens the twelve signs to choose from.
export function ZodiacCrest({ s }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const own = s.sheet.zodiac;
  const info = own ? stoneInfo(own) : null;
  const choose = (sign) => {
    setOpen(false);
    s.set('zodiac', sign);
  };
  return (
    <>
      <button type="button" className={`zodiac-crest ${own ? '' : 'empty'} ${!own && isIarch(s.sheet) ? 'needed' : ''}`} data-testid="zodiac-crest" data-sign={own ?? ''} aria-label={own ? t('Zodiac sign: {name}', { name: { t: info.name } }) : t('Choose a Zodiac')} title={t('Zodiac sign')} onClick={() => setOpen(true)}>
        <span className="zodiac-crest-medal" aria-hidden="true">
          <svg viewBox="-24 -24 48 48">
            <circle r="22.5" strokeWidth="1.2" />
            <circle r="18" strokeWidth="0.6" />
            {ZODIAC.map((x, i) => (
              <path key={x} d="M0 -22.5V-18" strokeWidth="0.8" transform={`rotate(${i * 30 + 15})`} />
            ))}
            {/* Its place in the zodiac, lit on the ring (Aries at the top). */}
            {own && <circle className="zodiac-crest-mark" cy="-20.2" r="2.3" transform={`rotate(${ZODIAC.indexOf(own) * 30})`} />}
          </svg>
          <span>{info?.glyph ?? '+'}</span>
        </span>
        <span className="zodiac-crest-name">{own ? t(info.name) : t('Zodiac')}</span>
      </button>
      {open && (
        <Dialog title={t('Zodiac sign')} onClose={() => setOpen(false)}>
          <p className="mb-3 text-sm opacity-70">{isIarch(s.sheet) ? t('The sign of this Iarch: it can use only the Stances of this Zodiac, all of them.') : t('It is shown on the sheet and marked on the wheel of Stances.')}</p>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4" role="radiogroup" aria-label={t('Zodiac sign')}>
            {ZODIAC.map((sign) => (
              <button key={sign} type="button" role="radio" aria-checked={own === sign} className="zodiac-choice" data-testid={`zodiac-choice-${sign}`} onClick={() => choose(sign)}>
                <span className="zodiac-medal" style={{ '--sign': '#f1d78a' }}>{stoneInfo(sign).glyph}</span>
                <span className="zodiac-label">{t(stoneInfo(sign).name)}</span>
              </button>
            ))}
          </div>
          <div className="mt-4 flex justify-end gap-2">
            {own && (
              <button className={btn} data-testid="zodiac-none" onClick={() => choose(null)}>
                {t('No sign')}
              </button>
            )}
            <button className={btn} onClick={() => setOpen(false)}>
              {t('Cancel')}
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}
