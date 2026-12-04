import { useT } from '../i18n.jsx';
import { T } from '../../../shared/localization.js';

// Loading placeholders (see the README, "Loading"): soft shimmering blocks in the shape of what is coming, instead of a line of
// text, so the page does not jump when it arrives. Screen readers hear the text given as `label`.
const bar = 'skeleton rounded-xl';

export function SkeletonBlock({ className = '' }) {
  return <div className={`${bar} ${className}`} aria-hidden="true" />;
}

// Rows of a list (scenes, tracks, pictures, the roster).
export function ListSkeleton({ rows = 4, label = T('Loading...'), className = '' }) {
  const t = useT();
  return (
    <div role="status" aria-label={t(label)} className={`flex flex-col gap-2 ${className}`} data-testid="skeleton">
      {Array.from({ length: rows }, (_, i) => (
        <SkeletonBlock key={i} className="h-12" />
      ))}
    </div>
  );
}

// A character sheet: the portrait, the vitals tiles and the columns.
export function SheetSkeleton({ compact = false }) {
  const t = useT();
  return (
    <div role="status" aria-label={t('Loading sheet...')} className={`flex flex-col gap-3 ${compact ? '' : 'p-3'}`} data-testid="skeleton">
      <div className="flex items-center gap-3">
        <SkeletonBlock className="h-8 w-48" />
        <SkeletonBlock className="ml-auto h-10 w-56 max-w-[45%]" />
      </div>
      <div className="grid gap-3 lg:grid-cols-3">
        <div className="flex flex-col gap-3">
          <SkeletonBlock className="h-40" />
          <SkeletonBlock className="h-14" />
          <SkeletonBlock className="h-36" />
          <div className="grid grid-cols-2 gap-2">
            <SkeletonBlock className="h-16" />
            <SkeletonBlock className="h-16" />
          </div>
        </div>
        {!compact && (
          <div className="hidden flex-col gap-3 lg:flex">
            <SkeletonBlock className="h-64" />
            <SkeletonBlock className="h-96" />
          </div>
        )}
        {!compact && (
          <div className="hidden flex-col gap-3 lg:flex">
            <SkeletonBlock className="h-24" />
            <SkeletonBlock className="h-64" />
          </div>
        )}
      </div>
    </div>
  );
}
