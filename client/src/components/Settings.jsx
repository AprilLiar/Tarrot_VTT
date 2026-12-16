import { call, useApp } from '../AppContext.jsx';
import { useLang, useT, LANGS, LANG_NAMES } from '../i18n.jsx';
import { useSetting } from '../lib/settings.js';
import { SETTINGS } from '../../../shared/settings.js';
import { btn } from './Dialog.jsx';

// One setting: a title, its control, and (for the GM only) a button that sends the GM's current value to every device.
// Every setting, now and later, is wrapped in this.
export function SettingRow({ settingKey, title, value, children }) {
  const t = useT();
  const { identity, toast } = useApp();
  async function force() {
    const r = await call('settings:force', { key: settingKey, value });
    toast(r.ok ? t('Sent to everyone.') : r.error);
  }
  return (
    <section aria-label={title} className="group-card p-3" data-testid={`setting-${settingKey}`}>
      <div className="mb-2 flex items-center gap-2">
        <h2 className="flex-1 text-sm uppercase tracking-wide opacity-60">{title}</h2>
        {identity?.role === 'gm' && (
          <button className={`${btn} min-h-9 px-3 text-xs`} data-testid={`force-${settingKey}`} title={t('Set this for everyone, to the value you have now')} onClick={force}>
            {t('Apply to everyone')}
          </button>
        )}
      </div>
      {children}
    </section>
  );
}

function LanguageSetting() {
  const t = useT();
  const { lang, setLang } = useLang();
  return (
    <SettingRow settingKey="lang" title={t('Language')} value={lang}>
      <div className="flex flex-col gap-2" role="radiogroup" aria-label={t('Language')}>
        {LANGS.map((code) => (
          <button key={code} role="radio" aria-checked={lang === code} data-testid={`lang-${code}`} className={`${btn} text-left text-base ${lang === code ? 'ring-2 ring-violet-400' : ''}`} onClick={() => setLang(code)}>
            {LANG_NAMES[code]}
          </button>
        ))}
      </div>
    </SettingRow>
  );
}

function MotionSetting() {
  const t = useT();
  const [value, setValue] = useSetting('motion');
  const names = { off: t('Off'), subtle: t('Subtle'), theatrical: t('Theatrical') };
  return (
    <SettingRow settingKey="motion" title={t('Animations')} value={value}>
      <p className="mb-2 text-sm opacity-70">{t('Off keeps only what tells you something (damage and healing numbers, statuses, Miss and Critical, Saves, whose turn it is), without movement. Theatrical adds sparkles, ink and a slower, grander attack.')}</p>
      <div className="flex gap-2" role="radiogroup" aria-label={t('Animations')}>
        {SETTINGS.motion.values.map((v) => (
          <button key={v} role="radio" aria-checked={value === v} data-testid={`motion-${v}`} className={`${btn} flex-1 text-sm ${value === v ? 'ring-2 ring-violet-400' : ''}`} onClick={() => setValue(v)}>
            {names[v]}
          </button>
        ))}
      </div>
    </SettingRow>
  );
}

function DeadzoneSetting() {
  const t = useT();
  const [value, setValue] = useSetting('deadzone');
  const { min, max, step } = SETTINGS.deadzone;
  return (
    <SettingRow settingKey="deadzone" title={t('Deadzone of the Area tool')} value={value}>
      <p className="mb-2 text-sm opacity-70">{t('While dragging a new area, the striped Deadzone starts this many times the size of the area away from where you pressed. Letting go inside it cancels the area.')}</p>
      <div className="flex items-center gap-3">
        <input type="range" className="flex-1" min={min} max={max} step={step} value={value} aria-label={t('Deadzone of the Area tool')} data-testid="deadzone-range" onChange={(e) => setValue(Number(e.target.value))} />
        <span className="w-12 text-right font-semibold" data-testid="deadzone-value">
          {value.toFixed(1)}x
        </span>
      </div>
    </SettingRow>
  );
}

