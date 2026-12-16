// เก็บ log 200 รายการล่าสุดไว้ในเครื่อง (โหลดเป็นไฟล์แรกเพื่อจับ error ให้ครบ)
const Logger = (() => {
  const KEY = 'naen_khap_debug_log_v1';
  let list = [];
  try { list = JSON.parse(localStorage.getItem(KEY)) || []; } catch {}
  const clean = v => String(v).replace(/AIza[\w-]+/g, '[API_KEY]').replace(/key=[^&\s]+/g, 'key=[API_KEY]').slice(0, 500);
  const api = {
    onError: null,
    add(level, msg) {
      const entry = { t: new Date().toISOString(), level, msg: clean(msg) };
      list.push(entry);
      list = list.slice(-200);
      try { localStorage.setItem(KEY, JSON.stringify(list)); } catch {}
      if (level === 'error' && api.onError) api.onError(entry);
    },
    text() {
      const mode = matchMedia('(display-mode: standalone)').matches || navigator.standalone ? 'home screen' : 'browser';
      return [`${navigator.userAgent} | ${mode} | online=${navigator.onLine}`,
        ...list.map(e => `${e.t} [${e.level}] ${e.msg}`)].join('\n');
    },
    clear() { list = []; try { localStorage.removeItem(KEY); } catch {} }
  };
  addEventListener('error', e => api.add('error', e.message
    ? `${e.message} @ ${e.filename}:${e.lineno}`
    : `โหลดไม่สำเร็จ: ${e.target.src || e.target.href}`), true);
  addEventListener('unhandledrejection', e => api.add('error', e.reason?.stack || e.reason));
  ['warn', 'error'].forEach(level => {
    const original = console[level].bind(console);
    console[level] = (...args) => { api.add(level, args.join(' ')); original(...args); };
  });
  api.add('info', 'เปิดแอป');
  return api;
})();
