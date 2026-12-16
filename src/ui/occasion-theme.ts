/** Supported occasion theme keys mapped to html[data-occasion]. */
export type OccasionThemeKey =
  'wedding' | 'birthday' | 'party' | 'corporate' | 'conference' | 'meetup' | 'other';

const VALID_OCCASIONS: ReadonlySet<string> = new Set<OccasionThemeKey>([
  'wedding',
  'birthday',
  'party',
  'corporate',
  'conference',
  'meetup',
  'other',
]);

/** Normalize any event type string into a valid OccasionThemeKey (defaults to wedding). */
export function normalizeOccasionTheme(eventType: string | undefined): OccasionThemeKey {
  const key = (eventType ?? '').trim().toLowerCase();
  if (VALID_OCCASIONS.has(key)) return key as OccasionThemeKey;
  if (key.includes('wedding') || key.includes('shaadi') || key.includes('sangeet')) {
    return 'wedding';
  }
  if (key.includes('birthday')) return 'birthday';
  if (key.includes('party') || key.includes('fest')) return 'party';
  if (key.includes('corporate') || key.includes('launch')) return 'corporate';
  if (key.includes('conference') || key.includes('hackathon')) return 'conference';
  if (key.includes('meetup')) return 'meetup';
  return 'wedding';
}

/** Apply data-occasion on <html> so CSS tokens crossfade to the chosen celebration. */
export function applyOccasionTheme(eventType: string | undefined): OccasionThemeKey {
  const theme = normalizeOccasionTheme(eventType);
  if (typeof document !== 'undefined') {
    document.documentElement.dataset['occasion'] = theme;
  }
  return theme;
}

/** Bind a presentation-only change listener on the event-type select element. */
export function bindOccasionThemeToForm(select: HTMLSelectElement): () => void {
  const onChange = (): void => {
    applyOccasionTheme(select.value);
  };
  applyOccasionTheme(select.value);
  select.addEventListener('change', onChange);
  return () => {
    select.removeEventListener('change', onChange);
  };
}
