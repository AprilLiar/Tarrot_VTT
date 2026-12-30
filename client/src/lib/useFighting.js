import { useApp } from '../AppContext.jsx';

// Whether a character is fighting now: turns are running on the open scene and it is in the order. Only then do its actions cost AP
// (0.2.61, decided; the server's rule is in server/fights.js).
export const isFighting = (combat, characterId) => combat?.phase === 'active' && combat.order.some((e) => e.ownerKind === 'character' && e.ownerId === characterId);
export function useFighting(characterId) {
  const { stage } = useApp();
  return isFighting(stage?.battle?.combat, characterId);
}
