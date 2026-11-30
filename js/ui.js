// UI helpers: icons, formatting, components, charts, modal and toasts.
/** Transient view state (tabs, drafts, selections) — not persisted. */
export const ui = {};
export const hooks = { render: () => { } }; // set by app.ts
export const rerender = () => hooks.render();
const I = {
    home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    users: '<circle cx="9" cy="8" r="4"/><path d="M2 21c0-4 3-7 7-7s7 3 7 7"/><path d="M16 4a4 4 0 0 1 0 8M22 21c0-3-2-5.5-5-6.5"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    checkCircle: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
    calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    pin: '<path d="M12 22s7-6.5 7-12a7 7 0 0 0-14 0c0 5.5 7 12 7 12z"/><circle cx="12" cy="10" r="2.5"/>',
    map: '<path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/>',
    book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/>',
    rupee: '<path d="M6 3h12M6 8h12M6 13l8.5 8M6 13h3a5 5 0 0 0 0-10"/>',
    bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
    sliders: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
    bus: '<rect x="4" y="3" width="16" height="15" rx="3"/><path d="M4 11h16M8 21v-3M16 21v-3"/><circle cx="8" cy="14.5" r="1"/><circle cx="16" cy="14.5" r="1"/>',
    megaphone: '<path d="m3 11 18-5v12L3 14v-3z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/>',
    chart: '<path d="M3 3v18h18"/><path d="M7 16v-4M12 16V8M17 16v-7"/>',
    file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M9 13h6M9 17h6"/>',
    pen: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    briefcase: '<rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2"/>',
    cap: '<path d="M22 10 12 5 2 10l10 5 10-5z"/><path d="M6 12v5c3 2 9 2 12 0v-5"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3 7 7 0 0 0 21 12.8z"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
    chev: '<path d="m9 18 6-6-6-6"/>',
    chevL: '<path d="m15 18-6-6 6-6"/>',
    zap: '<path d="M13 2 3 14h9l-1 8 10-12h-9z"/>',
    layers: '<path d="m12 2 10 5-10 5L2 7z"/><path d="m2 17 10 5 10-5M2 12l10 5 10-5"/>',
    heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8z"/>',
    inbox: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.5 5h13l3.5 7v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-6z"/>',
    alert: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
    send: '<path d="m22 2-7 20-4-9-9-4z"/><path d="M22 2 11 13"/>',
    lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    unlock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.7-1.5"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>',
    eyeOff: '<path d="M10.6 6.1A10 10 0 0 1 12 6c6.5 0 10 6 10 6a17 17 0 0 1-3 3.5M6.2 6.3A16 16 0 0 0 2 12s3.5 6 10 6a10 10 0 0 0 3.9-.8"/><path d="m3 3 18 18"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
    award: '<circle cx="12" cy="8" r="6"/><path d="M15.5 13 17 22l-5-3-5 3 1.5-9"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
    wifi: '<path d="M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0M2 9a15 15 0 0 1 20 0"/><circle cx="12" cy="19.5" r=".8"/>',
    camera: '<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>',
    phone: '<rect x="6" y="2" width="12" height="20" rx="2"/><path d="M11 18h2"/>',
    refresh: '<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>',
    print: '<path d="M6 9V2h12v7"/><rect x="2" y="9" width="20" height="9" rx="2"/><path d="M6 14h12v8H6z"/>',
    library: '<path d="M4 4h4v16H4zM10 4h4v16h-4z"/><path d="m16 5 3.5-1 3 15.5L19 20.5z"/>',
    activity: '<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/>',
    sparkle: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M5.6 18.4l2.8-2.8M15.6 8.4l2.8-2.8"/>',
    more: '<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>',
    install: '<path d="M12 3v12M7 10l5 5 5-5"/><rect x="3" y="17" width="18" height="4" rx="1.5"/>',
    door: '<path d="M14 3H6a1 1 0 0 0-1 1v17h14V4a1 1 0 0 0-1-1z"/><path d="M3 21h18M15 12h.01"/>',
};
export const icon = (n, s = 20) => `<svg class="ic" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[n] || I.info}</svg>`;
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const inr = (n) => '₹' + Math.round(n || 0).toLocaleString('en-IN');
export const inrK = (n) => n >= 1e7 ? '₹' + (n / 1e7).toFixed(2) + ' Cr' : n >= 1e5 ? '₹' + (n / 1e5).toFixed(2) + ' L' : inr(n);
export const fdate = (iso, o = { day: 'numeric', month: 'short' }) => iso ? new Date(iso.length === 10 ? iso + 'T00:00' : iso).toLocaleDateString('en-IN', o) : '—';
export const fdateY = (iso) => fdate(iso, { day: 'numeric', month: 'short', year: 'numeric' });
export const fwd = (iso) => fdate(iso, { weekday: 'short', day: 'numeric', month: 'short' });
export const ftime = (ts) => new Date(ts).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
export const fdt = (ts) => new Date(ts).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
export function ago(ts) {
    const s = (Date.now() - ts) / 1000;
    if (s < 45)
        return 'just now';
    if (s < 3600)
        return Math.floor(s / 60) + 'm ago';
    if (s < 86400)
        return Math.floor(s / 3600) + 'h ago';
    return Math.floor(s / 86400) + 'd ago';
}
export const monthName = (m) => new Date(m + '-01T00:00').toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
export function hue(str) { let h = 0; for (const c of String(str))
    h = (h * 31 + c.charCodeAt(0)) % 360; return h; }
