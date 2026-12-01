import { guarded, accessCard } from '../guard.js';
import { boardById } from '../boards.js';
import { certificates, reportCardsTab, hostel, inventory, school2Actions } from './school2.js';
import { enrolActions } from './enrol.js';
import { T } from '../attn.js';
const done2 = (r) => { if (r.error)
    toast(esc(r.error), 'bad', 6000);
else
    toastEvent(r.ev); };
import { concessionsTab, feeActions } from './feeui.js';
import { F } from '../fees.js';
import { dayBookTab, ledgerTab, collectionsTab, reportsTab, finActions } from './finui.js';
import { approvalsInbox, approvalActions, decideRef } from './approvals.js';
import { myQueue } from '../workflow.js';
import { schoolComms, comActions } from './comui.js';
import { Y } from '../academic.js';
import { acadActions, calendarView, electivesBlock } from './acadui.js';
import { admissionsView, gateView, admActions, admPerms, recordBlock } from './admui.js';
import { boardDesk, packActions, packPerms } from './packui.js';
import { yearEndView, promoActions, promoPerms } from './promoui.js';
import { examsView, examActions, examPerms } from './examui.js';
import { academicMonitor, lessonActions } from './lessonui.js';
import { transportView, busRun, libraryView, tranActions } from './tranui.js';
import { payrollPanel, claimsTab, taxTab, exitsTab, workloadTab, hrSettingsTab, hrActions } from './hrui.js';
const done3 = (r) => { if (r.error)
    toast(esc(r.error), 'bad', 6000);
else
    toastEvent(r.ev); };
