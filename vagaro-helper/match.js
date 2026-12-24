// Pure comparison between a Vagaro check-in list and one class's QR check-ins.
// Plain script (content scripts can't be modules); tests load it the same way.
(() => {
  const norm = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/['’.]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

  // Same first name with a compatible last name ("Sara O" / "Sara"), or same last name with the same first initial.
  const similar = (a, b) => {
    const x = norm(a).split(' '), y = norm(b).split(' ');
    if (!x[0] || !y[0]) return false;
    const lx = x.length > 1 ? x[x.length - 1] : '', ly = y.length > 1 ? y[y.length - 1] : '';
    if (x[0] === y[0]) return !lx || !ly || lx.startsWith(ly) || ly.startsWith(lx);
    return !!lx && lx === ly && x[0][0] === y[0][0];
  };

  /**
   * names: Vagaro's list, in order. people: [{ key, name }] who scanned.
   * aliases: { normalised Vagaro name: person key }, confirmed by the user.
   * Only a saved match or a one-to-one exact name counts as missed; anything else is asked about.
   */
  const compare = (names, people, aliases = {}) => {
    const count = (list, n) => list.filter(x => norm(x) === n).length;
    const used = new Set();
    const result = names.map((name, index) => ({ index, name, person: null, maybe: [] }));
    result.forEach(r => {
      const n = norm(r.name);
      if (count(names, n) !== 1) return; // two students with this name on Vagaro: never guess
      const saved = Object.hasOwn(aliases, n) ? people.find(p => p.key === aliases[n]) : null;
      if (saved && !used.has(saved.key)) { r.person = saved; used.add(saved.key); }
    });
    result.forEach(r => {
      const n = norm(r.name);
      if (r.person || Object.hasOwn(aliases, n) || count(names, n) !== 1) return;
      const same = people.filter(p => norm(p.name) === n);
      if (same.length === 1 && !used.has(same[0].key)) { r.person = same[0]; used.add(same[0].key); }
    });
    const left = people.filter(p => !used.has(p.key));
    // A student already matched to someone else (who didn't scan today) isn't asked about again.
    result.forEach(r => {
      if (!r.person && !Object.hasOwn(aliases, norm(r.name))) r.maybe = left.filter(p => similar(p.name, r.name));
    });
    const asked = new Set(result.flatMap(r => r.maybe.map(p => p.key)));
    return {
      missed: result.filter(r => r.person),
      unsure: result.filter(r => !r.person && r.maybe.length),
      noScan: result.filter(r => !r.person && !r.maybe.length),
      notListed: left.filter(p => !asked.has(p.key)),
    };
  };

  /** "Tue, Nov 17, 2026 - 6:00 PM" -> { date: "2026-11-17", weekday: "Tue", time: "6:00 PM" } */
  const parseWhen = text => {
    const m = /([A-Z][a-z]{2}),?\s+([A-Z][a-z]{2})[a-z]*\s+(\d{1,2}),\s+(\d{4})\s*-\s*(\d{1,2}:\d{2}\s*[AP]M)/.exec(String(text));
    const month = m ? ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].indexOf(m[2]) + 1 : 0;
    if (!month) return null;
    return { date: `${m[4]}-${String(month).padStart(2, '0')}-${m[3].padStart(2, '0')}`, weekday: m[1], time: m[5] };
  };

  /** The studio's date now, YYYY-MM-DD (same rule as the app's studioToday). */
  const today = (at = new Date()) =>
    new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Detroit', year: 'numeric', month: '2-digit', day: '2-digit' }).format(at);

  /**
   * Day and start time from a class label, start in minutes after midnight:
   * "Tues 7:00pm", "Tues 8pm", "Tues 7-9:00pm" (starts 7 PM). null when either is missing.
   */
  const parseSlot = label => {
    const text = String(label ?? '').toLowerCase().replace(/([ap])\.\s?m\b\.?/g, '$1m');
    const day = /\b(?:(sun)(?:day)?|(mon)(?:day)?|(tue)(?:s|sday)?|(wed)(?:s|nesday)?|(thu)(?:r|rs|rsday)?|(fri)(?:day)?|(sat)(?:urday)?)s?\b/.exec(text);
    const t = /\b(\d{1,2})(?::(\d{2}))?\s*([ap]m)?(?:\s*(?:-|–|—|to)\s*(\d{1,2})(?::(\d{2}))?\s*([ap]m))?(?![\w:/])/g;
    const mins = (h, m, half) => (h % 12) * 60 + Number(m || 0) + (half === 'pm' ? 720 : 0);
    for (const [, h, m, half, endH, endM, endHalf] of day ? text.matchAll(t) : []) {
      if (!(half || endHalf) || h < 1 || h > 12 || m > 59) continue;
      let start = mins(h, m, half || endHalf);
      if (!half && start >= mins(endH, endM, endHalf)) start = (start + 720) % 1440; // "11-1pm" starts at 11 AM
      return { weekday: day.slice(1).find(Boolean), start };
    }
    return null;
  };

  /** The app's classes in the same day and start time as a Vagaro class ({ title, weekday, time }).
   *  When several share it, one with Vagaro's own class name wins. */
  const classesAt = (classes, { title, weekday, time }) => {
    const want = parseSlot(`${weekday} ${time}`);
    const hits = want ? classes.filter(c => {
      const at = parseSlot(c.label) ?? parseSlot(c.labelNow);
      return at?.weekday === want.weekday && at.start === want.start;
    }) : [];
    const named = hits.filter(c => norm(c.title) === norm(title));
    return named.length === 1 ? named : hits;
  };

  globalThis.VagaroMatch = { norm, similar, compare, parseWhen, today, parseSlot, classesAt };
})();