function StatusIconSetting() {
  const t = useT();
  const [value, setValue] = useSetting('statusIconSize');
  const { min, max, step } = SETTINGS.statusIconSize;
  return (
    <SettingRow settingKey="statusIconSize" title={t('Status icon size in Battle')} value={value}>
      <p className="mb-2 text-sm opacity-70">{t('The size of the status icons on tokens, as a share of one grid square. A token shows as many icons as fit inside its square, the first applied.')}</p>
      <div className="flex items-center gap-3">
        <input type="range" className="flex-1" min={min} max={max} step={step} value={value} aria-label={t('Status icon size in Battle')} data-testid="status-icon-range" onChange={(e) => setValue(Number(e.target.value))} />
        <span className="w-12 text-right font-semibold" data-testid="status-icon-value">
          {value}%
        </span>
      </div>
    </SettingRow>
  );
}

// Presets for the accent colour (any colour can be picked too).
const ACCENTS = ['#7c3aed', '#2563eb', '#0d9488', '#16a34a', '#d97706', '#dc2626', '#db2777', '#64748b'];

function AccentSetting() {
  const t = useT();
  const [value, setValue] = useSetting('accent');
  return (
    <SettingRow settingKey="accent" title={t('Accent colour')} value={value}>
      <p className="mb-2 text-sm opacity-70">{t('The colour of buttons and highlights on this device.')}</p>
      <div className="flex flex-wrap items-center gap-2">
        {ACCENTS.map((c) => (
          <button
            key={c}
            aria-label={c}
            aria-pressed={value === c}
            data-testid="accent-preset"
            data-color={c}
            className={`h-9 w-9 rounded-full ${value === c ? 'ring-2 ring-white ring-offset-2 ring-offset-[#1a1626]' : ''}`}
            style={{ background: c }}
            onClick={() => setValue(c)}
          />
        ))}
        <label className={`${btn} flex min-h-9 cursor-pointer items-center gap-2 px-3 text-xs`}>
          <input type="color" className="h-6 w-6 cursor-pointer border-0 bg-transparent p-0" value={value} data-testid="accent-input" onChange={(e) => setValue(e.target.value)} />
          {t('Other')}
        </label>
      </div>
    </SettingRow>
  );
}

// Your colour (server/colors.js): your name in the chat and your target markers, the same on every screen. Not a device setting: it is
// kept on the server, and only for someone who has chosen who they are (the GM, or a player).
function MyColorSetting() {
  const t = useT();
  const { identity, colors, toast } = useApp();
  const key = identity?.role === 'gm' ? 'gm' : identity?.role === 'player' ? `pc:${identity.characterId}` : null;
  if (!key) return null;
  const value = colors[key] ?? '#a78bfa';
  async function pick(color) {
    const r = await call('colors:set', { color });
    if (!r.ok) toast(r.error);
  }
  return (
    <section aria-label={t('Your colour')} className="group-card p-3" data-testid="setting-my-color">
      <h2 className="mb-2 text-sm uppercase tracking-wide opacity-60">{t('Your colour')}</h2>
      <p className="mb-2 text-sm opacity-70">{t('Your name in the chat and your target markers on the map, the same for everyone.')}</p>
      <label className={`${btn} inline-flex min-h-9 cursor-pointer items-center gap-2 px-3 text-sm`}>
        <input type="color" className="h-7 w-7 cursor-pointer border-0 bg-transparent p-0" value={value} data-testid="my-color-input" onChange={(e) => pick(e.target.value)} />
        <span style={{ color: value }}>{t('Change')}</span>
      </label>
    </section>
  );
}

// The settings themselves: used on the page of the picker and in the dialog the GM opens from the top bar.
export function SettingsBody() {
  const t = useT();
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm opacity-70">{t('These settings are saved on this device only.')}</p>
      <MyColorSetting />
      <LanguageSetting />
      <AccentSetting />
      <MotionSetting />
      <DeadzoneSetting />
      <StatusIconSetting />
    </div>
  );
}

// Settings live on this device only (browser storage), so they are reached from the picker, before
// anyone has chosen who they are.
export default function Settings({ onBack }) {
  const t = useT();
  return (
    <main className="mx-auto flex min-h-full max-w-md flex-col gap-4 p-4" data-testid="settings">
      <header className="flex items-center gap-3 pt-2">
        <button className={btn} data-testid="settings-back" onClick={onBack}>
          {t('Back')}
        </button>
        <h1 className="text-2xl font-semibold">{t('Settings')}</h1>
      </header>
      <SettingsBody />
    </main>
  );
}
