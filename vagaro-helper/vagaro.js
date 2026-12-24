// Runs on Vagaro's calendar. When you open a class's "Check In" list, a panel
// compares it with that day's QR check-ins. It can press the per-student
// "Check-In" toggles for you. It never presses Apply, No-Show or Check-In All:
// saving is always your click in Vagaro's own window.
(() => {
  const { norm, compare, parseWhen, today, classesAt } = globalThis.VagaroMatch;
  const TITLE = '#vg-popup-title-GroupCheckInAttendeePopup';
  const store = chrome.storage.local;

  let ctx = null;        // the class whose Check In was clicked: { title, date, weekday, time }
  let unticked = new Set();
  let note = '';
  let lastSeen = '';
  let drawing = 0;

  // --- Reading Vagaro's page ---------------------------------------------
  const modal = () => document.querySelector(TITLE)?.closest('.vg-modal-content') ?? null;
  // null = the page isn't laid out the way this was built for.
  const readRows = m => {
    const wraps = [...m.querySelectorAll('.vg-btn-toggle-wrap')];
    const rows = wraps.map(w => {
      const row = w.parentElement?.parentElement;
      const button = [...w.querySelectorAll('button')].find(b => b.textContent.trim() === 'Check-In');
      const name = [...(row?.children ?? [])].find(c => !c.contains(w) && !c.querySelector('.vg-avatar'))?.textContent.trim();
      return button && name ? { name, button, wrap: w, badge: row.querySelector('.absolute.rounded-full') } : null;
    });
    return rows.every(Boolean) ? rows : null;
  };
  // Either toggle carrying an extra class or aria-pressed means a choice was already made.
  // So does the small badge on the avatar, which is empty until then.
  const chosen = row => !!row.badge?.childNodes.length || [...row.wrap.querySelectorAll('button')].some(b =>
    b.getAttribute('aria-pressed') === 'true' || [...b.classList].some(c => c !== 'vg-btn-left' && c !== 'vg-btn-right'));

  document.addEventListener('click', e => {
    const menu = e.target.closest?.('.cal-context-menu');
    const item = e.target.closest?.('li');
    if (!menu || !item || !/Take roll and check in attendees/i.test(item.textContent)) return;
    const lines = [...(menu.querySelector('.contextMenu-header')?.lastElementChild?.children ?? [])].map(c => c.textContent.trim());
    const when = parseWhen(lines.at(-1));
    ctx = when && lines[0] ? { title: lines[0], ...when } : null;
    unticked = new Set();
    note = '';
    lastSeen = '';
    close();
    // No window opens when Vagaro has nobody to check in; still show who scanned.
    const mine = ctx;
    setTimeout(() => { if (mine && ctx === mine && !modal()) draw(); }, 5000);
  }, true);

  // --- Panel ---------------------------------------------------------------
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;top:16px;right:16px;z-index:2147483647;display:none';
  const root = host.attachShadow({ mode: 'open' });
  // Keep clicks here from counting as "outside" clicks that close Vagaro's window.
  ['mousedown', 'mouseup', 'click', 'pointerdown', 'pointerup', 'keydown'].forEach(t => host.addEventListener(t, e => e.stopPropagation()));
  document.body.append(host);
  const close = () => { host.style.display = 'none'; drawing++; };

  const el = (tag, props = {}, ...kids) => {
    const n = Object.assign(document.createElement(tag), props);
    n.append(...kids.filter(k => k !== null && k !== undefined));
    return n;
  };
  const CSS = `
    .p{box-sizing:border-box;width:320px;max-height:calc(100vh - 32px);overflow:auto;background:#fff;color:#222;border-radius:14px;
      box-shadow:0 8px 32px #0005;padding:16px;font:15px/1.4 system-ui,sans-serif}
    h2{font-size:17px;margin:0 28px 2px 0} h3{font-size:14px;margin:16px 0 4px} p{margin:4px 0} .s{color:#5c5c5c;font-size:13px}
    ul{list-style:none;margin:0;padding:0} li{padding:5px 0} label{display:flex;gap:8px;align-items:center}
    button{font:inherit;border:1px solid #bbb;background:#fff;color:#222;border-radius:8px;padding:6px 10px;cursor:pointer}
    button.go{width:100%;margin-top:10px;background:#1f6f43;border-color:#1f6f43;color:#fff;font-weight:600;padding:10px}
    button.go:disabled{opacity:.5;cursor:default} button.x{position:absolute;top:10px;right:10px;border:0;font-size:20px;line-height:1}
    .n{background:#fff4d6;border-radius:8px;padding:8px;margin-top:10px}`;

  const draw = async () => {
    const turn = ++drawing;
    const all = await store.get(null);
    if (turn !== drawing) return;
    const m = modal();
    const body = [];
    const finish = () => {
      root.replaceChildren(el('style', { textContent: CSS }), el('div', { className: 'p' },
        el('button', { className: 'x', textContent: '×', ariaLabel: 'Close helper', onclick: close }), ...body));
      host.style.display = 'block';
    };
    const say = t => body.push(el('p', { textContent: t }));

    if (!ctx) {
      body.push(el('h2', { textContent: 'QR check-in helper' }));
      say("I can't tell which class this is. Close this list, click the class on the calendar and choose Check In.");
      return finish();
    }
    body.push(el('h2', { textContent: ctx.title }), el('p', { className: 's', textContent: `${ctx.weekday}, ${ctx.date} · ${ctx.time}` }));

    if (ctx.date !== today()) {
      say("This class isn't today. The helper only checks today's classes.");
      return finish();
    }
    const day = all[`day:${ctx.date}`];
    if (!day) {
      say(`No QR check-ins here for today yet. Open Admin › Attendance on danceclasscompanion.com, then come back.`);
      body.push(el('button', { textContent: 'Check again', onclick: draw }));
      return finish();
    }
    body.push(el('p', { className: 's', textContent: `QR list saved ${new Date(day.savedAt).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}` }));

    // Same day and start time in both systems.
    const labelOf = c => [c.label, c.title].filter(Boolean).join(' · ');
    const hits = classesAt(day.classes, ctx);
    if (hits.length !== 1) {
      say(hits.length
        ? `More than one of your classes is on ${ctx.weekday} at ${ctx.time}, so I can't tell which one this is:`
        : `None of your classes is labelled ${ctx.weekday} at ${ctx.time}. Your classes that day:`);
      body.push(el('ul', {}, ...(hits.length ? hits : day.classes).map(c => el('li', { textContent: labelOf(c) }))));
      say(hits.length ? 'Check these students in by hand, and give each class its own day and time in Admin › Class slots.'
        : 'If one of these has no day or start time, add it in Admin › Class slots (like "Tues 7:00pm"), open Attendance for this day again, then come back.');
      body.push(el('button', { textContent: 'Check again', onclick: draw }));
      return finish();
    }
    const cls = hits[0];
    body.push(el('p', { className: 's', textContent: `Your class: ${labelOf(cls)}` }));

    const rows = m ? readRows(m) : [];
    if (!rows) {
      say("Vagaro's check-in window has changed, so I can't read it safely. Nothing was touched.");
      return finish();
    }
    const aliases = all.aliases ?? {};
    const r = compare(rows.map(x => x.name), cls.people, aliases);
    const section = (title, items, hint) => {
      if (!items.length) return;
      body.push(el('h3', { textContent: `${title} (${items.length})` }));
      if (hint) body.push(el('p', { className: 's', textContent: hint }));
      body.push(el('ul', {}, ...items));
    };

    if (!m) say('Vagaro has no check-in window open for this class.');
    section('Missed by the front desk', r.missed.map(x => {
      const done = chosen(rows[x.index]);
      return el('li', {}, el('label', {}, el('input', {
        type: 'checkbox', checked: done || !unticked.has(x.name), disabled: done,
        onchange: e => { e.target.checked ? unticked.delete(x.name) : unticked.add(x.name); draw(); },
      }), done ? `${x.name} (already marked)` : x.name));
    }), 'On your check-in list, still not checked in here.');
    const todo = r.missed.filter(x => !unticked.has(x.name) && !chosen(rows[x.index]));
    if (todo.length) body.push(el('button', { className: 'go', textContent: `Mark ${todo.length} as Check-In`, onclick: () => mark(todo.map(x => x.name)) }));

    section('Same person?', r.unsure.map(x => el('li', {}, `${x.name} on Vagaro`,
      ...x.maybe.map(p => el('div', {}, el('button', {
        textContent: `Yes, it's ${p.name}`,
        onclick: async () => { await store.set({ aliases: { ...aliases, [norm(x.name)]: p.key } }); draw(); },
      }))))), 'Your answer is remembered.');
    section('On Vagaro, not on your list', r.noScan.map(x => el('li', { textContent: x.name })), "They may have been absent or just didn't scan. Left alone.");
    section('On your list, not in this window', r.notListed.map(p => el('li', { textContent: p.name })), 'Already handled in Vagaro, or never signed up there.');
    if (note) body.push(el('p', { className: 'n', role: 'status', textContent: note }));
    finish();
  };

  const wait = ms => new Promise(res => setTimeout(res, ms));
  const mark = async names => {
    if (ctx?.date !== today()) return draw(); // the panel was left open past midnight
    let ok = 0;
    for (const name of names) {
      const row = (modal() && readRows(modal()) || []).filter(x => x.name === name); // re-read: Vagaro redraws after a click
      if (row.length !== 1 || chosen(row[0])) continue;
      row[0].button.click();
      await wait(150);
      const after = (modal() && readRows(modal()) || []).filter(x => x.name === name);
      if (after.length === 1 && chosen(after[0])) ok++;
    }
    note = ok === names.length
      ? `Marked ${ok}. Check the list, then press Apply in Vagaro's window to save.`
      : `I could only confirm ${ok} of ${names.length}. Check each one in Vagaro's window before you press Apply.`;
    draw();
  };

  // Vagaro is a single-page app: watch for its check-in window opening, changing and closing.
  let queued = 0;
  new MutationObserver(() => {
    clearTimeout(queued);
    queued = setTimeout(() => {
      const m = modal();
      if (!m) { if (lastSeen) { lastSeen = ''; ctx = null; note = ''; close(); } return; }
      const rows = readRows(m);
      const seen = rows ? rows.map(x => `${x.name}:${chosen(x)}`).join('|') || 'empty' : 'unreadable';
      if (seen !== lastSeen) { lastSeen = seen; draw(); }
    }, 200);
  }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'aria-pressed'] });
})();
