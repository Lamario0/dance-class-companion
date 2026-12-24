// Runs on danceclasscompanion.com. The admin Attendance page posts today's
// check-ins; this keeps a copy in the extension for the Vagaro side to read.
(() => {
  const announce = () => window.postMessage({ type: 'vagaro-helper-ready' }, location.origin);

  window.addEventListener('message', async e => {
    if (e.source !== window || e.origin !== location.origin) return;
    if (e.data?.type === 'vagaro-helper-ping') return announce();
    if (e.data?.type !== 'vagaro-helper-day') return;
    const day = e.data.day;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day?.date) || !Array.isArray(day.classes)) return;
    const all = await chrome.storage.local.get(null);
    const stale = Object.keys(all).filter(k => k.startsWith('day:') && k !== `day:${day.date}`);
    await chrome.storage.local.set({ [`day:${day.date}`]: { ...day, savedAt: Date.now() } });
    if (stale.length) await chrome.storage.local.remove(stale);
    window.postMessage({ type: 'vagaro-helper-saved', date: day.date }, location.origin);
  });
  announce();
})();
