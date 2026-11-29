import { S, student, todayISO, addDays } from '../store.js';
import { B, CERT_LABEL } from '../ops.js';
import { icon, esc, fdate, ago, chip, card, empty, toast, toastEvent } from '../ui.js';
import { printCertificate, printReportCards } from './docs.js';
import { holdFor } from '../finance.js';
const done = (r, ok) => { if (r.error)
    toast(esc(r.error), 'bad', 6000);
else {
    ok?.();
    toastEvent(r.ev);
} };
export const printCardButton = (sid) => holdFor(sid) ? chip('Report card on hold', 'warn') : `<button class="btn sm" data-act="famPrintRc" data-id="${sid}">${icon('print', 14)} Print / PDF</button>`;
/** Replaces the report card while it is on hold for overdue fees. */
export const heldCard = (sid) => { const h = holdFor(sid); return h ? card(`${icon('lock', 18)} Report card on hold`, `<p class="small" style="margin:0 0 12px">${esc(h)}</p>${S.session?.portal === 'parent' ? `<a class="btn primary sm" href="#/parent/fees">${icon('rupee', 14)} Pay fees</a>` : '<span class="small muted">Your parent can pay in the app.</span>'}`) : null; };
/** Reflection box: the student's own words, or the parent's input. */
export function hpcInputCard(sid, part) {
    const h = S.hpc?.[sid];
    const value = part === 'self' ? h?.self : h?.parent;
    const title = part === 'self' ? 'My reflection' : 'Parent’s input';
    const hint = part === 'self' ? 'What did you enjoy, find hard, or want to get better at this term?' : 'What have you noticed at home — interests, habits, wellbeing?';
    return card(`${icon(part === 'self' ? 'user' : 'heart', 16)} ${title} · Holistic Progress Card`, `<form class="stack" data-form="famHpc"><input type="hidden" name="sid" value="${sid}"><input type="hidden" name="part" value="${part}">
    <textarea class="input" name="text" maxlength="600" placeholder="${hint}">${esc(value ?? '')}</textarea>
    <div class="row between wrap"><span class="tiny faint">Printed on the report card with the teacher’s assessment.</span><button class="btn sm primary">Save</button></div></form>`);
}
export function certificatesCard(sid, allowTc) {
    const list = (S.certificates || []).filter(c => c.sid === sid);
    const kinds = Object.keys(CERT_LABEL).filter(k => allowTc || k !== 'tc');
    return card(`${icon('file', 16)} Certificates`, `<form class="row wrap" data-form="famCert" style="margin-bottom:12px"><input type="hidden" name="sid" value="${sid}">
      <select class="input sm" name="kind" style="width:auto">${kinds.map(k => `<option value="${k}">${CERT_LABEL[k]}</option>`).join('')}</select>
      <input class="input sm grow" name="purpose" placeholder="Purpose, e.g. passport" style="min-width:160px"><button class="btn sm primary">Request</button></form>
    ${list.length ? `<div class="list">${list.map(c => `<div class="item"><span class="item-ic ${c.status === 'issued' ? 'ok' : c.status === 'rejected' ? 'bad' : ''}">${icon('file', 16)}</span><div class="grow"><div class="t small">${esc(CERT_LABEL[c.kind])}</div><div class="s">${c.status === 'issued' ? esc(c.no) : c.status === 'rejected' ? esc(c.reason ?? '') : `Requested ${ago(c.requestedAt)}`}</div></div>
      ${c.status === 'issued' ? `<button class="btn sm" data-act="famCertPrint" data-id="${c.id}">${icon('print', 14)} Print</button>` : chip(c.status === 'rejected' ? 'Rejected' : 'Pending', c.status === 'rejected' ? 'bad' : 'warn')}</div>`).join('')}</div>` : empty('No certificates yet', 'file')}`);
}
export function hostelCard(sid, asParent) {
    const h = S.hostel;
    const bed = h?.beds.find(b => b.sid === sid);
    if (!h || !bed)
        return card(`${icon('home', 16)} Hostel`, empty(`${esc(student(sid).name.split(' ')[0])} is a day scholar.`, 'home'));
    const room = h.rooms.find(r => r.id === bed.roomId);
    const ops = h.outpasses.filter(o => o.sid === sid);
    return card(`${icon('home', 16)} Hostel · ${esc(room?.room ?? bed.roomId)}, bed ${bed.bed}`, `<dl class="kv" style="margin-bottom:12px"><dt>Block</dt><dd>${esc(room?.block ?? '')}</dd><dt>Since</dt><dd>${fdate(bed.from)}</dd></dl>
    <form class="stack" data-form="famOutpass"><input type="hidden" name="sid" value="${sid}"><div class="form-grid"><label class="field">Leave on<input class="input" type="date" name="from" min="${todayISO()}" value="${addDays(todayISO(), 1)}" required></label><label class="field">Back on<input class="input" type="date" name="to" min="${todayISO()}" value="${addDays(todayISO(), 2)}" required></label><label class="field full">Reason<input class="input" name="reason" required placeholder="e.g. Family function"></label></div>
      <button class="btn sm primary" style="width:max-content">${asParent ? 'Request outpass (pre-approved by you)' : 'Request outpass'}</button></form>
    ${ops.length ? `<div class="list" style="margin-top:12px">${ops.map(o => `<div class="item"><div class="grow"><div class="t small">${fdate(o.from)}–${fdate(o.to)} · ${esc(o.reason)}</div><div class="s">${esc(o.status.replace('-', ' '))}</div></div>
      ${asParent && o.status === 'requested' ? `<button class="btn sm primary" data-act="famOp" data-id="${o.id}" data-ok="1">Approve</button><button class="btn sm ghost" data-act="famOp" data-id="${o.id}" data-ok="0">Reject</button>` : chip(o.status === 'approved' || o.status === 'returned' ? (o.status === 'returned' ? 'Returned' : 'Approved') : o.status === 'rejected' ? 'Rejected' : o.status === 'out' ? 'Out' : 'Pending', o.status === 'rejected' ? 'bad' : o.status === 'approved' || o.status === 'returned' ? 'ok' : 'warn')}</div>`).join('')}</div>` : ''}`);
}
export const familyActions = {
    famPrintRc: (d) => { const h = holdFor(d.id || ''); if (h)
        return toast(esc(h), 'bad', 6000); printReportCards([student(d.id || '')]); },
    famHpc: (fd) => done(B.saveHpc(fd.sid, fd.part, { text: fd.text })),
    famCert: (fd, f) => done(B.requestCertificate({ sid: fd.sid, kind: fd.kind, purpose: fd.purpose || '' }), () => f.reset()),
    famCertPrint: (d) => { const c = S.certificates?.find(x => x.id === d.id); if (c)
        printCertificate(c); },
    famOutpass: (fd) => done(B.requestOutpass({ sid: fd.sid, from: fd.from, to: fd.to, reason: fd.reason })),
    famOp: (d) => done(B.decideOutpass(d.id || '', d.ok === '1')),
};