import { dataImport, admin2Actions } from './admin2.js';
import { teacherLoad, clashes, countPeriods, periodsInDay, can, holdersOf, currentUser, attendanceMin, otherRequests } from '../store.js';
import { canApproveRegister, ATT_LABEL, S, A, SCHOOL, AY, SECTIONS, SUBJECTS, enrolledSections, subjectsFor, DAYS, PERIODS, todayISO, addDays, nowHM, monthKey, student, staff, studentsOf, classTeacherOf, sectionAttToday, studentAttPct, duesOf, lateFee, outstanding, subjectAt, teacherFor, markOf, audienceLabel, gradeOf, withDraft, periodsFor, dayIdx } from '../store.js';
import { ask, ui, icon, esc, inr, inrK, fdate, fdateY, fwd, ago, ftime, chip, statusChip, kpi, card, pageHead, tabs, empty, progress, toast, toastEvent, rerender, openModal, closeModal, modalHead, avatar, bars, line, donut, monthName, downloadCSV } from '../ui.js';
import { timetable, payslipModal, receiptModal, feeStatus, feeSummary } from './shared.js';
const today = () => todayISO();
const classLabel = (cls) => S.classes.find(c => c.id === cls || String(c.level) === cls)?.name ?? `Class ${cls}`;
const staffToday = () => S.staffAtt[today()] || {};
function attTrend(n = 12) {
    return Object.keys(S.att).sort().slice(-n).map(d => {
        let p = 0, t = 0;
        Object.values(S.att[d]).forEach(x => { if (!x.submitted)
            return; Object.values(x.marks).forEach(v => { t++; if (v === 'P' || v === 'T')
            p++; }); });
        return { label: fdate(d, { day: 'numeric', month: 'numeric' }), value: t ? Math.round(p / t * 1000) / 10 : 0 };
    }).filter(x => x.value);
}
function feeTotals() {
    const due = S.demands.filter(d => d.due <= today());
    const demand = due.reduce((a, d) => a + d.amount, 0);
    const collected = due.filter(d => d.status === 'paid').reduce((a, d) => a + d.amount, 0);
    const todayAmt = S.receipts.filter(r => r.date === today() && r.status !== 'cancelled' && r.status !== 'bounced').reduce((a, r) => a + r.amount, 0);
    const defaulters = [...new Set(due.filter(d => d.status !== 'paid').map(d => d.sid))];
    return { demand, collected, pct: demand ? Math.round(collected / demand * 1000) / 10 : 0, todayAmt, defaulters, overdueAmt: due.filter(d => d.status !== 'paid').reduce((a, d) => a + d.amount + lateFee(d), 0) };
}
const pendingCount = () => myQueue().length + otherRequests().length;
const periodsPerWeek = (id) => DAYS.reduce((a, _, di) => a + PERIODS.filter((p, pi) => SECTIONS.some(sec => { const sub = subjectAt(sec, di, pi); return sub && teacherFor(sec, sub) === id; })).length, 0);
// ---------- dashboard ----------
function dashboard() {
    const st = staffToday();
    const vals = Object.values(st);
    const present = vals.filter(v => ['P', 'Late', 'Half'].includes(v.status)).length, onLeave = vals.filter(v => v.status === 'L').length;
    const enrolled = enrolledSections();
    const secs = enrolled.map(s => ({ s, a: sectionAttToday(s) }));
    const sub = secs.map(x => x.a).filter((a) => !!a);
    const sp = sub.reduce((a, x) => a + x.present, 0), stot = sub.reduce((a, x) => a + x.total, 0);
    const f = feeTotals();
    const pend = pendingCount();
    const alerts = [];
    if (nowHM() > S.policy.attendance.cutoff)
        secs.filter(x => !x.a).forEach(x => alerts.push(['bad', 'clock', `${x.s} attendance not submitted`, `Cut-off ${S.policy.attendance.cutoff} passed · ${classTeacherOf(x.s)?.name || ''}`, 'school/attendance']));
    else
        secs.filter(x => !x.a).forEach(x => alerts.push(['warn', 'clock', `${x.s} attendance pending`, `Due by ${S.policy.attendance.cutoff} · ${classTeacherOf(x.s)?.name || ''}`, 'school/attendance']));
    S.routes.forEach(r => [['insurance', 'Insurance'], ['puc', 'Pollution certificate'], ['fitness', 'Fitness certificate']].forEach(([k, l]) => { const days = Math.round((+new Date(r[k]) - +new Date(today())) / 86400000); if (days <= 30)
        alerts.push([days <= 10 ? 'bad' : 'warn', 'bus', `${r.vehicle}: ${l} expires in ${days} day(s)`, `${r.name} · ${fdateY(r[k])}`, 'school/transport']); }));
    S.staff.filter(s => s.police !== 'Verified').forEach(s => alerts.push(['warn', 'shield', `Police verification pending: ${s.name}`, s.desig, 'school/hrms']));
    if (pend && can('hrms', 'approve'))
        alerts.unshift(['info', 'inbox', `${pend} approval(s) waiting for you`, 'Leave and attendance regularisation', 'school/approvals']);
    return `${pageHead(`Good ${new Date().getHours() < 12 ? 'morning' : new Date().getHours() < 17 ? 'afternoon' : 'evening'}, ${esc(currentUser().name)}`, `${fwd(today())} · ${esc(SCHOOL.name)} · ${boardById(SCHOOL.board).short} · AY ${AY}`, `${can('hrms', 'approve') ? `<a class="btn" href="#/school/approvals">${icon('inbox', 16)} Approvals ${pend ? `<span class="chip warn">${pend}</span>` : ''}</a>` : ''}${can('fees', 'create') ? `<a class="btn primary" href="#/school/fees">${icon('rupee', 16)} Fee counter</a>` : ''}`)}
  <div class="grid g4">
    ${kpi('Student strength', S.students.length, `${enrolled.length} sections · ${S.classes.filter(c => c.sections.some(x => enrolled.includes(x.id))).length} classes`, 'users')}
    ${kpi('Students present', stot ? `${Math.round(sp / stot * 100)}%` : '—', `${sp}/${stot} marked · ${sub.length}/${enrolled.length} sections in`, 'checkCircle', 'ok')}
    ${kpi('Staff present', `${present}/${S.staff.length}`, `${onLeave} on leave · ${S.staff.length - present - onLeave} not punched`, 'pin', 'info')}
    ${kpi('Fees collected', `${f.pct}%`, `${inrK(f.collected)} of ${inrK(f.demand)} due to date`, 'rupee', f.pct > 85 ? 'ok' : 'warn')}
  </div>
  ${accessCard()}
  <div class="grid g-main">
    ${card(`${icon('activity', 18)} Student attendance — last 12 days`, line(attTrend(), { min: 80, max: 100, fmt: v => v + '%' }))}
    ${card(`${icon('rupee', 18)} Collection to date`, `<div class="row" style="gap:20px;flex-wrap:wrap;justify-content:center">${donut(f.pct, { label: f.pct + '%', sub: 'collected' })}
      <dl class="kv grow" style="min-width:180px"><dt>Today</dt><dd>${inr(f.todayAmt)}</dd><dt>Overdue</dt><dd class="bad-t">${inrK(f.overdueAmt)}</dd><dt>Defaulters</dt><dd>${f.defaulters.length} students</dd><dt>Online share</dt><dd>${Math.round(S.receipts.filter(r => r.mode !== 'Cash').length / S.receipts.length * 100)}%</dd></dl></div>`)}
  </div>
  <div class="grid g-main">
    ${card(`${icon('chart', 18)} Today by section`, bars(secs.map(x => ({ label: x.s, value: x.a ? x.a.pct : 0, tone: !x.a ? 'warn' : x.a.pct < 85 ? 'bad' : '' })), { max: 100, fmt: v => v ? v + '%' : 'pending' }))}
    ${card(`${icon('alert', 18)} Alerts`, alerts.length ? `<div class="list">${alerts.slice(0, 7).map(([t, ic, a, b, link]) => `<a class="item" href="#/${link}" style="text-decoration:none"><span class="item-ic ${t}">${icon(ic, 18)}</span><div class="grow"><div class="t small">${esc(a)}</div><div class="s">${esc(b)}</div></div>${icon('chev', 16)}</a>`).join('')}</div>` : empty('All clear', 'checkCircle'))}
  </div>
  ${card(`${icon('file', 18)} Latest receipts`, receiptsTable(S.receipts.slice().sort((a, b) => b.at - a.at).slice(0, 6)), `<a class="btn sm ghost" href="#/school/fees">Fees ${icon('chev', 14)}</a>`)}`;
}
function receiptsTable(list) {
    if (!list.length)
        return empty('No receipts');
    return `<div class="table-wrap"><table class="table"><thead><tr><th>Receipt</th><th>Student</th><th>Mode</th><th>Date</th><th class="num">Amount</th></tr></thead><tbody>${list.map(r => { const s = student(r.sid); return `<tr class="click" data-act="receipt" data-id="${r.id}"><td class="mono small">${esc(r.no)}</td><td>${esc(s?.name)} <span class="faint tiny">${esc(s?.sec)}</span></td><td>${chip(r.mode)}</td><td class="small">${fdate(r.date)}</td><td class="num"><b>${inr(r.amount)}</b></td></tr>`; }).join('')}</tbody></table></div>`;
}
// ---------- approvals ----------
function approvals() {
    const lv = S.leaves.filter(l => l.status === 'pending'), rg = S.regs.filter(r => r.status === 'pending');
    const done = [...S.leaves.filter(l => l.status !== 'pending').map(l => ({ at: l.at, t: `${staff(l.staffId).name} · ${l.type} ${fdate(l.from)}–${fdate(l.to)}`, s: l.status })), ...S.regs.filter(r => r.status !== 'pending').map(r => ({ at: r.at, t: `${staff(r.staffId).name} · regularisation ${fdate(r.date)}`, s: r.status }))].sort((a, b) => b.at - a.at).slice(0, 8);
    return `${pageHead('Approvals', 'Requests routed to you by the workflow engine. Approving a leave pre-marks attendance, assigns substitutes and feeds payroll.')}
  <div class="grid g2">
    ${card(`${icon('calendar', 18)} Staff leave (${lv.length})`, lv.length ? `<div class="list">${lv.map(l => { const st = staff(l.staffId); const bal = st.leave[l.type]?.bal ?? 0; return `<div class="item" style="align-items:flex-start">${avatar(st.name, 38)}<div class="grow"><div class="t">${esc(st.name)} <span class="faint tiny">${esc(st.desig)}</span></div><div class="s">${l.type} · ${fwd(l.from)}${l.to !== l.from ? ' → ' + fwd(l.to) : ''} · ${l.days} day(s) · balance ${bal}</div><div class="small" style="margin-top:4px">“${esc(l.reason)}”</div>${l.days > bal ? `<div class="tiny warn-t" style="margin-top:4px">${l.days - bal} day(s) will be loss of pay</div>` : ''}<div class="row" style="margin-top:10px"><button class="btn sm ok" data-act="leave" data-id="${l.id}" data-ok="1">${icon('check', 14)} Approve</button><button class="btn sm danger" data-act="leave" data-id="${l.id}" data-ok="0">Reject</button></div></div><span class="tiny faint">${ago(l.at)}</span></div>`; }).join('')}</div>` : empty('No leave requests', 'checkCircle'))}
    ${card(`${icon('pin', 18)} Attendance regularisation (${rg.length})`, rg.length ? `<div class="list">${rg.map(r => { const st = staff(r.staffId); return `<div class="item" style="align-items:flex-start">${avatar(st.name, 38)}<div class="grow"><div class="t">${esc(st.name)}</div><div class="s">${esc(r.kind)} · ${fwd(r.date)} at ${r.time}${r.dist ? ` · ${r.dist > 999 ? (r.dist / 1000).toFixed(1) + ' km' : r.dist + ' m'} from fence` : ''}</div><div class="small" style="margin-top:4px">“${esc(r.note)}”</div><div class="row" style="margin-top:10px"><button class="btn sm ok" data-act="reg" data-id="${r.id}" data-ok="1">${icon('check', 14)} Approve</button><button class="btn sm danger" data-act="reg" data-id="${r.id}" data-ok="0">Reject</button></div></div><span class="tiny faint">${ago(r.at)}</span></div>`; }).join('')}</div>` : empty('Nothing to regularise', 'checkCircle'))}
  </div>
  ${card(`${icon('clock', 18)} Recently decided`, done.length ? `<div class="list">${done.map(x => `<div class="item"><div class="grow small">${esc(x.t)}</div>${statusChip(x.s)}</div>`).join('')}</div>` : empty('Nothing yet'))}`;
}
// ---------- students ----------
function students() {
    const sec = ui.stuSec || '';
    const list = S.students.filter(s => !sec || s.sec === sec).sort((a, b) => a.sec.localeCompare(b.sec, undefined, { numeric: true }) || a.roll - b.roll);
    const canEnrol = can('admissions', 'create');
    const t = canEnrol ? ui.stuTab || 'list' : 'list';
    const head = pageHead('Student information', `${S.students.length} students · one 360° record shared by every module`, `${canEnrol ? `<button class="btn primary" data-act="stuEnrol">${icon('plus', 16)} Enrol student</button>` : ''}<button class="btn" data-act="exportStudents">${icon('download', 16)} Export</button>`);
    const tabBar = canEnrol ? `<div style="margin-bottom:16px">${tabs('stuTab', [['list', `All students (${S.students.length})`], ['import', 'Bulk import (CSV)']], t)}</div>` : '';
    if (t === 'import')
        return `${head}${tabBar}${dataImport('students')}`;
    if (!S.students.length)
        return `${head}${tabBar}${card('', `<div class="empty">${icon('users', 24)}<p>No students yet.</p>${canEnrol ? `<div class="row wrap" style="justify-content:center"><button class="btn primary" data-act="stuEnrol">${icon('plus', 16)} Enrol a student</button><button class="btn" data-act="ui" data-k="stuTab" data-v="import">${icon('install', 16)} Import a spreadsheet</button></div>` : ''}</div>`)}`;
    return `${head}${tabBar}
  ${card('', `<div class="row wrap" style="margin-bottom:12px"><div class="search grow" style="min-width:220px">${icon('search', 18)}<input class="input" placeholder="Search name, admission no. or guardian" data-input="filterRows" data-target="stuRows" aria-label="Search students"></div>
    <select class="input" style="width:auto" data-change="stuSec" aria-label="Section"><option value="">All sections</option>${SECTIONS.map(s => `<option ${s === sec ? 'selected' : ''}>${s}</option>`).join('')}</select></div>
  <div class="table-wrap"><table class="table"><thead><tr><th>Student</th><th>Class</th><th class="hide-sm">Adm. no.</th><th class="hide-sm">Guardian</th><th class="num">Attendance</th><th class="num">Dues</th></tr></thead><tbody id="stuRows">
  ${list.map(s => { const pct = studentAttPct(s.id); const due = outstanding(s.id); return `<tr class="click" data-act="profile" data-id="${s.id}" data-q="${esc((s.name + ' ' + s.adm + ' ' + s.guardian.name).toLowerCase())}"><td><div class="row">${avatar(s.name, 32)}<div><b>${esc(s.name)}</b><div class="tiny faint">Roll ${s.roll}${s.medical ? ' · ' + icon('heart', 12) : ''}</div></div></div></td><td>${chip(s.sec)}</td><td class="hide-sm mono small">${esc(s.adm)}</td><td class="hide-sm small">${esc(s.guardian.name)}</td><td class="num ${pct < attendanceMin(s.sec) ? 'bad-t' : ''}">${pct}%</td><td class="num ${due ? 'warn-t' : 'faint'}">${due ? inr(due) : '—'}</td></tr>`; }).join('')}
  </tbody></table></div>`)}`;
}
function profileModal(id) {
    const s = student(id);
    const f = feeSummary(id);
    const pct = studentAttPct(id);
    const hy = SUBJECTS.map(sub => markOf('hy', s.sec, sub, id)).filter((v) => typeof v === 'number');
    const hyPct = hy.length ? Math.round(hy.reduce((a, b) => a + b, 0) / (hy.length * 80) * 100) : null;
    const loans = S.loans.filter(l => l.sid === id && !l.returned);
    const route = S.routes.find(r => r.id === s.route);
    openModal(`${modalHead(s.name, `Class ${s.sec} · Roll ${s.roll} · ${s.adm}`)}
  <div class="row wrap" style="margin-bottom:16px">${avatar(s.name, 56)}<div class="grow"><div class="row wrap">${chip(s.house + ' house', 'accent')}${chip(s.category)}${s.apaarStatus === 'Generated' ? chip('APAAR ✓', 'ok') : chip('APAAR pending', 'warn')}</div></div></div>
  <div class="grid g3" style="gap:10px;margin-bottom:16px">${kpi('Attendance', pct + '%', pct < attendanceMin(s.sec) ? `Below ${attendanceMin(s.sec)}% eligibility` : 'Eligible', 'checkCircle', pct < attendanceMin(s.sec) ? 'bad' : 'ok')}${kpi('Half-yearly', hyPct != null ? hyPct + '%' : '—', hyPct != null ? 'Grade ' + gradeOf(hyPct) : '', 'award', 'info')}${kpi('Fee dues', inr(outstanding(id)), f.overdue.length ? `${f.overdue.length} overdue` : 'Up to date', 'rupee', f.overdue.length ? 'warn' : 'ok')}</div>
  <div class="grid g2" style="gap:16px">
    <div><h4 class="small muted" style="margin-bottom:8px">IDENTITY</h4><dl class="kv"><dt>Date of birth</dt><dd>${s.dob ? fdateY(s.dob) : '—'}</dd><dt>Gender</dt><dd>${s.gender === 'F' ? 'Female' : 'Male'}</dd><dt>APAAR ID</dt><dd class="mono">${s.apaar ? s.apaar.replace(/(\d{4})(\d{4})(\d{4})/, '$1 $2 $3') : '—'}</dd><dt>PEN</dt><dd class="mono">${esc(s.pen || '—')}</dd><dt>Aadhaar</dt><dd class="mono">${esc(s.aadhaar || '—')} ${icon('lock', 12)}</dd><dt>Mother tongue</dt><dd>${esc(s.tongue)}</dd><dt>Blood group</dt><dd>${esc(s.blood)}</dd></dl></div>
    <div><h4 class="small muted" style="margin-bottom:8px">FAMILY & SERVICES</h4><dl class="kv"><dt>${esc(s.guardian.relation)}</dt><dd>${esc(s.guardian.name)}</dd><dt>Mobile</dt><dd>${esc(s.guardian.phone)}</dd><dt>Mother</dt><dd>${esc(s.mother || '—')}</dd><dt>Address</dt><dd>${s.address ? esc([s.address.line, s.address.area, s.address.city, s.address.state].filter(Boolean).join(', ') + (s.address.pin ? ' – ' + s.address.pin : '')) : '—'}</dd><dt>Transport</dt><dd>${route ? esc(route.id + ' · ' + route.name) : 'Own'}</dd><dt>Library</dt><dd>${loans.length} book(s) out</dd><dt>Medical</dt><dd>${s.medical ? esc(s.medical) : 'None declared'}</dd></dl></div>
  </div>
  <div class="modal-foot"><button class="btn" data-act="close">Close</button><button class="btn" data-act="idCard" data-kind="student" data-id="${id}">${icon('file', 16)} ID card</button>${can('fees', 'view') ? `<button class="btn" data-act="fsBreakup" data-id="${id}">${icon('file', 16)} Fee breakup</button>` : ''}${can('admissions', 'edit') ? `<button class="btn" data-act="progChange" data-id="${id}">${icon('refresh', 16)} Change programme</button>` : ''}<a class="btn" href="#/school/fees" data-act="counterFor" data-id="${id}">${icon('rupee', 16)} Collect fee</a></div>`.replace('<div class="modal-foot">', `${electivesBlock(id)}${recordBlock(id)}<div class="modal-foot">`), 'wide');
}
// ---------- attendance ----------
function attendance() {
    const t = ui.attTab || 'students';
    const st = staffToday();
    return `${pageHead('Attendance', `Live board for ${fwd(today())} · cut-off ${S.policy.attendance.cutoff} · geo-fenced staff punches`, `${tabs('attTab', [['students', 'Students'], ['staff', 'Staff'], ['review', `Review${reviewCount() ? ` (${reviewCount()})` : ''}`]], t)}<button class="btn" data-act="exportAtt">${icon('download', 16)} Export</button>`)}
  ${t === 'review' ? attReview() : t === 'students' ? card('', `<div class="table-wrap"><table class="table"><thead><tr><th>Section</th><th>Class teacher</th><th>Status</th><th class="num">Present</th><th style="width:22%">Rate</th><th>Submitted</th></tr></thead><tbody>
    ${enrolledSections().map(sec => { const a = sectionAttToday(sec); const ct = classTeacherOf(sec); return `<tr><td><b>${sec}</b></td><td><div class="row">${ct ? avatar(ct.name, 28) : ''}<span class="small">${esc(ct?.name || '—')}</span></div></td><td>${a ? (a.late ? chip('Late submit', 'warn') : chip('Submitted', 'ok')) : nowHM() > S.policy.attendance.cutoff ? chip('Overdue', 'bad') : chip('Pending', 'warn')}</td><td class="num">${a ? `${a.present}/${a.total}` : '—'}</td><td>${a ? `<div class="row">${progress(a.pct, a.pct < 85 ? 'bad' : 'ok')}<span class="tiny mono">${a.pct}%</span></div>` : ''}</td><td class="small faint">${a ? ftime(a.at) : '—'}</td></tr>`; }).join('')}
  </tbody></table></div>`) : card('', `<div class="table-wrap"><table class="table"><thead><tr><th>Staff</th><th>Status</th><th>In</th><th>Out</th><th class="hide-sm">Method</th><th class="hide-sm">Fence · distance</th></tr></thead><tbody>
    ${S.staff.map(s => { const v = st[s.id]; return `<tr><td><div class="row">${avatar(s.name, 30)}<div><b class="small">${esc(s.name)}</b><div class="tiny faint">${esc(s.desig)}</div></div></div></td><td>${v ? statusChip(v.status) : chip('Not punched')}</td><td class="mono small">${v?.in || '—'}</td><td class="mono small">${v?.out || '—'}</td><td class="hide-sm small">${esc(v?.method || '—')}</td><td class="hide-sm small faint">${v?.fence ? `${esc(v.fence)} · ${v.dist} m (±${v.acc} m)` : '—'}</td></tr>`; }).join('')}
  </tbody></table></div>`)}`;
}
const reviewCount = () => (canApproveRegister() ? (S.attFixes ?? []).filter(c => c.status === 'pending').length : 0) + (can('hrms', 'approve') ? (S.deviceRequests ?? []).filter(r => r.status === 'pending').length : 0);
/** Register corrections (coordinator), changes of phone (HR) and the monthly lock for payroll (HR). */
function attReview() {
    const fixes = (S.attFixes ?? []).filter(c => c.status === 'pending');
    const devs = (S.deviceRequests ?? []).filter(r => r.status === 'pending');
    const month = monthKey();
    const prevMonth = monthKey(addDays(`${month}-01`, -1));
    const locks = S.attLocks ?? {};
    const label = (m) => ATT_LABEL[m] ?? m;
    return `<div class="grid g-main"><div class="stack-lg">
    ${card(`${icon('checkCircle', 16)} Register corrections (${fixes.length})`, fixes.length ? `<div class="list">${fixes.map(c => `<div class="item"><div class="grow"><div class="t small">${c.sec} · ${fdate(c.date)} · ${c.byKind === 'parent' ? 'reported by parent' : 'from the class teacher'}</div>
      <div class="s">${Object.entries(c.changes).map(([sid, v]) => `${esc(student(sid).name)}: ${label(S.att[c.date]?.[c.sec]?.marks[sid] ?? '—')} → <b>${label(v)}</b>`).join(' · ')}</div><div class="s">${esc(c.reason)} — ${esc(c.by)}</div></div>
      ${canApproveRegister() ? `<button class="btn sm primary" data-act="fixDecide" data-id="${c.id}" data-ok="1">Approve</button><button class="btn sm ghost" data-act="fixDecide" data-id="${c.id}" data-ok="0">Reject</button>` : chip('Pending', 'warn')}</div>`).join('')}</div>` : empty('No corrections waiting', 'check'))}
    ${can('hrms', 'approve') ? card(`${icon('phone', 16)} Changes of phone (${devs.length})`, devs.length ? `<div class="list">${devs.map(r => `<div class="item">${avatar(staff(r.staffId).name, 30)}<div class="grow"><div class="t small">${esc(staff(r.staffId).name)} → ${esc(r.label)}</div><div class="s">${esc(r.reason)} · ${ago(r.at)}${S.devices?.[r.staffId] ? ` · current: ${esc(S.devices[r.staffId].label)}` : ''}</div></div>
      <button class="btn sm primary" data-act="devDecide" data-id="${r.id}" data-ok="1">Approve</button><button class="btn sm ghost" data-act="devDecide" data-id="${r.id}" data-ok="0">Reject</button></div>`).join('')}</div>` : empty('No requests', 'phone')) : ''}
  </div>
  ${can('hrms', 'approve') ? card(`${icon('lock', 16)} Lock months for payroll`, `<p class="small muted" style="margin:0 0 12px">Locking freezes punches, registers and corrections for the month; payroll then uses its paid days, loss-of-pay days and late marks (every ${S.policy.attendance.latesPerHalfDay ?? 3} late marks cost half a day).</p>
    <div class="list">${[prevMonth, month].map(m => `<div class="item"><div class="grow"><div class="t small">${monthName(m)}</div><div class="s">${locks[m] ? `Locked by ${esc(locks[m].by)} · ${ago(locks[m].at)}` : 'Open'}</div></div>${locks[m] ? `<button class="btn sm ghost" data-act="attUnlock" data-m="${m}">Unlock</button>` : `<button class="btn sm primary" data-act="attLock" data-m="${m}">Lock</button>`}</div>`).join('')}</div>`) : ''}
  </div>`;
}
// ---------- academics ----------
function academics() {
    const t = ui.acTab || 'timetable';
    const sec = ui.ttSec || '8A';
    const ex = ui.exam || 'pt2';
    let body = '';
    const canEdit = can('academics', 'edit');
    const draftBar = S.ttDraft ? `<div class="notice">${icon('pen', 16)}<div class="grow small"><b>${S.ttDraft.changes.length} unpublished change(s)</b> by ${esc(S.ttDraft.by)} — teachers, students and parents still see the published timetable.<div class="tiny faint">${esc(S.ttDraft.changes.slice(-4).join(' · '))}</div></div>${canEdit ? `<button class="btn sm primary" data-act="ttPublish">Publish</button><button class="btn sm ghost" data-act="ttDiscard">Discard</button>` : ''}</div>` : '';
    if (t === 'timetable')
        body = draftBar + (ui.ttEdit && canEdit
            ? withDraft(() => timetableEditor(sec))
            : card(`${icon('calendar', 18)} Timetable — ${sec}`, timetable(sec), `<div class="row"><select class="input sm" style="width:auto" data-change="ttSec">${SECTIONS.map(s => `<option ${s === sec ? 'selected' : ''}>${s}</option>`).join('')}</select>${canEdit ? `<button class="btn sm primary" data-act="ui" data-k="ttEdit" data-v="1">${icon('pen', 14)} Edit timetable</button>` : `<span class="chip" title="Granted in Admin → Roles & access">${icon('lock', 12)} View only · edited by ${esc(holdersOf('academics', 'edit').join(', ') || 'the Academic Coordinator')}</span>`}</div>`));
    if (t === 'exams') {
        const e = S.exams.find(x => x.id === ex) || S.exams[0];
        body = card(`${icon('award', 18)} ${esc(e.name)} — marks status`, `<div class="table-wrap"><table class="table perm-grid"><thead><tr><th>Subject</th>${enrolledSections().map(s => `<th>${s}</th>`).join('')}</tr></thead><tbody>
      ${[...new Set(enrolledSections().flatMap(subjectsFor))].map(sub => `<tr><td><b>${sub}</b></td>${enrolledSections().map(s => { const m = S.marks[ex]?.[s]?.[sub]; if (!m)
            return '<td class="faint">—</td>'; return `<td>${m.status === 'locked' ? `<button class="btn sm ghost" data-act="unlock" data-e="${ex}" data-s="${s}" data-sub="${sub}" title="Unlock">${icon('lock', 14)}</button>` : statusChip(m.status)}</td>`; }).join('')}</tr>`).join('')}
    </tbody></table></div><p class="tiny faint" style="margin:10px 0 0">${icon('lock', 12)} locked and published · click to unlock with a reason (Principal approval).</p>`, `<select class="input sm" style="width:auto" data-change="exam">${S.exams.map(x => `<option value="${x.id}" ${x.id === ex ? 'selected' : ''}>${x.name}</option>`).join('')}</select>`);
    }
    if (t === 'reports')
        body = reportCardsTab();
    if (t === 'subs') {
        const list = S.subs.filter(x => x.date >= today()).sort((a, b) => a.date.localeCompare(b.date) || a.period - b.period);
        const proposed = list.filter(x => x.status === 'proposed');
        const free = (x) => S.staff.filter(t => t.type === 'Teaching' && t.id !== x.from && !SECTIONS.some(sec => { const sub = subjectAt(sec, dayIdx(x.date), x.period); return sub && teacherFor(sec, sub) === t.id; }) && !S.subs.some(o => o.id !== x.id && o.date === x.date && o.period === x.period && o.to === t.id) && S.staffAtt[x.date]?.[t.id]?.status !== 'L');
        body = card(`${icon('refresh', 18)} Upcoming cover${proposed.length ? ` · ${proposed.length} to confirm` : ''}`, list.length ? `${proposed.length && can('academics', 'edit') ? `<div class="row wrap" style="margin-bottom:12px">${[...new Set(proposed.map(x => x.date))].map(d => `<button class="btn sm primary" data-act="subAll" data-d="${d}">Confirm all for ${fwd(d)}</button>`).join('')}</div>` : ''}
      <div class="table-wrap"><table class="table"><thead><tr><th>Date</th><th>Period</th><th>Class</th><th>Absent</th><th>Substitute</th><th></th></tr></thead><tbody>${list.map(x => `<tr><td class="small">${fwd(x.date)}</td><td class="small">P${x.period + 1} · ${periodsFor(x.sec)[x.period]?.s ?? ''}</td><td class="small">${x.sec} · ${esc(x.subject)}</td><td class="small">${esc(staff(x.from).name)}</td>
        <td>${x.status === 'proposed' && can('academics', 'edit') ? `<select class="input sm" style="width:auto" data-change="subPick" data-id="${x.id}"><option value="${x.to}">${esc(staff(x.to).name)} (proposed)</option>${free(x).filter(t => t.id !== x.to).map(t => `<option value="${t.id}">${esc(t.name)}</option>`).join('')}</select>` : `<span class="small">${esc(staff(x.to).name)}</span>`}</td>
        <td>${x.status === 'proposed' ? (can('academics', 'edit') ? `<button class="btn sm primary" data-act="subOk" data-id="${x.id}">Confirm</button>` : chip('Proposed', 'warn')) : chip('Confirmed', 'ok')}</td></tr>`).join('')}</tbody></table></div>
      <p class="tiny faint" style="margin:10px 0 0">${S.policy.subsConfirm ? 'The system proposes a free teacher (same subject first, lightest load). Substitutes are told once you confirm.' : 'Substitutes are assigned and told automatically.'}</p>` : empty('No cover needed', 'check'));
    }
    if (t === 'workload') {
        const m = monthKey();
        const rows = S.staff.filter(x => x.type === 'Teaching' && x.role).map(x => ({ x, week: periodsPerWeek(x.id), subs: S.subs.filter(s => s.to === x.id && s.date.startsWith(m) && s.status !== 'proposed').length, covered: S.subs.filter(s => s.from === x.id && s.date.startsWith(m)).length, leave: Object.entries(S.staffAtt).filter(([d, v]) => d.startsWith(m) && v[x.id]?.status === 'L').length })).sort((a, b) => (b.week + b.subs) - (a.week + a.subs));
        body = card(`${icon('chart', 18)} Teaching workload · ${monthName(m)}`, `<div class="table-wrap"><table class="table"><thead><tr><th>Teacher</th><th class="num">Periods a week</th><th class="num">Covered for others</th><th class="num">Own periods covered</th><th class="num">Leave days</th></tr></thead><tbody>
      ${rows.map(r => `<tr><td class="small">${esc(r.x.name)}</td><td class="num ${r.week > 36 ? 'bad-t' : ''}">${r.week}</td><td class="num">${r.subs}</td><td class="num">${r.covered}</td><td class="num">${r.leave}</td></tr>`).join('')}</tbody></table></div>
      <p class="tiny faint" style="margin:10px 0 0">Covers count confirmed substitutions; each is paid as a substitution allowance in payroll. Above 36 periods a week is flagged.</p>`);
    }
    return `${pageHead('Academics', 'Timetable, exam control and the substitution engine.', tabs('acTab', [['timetable', 'Timetable'], ['exams', 'Exams'], ['reports', 'Report cards'], ['workload', 'Workload'], ['subs', 'Substitutions']], t))}${body}`;
}
// ---------- timetable editor ----------
function timetableEditor(sec) {
    const subs = subjectsFor(sec);
    const teachers = S.staff.filter(x => x.type === 'Teaching');
    const all = clashes();
    const NORM = 36; // periods a week before a teacher is shown as overloaded
    const teacherOpts = (sub, cur) => {
        const fit = teachers.filter(t => t.subjects.includes(sub)), other = teachers.filter(t => !t.subjects.includes(sub));
        const opt = (t) => `<option value="${t.id}" ${t.id === cur ? 'selected' : ''}>${esc(t.name)} · ${teacherLoad(t.id)}/wk</option>`;
        return `<option value="" ${cur ? '' : 'selected'}>Unassigned</option>${fit.length ? `<optgroup label="Teaches ${esc(sub)}">${fit.map(opt).join('')}</optgroup>` : ''}<optgroup label="${fit.length ? 'Other teachers' : 'Teachers'}">${other.map(opt).join('')}</optgroup>`;
    };
    const grid = `<div class="table-wrap"><table class="tt tt-edit"><thead><tr><th></th>${PERIODS.map((p, i) => `<th>P${i + 1}<div class="tiny faint" style="text-transform:none;font-weight:400">${p.s}</div></th>`).join('')}</tr></thead><tbody>
    ${DAYS.map((d, di) => `<tr><th>${d}</th>${PERIODS.map((_, pi) => {
        if (pi >= periodsInDay(di))
            return '<td class="off">—</td>';
        const sub = subjectAt(sec, di, pi) ?? '';
        const tid = sub ? teacherFor(sec, sub) : '';
        const clash = all.some(c => c.di === di && c.pi === pi && c.secs.includes(sec));
        const edited = S.timetable?.[sec]?.[`${di}-${pi}`] !== undefined;
        return `<td class="${clash ? 'clash' : ''} ${edited ? 'edited' : ''}"><select class="cell-select" data-change="ttCell" data-sec="${sec}" data-di="${di}" data-pi="${pi}" aria-label="${d} period ${pi + 1}"><option value="" ${sub ? '' : 'selected'}>Free</option>${subs.map(x => `<option ${x === sub ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>
        <span class="${!sub ? 'faint' : tid ? '' : 'warn-t'}">${!sub ? '—' : tid ? esc(staff(tid).name.split(' ')[0]) : 'Unassigned'}</span></td>`;
    }).join('')}</tr>`).join('')}
  </tbody></table></div>`;
    const alloc = `<div class="list">${subs.map(sub => {
        const cur = teacherFor(sec, sub);
        return `<div class="item"><div class="grow"><div class="t small">${esc(sub)}</div><div class="s">${countPeriods(sec, sub)} period(s) a week</div></div>
    <select class="input sm" style="width:200px" data-change="ttAlloc" data-sec="${sec}" data-sub="${esc(sub)}" aria-label="Teacher for ${esc(sub)}">${teacherOpts(sub, cur)}</select></div>`;
    }).join('')}</div>`;
    const load = `<div class="table-wrap"><table class="table"><thead><tr><th>Teacher</th><th class="num">Periods / week</th><th style="width:40%"></th></tr></thead><tbody>${teachers.map(t => { const n = teacherLoad(t.id); return `<tr><td class="small">${esc(t.name)}</td><td class="num">${n}</td><td>${progress(n / NORM * 100, n > NORM ? 'bad' : '')}</td></tr>`; }).join('')}</tbody></table></div>`;
    const unassigned = subs.filter(x => countPeriods(sec, x) && !teacherFor(sec, x));
    return `<div class="row between wrap"><div class="row wrap"><select class="input sm" style="width:auto" data-change="ttSec" aria-label="Section">${SECTIONS.map(s => `<option ${s === sec ? 'selected' : ''}>${s}</option>`).join('')}</select>
      ${unassigned.length ? chip(`${unassigned.length} subject(s) without a teacher`, 'warn') : chip('All subjects staffed', 'ok')}</div>
    <div class="row"><button class="btn sm ghost" data-act="ttReset" data-sec="${sec}">${icon('refresh', 14)} Reset periods</button><button class="btn sm primary" data-act="ui" data-k="ttEdit" data-v="">${icon('check', 14)} Done</button></div></div>
  ${all.length ? `<div class="notice bad">${icon('alert', 16)}<div><b>${all.length} clash(es) in the school timetable.</b> ${all.slice(0, 3).map(c => `${esc(staff(c.staffId).name)} on ${DAYS[c.di]} P${c.pi + 1} (${c.secs.join(', ')})`).join('; ')}</div></div>` : ''}
  ${card(`${icon('calendar', 16)} ${sec} periods`, `${grid}<p class="tiny faint" style="margin:12px 0 0">Pick a subject for each period. A change that would put a teacher in two classes at once is refused. Edited periods are marked with a dot.</p>`)}
  <div class="grid g2">${card(`${icon('users', 16)} Subject teachers · ${sec}`, alloc)}${card(`${icon('chart', 16)} Teacher load`, load)}</div>`;
}
// ---------- HRMS ----------
function hrms() {
    const t = ui.hrTab || 'staff';
    let body = '';
    if (t === 'staff')
        body = card('', `<div class="table-wrap"><table class="table"><thead><tr><th>Staff</th><th class="hide-sm">Department</th><th>Type</th><th class="num">Periods/wk</th><th class="hide-sm">CL · SL · EL</th><th>Police verif.</th></tr></thead><tbody>
    ${S.staff.map(s => `<tr><td><div class="row">${avatar(s.name, 32)}<div><b class="small">${esc(s.name)}</b><div class="tiny faint">${esc(s.desig)}${s.classTeacher ? ' · CT ' + s.classTeacher : ''}</div></div></div></td><td class="hide-sm small">${esc(s.dept)}</td><td>${chip(s.type, s.type === 'Teaching' ? 'accent' : '')}</td><td class="num">${s.subjects.length ? periodsPerWeek(s.id) : '—'}</td><td class="hide-sm mono small">${s.leave.CL.bal} · ${s.leave.SL.bal} · ${s.leave.EL.bal}</td><td>${s.police === 'Verified' ? chip('Verified', 'ok') : chip('Pending', 'warn')}</td></tr>`).join('')}
  </tbody></table></div>`);
    if (t === 'leave') {
        const all = S.leaves.slice().sort((a, b) => b.at - a.at);
        body = card('', `<div class="table-wrap"><table class="table"><thead><tr><th>Staff</th><th>Type</th><th>Dates</th><th class="num">Days</th><th class="hide-sm">Reason</th><th>Status</th><th></th></tr></thead><tbody>${all.map(l => `<tr><td class="small"><b>${esc(staff(l.staffId).name)}</b></td><td>${chip(l.type)}</td><td class="small">${fdate(l.from)}${l.to !== l.from ? '–' + fdate(l.to) : ''}</td><td class="num">${l.days}</td><td class="hide-sm small muted">${esc(l.reason)}</td><td>${statusChip(l.status)}</td><td>${l.status === 'pending' ? `<button class="btn sm ok" data-act="leave" data-id="${l.id}" data-ok="1">Approve</button>` : ''}</td></tr>`).join('')}</tbody></table></div>`);
    }
    if (t === 'payroll') {
        const months = [...new Set([monthKey(), ...Object.keys(S.payroll)])].sort().reverse();
        const m = ui.payMonth || monthKey();
        const run = S.payroll[m];
        const slips = run ? Object.values(run.slips) : [];
        const tot = (k) => slips.reduce((a, x) => a + (typeof k === 'function' ? k(x) : Number(x[k])), 0);
        body = `<div class="row between wrap"><select class="input" style="width:auto" data-change="payMonth">${months.map(x => `<option value="${x}" ${x === m ? 'selected' : ''}>${monthName(x)}</option>`).join('')}</select>
      <div class="row wrap">${run ? statusChip(run.status) : chip('Not run', 'warn')}${!run || run.status === 'draft' ? `<button class="btn" data-act="runPay" data-m="${m}">${icon('refresh', 16)} ${run ? 'Re-compute' : 'Run payroll'}</button>` : ''}${run?.status === 'draft' ? `<button class="btn primary" data-act="lockPay" data-m="${m}">${icon('lock', 16)} Approve & lock</button>` : ''}${run?.status === 'locked' ? `<button class="btn" data-act="bankFile" data-m="${m}">${icon('download', 16)} Bank file</button>` : ''}</div></div>
    ${run ? `<div class="grid g4">${kpi('Gross', inrK(tot('gross')), `${slips.length} staff`, 'rupee')}${kpi('Net pay', inrK(tot('net')), 'Bank transfer', 'send', 'ok')}${kpi('PF (EE + ER)', inrK(tot(x => x.deductions['Provident fund (12%)'] * 2)), 'ECR file', 'shield', 'info')}${kpi('50% wage rule', `${slips.filter(x => x.wageRatio < 50).length} breach`, 'Labour Codes check', 'alert', slips.some(x => x.wageRatio < 50) ? 'warn' : 'ok')}</div>
      ${card('', `<div class="table-wrap"><table class="table"><thead><tr><th>Staff</th><th class="num">Paid days</th><th class="num">Gross</th><th class="num hide-sm">PF</th><th class="num hide-sm">ESI</th><th class="num hide-sm">PT</th><th class="num hide-sm">TDS</th><th class="num">Net</th><th>Checks</th></tr></thead><tbody>
        ${slips.map(x => { const s = staff(x.staffId); return `<tr class="click" data-act="slip" data-m="${m}" data-id="${x.staffId}"><td><b class="small">${esc(s.name)}</b><div class="tiny faint">${esc(s.desig)}</div></td><td class="num">${x.paid}/${x.wd}${x.lop ? ` <span class="bad-t tiny">−${x.lop}</span>` : ''}</td><td class="num">${inr(x.gross)}</td><td class="num hide-sm">${inr(x.deductions['Provident fund (12%)'])}</td><td class="num hide-sm">${x.deductions['ESI (0.75%)'] ? inr(x.deductions['ESI (0.75%)']) : '—'}</td><td class="num hide-sm">${x.deductions['Professional tax (KA)'] ? inr(200) : '—'}</td><td class="num hide-sm">${x.deductions['TDS (new regime)'] ? inr(x.deductions['TDS (new regime)']) : '—'}</td><td class="num"><b>${inr(x.net)}</b></td><td>${x.wageRatio < 50 ? chip(`Wages ${x.wageRatio}%`, 'warn') : x.subs ? chip(`${x.subs} subs`, 'info') : chip('OK', 'ok')}</td></tr>`; }).join('')}
      </tbody></table></div>`)}
      ${slips.some(x => x.wageRatio < 50) ? `<div class="notice warn">${icon('alert', 18)}<div><b>Payroll pre-check:</b> ${slips.filter(x => x.wageRatio < 50).map(x => `${esc(staff(x.staffId).name)} — basic + DA is ${x.wageRatio}% of total remuneration`).join('; ')}. Under the Labour Codes wages must be at least 50% for PF, gratuity and bonus; restructure or the excess is added back to wages.</div></div>` : ''}`
            : card('', empty(`Payroll for ${monthName(m)} has not been run. Lock attendance for the month first; the run pulls paid days, loss of pay, cover and exam duty.`, 'briefcase'))}
    ${payrollPanel(m)}`;
    }
    if (t === 'claims')
        body = claimsTab();
    if (t === 'tax')
        body = taxTab();
    if (t === 'exits')
        body = exitsTab();
    if (t === 'workload')
        body = workloadTab();
    if (t === 'settings')
        body = hrSettingsTab();
    return `${pageHead('HRMS', 'Hire-to-retire for teaching and non-teaching staff, sharing one staff record with timetable, attendance and finance.', tabs('hrTab', [['staff', 'Staff'], ['leave', 'Leave'], ['payroll', 'Payroll'], ['claims', 'Loans & claims'], ['tax', 'Tax'], ['exits', 'Exits'], ['workload', 'Workload'], ['settings', 'Settings']], t))}${body}`;
}
// ---------- fees ----------
function fees() {
    const t = ui.feeTab || 'counter';
    const f = feeTotals();
    let body = '';
    if (t === 'counter') {
        const sid = ui.counterSid || '';
        const s = sid && student(sid);
        const dues = s ? duesOf(sid) : [];
        body = card(`${icon('rupee', 18)} Collection counter`, `<div class="row wrap" style="margin-bottom:14px"><select class="input grow" data-change="counterSid" aria-label="Student" style="min-width:240px"><option value="">Select a student…</option>${enrolledSections().map(sec => `<optgroup label="${sec}">${studentsOf(sec).map(x => `<option value="${x.id}" ${x.id === sid ? 'selected' : ''}>${esc(x.name)} · Roll ${x.roll}${outstanding(x.id) ? ' · due' : ''}</option>`).join('')}</optgroup>`).join('')}</select>${s ? `<button class="btn" data-act="fsBreakup" data-id="${sid}">${icon('file', 16)} Year breakup</button>` : ''}</div>
      ${s ? (dues.length ? `<form data-form="collect" class="stack"><input type="hidden" name="sid" value="${sid}"><div class="table-wrap"><table class="table"><thead><tr><th></th><th>Fee head</th><th>Due</th><th>Status</th><th class="num">Amount</th><th class="num">Late fee</th><th></th></tr></thead><tbody>
        ${dues.map(d => `<tr><td><input type="checkbox" class="check" name="d" value="${d.id}" ${d.due <= addDays(today(), 45) ? 'checked' : ''}></td><td>${esc(d.title)}</td><td class="small">${fdate(d.due)}</td><td>${statusChip(feeStatus(d))}</td><td class="num">${inr(d.amount)}</td><td class="num ${lateFee(d) ? 'bad-t' : 'faint'}">${lateFee(d) ? inr(lateFee(d)) : '—'}</td><td>${can('fees', 'edit') ? `<button type="button" class="btn sm ghost" data-act="wvAsk" data-id="${d.id}">Waive</button>` : ''}</td></tr>`).join('')}
        </tbody></table></div><div class="row wrap"><select class="input" name="mode" style="width:auto"><option>Cash</option><option>UPI</option><option>Card (POS)</option><option>Cheque</option><option>Demand draft</option></select><input class="input" name="ref" placeholder="Cheque / DD / UTR no." style="width:auto;min-width:160px" maxlength="40"><input class="input" name="bank" placeholder="Bank (cheque / DD)" style="width:auto;min-width:140px" maxlength="40"><button class="btn primary" type="submit">${icon('check', 16)} Collect & issue receipt</button><span class="tiny faint">Receipt posts to the ledger and day book automatically.</span></div></form>` : `<div class="notice ok">${icon('checkCircle', 18)}<div>No dues for ${esc(s.name)}.</div></div>`) : empty('Choose a student to see dues', 'search')}`);
    }
    if (t === 'defaulters') {
        const list = f.defaulters.map(id => { const s = student(id); const ds = duesOf(id).filter(d => d.due <= today()); const amt = ds.reduce((a, d) => a + d.amount + lateFee(d), 0); const days = Math.max(...ds.map(d => Math.floor((+new Date(today()) - +new Date(d.due)) / 86400000))); return { s, amt, days }; }).sort((a, b) => b.amt - a.amt);
        body = card(`${icon('alert', 18)} Overdue — ${list.length} students · ${inrK(f.overdueAmt)}`, `<div class="table-wrap"><table class="table"><thead><tr><th>Student</th><th>Class</th><th class="hide-sm">Guardian</th><th class="num">Overdue</th><th class="num">Days</th><th></th></tr></thead><tbody>${list.map(x => `<tr><td><b class="small">${esc(x.s.name)}</b></td><td>${chip(x.s.sec)}</td><td class="hide-sm small">${esc(x.s.guardian.name)} · ${esc(x.s.guardian.phone)}</td><td class="num bad-t">${inr(x.amt)}</td><td class="num">${x.days}</td><td><button class="btn sm" data-act="remind" data-id="${x.s.id}">${icon('send', 14)} Remind</button></td></tr>`).join('')}</tbody></table></div>
    <p class="tiny faint" style="margin:10px 0 0">Reminders go to parents only — never to the child — and no public defaulter lists are produced.</p>`, `<div class="row"><button class="btn sm" data-act="remindAll">${icon('send', 14)} Remind all</button><button class="btn sm" data-act="exportDef">${icon('download', 14)} CSV</button></div>`);
    }
    if (t === 'concessions')
        body = concessionsTab();
    if (t === 'daybook')
        body = dayBookTab();
    if (t === 'accounts')
        body = ledgerTab();
    if (t === 'collections')
        body = collectionsTab();
    if (t === 'receipts')
        body = card(`${icon('file', 18)} Receipts`, receiptsTable(S.receipts.slice().sort((a, b) => b.at - a.at).slice(0, 40)));
    if (t === 'reports')
        body = reportsTab();
    return `${pageHead('Fees & finance', `Collected ${inrK(f.collected)} of ${inrK(f.demand)} due to date (AY ${AY})`, tabs('feeTab', [['counter', 'Counter'], ['daybook', 'Day book'], ['defaulters', 'Defaulters'], ['receipts', 'Receipts'], ['reports', 'Reports'], ['collections', 'Collections'], ['accounts', 'Accounts'], ['concessions', `Concessions & instalments${S.fees?.concessions.some(c => c.status === 'requested') ? ` (${S.fees.concessions.filter(c => c.status === 'requested').length})` : ''}`]], t))}
  <div class="grid g4">${kpi('Collected today', inr(f.todayAmt), `${S.receipts.filter(r => r.date === today()).length} receipt(s)`, 'rupee', 'ok')}${kpi('Collection rate', f.pct + '%', 'Against demand due to date', 'chart')}${kpi('Overdue', inrK(f.overdueAmt), `${f.defaulters.length} students`, 'alert', 'bad')}${kpi('Online share', Math.round(S.receipts.filter(r => r.mode !== 'Cash').length / S.receipts.length * 100) + '%', 'UPI, cards, net banking', 'phone', 'info')}</div>
  ${body}`;
}
// ---------- transport ----------
function transport() {
    return `${pageHead('Transport', `${S.routes.length} routes · ${S.students.filter(s => s.route).length} riders · GPS live tracking`)}
  <div class="grid g3">${S.routes.map(r => {
        const riders = S.students.filter(s => s.route === r.id).length;
        const exp = (k) => { const d = Math.round((+new Date(r[k]) - +new Date(today())) / 86400000); return d <= 10 ? 'bad' : d <= 30 ? 'warn' : 'ok'; };
        return `<article class="card stack"><div class="row between"><div class="row"><span class="item-ic">${icon('bus', 18)}</span><div><b>${r.id} · ${esc(r.name)}</b><div class="tiny faint">${esc(r.vehicle)} · ${esc(r.gps)}</div></div></div>${chip(`${riders}/${r.capacity}`)}</div>
      ${progress(riders / r.capacity * 100)}
      <div class="list">${r.stops.map(([n, tm]) => `<div class="item" style="padding:7px 0"><span class="mono tiny faint" style="width:44px">${tm}</span><span class="small grow">${esc(n)}</span><span class="tiny faint">${S.students.filter(s => s.route === r.id).length && n !== 'School gate' ? '' : ''}</span></div>`).join('')}</div>
      <dl class="kv"><dt>Driver</dt><dd>${esc(r.driver)}</dd><dt>Attendant</dt><dd>${esc(r.attendant)}</dd></dl>
      <div class="row wrap">${chip('Fitness ' + fdate(r.fitness), exp('fitness'))}${chip('Insurance ' + fdate(r.insurance), exp('insurance'))}${chip('PUC ' + fdate(r.puc), exp('puc'))}</div></article>`;
    }).join('')}</div>`;
}
// ---------- library ----------
function library() {
    const out = S.loans.filter(l => !l.returned);
    return `${pageHead('Library', `${S.books.reduce((a, b) => a + b.copies, 0)} copies · ${out.length} on loan`)}
  <div class="grid g-main">
    ${card(`${icon('library', 18)} Catalogue`, `<div class="search" style="margin-bottom:12px">${icon('search', 18)}<input class="input" placeholder="Search title or author" data-input="filterRows" data-target="bookRows"></div><div class="table-wrap"><table class="table"><thead><tr><th>Title</th><th class="hide-sm">Category</th><th class="num">Available</th><th class="num">Holds</th></tr></thead><tbody id="bookRows">${S.books.map(b => `<tr data-q="${esc((b.title + ' ' + b.author).toLowerCase())}"><td><b class="small">${esc(b.title)}</b><div class="tiny faint">${esc(b.author)} · ISBN ${esc(b.isbn)}</div></td><td class="hide-sm">${chip(b.cat)}</td><td class="num">${b.available}/${b.copies}</td><td class="num">${b.reservations.length || '—'}</td></tr>`).join('')}</tbody></table></div>`)}
    ${card(`${icon('book', 18)} Active loans`, out.length ? `<div class="list">${out.map(l => { const b = S.books.find(x => x.id === l.bookId); const s = student(l.sid); const od = l.due < today(); return `<div class="item"><div class="grow"><div class="t small">${esc(b.title)}</div><div class="s">${esc(s.name)} · ${s.sec} · due ${fdate(l.due)}</div></div>${od ? chip('Overdue', 'bad') : chip('On loan', 'info')}<button class="btn sm" data-act="return" data-id="${l.id}">Return</button></div>`; }).join('')}</div>` : empty('No books on loan'))}
  </div>`;
}
// ---------- communication ----------
function communication() {
    return `${pageHead('Communication', 'Circulars reach parents, students and staff by push, SMS and WhatsApp with read receipts.')}
  <div class="grid g-main">
    ${card(`${icon('send', 18)} Compose circular`, `<form class="stack" data-form="circular"><label class="field">Title<input class="input" name="title" required placeholder="e.g. Half-day on Friday for staff training"></label><label class="field">Message<textarea class="input" name="body" required placeholder="Write the circular…"></textarea></label>
      <label class="field">Audience<select class="input" name="audience"><option value="all">Everyone</option><option value="parents">All parents</option><option value="students">All students</option><option value="teachers">All staff</option>${SECTIONS.map(s => `<option value="${s}">Class ${s} (parents, students, class teacher)</option>`).join('')}</select></label>
      <button class="btn primary" type="submit">${icon('send', 16)} Publish</button></form>`)}
    ${card(`${icon('megaphone', 18)} Published`, `<div class="list">${S.circulars.map(c => `<div class="item" style="align-items:flex-start"><span class="item-ic">${icon('megaphone', 16)}</span><div class="grow"><div class="t small">${esc(c.title)}</div><div class="s">${audienceLabel(c.audience)} · ${ago(c.at)} · ${c.acks.length} ack</div></div></div>`).join('')}</div>`)}
  </div>`;
}
const portal = {
    id: 'school', label: 'School', icon: 'briefcase',
    counts: () => ({ approvals: pendingCount() }),
    nav: [
        { id: 'dashboard', label: 'Dashboard', short: 'Home', icon: 'home', view: dashboard },
        { id: 'attendance', label: 'Attendance', icon: 'checkCircle', view: attendance, module: 'attendance' },
        { id: 'fees', label: 'Fees & finance', short: 'Fees', icon: 'rupee', view: fees, module: 'fees' },
        { id: 'approvals', label: 'Approvals', icon: 'inbox', view: () => approvalsInbox() },
        { id: 'students', label: 'Students', icon: 'users', view: students, group: 'Academics', perm: 'academics' },
        { id: 'admissions', label: 'Admissions', icon: 'door', view: admissionsView, module: 'admissions', group: 'Academics' },
        { id: 'gate', label: 'Gate desk', icon: 'door', view: gateView, module: 'admissions', group: 'People & operations', perm: 'admissions:create' },
        { id: 'academics', label: 'Timetable & exams', icon: 'calendar', view: academics, module: 'academics', group: 'Academics' },
        { id: 'hrms', label: 'HRMS & payroll', icon: 'briefcase', view: hrms, module: 'hrms', group: 'People & operations' },
        { id: 'transport', label: 'Transport', icon: 'bus', view: transportView, module: 'transport', group: 'People & operations' },
        { id: 'busrun', label: 'Bus run', icon: 'bus', view: busRun, module: 'transport', group: 'People & operations', perm: 'transport:create' },
        { id: 'syllabus', label: 'Syllabus & homework', icon: 'book', view: academicMonitor, module: 'academics', group: 'Academics', perm: 'academics' },
        { id: 'exams', label: 'Exams & results', icon: 'award', view: examsView, module: 'exams', group: 'Academics', perm: 'exams:view' },
        { id: 'boarddesk', label: 'Board desk', icon: 'award', view: () => boardDesk(), module: 'exams', group: 'Academics', perm: 'exams:view' },
        { id: 'yearend', label: 'Year-end & alumni', icon: 'award', view: yearEndView, group: 'Academics', perm: 'academics' },
        { id: 'certificates', label: 'Certificates & TC', icon: 'file', view: certificates, module: 'certificates', group: 'Academics' },
        { id: 'library', label: 'Library', icon: 'library', view: libraryView, module: 'library', group: 'People & operations' },
        { id: 'hostel', label: 'Hostel', icon: 'home', view: hostel, module: 'hostel', group: 'People & operations' },
        { id: 'inventory', label: 'Inventory & assets', icon: 'layers', view: inventory, module: 'inventory', group: 'People & operations' },
        { id: 'calendar', label: 'Calendar', icon: 'calendar', view: () => calendarView('students'), group: 'Academics' },
        { id: 'communication', label: 'Communication', icon: 'megaphone', view: () => schoolComms(), module: 'communication', group: 'People & operations' },
    ],
    actions: guarded({
        ...enrolActions, ...admin2Actions, ...packActions, ...promoActions, ...examActions, ...lessonActions, ...tranActions, ...feeActions, ...finActions, ...approvalActions, ...comActions, ...acadActions,
        ttPublish: async () => { if (await ask('Publish the timetable?', 'Teachers, students and parents see the changes and are told.', { ok: 'Publish' }))
            done3(Y.publishTimetable()); },
        ttDiscard: async () => { if (await ask('Discard unpublished changes?', 'The published timetable stays as it is.', { ok: 'Discard', danger: true }))
            done3(Y.discardTimetable()); },
        subOk: d => done3(Y.confirmSub(d.id)),
        subAll: d => done3(Y.confirmAllSubs(d.d)),
        subPick: (d, el) => done3(Y.confirmSub(d.id, el.value)),
        fixDecide: d => done2(T.decideCorrection(d.id || '', d.ok === '1')),
        devDecide: d => done2(T.decideDeviceChange(d.id || '', d.ok === '1')),
        attLock: d => done2(T.lockAttendanceMonth(d.m || '')),
        attUnlock: async (d) => { const reason = await ask(`Unlock ${d.m}?`, 'Changes are allowed again until you lock it. The reason goes in the audit trail.', { ok: 'Unlock', input: 'Reason', required: true }); if (typeof reason === 'string')
            done2(T.unlockAttendanceMonth(d.m || '', reason)); },
        ...school2Actions, ...admActions,
        leave: d => decideRef(d.id, d.ok === '1'),
        reg: d => decideRef(d.id, d.ok === '1'),
        receipt: d => receiptModal(S.receipts.find(r => r.id === d.id)),
        profile: d => profileModal(d.id),
        progChange: d => {
            const s = student(d.id);
            if (!s)
                return;
            openModal(`${modalHead('Change programme', `${esc(s.name)} · now in Class ${esc(s.sec)}`)}<form class="stack" data-form="progChangeSave"><input type="hidden" name="sid" value="${d.id}">
      <p class="small muted" style="margin:0">Move the student to another programme or section. Their unpaid tuition instalments are re-priced to the new class and the fee difference is shown; paid receipts are never changed.</p>
      <label class="field">Move to<select class="input" name="sec" required>${SECTIONS.filter(x => x !== s.sec).map(x => `<option value="${x}">Class ${esc(x)}</option>`).join('')}</select></label>
      <label class="field">Reason<input class="input" name="reason" maxlength="120" placeholder="e.g. Moving up to Euro Senior mid-year"></label>
      <div class="modal-foot"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn primary">${icon('refresh', 16)} Change programme</button></div></form>`);
        },
        progChangeSave: fd => { const r = F.changeProgramme(fd.sid, fd.sec, fd.reason || ''); if (r.error)
            return toast(esc(r.error), 'bad', 6000); closeModal(); toastEvent(r.ev); rerender(); },
        counterFor: d => { closeModal(); ui.counterSid = d.id; ui.feeTab = 'counter'; location.hash = '#/school/fees'; rerender(); },
        stuSec: (d, el) => { ui.stuSec = el.value; rerender(); },
        filterRows: (d, el) => { const q = el.value.trim().toLowerCase(); document.querySelectorAll(`#${d.target} tr`).forEach(tr => { tr.style.display = !q || tr.dataset.q?.includes(q) ? '' : 'none'; }); },
        exportStudents: () => downloadCSV('students.csv', [['Admission no', 'Name', 'Class', 'Roll', 'Guardian', 'Phone', 'APAAR', 'PEN', 'Attendance %'], ...S.students.map(s => [s.adm, s.name, s.sec, s.roll, s.guardian.name, s.guardian.phone, s.apaar, s.pen, studentAttPct(s.id)])]),
        exportAtt: () => downloadCSV(`attendance-${today()}.csv`, [['Section', 'Student', 'Status'], ...SECTIONS.flatMap(sec => studentsOf(sec).map(s => [sec, s.name, S.att[today()]?.[sec]?.marks[s.id] || 'not marked']))]),
        newEnq: () => openModal(`${modalHead('New enquiry', 'Captured into the admissions CRM')}<form class="stack" data-form="addEnq"><div class="form-grid">
      <label class="field">Child's name<input class="input" name="child" required autofocus></label><label class="field">Class sought<select class="input" name="cls">${S.classes.filter(c => c.sections.length).sort((a, b) => a.level - b.level).map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select></label>
      <label class="field">Parent's name<input class="input" name="parent" required></label><label class="field">Mobile<input class="input" name="phone" inputmode="tel" pattern="[0-9 +]{10,14}" required></label>
      <label class="field full">Source<select class="input" name="source"><option>Walk-in</option><option>Website</option><option>Phone</option><option>Referral</option><option>Campaign QR</option></select></label></div>
      <div class="modal-foot"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn primary">Save enquiry</button></div></form>`),
        addEnq: fd => { closeModal(); toastEvent(A.addEnquiry(fd)); },
        enq: d => toastEvent(A.moveEnquiry(d.id, Number(d.dir))),
        admit: d => { const ev = A.confirmAdmission(d.id); if (ev)
            toastEvent(ev);
        else
            toast('No section of that class has a free seat. Add a section or raise capacity in Admin → Classes & sections.', 'bad', 6000); },
        ttSec: (d, el) => { ui.ttSec = el.value; rerender(); },
        ttCell: (d, el) => { const r = A.setPeriod(d.sec || '', Number(d.di), Number(d.pi), el.value); if (r.error) {
            toast(esc(r.error), 'bad', 6000);
            rerender();
        }
        else if (r.ev)
            toastEvent(r.ev); },
        ttAlloc: (d, el) => { const r = A.allocate(d.sec || '', d.sub || '', el.value); if (r.error) {
            toast(esc(r.error), 'bad', 7000);
            rerender();
        }
        else if (r.ev)
            toastEvent(r.ev); },
        ttReset: async (d) => { if (!await ask(`Reset ${d.sec}'s periods?`, 'Periods go back to the generated template. Teacher allocations are kept.', { ok: 'Reset periods', danger: true }))
            return; const r = A.resetTimetable(d.sec || ''); if (r.error)
            toast(esc(r.error), 'bad', 6000);
        else
            toastEvent(r.ev); },
        exam: (d, el) => { ui.exam = el.value; rerender(); },
        unlock: d => openModal(`${modalHead('Unlock marks', `${d.s} · ${d.sub}`)}<form class="stack" data-form="doUnlock"><input type="hidden" name="e" value="${d.e}"><input type="hidden" name="s" value="${d.s}"><input type="hidden" name="sub" value="${esc(d.sub)}"><label class="field">Reason (recorded in audit)<input class="input" name="reason" required autofocus placeholder="e.g. Re-evaluation request for roll 7"></label><div class="modal-foot"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn primary">${icon('unlock', 16)} Unlock</button></div></form>`),
        doUnlock: fd => { const r = A.requestMarksUnlock(fd.e, fd.s, fd.sub, fd.reason); if ('error' in r)
            return toast(esc(r.error), 'bad'); closeModal(); toastEvent(r); },
        payMonth: (d, el) => { ui.payMonth = el.value; rerender(); },
        slip: d => payslipModal(S.payroll[d.m].slips[d.id]),
        ...hrActions,
        bankFile: d => downloadCSV(`salary-bank-file-${d.m}.csv`, [['Employee', 'UAN', 'Net pay'], ...Object.values(S.payroll[d.m].slips).map(x => [staff(x.staffId).name, staff(x.staffId).uan, x.net])]),
        counterSid: (d, el) => { ui.counterSid = el.value; rerender(); },
        collect: fd => {
            const ids = [].concat(fd.d || []);
            if (!ids.length)
                return toast('Select at least one fee head.', 'bad');
            const res = A.payDemands(ids, fd.mode, { ref: fd.ref, bank: fd.bank });
            if (!res)
                return;
            if ('error' in res)
                return toast(esc(res.error), 'bad', 6000);
            toastEvent(res.ev, `Receipt ${res.rec.no} · ${inr(res.rec.amount)}`);
            receiptModal(res.rec);
        },
        remind: d => toastEvent(A.sendFeeReminders([d.id])),
        remindAll: () => toastEvent(A.sendFeeReminders(feeTotals().defaulters)),
        exportDef: () => downloadCSV('defaulters.csv', [['Student', 'Class', 'Guardian', 'Phone', 'Overdue'], ...feeTotals().defaulters.map(id => { const s = student(id); return [s.name, s.sec, s.guardian.name, s.guardian.phone, outstanding(id)]; })]),
        return: d => toastEvent(A.returnBook(d.id)),
        circular: (fd, f) => { toastEvent(A.publishCircular(fd)); f.reset(); },
    }, {
        leave: ['hrms', 'approve'], reg: ['attendance', 'approve'],
        fixDecide: ['attendance', 'approve'], devDecide: ['hrms', 'approve'], attLock: ['hrms', 'approve'], attUnlock: ['hrms', 'approve'],
        dbClose: ['fees', 'create'], dbReopen: ['fees', 'approve'], rcCancel: ['fees', 'edit'], rcBounce: ['fees', 'edit'], rcDecide: ['fees', 'approve'], lgNew: ['fees', 'create'], lgSave: ['fees', 'create'], lgDecide: ['fees', 'approve'], lgReverse: ['fees', 'approve'], lgAcct: ['fees', 'edit'], lgExport: ['fees', 'export'], stFile: ['fees', 'edit'], stClear: ['fees', 'edit'], wvDecide: ['fees', 'approve'], wvAsk: ['fees', 'edit'], holdLift: ['fees', 'approve'], rteFile: ['fees', 'create'], rteRecv: ['fees', 'edit'],
        fsConcReq: ['fees', 'create'], fsRaise: ['fees', 'create'], fsDecide: ['fees', 'approve'], fsRevoke: ['fees', 'approve'], fsBreakup: ['fees', 'view'],
        stuEnrol: ['admissions', 'create'], stuEnrolSave: ['admissions', 'create'], impRun: ['admissions', 'create'], impFile: ['admissions', 'create'],
        progChange: ['admissions', 'edit'], progChangeSave: ['admissions', 'edit'],
        newEnq: ['admissions', 'create'], addEnq: ['admissions', 'create'], enq: ['admissions', 'edit'], admit: ['admissions', 'edit'], ...admPerms, ...packPerms, ...promoPerms, ...examPerms,
        unlock: ['exams', 'approve'], doUnlock: ['exams', 'approve'],
        runPay: ['hrms', 'create'], lockPay: ['hrms', 'approve'], pyReview: ['hrms', 'edit'], pyLoan: ['hrms', 'approve'], pyClaim: ['hrms', 'approve'], pySettle: ['hrms', 'approve'], slip: ['hrms', 'view'], bankFile: ['hrms', 'export'],
        counterFor: ['fees', 'create'], collect: ['fees', 'create'], remind: ['fees', 'edit'], remindAll: ['fees', 'edit'], exportDef: ['fees', 'export'],
        return: ['library', 'edit'], circular: ['communication', 'create'],
        exportStudents: ['academics', 'export'], exportAtt: ['attendance', 'export'],
        certNew: ['certificates', 'create'], certCreate: ['certificates', 'create'], certIssue: ['certificates', 'approve'], certIssueTc: ['certificates', 'approve'], certReject: ['certificates', 'approve'], certPrint: ['certificates', 'view'],
        rcPrint: ['exams', 'view'], rcPrintAll: ['exams', 'view'],
        hRoom: ['hostel', 'create'], hRoomSave: ['hostel', 'create'], hAllot: ['hostel', 'edit'], hAllotSave: ['hostel', 'edit'], hVacate: ['hostel', 'edit'], hOp: ['hostel', 'approve'], hGate: ['hostel', 'edit'], hRoll: ['hostel', 'edit'],
        iItem: ['inventory', 'create'], iItemSave: ['inventory', 'create'], iBuy: ['inventory', 'create'], iBuySave: ['inventory', 'create'], iDecide: ['inventory', 'approve'], iReceive: ['inventory', 'edit'], iIssue: ['inventory', 'edit'], iIssueSave: ['inventory', 'edit'], iAsset: ['inventory', 'create'], iAssetSave: ['inventory', 'create'], iCond: ['inventory', 'edit'],
    }),
};
export default portal;