export function avatar(name, size = 32) {
    const ini = String(name).replace(/^(Dr\.|Mr\.|Ms\.|Mrs\.)\s*/, '').split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();
    return `<span class="avatar" style="--h:${hue(name)};width:${size}px;height:${size}px;font-size:${Math.round(size * .38)}px">${esc(ini)}</span>`;
}
export const chip = (t, k = '') => `<span class="chip ${k}">${esc(t)}</span>`;
const STATUS = {
    P: chip('Present', 'ok'), A: chip('Absent', 'bad'), T: chip('Late', 'warn'), L: chip('Leave', 'info'), Late: chip('Late', 'warn'), Half: chip('Half day', 'warn'),
    pending: chip('Pending', 'warn'), approved: chip('Approved', 'ok'), rejected: chip('Rejected', 'bad'), cancelled: chip('Cancelled'), paid: chip('Paid', 'ok'), due: chip('Due', 'warn'), overdue: chip('Overdue', 'bad'),
    locked: chip('Locked', 'ok'), draft: chip('Draft', 'warn'), open: chip('Open', 'info'),
};
export const statusChip = (st) => STATUS[st ?? ''] || chip(st || '—');
export function pageHead(title, sub = '', right = '') {
    return `<div class="page-head"><div><h1>${esc(title)}</h1>${sub ? `<p>${sub}</p>` : ''}</div>${right ? `<div class="head-actions">${right}</div>` : ''}</div>`;
}
export function kpi(label, value, sub = '', ic = 'chart', tone = '') {
    return `<div class="card kpi"><div class="kpi-top"><span class="label">${esc(label)}</span><span class="kpi-ic ${tone}">${icon(ic, 16)}</span></div><div class="value">${value}</div>${sub ? `<div class="sub">${sub}</div>` : ''}</div>`;
}
export function tabs(key, items, cur) {
    return `<div class="tabs" role="tablist">${items.map(([v, l]) => `<button class="tab ${cur === v ? 'active' : ''}" role="tab" aria-selected="${cur === v}" data-act="ui" data-k="${key}" data-v="${v}">${l}</button>`).join('')}</div>`;
}
export const empty = (msg, ic = 'inbox') => `<div class="empty">${icon(ic, 24)}<p>${msg}</p></div>`;
export const progress = (pct, tone = '') => `<div class="bar ${tone}"><i style="width:${Math.max(0, Math.min(100, pct))}%"></i></div>`;
export const toggle = (checked, attrs) => `<label class="switch"><input type="checkbox" ${checked ? 'checked' : ''} ${attrs}><span></span></label>`;
/** Password field with a show/hide eye button. CSP-safe: the pwPeek action toggles it, no inline handler. */
export const pwField = (label, name, autocomplete = 'current-password', attrs = 'required') => `<label class="field">${esc(label)}<span class="pw-wrap"><input class="input" type="password" name="${esc(name)}" autocomplete="${esc(autocomplete)}" ${attrs}><button type="button" class="pw-eye" data-act="pwPeek" aria-label="Show password" aria-pressed="false" tabindex="-1">${icon('eye', 18)}</button></span></label>`;
export const card = (title, body, right = '', cls = '') => `<section class="card ${cls}">${title ? `<div class="card-head"><h3>${title}</h3>${right}</div>` : ''}${body}</section>`;
// ---------- toasts ----------
export function toast(msg, kind = 'ok', ms = 3400) {
    let c = document.querySelector('.toasts');
    if (!c) {
        c = document.createElement('div');
        c.className = 'toasts';
        c.setAttribute('aria-live', 'polite');
        document.body.appendChild(c);
    }
    const t = document.createElement('div');
    t.className = 'toast ' + kind;
    t.innerHTML = `<span class="toast-ic">${icon(kind === 'bad' ? 'alert' : kind === 'info' ? 'info' : kind === 'event' ? 'zap' : 'check', 16)}</span><div class="toast-body">${msg}</div>`;
    c.appendChild(t);
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 250); }, ms);
}
/** Shows the effects an event fanned out to other modules. */
export function toastEvent(ev, title) {
    if (!ev)
        return;
    toast(`<strong>${esc(title || ev.summary)}</strong><div class="tiny muted">Event <code>${esc(ev.type)}</code> · ${ev.effects.length} effect(s)</div><ul class="fx">${ev.effects.slice(0, 5).map(e => `<li>${esc(e)}</li>`).join('')}</ul>`, 'event', 5200);
}
// ---------- modal ----------
export function openModal(html, cls = '') {
    closeModal();
    const b = document.createElement('div');
    b.className = 'modal-backdrop';
    b.innerHTML = `<div class="modal ${cls}" role="dialog" aria-modal="true">${html}</div>`;
    b.addEventListener('click', e => { if (e.target === b)
        closeModal(); });
    document.body.appendChild(b);
    setTimeout(() => b.classList.add('in'), 10);
    const f = b.querySelector('[autofocus]');
    if (f && !matchMedia('(max-width: 900px)').matches)
        f.focus();
}
export function closeModal() { document.querySelectorAll('.modal-backdrop').forEach(m => m.remove()); }
export const modalHead = (title, sub = '') => `<div class="modal-head"><div><h2>${esc(title)}</h2>${sub ? `<p>${sub}</p>` : ''}</div><button class="icon-btn" data-act="close" aria-label="Close">${icon('x', 18)}</button></div>`;
document.addEventListener('keydown', e => { if (e.key === 'Escape')
    closeModal(); });
