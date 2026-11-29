import { SCHOOL } from './store.js';
import { esc, icon } from './ui.js';
export function initials(name, max = 2) {
    const words = name.replace(/[^A-Za-z0-9 ]/g, ' ').split(/\s+/).filter(w => w && !/^(of|the|and)$/i.test(w));
    return (words.map(w => w[0]).join('').slice(0, max) || 'S').toUpperCase();
}
/** Square school mark: the uploaded logo, or a monogram of the school's short name. */
export function schoolMark(s = SCHOOL, size = 32) {
    const st = `width:${size}px;height:${size}px`;
    return s.logo
        ? `<span class="mark img" style="${st}"><img src="${esc(s.logo)}" alt="" width="${size}" height="${size}"></span>`
        : `<span class="mark" style="${st};font-size:${Math.round(size * .38)}px">${esc(initials(s.name || s.short))}</span>`;
}
/** School name first and prominent; product name below it. */
export function schoolLockup(s = SCHOOL, { size = 32, full = true, cls = '' } = {}) {
    return `<div class="lockup ${cls}">${schoolMark(s, size)}<div class="lockup-text"><b>${esc(full ? s.name : s.short || s.name)}</b><span>Vidya ERP</span></div></div>`;
}
export function vendorLockup(size = 32) {
    return `<div class="lockup vendor"><span class="mark" style="width:${size}px;height:${size}px">${icon('layers', Math.round(size * .55))}</span><div class="lockup-text"><b>Vrishank Ventures</b><span>Vidya ERP platform</span></div></div>`;
}
