import { useApp } from '../AppContext.jsx';
import { SILHOUETTE_NAME } from '../../../shared/names.js';

// The name of a token as plain text (lists, sentences). One written in a race's script cannot be shown as glyphs there, so anybody but the GM
// reads ??? (0.2.61, decided); where there is room for the glyphs, use ScriptName.
export function usePlainName() {
  const { identity } = useApp();
  const gm = identity?.role === 'gm';
  return (x) => (gm || !x?.script || x.script === 'regular' ? (x?.name ?? '') : SILHOUETTE_NAME);
}