/**
 * In-app replacement for confirm()/prompt(), which installed apps and some phone browsers block.
 * Resolves with true (confirm), the typed text (when `input` is set), or null when cancelled.
 */
export function ask(title, body, opts = {}) {
    return new Promise(resolve => {
        let settled = false;
        const finish = (v) => { if (settled)
            return; settled = true; closeModal(); resolve(v); };
        openModal(`${modalHead(title)}<form class="stack" data-ask="1"><p class="small" style="margin:0">${body}</p>
      ${opts.input !== undefined ? `<input class="input" name="v" placeholder="${esc(opts.input)}" ${opts.required ? 'required' : ''} maxlength="200" autofocus>` : ''}
      <div class="modal-foot"><button type="button" class="btn" data-ask-cancel>Cancel</button><button class="btn ${opts.danger ? 'danger' : 'primary'}">${esc(opts.ok ?? 'Confirm')}</button></div></form>`);
        const b = document.querySelector('.modal-backdrop:last-child');
        if (!b)
            return resolve(null);
        const f = b.querySelector('form[data-ask]');
        f.addEventListener('submit', e => { e.preventDefault(); e.stopPropagation(); finish(opts.input !== undefined ? String(new FormData(f).get('v') ?? '').trim() : true); });
        b.querySelector('[data-ask-cancel]')?.addEventListener('click', () => finish(null));
        b.querySelector('[data-act=close]')?.addEventListener('click', e => { e.stopPropagation(); finish(null); });
        new MutationObserver((_, o) => { if (!b.isConnected) {
            o.disconnect();
            finish(null);
        } }).observe(document.body, { childList: true });
    });
}
export function bars(data, { h = 160, max, fmt = (v) => String(v) } = {}) {
    if (!data.length)
        return empty('No data');
    const m = max ?? Math.max(...data.map(d => d.value), 1);
    return `<div class="bchart" style="--h:${h}px" role="img">
    <div class="bgrid"><i></i><i></i><i></i></div>
    ${data.map(d => { const pct = Math.max(0, Math.min(100, d.value / m * 100)); return `<div class="bcol" title="${esc(d.label)}: ${esc(fmt(d.value))}"><div class="bplot"><span class="bval" style="bottom:${pct.toFixed(2)}%">${esc(fmt(d.value))}</span><span class="bbar ${d.tone || ''}" style="height:${pct.toFixed(2)}%"></span></div><span class="blbl">${esc(d.label)}</span></div>`; }).join('')}
  </div>`;
}
export function line(data, { h = 160, max = 100, min = 0, fmt = (v) => String(v) } = {}) {
    if (data.length < 2)
        return empty('Not enough data');
    const n = data.length;
    const x = (i) => (i / (n - 1)) * 100, y = (v) => 100 - ((v - min) / (max - min)) * 100;
    const pts = data.map((d, i) => `${x(i).toFixed(3)},${y(d.value).toFixed(3)}`).join(' ');
    const every = Math.ceil(n / 8);
    const last = data[n - 1];
    return `<div class="lchart" style="--h:${h}px" role="img">
    <div class="lplot"><div class="bgrid"><i></i><i></i><i></i></div>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polyline points="${pts}" vector-effect="non-scaling-stroke"/></svg>
      ${data.map((d, i) => `<span class="ldot" style="left:${x(i).toFixed(3)}%;top:${y(d.value).toFixed(3)}%" title="${esc(d.label)}: ${esc(fmt(d.value))}"></span>`).join('')}
      <span class="lval" style="left:${x(n - 1).toFixed(3)}%;top:${y(last.value).toFixed(3)}%">${esc(fmt(last.value))}</span>
    </div>
    <div class="llbls">${data.map((d, i) => `<span style="left:${x(i).toFixed(3)}%">${i === n - 1 || (i % every === 0 && n - 1 - i >= every) ? esc(d.label) : ''}</span>`).join('')}</div>
  </div>`;
}
export function donut(pct, { size = 128, label = '', sub = '' } = {}) {
    const r = 56, c = 2 * Math.PI * r, p = Math.max(0, Math.min(100, pct));
    return `<div class="donut" style="width:${size}px;height:${size}px"><svg viewBox="0 0 128 128" width="${size}" height="${size}"><circle cx="64" cy="64" r="${r}" class="donut-track"/><circle cx="64" cy="64" r="${r}" class="donut-fill" stroke-dasharray="${(c * p / 100).toFixed(2)} ${c.toFixed(2)}" transform="rotate(-90 64 64)"/></svg><div class="donut-c"><strong>${label}</strong><span>${sub}</span></div></div>`;
}
export function downloadCSV(name, rows) {
    const csv = rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
