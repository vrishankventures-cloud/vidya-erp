import { S, SCHOOL, STAGES, todayISO, addDays, staff, student, can, me, studentsOf, enrolledSections, outstanding, A, SECTIONS, AY } from '../store.js';
import { AD, QUOTAS, DOC_KINDS, seatMatrix, ageProblem, classOfEnq, authorisedPickups, minAgeFor, IDENTITY_FIELDS } from '../admissions.js';
import { uploadDoc, server } from '../api.js';
import { ui, icon, esc, fdate, fdateY, fdt, ago, chip, card, pageHead, tabs, kpi, empty, toast, toastEvent, rerender, openModal, closeModal, modalHead, ask, downloadCSV } from '../ui.js';
const done = (r, ok) => { if (r.error)
    toast(esc(r.error), 'bad', 7000);
else {
    ok?.();
    if (r.ev)
        toastEvent(r.ev);
} };
const clsName = (e) => classOfEnq(e)?.name ?? e.cls;
const opt = (v, l, sel = false) => `<option value="${esc(v)}" ${sel ? 'selected' : ''}>${esc(l)}</option>`;
const staffOpts = (sel = '', filter = () => true) => S.staff.filter(x => filter(x.role)).map(x => opt(x.id, `${x.name} · ${x.desig}`, x.id === sel)).join('');
export const trackLink = (e) => `${location.origin}${location.pathname}#/track/${SCHOOL.tenantId}/${e.token}`;
const STATUS_CHIP = { waitlisted: 'warn', lapsed: 'bad', withdrawn: '', rejected: 'bad' };
// ---------- pipeline ----------
export function admissionsView() {
    const t = ui.admTab || 'board';
    const due = myFollowUps().length;
    const items = [['board', 'Pipeline'], ['follow', `Follow-ups${due ? ` (${due})` : ''}`], ['seats', 'Seats & RTE'], ['retention', 'Retention'], ['closed', 'Closed'], ['report', 'Report']];
    if (can('admissions', 'approve'))
        items.push(['settings', 'Settings']);
    const head = pageHead('Admissions', 'Enquiry → application → interaction → offer → acceptance → admission. Offers check the age rule and the seat matrix; admission creates the student, parent login, fee plan and section in one step.', `${tabs('admTab', items, t)}<button class="btn" data-act="admLink">${icon('send', 16)} Online form link</button><button class="btn primary" data-act="admNew">${icon('plus', 16)} New enquiry</button>`);
    return head + (t === 'follow' ? followTab() : t === 'seats' ? seatsTab() : t === 'retention' ? retentionTab() : t === 'closed' ? closedTab() : t === 'report' ? reportTab() : t === 'settings' ? settingsTab() : boardTab());
}
const open = (e) => !e.status || e.status === 'open' || e.status === 'waitlisted';
function boardTab() {
    const live = S.enquiries.filter(open);
    const by = (st) => live.filter(e => e.stage === st);
    const wl = live.filter(e => e.status === 'waitlisted').length;
    const conv = S.enquiries.length ? Math.round(S.enquiries.filter(e => e.stage === 'Admitted').length / S.enquiries.length * 100) : 0;
    return `<div class="grid g4">${kpi('Open enquiries', by('Enquiry').length, `${myFollowUps().length} follow-up(s) due`, 'inbox')}${kpi('Applications', by('Applied').length + by('Test').length, `${by('Test').length} at interaction`, 'file', 'info')}${kpi('Offers out', by('Offer').length + by('Accepted').length, `${by('Accepted').length} accepted · ${wl} waitlisted`, 'send', 'warn')}${kpi('Admitted', by('Admitted').length, `${conv}% of enquiries`, 'checkCircle', 'ok')}</div>
  <div class="kanban">${STAGES.map(st => `<section class="card kcol"><div class="kcol-h"><span>${st}</span>${chip(by(st).length)}</div>
    ${by(st).map(kcard).join('') || '<div class="tiny faint center" style="padding:20px 0">Empty</div>'}</section>`).join('')}</div>`;
}
function kcard(e) {
    const fu = (e.followUps ?? []).filter(f => !f.done).sort((a, b) => a.due.localeCompare(b.due))[0];
    const late = fu && fu.due < todayISO();
    const tags = [
        e.status === 'waitlisted' ? chip(`Waitlist #${e.waitRank ?? '?'}`, 'warn') : '',
        e.quota && e.quota !== 'general' ? chip(e.quota === 'rte' ? 'RTE' : QUOTAS[e.quota], 'info') : '',
        e.stage === 'Offer' && e.offer ? chip(`Accept by ${fdate(e.offer.deadline)}`, e.offer.deadline <= addDays(todayISO(), 1) ? 'bad' : 'warn') : '',
        e.stage !== 'Enquiry' && e.stage !== 'Admitted' && (e.docs ?? []).some(d => d.status === 'uploaded') ? chip('Docs to verify', 'warn') : '',
    ].join('');
    return `<button class="kcard" style="text-align:left;cursor:pointer" data-act="admOpen" data-id="${e.id}"><div class="row between"><b>${esc(e.child)}</b>${chip(clsName(e), 'accent')}</div>
    <div class="s">${esc(e.parent)} · ${esc(e.source)} · ${ago(e.at)}${e.score != null ? ` · score ${e.score}` : ''}</div>
    ${tags ? `<div class="row wrap" style="gap:4px">${tags}</div>` : ''}
    ${e.stage === 'Admitted' ? `<div class="tiny ok-t">${icon('check', 12)} Enrolled${e.sid ? ' · ' + esc(student(e.sid)?.sec || '') : ''}</div>`
        : fu ? `<div class="tiny ${late ? 'bad-t' : 'faint'}">${icon('clock', 12)} ${late ? 'Overdue' : fdate(fu.due)} · ${esc(fu.note.slice(0, 48))}</div>` : ''}
    ${e.counsellor ? `<div class="tiny faint">${icon('users', 12)} ${esc(staff(e.counsellor)?.name ?? '')}</div>` : ''}</button>`;
}
function myFollowUps() {
    const all = can('admissions', 'approve');
    return S.enquiries.filter(e => open(e) && e.stage !== 'Admitted' && (all || e.counsellor === me())).flatMap(e => (e.followUps ?? []).filter(f => !f.done && f.due <= todayISO()).map(f => ({ e, f })));
}
function followTab() {
    const all = can('admissions', 'approve');
    const rows = S.enquiries.filter(e => open(e) && e.stage !== 'Admitted' && (all || e.counsellor === me())).flatMap(e => (e.followUps ?? []).filter(f => !f.done).map(f => ({ e, f }))).sort((a, b) => a.f.due.localeCompare(b.f.due));
    return card(all ? 'All follow-ups' : 'Your follow-ups', rows.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Due</th><th>Child</th><th>About</th><th class="hide-sm">Counsellor</th><th></th></tr></thead><tbody>
    ${rows.map(({ e, f }) => `<tr><td>${f.due < todayISO() ? chip('Overdue · ' + fdate(f.due), 'bad') : f.due === todayISO() ? chip('Today', 'warn') : fdate(f.due)}</td><td><a href="#" data-act="admOpen" data-id="${e.id}"><b>${esc(e.child)}</b></a><div class="tiny faint">${esc(clsName(e))} · ${esc(e.phone)}</div></td><td class="small">${esc(f.note)}</td><td class="hide-sm small">${esc(staff(e.counsellor ?? '')?.name ?? '—')}</td>
      <td><button class="btn sm" data-act="admFuDone" data-id="${e.id}" data-f="${f.id}">${icon('check', 14)} Done</button></td></tr>`).join('')}</tbody></table></div>` : empty('No follow-ups pending.'));
}
function seatsTab() {
    const cls = S.classes.filter(c => c.sections.length).sort((a, b) => a.level - b.level);
    const qs = Object.keys(QUOTAS);
    return card('Seat matrix', `<p class="small muted" style="margin-top:0">Capacity is the sum of section capacities. RTE seats (${S.admissions?.quotas.rte ?? 25}%) are kept for RTE applicants; offers hold a seat until they lapse or the child is admitted. Age on ${fdateY(S.admissions?.ageCutoff ?? todayISO())} is checked against each class.</p>
    <div class="table-wrap"><table class="table"><thead><tr><th>Class</th><th class="num">Min age</th><th class="num">Capacity</th><th class="num">Admitted</th><th class="num">Offers</th><th class="num">Free</th>${qs.map(q => `<th class="num hide-sm">${esc(q === 'rte' ? 'RTE' : QUOTAS[q])}</th>`).join('')}<th></th></tr></thead><tbody>
    ${cls.map(c => {
        const m = seatMatrix(c.id);
        const rteWaiting = S.enquiries.filter(e => e.quota === 'rte' && e.status === 'open' && ['Applied', 'Test'].includes(e.stage) && classOfEnq(e)?.id === c.id).length;
        return `<tr><td><b>${esc(c.name)}</b></td><td class="num">${minAgeFor(c.id)}+</td><td class="num">${m.capacity}</td><td class="num">${m.filled}</td><td class="num">${m.held}</td><td class="num">${m.free > 0 ? m.free : chip('Full', 'bad')}</td>
      ${qs.map(q => `<td class="num hide-sm small">${q === 'general' ? m.quota[q].used : `${m.quota[q].used}/${m.quota[q].seats}`}</td>`).join('')}
      <td>${rteWaiting && can('admissions', 'approve') ? `<button class="btn sm" data-act="admLottery" data-id="${c.id}">RTE lottery (${rteWaiting})</button>` : ''}</td></tr>`;
    }).join('')}
    </tbody></table></div>`);
}
function closedTab() {
    const rows = S.enquiries.filter(e => e.status && !['open', 'waitlisted'].includes(e.status));
    return card('Lapsed, withdrawn and not offered', rows.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Child</th><th>Class</th><th>Stage reached</th><th>Status</th><th class="hide-sm">Note</th></tr></thead><tbody>
    ${rows.map(e => `<tr><td><a href="#" data-act="admOpen" data-id="${e.id}"><b>${esc(e.child)}</b></a></td><td>${esc(clsName(e))}</td><td>${esc(e.stage)}</td><td>${chip(e.status, STATUS_CHIP[e.status] ?? '')}</td><td class="hide-sm small faint">${esc((e.notes ?? '').split('\n').pop() ?? '')}</td></tr>`).join('')}</tbody></table></div>` : empty('Nothing closed yet.'));
}
const INTENT_LABEL = { continuing: 'Continuing', leaving: 'Leaving', undecided: 'Undecided' };
const INTENT_TONE = { continuing: 'ok', leaving: 'bad', undecided: 'warn' };
/** Re-enrolment retention funnel and graduation name/DOB confirmation (for the final class). */
function retentionTab() {
    const all = S.students.filter(s => !s.left);
    const cont = all.filter(s => s.retention?.intent === 'continuing').length;
    const leave = all.filter(s => s.retention?.intent === 'leaving').length;
    const undec = all.length - cont - leave;
    const rate = all.length ? Math.round(cont / all.length * 100) : 0;
    const topLevel = Math.max(0, ...S.classes.map(c => c.level));
    const gradSecs = S.classes.filter(c => c.level === topLevel).flatMap(c => c.sections.map(x => x.id));
    const grads = all.filter(s => gradSecs.includes(s.sec));
    const secs = enrolledSections();
    const sec = ui.retSec && secs.includes(String(ui.retSec)) ? String(ui.retSec) : secs[0] || '';
    const list = studentsOf(sec);
    const intentSel = (s, name) => `<select class="input sm" name="${name}" style="width:auto"><option value="">—</option>${(['continuing', 'leaving', 'undecided']).map(i => `<option value="${i}" ${s.retention?.intent === i ? 'selected' : ''}>${INTENT_LABEL[i]}</option>`).join('')}</select>`;
    return `<div class="grid g4">${kpi('Continuing', cont, `${rate}% retention`, 'checkCircle', 'ok')}${kpi('Leaving', leave, 'Won’t re-enrol', 'alert', leave ? 'bad' : 'ok')}${kpi('Undecided', undec, 'To be chased', 'clock', undec ? 'warn' : 'ok')}${kpi('Graduating', grads.length, `final class${grads.filter(s => s.gradConfirmed).length ? ` · ${grads.filter(s => s.gradConfirmed).length} confirmed` : ''}`, 'award', 'accent')}</div>
  ${card(`${icon('users', 16)} Re-enrolment intent`, `<div class="row wrap" style="margin-bottom:12px"><select class="input" style="width:auto" data-change="retSec" aria-label="Section">${secs.map(x => `<option value="${x}" ${x === sec ? 'selected' : ''}>Class ${esc(x)}</option>`).join('')}</select><button class="btn sm" data-act="retExport" style="margin-left:auto">${icon('download', 14)} Download retention report</button></div>
    ${list.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Student</th><th class="hide-sm">Fees due</th><th>Next year</th><th>Reason</th></tr></thead><tbody>
    ${list.map(s => `<tr><td><b class="small">${esc(s.name)}</b><div class="tiny faint">Roll ${s.roll}${s.retention ? ` · ${esc(s.retention.by)}` : ''}</div></td><td class="hide-sm">${outstanding(s.id) ? chip('Due', 'warn') : chip('Clear', 'ok')}</td>
      <td><form class="row" data-form="retSave" style="gap:6px"><input type="hidden" name="sid" value="${s.id}">${intentSel(s, 'intent')}</td>
      <td><div class="row" style="gap:6px"><input class="input sm grow" name="reason" value="${esc(s.retention?.reason ?? '')}" placeholder="Optional" style="min-width:120px"><button class="btn sm">Save</button></div></form></td></tr>`).join('')}
    </tbody></table></div>` : empty('No students in this class', 'users')}`)}
  ${grads.length ? card(`${icon('award', 16)} Graduation — confirm name & date of birth`, `<p class="small muted" style="margin:0 0 12px">Before a graduation certificate is issued, confirm the child's name and date of birth are correct. Fees should be cleared first.</p>
    <div class="table-wrap"><table class="table"><thead><tr><th>Child</th><th>Name</th><th>Date of birth</th><th>Fees</th><th>Status</th></tr></thead><tbody>
    ${grads.map(s => `<tr><td class="small">${esc(s.sec)} · Roll ${s.roll}</td><td><b class="small">${esc(s.name)}</b></td><td class="small">${s.dob ? fdateY(s.dob) : '—'}</td><td>${outstanding(s.id) ? chip('Due', 'bad') : chip('Clear', 'ok')}</td>
      <td>${s.gradConfirmed ? chip(`Confirmed · ${esc(s.gradConfirmed.by)}`, 'ok') : can('admissions', 'edit') ? `<button class="btn sm" data-act="gradConfirm" data-id="${s.id}">Confirm</button>` : chip('Pending', 'warn')}</td></tr>`).join('')}
    </tbody></table></div>`) : ''}`;
}
const LOST_REASONS = ['Chose another school', 'Fees too high', 'Location / distance', 'Relocating', 'Seat not available', 'No response', 'Not interested any more', 'Other'];
function funnelRow(label, list) {
    const enq = list.length;
    const off = list.filter(e => ['Offer', 'Accepted', 'Admitted'].includes(e.stage)).length;
    const adm = list.filter(e => e.stage === 'Admitted').length;
    const lost = list.filter(e => e.status && !['open', 'waitlisted'].includes(e.status)).length;
    const conv = enq ? Math.round(adm / enq * 100) : 0;
    return `<tr><td><b>${esc(label)}</b></td><td class="num">${enq}</td><td class="num">${off}</td><td class="num">${adm}</td><td class="num">${lost}</td><td class="num">${conv}%</td></tr>`;
}
/** Funnel report: conversion by lead source and by class, lost-reason breakdown, trial classes, CSV export. */
function reportTab() {
    const es = S.enquiries;
    const sources = [...new Set(es.map(e => e.source || 'Unknown'))].sort();
    const cls = S.classes.filter(c => es.some(e => classOfEnq(e)?.id === c.id)).sort((a, b) => a.level - b.level);
    const lostList = es.filter(e => e.status && !['open', 'waitlisted'].includes(e.status));
    const lostBy = new Map();
    lostList.forEach(e => { const r = e.lostReason || (e.status === 'rejected' ? 'Not offered' : 'Unknown'); lostBy.set(r, (lostBy.get(r) || 0) + 1); });
    const trials = es.filter(e => e.trial);
    const th = (first) => `<thead><tr><th>${first}</th><th class="num">Enquiries</th><th class="num">Offers</th><th class="num">Admitted</th><th class="num">Lost</th><th class="num">Conv.</th></tr></thead>`;
    return `${card(`${icon('chart', 16)} By lead source`, `<div class="table-wrap"><table class="table">${th('Source')}<tbody>${sources.map(s => funnelRow(s, es.filter(e => (e.source || 'Unknown') === s))).join('')}${funnelRow('All sources', es)}</tbody></table></div>`, `<button class="btn sm" data-act="admExport">${icon('download', 14)} Download enquiry report (CSV)</button>`)}
  ${card(`${icon('cap', 16)} By class`, cls.length ? `<div class="table-wrap"><table class="table">${th('Class')}<tbody>${cls.map(c => funnelRow(c.name, es.filter(e => classOfEnq(e)?.id === c.id))).join('')}</tbody></table></div>` : empty('No enquiries yet', 'inbox'))}
  <div class="grid g2">
  ${card(`${icon('x', 16)} Why enquiries were lost`, lostBy.size ? `<div class="table-wrap"><table class="table"><thead><tr><th>Reason</th><th class="num">Count</th></tr></thead><tbody>${[...lostBy.entries()].sort((a, b) => b[1] - a[1]).map(([r, n]) => `<tr><td class="small">${esc(r)}</td><td class="num">${n}</td></tr>`).join('')}</tbody></table></div>` : empty('None lost yet', 'check'))}
  ${card(`${icon('calendar', 16)} Trial classes (${trials.length})`, trials.length ? `<div class="stack" style="gap:6px">${trials.slice(0, 20).map(e => `<div class="row between small"><span><b>${esc(e.child)}</b> · ${esc(clsName(e))}<div class="tiny faint">${fdate(e.trial.date)} ${esc(e.trial.time)}</div></span>${e.trial.attended === undefined ? chip('Booked', 'warn') : chip(e.trial.attended ? 'Attended' : 'No-show', e.trial.attended ? 'ok' : 'bad')}</div>`).join('')}</div>` : empty('No trial classes booked', 'calendar'))}
  </div>`;
}
/** Structured lost-reason capture for withdraw / not-offered. */
function lostModal(id, kind) {
    const e = enqById(id);
    if (!e)
        return;
    openModal(`${modalHead(kind === 'reject' ? 'Not offering a seat' : 'Withdraw enquiry', `${esc(e.child)} · ${esc(clsName(e))}`)}<form class="stack" data-form="admLost"><input type="hidden" name="id" value="${id}"><input type="hidden" name="kind" value="${kind}">
    <label class="field">Reason<select class="input" name="reason" required>${LOST_REASONS.map(r => opt(r, r)).join('')}</select></label>
    <label class="field">Note${kind === 'reject' ? ' (shared with the family)' : ''}<input class="input" name="note" maxlength="140" placeholder="Optional detail"></label>
    <p class="tiny faint" style="margin:0">Captured for the funnel report so the school can see why enquiries don't convert.${kind === 'reject' ? '' : ' Any seat held is released to the waitlist.'}</p>
    <div class="modal-foot"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn ${kind === 'reject' ? 'danger' : 'primary'}">${kind === 'reject' ? 'Not offered' : 'Withdraw'}</button></div></form>`);
}
function settingsTab() {
    const a = S.admissions;
    const qs = Object.keys(QUOTAS);
    const pre = S.classes.filter(c => c.level <= 0).sort((x, y) => x.level - y.level);
    return card('Admission rules', `<form class="stack" data-form="admSettings">
    <div class="form-grid">${qs.map(q => `<label class="field">${esc(QUOTAS[q])} %<input class="input" type="number" min="0" max="100" name="q_${q}" value="${a.quotas[q] ?? 0}"></label>`).join('')}</div>
    <div class="form-grid"><label class="field">Age cut-off date<input class="input" type="date" name="ageCutoff" value="${a.ageCutoff}"></label><label class="field">Application fee (₹)<input class="input" type="number" min="0" max="5000" name="appFee" value="${a.appFee}"></label>
    ${pre.map(c => `<label class="field">Minimum age · ${esc(c.name)}<input class="input" type="number" min="1" max="8" name="age_${c.id}" value="${minAgeFor(c.id)}"></label>`).join('')}</div>
    <p class="tiny faint" style="margin:0">Class 1 onwards: age 6 for Class 1, then one more year per class (NEP 2020). Shares must add to 100%; RTE needs at least 25%.</p>
    <label class="field">Counsellors (new enquiries are shared out among them)<select class="input" name="counsellors" multiple size="4">${S.staff.map(x => opt(x.id, `${x.name} · ${x.desig}`, a.counsellors.includes(x.id))).join('')}</select></label>
    <div><button class="btn primary">Save rules</button></div></form>`);
}
// ---------- one enquiry ----------
export function enquiryModal(id) {
    const e = S.enquiries.find(x => x.id === id);
    if (!e)
        return;
    const age = e.dob ? ageProblem(e) : null;
    const st = e.stage;
    const live = e.status === 'open' || e.status === 'waitlisted' || !e.status;
    const fus = (e.followUps ?? []).slice().sort((a, b) => b.at - a.at);
    const appFee = S.admissions?.appFee ?? 0;
    const step = (n, label, ok, body) => `<div class="step" style="padding:12px;border:1px solid var(--line);margin-bottom:8px"><div class="row between"><b class="small">${n}. ${label}</b>${ok ? chip('Done', 'ok') : ''}</div>${body}</div>`;
    const docs = docList(`enq:${e.id}`, e.docs ?? [], live && st !== 'Admitted');
    openModal(`${modalHead(e.child, `${esc(clsName(e))} · ${e.appNo ?? 'No application yet'} · ${e.stage}${e.status && e.status !== 'open' ? ' · ' + e.status : ''}`)}
  <div class="row wrap" style="gap:6px;margin-bottom:12px">${chip(QUOTAS[e.quota ?? 'general'], e.quota === 'rte' ? 'info' : '')}${e.gender ? chip(e.gender === 'F' ? 'Girl' : 'Boy') : ''}${e.dob ? chip('Born ' + fdateY(e.dob)) : ''}${age ? chip(age, /needs/.test(age) ? 'bad' : 'warn') : e.dob ? chip('Age rule met', 'ok') : ''}${e.status === 'waitlisted' ? chip(`Waitlist #${e.waitRank}`, 'warn') : ''}</div>
  <dl class="kv"><dt>Parent</dt><dd>${esc(e.parent)} · ${esc(e.phone)}${e.email ? ' · ' + esc(e.email) : ''}</dd><dt>Source</dt><dd>${esc(e.source)} · ${fdt(e.at)}</dd>
    <dt>Counsellor</dt><dd>${live && can('admissions', 'edit') ? `<select class="input" style="max-width:280px" data-act="admCouns" data-id="${e.id}"><option value="">—</option>${staffOpts(e.counsellor ?? '')}</select>` : esc(staff(e.counsellor ?? '')?.name ?? '—')}</dd>
    ${e.token && st !== 'Admitted' ? `<dt>Family link</dt><dd><button class="btn sm" data-act="admCopy" data-id="${e.id}">${icon('send', 14)} Copy tracking link</button> <span class="tiny faint">Status, form, documents and acceptance — no login needed</span></dd>` : ''}</dl>
  <h4 class="small muted" style="margin:14px 0 8px">STEPS</h4>
  ${step(1, 'Enquiry and follow-ups', st !== 'Enquiry', `<div class="stack" style="gap:6px;margin-top:6px">${fus.map(f => `<div class="row between small"><span>${f.done ? icon('check', 12) : icon('clock', 12)} ${fdate(f.due)} · ${esc(f.note)}</span>${!f.done ? `<button class="btn sm ghost" data-act="admFuDone" data-id="${e.id}" data-f="${f.id}">Done</button>` : ''}</div>`).join('') || '<span class="tiny faint">None</span>'}
    ${live && st !== 'Admitted' ? `<form class="row wrap" data-form="admFu" style="gap:6px"><input type="hidden" name="id" value="${e.id}"><input class="input" type="date" name="due" value="${addDays(todayISO(), 2)}" style="max-width:160px"><input class="input grow" name="note" placeholder="Next follow-up" required><button class="btn sm">Add</button></form>` : ''}
    <div class="row between wrap" style="gap:6px;margin-top:8px;padding-top:8px;border-top:1px dashed var(--line)">
    ${e.trial ? `<span class="small">${icon('calendar', 12)} Trial class ${fdate(e.trial.date)} ${esc(e.trial.time)}${e.trial.attended === undefined ? '' : e.trial.attended ? ' · attended' : ' · no-show'}</span>${live && st !== 'Admitted' && e.trial.attended === undefined ? `<span class="row" style="gap:4px"><button class="btn sm ghost" data-act="admTrialMark" data-id="${e.id}" data-ok="1">Attended</button><button class="btn sm ghost" data-act="admTrialMark" data-id="${e.id}" data-ok="0">No-show</button></span>` : ''}`
        : live && st !== 'Admitted' ? `<form class="row wrap" data-form="admTrial" style="gap:6px"><input type="hidden" name="id" value="${e.id}"><span class="tiny faint" style="align-self:center">Trial class</span><input class="input" type="date" name="date" value="${addDays(todayISO(), 2)}" style="max-width:150px"><input class="input" type="time" name="time" value="10:00" style="max-width:110px"><button class="btn sm">Book trial</button></form>` : ''}
    </div></div>`)}
  ${step(2, 'Application form', !!e.app, e.app ? `<div class="small">${esc(e.app.address)}, ${esc(e.app.city)} – ${esc(e.app.pin)} · ${e.app.guardians.map(g => `${esc(g.name)} (${esc(g.relation)}${g.custody === 'no' ? ', no custody' : ''})`).join(', ')}${e.app.transport ? ` · bus from ${esc(e.app.transport)}` : ''}${e.app.hostel ? ' · hostel' : ''} · APAAR consent ${e.app.apaarConsent ? 'given' : 'not given'}</div>${['Enquiry', 'Applied'].includes(st) && live ? `<button class="btn sm" data-act="admForm" data-id="${e.id}" style="margin-top:6px">Edit form</button>` : ''}`
        : live ? `<button class="btn sm primary" data-act="admForm" data-id="${e.id}" style="margin-top:6px">Fill application at the desk</button> <span class="tiny faint">or share the tracking link</span>` : '')}
  ${appFee ? step(3, `Application fee ₹${appFee}`, !!e.appFee, e.appFee ? `<div class="small">${esc(e.appFee.mode)}${e.appFee.ref ? ' · ' + esc(e.appFee.ref) : ''} · ${fdt(e.appFee.at)} · ${esc(e.appFee.by)}</div>` : e.app && live ? `<form class="row wrap" data-form="admFee" style="gap:6px;margin-top:6px"><input type="hidden" name="id" value="${e.id}"><select class="input" name="mode" style="max-width:140px"><option>Cash</option><option>UPI</option><option>Card</option><option>Cheque</option></select><input class="input grow" name="ref" placeholder="Reference (optional)"><button class="btn sm">Record ₹${appFee}</button></form>` : e.quota === 'rte' ? '<span class="tiny faint">Not charged for RTE</span>' : '') : ''}
  ${step(4, 'Interaction', e.score != null, e.test ? `<div class="small">${fdate(e.test.date)} ${esc(e.test.time)} with ${esc(staff(e.panel ?? '')?.name ?? '')}${e.score != null ? ` · <b>${e.score}/100</b>` : ''}</div>${st === 'Test' && e.score == null ? `<form class="row wrap" data-form="admScore" style="gap:6px;margin-top:6px"><input type="hidden" name="id" value="${e.id}"><input class="input" type="number" name="score" min="0" max="100" placeholder="Score /100" required style="max-width:130px"><input class="input grow" name="note" placeholder="Observations"><button class="btn sm">Save</button></form>` : ''}`
        : st === 'Applied' && live ? `<form class="row wrap" data-form="admTest" style="gap:6px;margin-top:6px"><input type="hidden" name="id" value="${e.id}"><input class="input" type="date" name="date" value="${addDays(todayISO(), 3)}" style="max-width:160px"><input class="input" type="time" name="time" value="10:00" style="max-width:120px"><select class="input grow" name="panel">${staffOpts('stf_nandini')}</select><button class="btn sm">Schedule</button></form><div class="tiny faint" style="margin-top:4px">Optional for pre-primary — you can offer directly.</div>` : '')}
  ${step(5, 'Documents', (e.docs ?? []).length > 0 && Object.entries(DOC_KINDS).filter(([, d]) => d.required).every(([k]) => (e.docs ?? []).some(x => x.kind === k && x.status === 'verified')), docs)}
  ${step(6, 'Offer and acceptance', st === 'Accepted' || st === 'Admitted', st === 'Offer' ? `<div class="small">Offered ${fdt(e.offer.at)} · accept by <b>${fdate(e.offer.deadline)}</b></div>${live ? `<button class="btn sm primary" data-act="admAccept" data-id="${e.id}" style="margin-top:6px">Family accepts (at the desk)</button>` : ''}`
        : st === 'Accepted' ? `<div class="small">Accepted ${fdt(e.offer?.accepted ?? Date.now())}</div>` : ['Applied', 'Test'].includes(st) && live ? `<div class="row wrap" style="gap:6px;margin-top:6px"><button class="btn sm primary" data-act="admOffer" data-id="${e.id}">${e.status === 'waitlisted' ? 'Try offer again' : 'Offer a seat'}</button><button class="btn sm" data-act="admReject" data-id="${e.id}">Not offered</button></div><div class="tiny faint" style="margin-top:4px">Checks age and seats; if full, the child is waitlisted.</div>` : '')}
  ${step(7, 'Admission', st === 'Admitted', st === 'Accepted' && live ? `<form class="row wrap" data-form="admAdmit" style="gap:6px;margin-top:6px"><input type="hidden" name="id" value="${e.id}"><select class="input" name="mode" style="max-width:200px"><option value="">Admit, collect fees later</option><option>Cash</option><option>UPI</option><option>Card</option><option>Cheque</option><option>Bank transfer</option></select><input class="input grow" name="ref" placeholder="Payment reference"><button class="btn sm primary">${icon('check', 14)} Admit</button></form>`
        : st === 'Admitted' && e.sid ? `<div class="small">${esc(student(e.sid)?.adm ?? '')} · ${esc(student(e.sid)?.sec ?? '')}</div>` : '')}
  <div class="modal-foot"><button class="btn" data-act="close">Close</button>${live && st !== 'Admitted' ? `<button class="btn" data-act="admWithdraw" data-id="${e.id}">Withdraw</button>` : ''}</div>`, 'wide');
}
function docList(owner, docs, canAdd) {
    const verify = can('admissions', 'edit');
    const list = docs.map(d => `<div class="row between small" style="gap:6px"><span>${icon('file', 12)} <b>${esc(DOC_KINDS[d.kind]?.label ?? d.kind)}</b> · ${esc(d.name)}${d.expiry ? ` · valid to ${fdate(d.expiry)}` : ''} <span class="tiny faint">${esc(d.by)}${d.stored ? '' : ' · demo, file not kept'}</span></span>
    <span class="row" style="gap:4px">${d.stored && server.on ? `<a class="btn sm ghost" href="/api/school/docs/${d.id}" target="_blank" rel="noopener">View</a>` : ''}${d.status === 'uploaded' && verify ? `<button class="btn sm" data-act="docOk" data-o="${owner}" data-id="${d.id}">Verify</button><button class="btn sm ghost" data-act="docBad" data-o="${owner}" data-id="${d.id}">Reject</button>` : chip(d.status, d.status === 'verified' ? 'ok' : d.status === 'rejected' ? 'bad' : 'warn')}</span></div>${d.note ? `<div class="tiny bad-t">${esc(d.note)}</div>` : ''}`).join('');
    const missing = Object.entries(DOC_KINDS).filter(([k, d]) => d.required && !docs.some(x => x.kind === k && x.status !== 'rejected')).map(([, d]) => d.label);
    return `<div class="stack" style="gap:6px;margin-top:6px">${list || '<span class="tiny faint">None uploaded</span>'}${missing.length ? `<div class="tiny warn-t">Needed: ${esc(missing.join(', '))}</div>` : ''}
    ${canAdd ? `<form class="row wrap" data-form="docUp" style="gap:6px"><input type="hidden" name="owner" value="${owner}"><select class="input" name="kind" style="max-width:220px">${Object.entries(DOC_KINDS).map(([k, d]) => opt(k, d.label)).join('')}</select><input class="input grow" type="file" name="file" accept="application/pdf,image/jpeg,image/png,image/webp" required><button class="btn sm">Upload</button></form>` : ''}</div>`;
}
function applicationForm(e) {
    const a = e.app;
    const g = a?.guardians ?? [{ name: e.parent, relation: 'Father', phone: e.phone }];
    const gRow = (i) => {
        const x = g[i] ?? { name: '', relation: i ? 'Mother' : 'Father', phone: '' };
        return `<label class="field">Guardian ${i + 1}<input class="input" name="g${i}n" value="${esc(x.name)}" ${i ? '' : 'required'}></label><label class="field">Relation<select class="input" name="g${i}r">${['Father', 'Mother', 'Guardian', 'Grandparent'].map(r => opt(r, r, r === x.relation)).join('')}</select></label>
      <label class="field">Mobile<input class="input" name="g${i}p" inputmode="tel" value="${esc(x.phone)}"></label><label class="field">Custody<select class="input" name="g${i}c">${[['yes', 'Yes'], ['restricted', 'Restricted (court order)'], ['no', 'No access']].map(([v, l]) => opt(v, l, (x.custody ?? 'yes') === v)).join('')}</select></label>`;
    };
    openModal(`${modalHead('Application form', `${esc(e.child)} · ${esc(clsName(e))}`)}<form class="stack" data-form="admApply"><input type="hidden" name="id" value="${e.id}">
    <div class="form-grid"><label class="field">Gender<select class="input" name="gender">${opt('M', 'Boy', e.gender === 'M')}${opt('F', 'Girl', e.gender === 'F')}</select></label><label class="field">Date of birth<input class="input" type="date" name="dob" value="${esc(e.dob ?? '')}" max="${todayISO()}" required></label>
    <label class="field full">Address<input class="input" name="address" value="${esc(a?.address ?? '')}" required></label><label class="field">City<input class="input" name="city" value="${esc(a?.city ?? SCHOOL.city)}" required></label><label class="field">PIN<input class="input" name="pin" inputmode="numeric" pattern="[0-9]{6}" value="${esc(a?.pin ?? '')}" required></label>
    <label class="field">Previous school<input class="input" name="prevSchool" value="${esc(a?.prevSchool ?? '')}"></label><label class="field">Nationality<input class="input" name="nationality" value="${esc(a?.nationality ?? 'Indian')}"></label>
    <label class="field">Quota<select class="input" name="quota">${Object.keys(QUOTAS).map(q => opt(q, QUOTAS[q], (e.quota ?? 'general') === q)).join('')}</select></label><label class="field">School bus from (stop)<input class="input" name="transport" value="${esc(a?.transport ?? '')}" placeholder="Leave blank if not needed"></label>
    ${gRow(0)}${gRow(1)}</div>
    <label class="row small"><input type="checkbox" name="hostel" ${a?.hostel ? 'checked' : ''}> Needs a hostel bed</label>
    <label class="row small"><input type="checkbox" name="apaarConsent" ${a?.apaarConsent ? 'checked' : ''}> Parent consents to creating the child’s APAAR ID (can be withdrawn later)</label>
    <label class="row small"><input type="checkbox" name="waConsent" ${a?.waConsent ? 'checked' : ''}> Parent agrees to school messages on WhatsApp</label>
    <div class="modal-foot"><button type="button" class="btn" data-act="admOpen" data-id="${e.id}">Back</button><button class="btn primary">Save application</button></div></form>`, 'wide');
}
export const formToApp = (fd) => ({
    gender: fd.gender, dob: fd.dob, address: fd.address, city: fd.city, pin: fd.pin, prevSchool: fd.prevSchool, nationality: fd.nationality, transport: fd.transport, quota: (fd.quota || undefined),
    hostel: fd.hostel === 'on', apaarConsent: fd.apaarConsent === 'on', waConsent: fd.waConsent === 'on',
    guardians: [0, 1].map(i => ({ name: fd[`g${i}n`] ?? '', relation: fd[`g${i}r`] ?? 'Parent', phone: fd[`g${i}p`] ?? '', custody: (fd[`g${i}c`] || 'yes') })).filter(g => g.name.trim()),
});
// ---------- gate ----------
export function gateView() {
    const t = ui.gateTab || 'visitors';
    const today = (S.visitors ?? []).filter(v => new Date(v.at).toISOString().slice(0, 10) === todayISO() || v.status === 'in');
    const head = pageHead('Gate desk', 'Visitor passes need the host’s OK before entry. A child is handed over only to a guardian with custody or someone on the pickup list; anyone else is refused and the principal and parent are alerted.', tabs('gateTab', [['visitors', `Visitors${today.filter(v => v.status === 'in').length ? ` (${today.filter(v => v.status === 'in').length} inside)` : ''}`], ['pickup', 'Pickup']], t));
    if (t === 'pickup') {
        const sid = ui.gateSid || '';
        const s = sid ? student(sid) : undefined;
        const recent = (S.handovers ?? []).slice(0, 25);
        return head + `<div class="grid g2">${card('Hand over a child', `<form class="stack" data-form="gateHand">
      <label class="field">Student<select class="input" name="sid" data-act="gateSid" required><option value="">Choose…</option>${SECTIONS.map(sec => `<optgroup label="${sec}">${studentsOf(sec).map(x => opt(x.id, `${x.name} · roll ${x.roll}`, x.id === sid)).join('')}</optgroup>`).join('')}</select></label>
      ${s ? `<div class="small"><b>Authorised:</b> ${authorisedPickups(s).map(p => `${esc(p.name)} (${esc(p.relation)}, ${esc(p.phone)})`).join(' · ') || 'None on record'}${(s.guardians ?? []).some(g => g.custody === 'no') ? `<div class="bad-t tiny">${icon('alert', 12)} Not to: ${esc((s.guardians ?? []).filter(g => g.custody === 'no').map(g => g.name).join(', '))}</div>` : ''}</div>` : ''}
      <div class="form-grid"><label class="field">Collected by<input class="input" name="to" required></label><label class="field">Their mobile<input class="input" name="phone" inputmode="tel"></label></div>
      <label class="field">Note<input class="input" name="note" placeholder="e.g. early leave, unwell"></label><div><button class="btn primary">Check and hand over</button></div></form>`)}
      ${card('Recent handovers', recent.length ? `<div class="stack" style="gap:6px">${recent.map(h => `<div class="row between small"><span>${h.ok ? icon('check', 12) : icon('alert', 12)} <b>${esc(student(h.sid)?.name ?? '')}</b> → ${esc(h.to)} (${esc(h.relation)})</span><span class="tiny faint">${fdt(h.at)}</span></div>`).join('')}</div>` : empty('None yet.'))}</div>`;
    }
    return head + `<div class="grid g2">${card('New visitor', `<form class="stack" data-form="gateVis"><div class="form-grid"><label class="field">Name<input class="input" name="name" required></label><label class="field">Mobile<input class="input" name="phone" inputmode="tel" required></label></div>
    <label class="field">Meeting<select class="input" name="host" required>${staffOpts('stf_principal')}</select></label><label class="field">Purpose<input class="input" name="purpose" required placeholder="e.g. Admission enquiry, delivery, PTM"></label><div><button class="btn primary">Issue pass</button></div></form>`)}
    ${card('Today', today.length ? `<div class="stack" style="gap:8px">${today.map(v => `<div class="row between small" style="gap:6px"><span><b>${esc(v.name)}</b> → ${esc(staff(v.host)?.name ?? '')} · ${esc(v.purpose)}<div class="tiny faint">${esc(v.pass)} · ${fdt(v.at)}</div></span>
      <span class="row" style="gap:4px">${v.status === 'waiting' ? `${chip('Waiting for host', 'warn')}<button class="btn sm ghost" data-act="visDec" data-id="${v.id}" data-ok="1">Allow</button>` : v.status === 'approved' ? `<button class="btn sm primary" data-act="visIn" data-id="${v.id}">Let in</button>` : v.status === 'in' ? `<button class="btn sm" data-act="visOut" data-id="${v.id}">Check out</button>` : chip(v.status, v.status === 'declined' ? 'bad' : '')}</span></div>`).join('')}</div>` : empty('No visitors today.'))}</div>`;
}
/** Teacher / host view: visitors waiting for you. */
export function myVisitors() {
    const mine = (S.visitors ?? []).filter(v => v.host === me() && (v.status === 'waiting' || v.status === 'in' || v.status === 'approved'));
    return `${pageHead('Visitors', 'People at the gate asking to meet you.')}${card('', mine.length ? `<div class="stack" style="gap:8px">${mine.map(v => `<div class="row between small"><span><b>${esc(v.name)}</b> · ${esc(v.purpose)}<div class="tiny faint">${esc(v.pass)} · ${ago(v.at)}</div></span>
    ${v.status === 'waiting' ? `<span class="row" style="gap:4px"><button class="btn sm primary" data-act="visDec" data-id="${v.id}" data-ok="1">Allow</button><button class="btn sm" data-act="visDec" data-id="${v.id}" data-ok="0">Decline</button></span>` : chip(v.status === 'in' ? 'Inside' : 'Allowed', 'ok')}</div>`).join('')}</div>` : empty('Nobody is waiting for you.'))}`;
}
// ---------- student record ----------
/** Documents, family and custody, pickups, health, APAAR consent and change requests — inside the student profile. */
export function recordBlock(sid, family = false) {
    const s = student(sid);
    if (!s)
        return '';
    const edit = !family && can('admissions', 'edit');
    const pending = (S.profileReqs ?? []).filter(r => r.sid === sid && r.status === 'pending');
    const gs = s.guardians?.length ? s.guardians : [{ ...s.guardian, custody: 'yes' }];
    const h = s.health;
    return `<div class="grid g2" style="gap:16px;margin-top:16px">
    <div><h4 class="small muted" style="margin-bottom:8px">GUARDIANS & PICKUP</h4><div class="stack" style="gap:4px">${gs.map(g => `<div class="small">${esc(g.name)} · ${esc(g.relation)} · ${esc(g.phone)} ${g.custody === 'no' ? chip('No access', 'bad') : g.custody === 'restricted' ? chip('Restricted', 'warn') : ''}</div>`).join('')}
      ${(s.pickups ?? []).map(p => `<div class="small">${icon('users', 12)} ${esc(p.name)} · ${esc(p.relation)} · ${esc(p.phone)}</div>`).join('') || '<div class="tiny faint">No other pickup people listed</div>'}</div></div>
    <div><h4 class="small muted" style="margin-bottom:8px">HEALTH</h4>${h ? `<dl class="kv"><dt>Allergies</dt><dd>${esc(h.allergies || 'None')}</dd><dt>Conditions</dt><dd>${esc(h.conditions || 'None')}</dd><dt>Medicines</dt><dd>${esc(h.medication || 'None')}</dd><dt>Emergency</dt><dd>${esc(h.emergency?.name ?? '')} ${esc(h.emergency?.phone ?? '')}</dd><dt>Immunisation</dt><dd>${esc(h.immunisation || '—')}</dd></dl>` : '<div class="tiny faint">Not recorded</div>'}</div>
  </div>
  <h4 class="small muted" style="margin:16px 0 8px">DOCUMENTS</h4>${docList(`stu:${sid}`, s.docs ?? [], edit || family)}
  <h4 class="small muted" style="margin:16px 0 8px">APAAR CONSENT</h4><div class="row wrap small" style="gap:8px">${s.apaarConsent?.given ? chip('Consent given', 'ok') : chip(s.apaarConsent ? 'Withdrawn' : 'Not recorded', 'warn')}${s.apaarConsent ? `<span class="tiny faint">${esc(s.apaarConsent.by)} · ${fdt(s.apaarConsent.at)}</span>` : ''}
    ${family || edit ? `<button class="btn sm" data-act="apaarSet" data-id="${sid}" data-on="${s.apaarConsent?.given ? '0' : '1'}">${s.apaarConsent?.given ? 'Withdraw consent' : 'Give consent'}</button>` : ''}</div>
  ${pending.length ? `<div class="notice" style="margin-top:12px">${icon('clock', 16)}<div class="small">Change waiting for approval: ${pending.map(r => esc(Object.entries(r.changes).map(([k, v]) => `${k} → ${v}`).join(', '))).join('; ')}</div></div>` : ''}
  <div class="row wrap" style="gap:6px;margin-top:12px">${edit ? `<button class="btn sm" data-act="recEdit" data-id="${sid}">${icon('edit', 14)} Edit record</button>` : ''}${(edit || family) && !pending.length ? `<button class="btn sm" data-act="recChange" data-id="${sid}">Request a correction</button>` : ''}</div>`;
}
function recordEditor(s) {
    const gs = s.guardians?.length ? s.guardians : [{ ...s.guardian, custody: 'yes' }];
    const ps = s.pickups ?? [];
    const h = s.health;
    const g = (i) => {
        const x = gs[i] ?? { name: '', relation: 'Mother', phone: '', custody: 'yes' };
        return `<label class="field">Guardian ${i + 1}<input class="input" name="g${i}n" value="${esc(x.name)}"></label><label class="field">Relation<input class="input" name="g${i}r" value="${esc(x.relation)}"></label><label class="field">Mobile<input class="input" name="g${i}p" value="${esc(x.phone)}"></label>
    <label class="field">Custody<select class="input" name="g${i}c">${[['yes', 'Yes'], ['restricted', 'Restricted'], ['no', 'No access']].map(([v, l]) => opt(v, l, (x.custody ?? 'yes') === v)).join('')}</select></label>`;
    };
    const p = (i) => `<label class="field">Pickup ${i + 1}<input class="input" name="p${i}n" value="${esc(ps[i]?.name ?? '')}"></label><label class="field">Relation<input class="input" name="p${i}r" value="${esc(ps[i]?.relation ?? '')}"></label><label class="field full">Mobile<input class="input" name="p${i}p" value="${esc(ps[i]?.phone ?? '')}"></label>`;
    openModal(`${modalHead('Edit record', `${esc(s.name)} · ${esc(s.sec)} · name, date of birth and gender change through a correction request`)}<form class="stack" data-form="recSave"><input type="hidden" name="sid" value="${s.id}">
    <div class="form-grid"><label class="field full">Address<input class="input" name="line" value="${esc(s.address?.line ?? '')}"></label><label class="field">City<input class="input" name="city" value="${esc(s.address?.city ?? '')}"></label><label class="field">PIN<input class="input" name="pin" value="${esc(s.address?.pin ?? '')}" pattern="[0-9]{6}"></label>
    ${g(0)}${g(1)}${p(0)}${p(1)}
    <label class="field">Allergies<input class="input" name="allergies" value="${esc(h?.allergies ?? '')}"></label><label class="field">Conditions<input class="input" name="conditions" value="${esc(h?.conditions ?? '')}"></label>
    <label class="field">Medicines<input class="input" name="medication" value="${esc(h?.medication ?? '')}"></label><label class="field">Immunisation<input class="input" name="immunisation" value="${esc(h?.immunisation ?? '')}"></label>
    <label class="field">Emergency contact<input class="input" name="en" value="${esc(h?.emergency?.name ?? '')}"></label><label class="field">Emergency mobile<input class="input" name="ep" value="${esc(h?.emergency?.phone ?? '')}"></label>
    <label class="field">Blood group<input class="input" name="blood" value="${esc(s.blood)}"></label><label class="field">Mother tongue<input class="input" name="tongue" value="${esc(s.tongue)}"></label>
    <label class="field">APAAR ID ${s.apaarConsent?.given ? '' : '(needs consent)'}<input class="input" name="apaar" inputmode="numeric" placeholder="12 digits" ${s.apaarConsent?.given ? '' : 'disabled'}></label><label class="field">PEN<input class="input" name="pen" inputmode="numeric" placeholder="11 digits"></label>
    <label class="field">Aadhaar (encrypted)<input class="input" name="aadhaar" inputmode="numeric" placeholder="12 digits — leave blank to keep"></label><label class="field">State student ID<input class="input" name="stateId" value="${esc(s.stateId ?? '')}"></label></div>
    <div class="modal-foot"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn primary">Save</button></div></form>`, 'wide');
}
function changeForm(s) {
    const docs = (s.docs ?? []).filter(d => d.status !== 'rejected');
    openModal(`${modalHead('Request a correction', `${esc(s.name)} · fill only what should change`)}<form class="stack" data-form="recReq"><input type="hidden" name="sid" value="${s.id}">
    <div class="form-grid"><label class="field">Name<input class="input" name="name" placeholder="${esc(s.name)}"></label><label class="field">Date of birth<input class="input" type="date" name="dob"></label>
    <label class="field">Gender<select class="input" name="gender"><option value="">No change</option>${opt('M', 'Boy')}${opt('F', 'Girl')}</select></label><label class="field">Blood group<input class="input" name="blood" placeholder="${esc(s.blood)}"></label>
    <label class="field">Mobile<input class="input" name="phone" placeholder="${esc(s.guardian.phone)}"></label><label class="field">Address line<input class="input" name="address"></label>
    <label class="field full">Supporting document (needed for name, date of birth or gender)<select class="input" name="docId"><option value="">—</option>${docs.map(d => opt(d.id, `${DOC_KINDS[d.kind]?.label ?? d.kind} · ${d.name}`)).join('')}</select></label></div>
    <p class="tiny faint" style="margin:0">Upload the document under Documents first. Name, date of birth and gender go to the principal after the front office; other changes need the front office only.</p>
    <div class="modal-foot"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn primary">Send request</button></div></form>`);
}
void IDENTITY_FIELDS;
// ---------- actions ----------
const enqById = (id) => S.enquiries.find(x => x.id === id);
export const admActions = {
    admOpen: (d, _el, ev) => { ev?.preventDefault?.(); enquiryModal(d.id || ''); },
    admNew: () => openModal(`${modalHead('New enquiry', 'Same child and mobile is linked, not duplicated · counsellor assigned automatically')}<form class="stack" data-form="admAdd"><div class="form-grid">
    <label class="field">Child's name<input class="input" name="child" required autofocus></label><label class="field">Class sought<select class="input" name="cls">${S.classes.filter(c => c.sections.length).sort((a, b) => a.level - b.level).map(c => opt(c.id, c.name)).join('')}</select></label>
    <label class="field">Gender<select class="input" name="gender"><option value="">—</option>${opt('M', 'Boy')}${opt('F', 'Girl')}</select></label><label class="field">Date of birth<input class="input" type="date" name="dob" max="${todayISO()}"></label>
    <label class="field">Parent's name<input class="input" name="parent" required></label><label class="field">Mobile<input class="input" name="phone" inputmode="tel" required></label>
    <label class="field">Email<input class="input" type="email" name="email"></label><label class="field">Source<select class="input" name="source">${['Walk-in', 'Phone', 'Website', 'Referral', 'Campaign QR', 'Social media', 'Newspaper'].map(x => opt(x, x)).join('')}</select></label>
    <label class="field full">Quota<select class="input" name="quota">${Object.keys(QUOTAS).map(q => opt(q, QUOTAS[q])).join('')}</select></label></div>
    <div class="modal-foot"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn primary">Save enquiry</button></div></form>`),
    admAdd: (fd) => done(AD.capture({ child: fd.child, parent: fd.parent, phone: fd.phone, cls: fd.cls, source: fd.source, gender: (fd.gender || undefined), dob: fd.dob || undefined, email: fd.email, quota: fd.quota }), closeModal),
    admLink: () => { const url = `${location.origin}${location.pathname}#/apply/${SCHOOL.tenantId}`; navigator.clipboard?.writeText(url).catch(() => { }); toast(`<strong>Online enquiry form</strong><div class="tiny">${esc(url)}</div><div class="tiny muted">Copied — put it on the website or a QR poster.</div>`, 'info', 8000); },
    admCopy: (d) => { const e = enqById(d.id); if (!e)
        return; navigator.clipboard?.writeText(trackLink(e)).catch(() => { }); toast(`<strong>Tracking link copied</strong><div class="tiny">${esc(trackLink(e))}</div>`, 'info', 8000); },
    admCouns: (d, el) => el.value && done(AD.assignCounsellor(d.id || '', el.value)),
    admFu: (fd) => done(AD.addFollowUp(fd.id, fd.due, fd.note), () => enquiryModal(fd.id)),
    admFuDone: async (d) => { const r = await ask('Follow-up done', 'What happened? (optional)', { ok: 'Mark done', input: 'Outcome' }); if (r === null)
        return; done(AD.doneFollowUp(d.id || '', d.f || '', typeof r === 'string' ? r : ''), () => { if (document.querySelector('.modal-backdrop'))
        enquiryModal(d.id || ''); }); },
    admForm: (d) => { const e = enqById(d.id); if (e)
        applicationForm(e); },
    admApply: (fd) => done(AD.apply(fd.id, formToApp(fd)), () => enquiryModal(fd.id)),
    admFee: (fd) => done(AD.recordAppFee(fd.id, fd.mode, fd.ref), () => enquiryModal(fd.id)),
    admTest: (fd) => done(AD.scheduleTest(fd.id, fd.date, fd.time, fd.panel), () => enquiryModal(fd.id)),
    admScore: (fd) => done(AD.recordScore(fd.id, Number(fd.score), fd.note), () => enquiryModal(fd.id)),
    admOffer: (d) => done(AD.makeOffer(d.id || ''), () => enquiryModal(d.id || '')),
    admAccept: (d) => done(AD.acceptOffer(d.id || ''), () => enquiryModal(d.id || '')),
    admAdmit: (fd) => done(AD.admit(fd.id, fd.mode ? { mode: fd.mode, ref: fd.ref } : undefined), closeModal),
    admReject: (d) => lostModal(d.id || '', 'reject'),
    admWithdraw: (d) => lostModal(d.id || '', 'withdraw'),
    admLost: (fd) => { const reason = `${fd.reason}${fd.note?.trim() ? `: ${fd.note.trim()}` : ''}`; done(fd.kind === 'reject' ? AD.reject(fd.id, reason) : AD.withdraw(fd.id, reason), closeModal); },
    admTrial: (fd) => done(AD.bookTrial(fd.id, fd.date, fd.time, fd.note || ''), () => enquiryModal(fd.id)),
    admTrialMark: (d) => done(AD.markTrial(d.id || '', d.ok === '1'), () => enquiryModal(d.id || '')),
    retSec: (_d, el) => { ui.retSec = el.value; rerender(); },
    retSave: (fd) => { if (!fd.intent)
        return toast('Choose an intent.', 'bad'); done(A.setRetention(fd.sid, fd.intent, fd.reason || ''), rerender); },
    gradConfirm: (d) => done(A.confirmGraduation(d.id || ''), rerender),
    retExport: () => downloadCSV('retention-report.csv', [['Student', 'Class', 'Roll', 'Guardian', 'Phone', 'Fees due', 'Next year', 'Reason', 'Updated by'], ...S.students.filter(s => !s.left).map(s => [s.name, s.sec, s.roll, s.guardian.name, s.guardian.phone, outstanding(s.id) || 0, s.retention ? INTENT_LABEL[s.retention.intent] : 'Not set', s.retention?.reason || '', s.retention?.by || ''])]),
    admExport: () => downloadCSV('enquiry-report.csv', [['Child', 'Class', 'Parent', 'Phone', 'Source', 'Stage', 'Status', 'Counsellor', 'Trial class', 'Lost reason', 'Enquired on'], ...S.enquiries.map(e => [e.child, clsName(e), e.parent, e.phone, e.source, e.stage, e.status || 'open', staff(e.counsellor || '')?.name || '', e.trial ? `${e.trial.date}${e.trial.attended === undefined ? '' : e.trial.attended ? ' attended' : ' no-show'}` : '', e.lostReason || '', new Date(e.at).toISOString().slice(0, 10)])]),
    admLottery: async (d) => { if (await ask('Run the RTE lottery?', 'Draws among RTE applicants for the open RTE seats. The draw number is kept so the result can be reproduced.', { ok: 'Draw' }))
        done(AD.rteLottery(d.id || '')); },
    admSettings: (fd) => {
        const quotas = Object.fromEntries(Object.keys(QUOTAS).map(q => [q, Number(fd['q_' + q] ?? 0)]));
        const minAge = Object.fromEntries(Object.entries(fd).filter(([k]) => k.startsWith('age_')).map(([k, v]) => [k.slice(4), Number(v)]));
        done(AD.saveAdmissionSettings({ quotas, ageCutoff: String(fd.ageCutoff), appFee: Number(fd.appFee), minAge, counsellors: [].concat(fd.counsellors || []) }));
    },
    docUp: async (fd, f) => {
        const file = f.querySelector('input[type=file]').files?.[0];
        if (!file)
            return;
        const owner = String(fd.owner);
        const r = await uploadDoc(owner, String(fd.kind), file);
        done(r, () => { f.reset(); if (server.on)
            toast('Uploaded — the record updates in a moment.', 'ok'); const [t, id] = owner.split(':'); if (t === 'enq')
            enquiryModal(id);
        else
            rerender(); });
    },
    docOk: (d) => done(AD.verifyDoc(d.o || '', d.id || '', true), () => { const [t, id] = (d.o || '').split(':'); if (t === 'enq')
        enquiryModal(id); }),
    docBad: async (d) => { const r = await ask('Send the document back', 'Say what is wrong so the family can re-upload.', { ok: 'Send back', input: 'What is wrong', required: true }); if (typeof r === 'string')
        done(AD.verifyDoc(d.o || '', d.id || '', false, r), () => { const [t, id] = (d.o || '').split(':'); if (t === 'enq')
            enquiryModal(id); }); },
    apaarSet: async (d) => { const on = d.on === '1'; if (await ask(on ? 'Give APAAR consent?' : 'Withdraw APAAR consent?', on ? 'The school may create the APAAR ID and link it to the child’s academic records.' : 'The APAAR ID is removed from the school record and not shared further.', { ok: on ? 'Give consent' : 'Withdraw', danger: !on }))
        done(AD.setApaarConsent(d.id || '', on), () => rerender()); },
    recEdit: (d) => { const s = student(d.id || ''); if (s)
        recordEditor(s); },
    recChange: (d) => { const s = student(d.id || ''); if (s)
        changeForm(s); },
    recSave: (fd) => {
        const s = student(fd.sid);
        const guardians = [0, 1].map(i => ({ name: fd[`g${i}n`]?.trim() ?? '', relation: fd[`g${i}r`] || 'Guardian', phone: fd[`g${i}p`] ?? '', custody: (fd[`g${i}c`] || 'yes') })).filter(g => g.name);
        const pickups = [0, 1].map(i => ({ name: fd[`p${i}n`]?.trim() ?? '', relation: fd[`p${i}r`] || 'Family', phone: fd[`p${i}p`] ?? '' })).filter(p => p.name);
        done(AD.updateStudent(fd.sid, {
            address: fd.line || fd.pin ? { ...(s.address ?? {}), line: fd.line, city: fd.city, pin: fd.pin } : undefined, guardians: guardians.length ? guardians : undefined, pickups,
            health: { allergies: fd.allergies, conditions: fd.conditions, medication: fd.medication, immunisation: fd.immunisation, emergency: { name: fd.en, phone: fd.ep } },
            blood: fd.blood || undefined, tongue: fd.tongue || undefined, apaar: fd.apaar || undefined, pen: fd.pen || undefined, aadhaar: fd.aadhaar || undefined, stateId: fd.stateId || undefined,
        }), closeModal);
    },
    recReq: (fd) => { const { sid, docId, ...rest } = fd; done(AD.requestProfileChange(sid, rest, docId || undefined), closeModal); },
    gateVis: (fd, f) => { const r = AD.registerVisitor({ name: fd.name, phone: fd.phone, purpose: fd.purpose, host: fd.host }); done(r, () => { f.reset(); toast(`Pass ${esc(r.pass ?? '')} issued — waiting for the host`, 'info'); }); },
    visDec: (d) => done(AD.decideVisitor(d.id || '', d.ok === '1')),
    visIn: (d) => done(AD.visitorIn(d.id || '')),
    visOut: (d) => done(AD.visitorOut(d.id || '')),
    gateSid: (_d, el) => { ui.gateSid = el.value; rerender(); },
    gateHand: (fd, f) => { const r = AD.logHandover(fd.sid, fd.to, fd.phone, fd.note); if (r.error)
        toast(`<strong>${icon('alert', 14)} Do not hand over</strong><div class="tiny">${esc(r.error)}</div>`, 'bad', 10000);
    else
        done(r, () => f.reset()); },
};
export const admPerms = {
    admNew: ['admissions', 'create'], admAdd: ['admissions', 'create'], admCouns: ['admissions', 'edit'], admFu: ['admissions', 'edit'], admFuDone: ['admissions', 'edit'], admForm: ['admissions', 'edit'], admApply: ['admissions', 'edit'],
    admFee: ['admissions', 'edit'], admTest: ['admissions', 'edit'], admOffer: ['admissions', 'edit'], admAccept: ['admissions', 'edit'], admAdmit: ['admissions', 'edit'], admReject: ['admissions', 'edit'], admWithdraw: ['admissions', 'edit'],
    admLost: ['admissions', 'edit'], admTrial: ['admissions', 'edit'], admTrialMark: ['admissions', 'edit'], admExport: ['admissions', 'view'],
    retSave: ['admissions', 'edit'], gradConfirm: ['admissions', 'edit'], retExport: ['admissions', 'view'],
    admLottery: ['admissions', 'approve'], admSettings: ['admissions', 'approve'], docOk: ['admissions', 'edit'], docBad: ['admissions', 'edit'], recEdit: ['admissions', 'edit'], recSave: ['admissions', 'edit'],
    gateVis: ['admissions', 'create'], visIn: ['admissions', 'edit'], visOut: ['admissions', 'edit'], gateHand: ['admissions', 'edit'],
};
void AY;
