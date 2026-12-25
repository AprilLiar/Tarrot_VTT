import { DAMAGE_ICONS } from './damageIconData.js';

export const ICON_KEYS = Object.keys(DAMAGE_ICONS);
// The colour of a damage type (True damage: white).
export const damageColor = (kind) => DAMAGE_ICONS[kind]?.color ?? '#f8fafc';

// The icon of a damage type, in the colour of its type.
export function DamageIcon({ kind, size = 24, title }) {
  const icon = DAMAGE_ICONS[kind] ?? DAMAGE_ICONS.fire;
  return (
    <svg width={size} height={size} viewBox="0 0 512 512" role="img" aria-label={title ?? kind} data-testid="damage-icon" data-kind={kind} className="shrink-0">
      <path d={icon.d} fill={icon.color} />
    </svg>
  );
}
