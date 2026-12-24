// The Vagaro helper (vagaro-helper/, a Chrome extension) compares today's check-ins
// with Vagaro's class list. The Attendance page hands it today's.
// Only names and ids go across, never emails, and only if the extension answers.
export interface HelperDay {
  date: string;
  /** label: as recorded that day; labelNow: the slot's current one, used if that has no day and time. */
  classes: { slotId: string; label: string; labelNow?: string; title: string; people: { key: string; name: string }[] }[];
}

interface Group {
  id: string;
  label: string;
  labelNow?: string;
  title: string;
  people: { uid?: string | null; guestId?: string | null; id: string }[];
}

export const helperDay = <G extends Group>(date: string, groups: G[], nameOf: (p: G['people'][number]) => string): HelperDay => ({
  date,
  classes: groups.map(g => ({
    slotId: g.id,
    label: g.label,
    labelNow: g.labelNow,
    title: g.title,
    people: g.people.map(p => ({ key: p.uid || (p.guestId ? `g_${p.guestId}` : p.id), name: nameOf(p) })),
  })),
});

const post = (msg: unknown) => window.postMessage(msg, window.location.origin);

export const sendDayToHelper = (day: HelperDay) => post({ type: 'vagaro-helper-day', day });

/** Calls back when the extension is there, and each time it has saved a day. */
export const watchHelper = (onReady: () => void, onSaved: (date: string) => void) => {
  const listen = (e: MessageEvent) => {
    if (e.source !== window || e.origin !== window.location.origin) return;
    if (e.data?.type === 'vagaro-helper-ready') onReady();
    if (e.data?.type === 'vagaro-helper-saved') onSaved(e.data.date);
  };
  window.addEventListener('message', listen);
  post({ type: 'vagaro-helper-ping' });
  return () => window.removeEventListener('message', listen);
};
