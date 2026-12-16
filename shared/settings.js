// The settings of a device. Each lives in the browser's storage, and the GM can push his value of one to everybody
// (the server relays it, see `settings:force`). One list for the server (what it accepts) and the client (the defaults).
export const LANG_VALUES = ['en', 'ru'];

export const SETTINGS = {
  lang: { type: 'choice', values: LANG_VALUES },
  // Area tool: the Deadzone starts this many times the area's size away from where the drag began (1.1 to 3).
  // Battle: the side of a status icon on a token, in percent of one grid square (1x1 token).
  statusIconSize: { type: 'number', min: 10, max: 50, step: 1, default: 25 },
  deadzone: { type: 'number', min: 1.1, max: 3, step: 0.1, default: 1.5 },
  // The app's accent colour (buttons, highlights; violet at first), as #rrggbb.
  accent: { type: 'color', default: '#7c3aed' },
  // Animations (0.2.41): Off keeps only what carries information (damage and heal numbers, status pops, Miss/Critical, Saves, whose
  // turn), without movement; Subtle is the normal set; Theatrical adds flourishes and a longer attack. A device that asks for reduced
  // motion starts at Off.
  motion: { type: 'choice', values: ['off', 'subtle', 'theatrical'], default: 'subtle' },
};

// -> the value in its proper form, or null when it is not valid for that setting
export function cleanSetting(key, value) {
  const def = SETTINGS[key];
  if (!def) return null;
  if (def.type === 'choice') return def.values.includes(value) ? value : null;
  if (def.type === 'color') return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : null;
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  const n = Math.round(value * 10) / 10;
  return n >= def.min && n <= def.max ? n : null;
}
