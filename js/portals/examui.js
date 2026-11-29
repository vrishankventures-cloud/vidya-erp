import { S, AY, SCHOOL, studentsOf, subjectsFor, enrolledSections, can, me, staff, teacherFor, classOfSection, currentRole, takes, STANDARD_CLASSES } from '../store.js';
import { EX, EXAM_TYPES, PAPER_LABEL, admitStatus, examStudents, analytics, reviewersOf, isTermEnd, showRank } from '../exams.js';
import { stageForSection } from '../packs.js';
import { holdFor } from '../finance.js';
import { remark } from './student.js';
import { printDocs } from './docs.js';
import { schoolMark } from '../brand.js';
import { ui, icon, esc, chip, kpi, card, pageHead, tabs, empty, toast, toastEvent, rerender, openModal, closeModal, modalHead, ask, fdateY, ago, bars, statusChip } from '../ui.js';
const done = (r, after) => { if (r.error && !r.ev) {
    toast(esc(r.error), 'bad');
    return;
} if (r.ev)
    toastEvent(r.ev); after?.(); rerender(); };
const isController = () => S.session?.portal === 'admin' || currentRole() === 'examcontroller';
const isPrincipal = () => S.session?.portal === 'admin' || currentRole() === 'principal';
const STATUS_TONE = { open: '', draft: 'warn', submitted: 'info', verified: 'accent', locked: 'ok' };
const pickExam = () => S.exams.find(e => e.id === ui.exId) ?? S.exams[S.exams.length - 1];
const examSel = (e) => `<select class="input sm" style="width:auto" data-change="exPick" aria-label="Exam">${S.exams.map(x => `<option value="${x.id}" ${x.id === e.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>`;
const sectionsOf = (e) => enrolledSections().filter(sec => S.marks[e.id]?.[sec]);
// ---------- School portal → Exams ----------
export function examsView() {
    const t = ui.exTab || 'marks';
    const e = pickExam();
    return `${pageHead('Exams & results', `${AY} · ${S.exams.length} exam(s). The exam controller sets up exams and locks marks; heads of department verify; the principal approves remarks.`, `${tabs('exTab', [['marks', 'Marks progress'], ['setup', 'Set-up & admit cards'], ['results', 'Results'], ['remarks', 'Remarks'], ['publish', 'Publish']], t)}${e ? examSel(e) : ''}`)}
  ${!e ? card('', empty('No exams yet', 'award')) : t === 'setup' ? setupTab(e) : t === 'results' ? resultsTab(e) : t === 'remarks' ? remarksTab() : t === 'publish' ? publishTab(e) : marksTab(e)}`;
}
function marksTab(e) {
    const secs = sectionsOf(e);
    const all = secs.flatMap(sec => subjectsFor(sec).map(sub => ({ sec, sub, m: S.marks[e.id][sec][sub] })));
    const n = (st) => all.filter(x => x.m?.status === st).length;
    return `<div class="grid g4">${kpi('Locked', `${n('locked')}/${all.length}`, 'Ready for results', 'lock', 'ok')}${kpi('Verified', n('verified'), 'Waiting for the controller', 'check', 'accent')}${kpi('Submitted', n('submitted'), 'Waiting for the head of department', 'clock', 'info')}${kpi('Not submitted', n('open') + n('draft'), 'With subject teachers', 'pen', 'warn')}</div>
  ${card(`${icon('award', 16)} ${esc(e.name)} · marks by section and subject`, `<div class="table-wrap"><table class="table"><thead><tr><th>Section</th><th>Subject</th><th class="hide-sm">Teacher</th><th>Status</th><th></th></tr></thead><tbody>
    ${all.map(({ sec, sub, m }) => {
        const mine = reviewersOf(sec, sub).includes(me()) || can('exams', 'approve');
        return `<tr><td><b>${sec}</b></td><td class="small">${esc(sub)}</td><td class="small hide-sm">${esc(staff(teacherFor(sec, sub))?.name ?? '—')}</td><td>${chip(m.status[0].toUpperCase() + m.status.slice(1), STATUS_TONE[m.status])}${m.versions?.length ? `<div class="tiny faint">${m.versions.length} version(s)</div>` : ''}</td>
      <td class="right"><div class="row" style="justify-content:flex-end">
        ${m.status === 'submitted' && mine ? `<button class="btn sm" data-act="exVerify" data-k="${sec}" data-v="${esc(sub)}">Verify</button>` : ''}
        ${m.status === 'verified' && isController() ? `<button class="btn sm primary" data-act="exLock" data-k="${sec}" data-v="${esc(sub)}">${icon('lock', 12)} Lock</button>` : ''}
        ${['submitted', 'verified'].includes(m.status) && (mine || isController()) ? `<button class="btn sm ghost" data-act="exReturn" data-k="${sec}" data-v="${esc(sub)}">Send back</button>` : ''}
        ${m.versions?.length ? `<button class="btn sm ghost" data-act="exHistory" data-k="${sec}" data-v="${esc(sub)}" aria-label="History">${icon('clock', 12)}</button>` : ''}
      </div></td></tr>`;
    }).join('')}
  </tbody></table></div>`)}`;
}
function setupTab(e) {
    const ctl = isController();
    const studs = examStudents(e);
    const held = studs.filter(s => !admitStatus(e, s.id).ok);
    const roomName = (id) => e.rooms?.find(r => r.id === id)?.name ?? id;
    const subs = [...new Set(sectionsOf(e).flatMap(subjectsFor))];
    return `<div class="grid g-main">
    ${card(`${icon('calendar', 16)} Date sheet · ${esc(e.name)}`, `<p class="small muted" style="margin:0 0 10px">${chip(EXAM_TYPES[e.type ?? 'term'], 'accent')} ${e.window ? `${fdateY(e.window.from)} – ${fdateY(e.window.to)}` : fdateY(e.date)} · /${e.max} · ${e.levels?.length ? e.levels.map(l => STANDARD_CLASSES.find(c => c.level === l)?.name ?? l).join(', ') : 'all classes'}</p>
      <form class="stack" data-form="exSchedule"><input type="hidden" name="exam" value="${e.id}"><div class="table-wrap"><table class="table"><thead><tr><th>Subject</th><th>Date</th><th>From</th><th>To</th></tr></thead><tbody>
      ${subs.map((sub, i) => { const r = e.schedule?.find(x => x.sub === sub); return `<tr><td class="small">${esc(sub)}<input type="hidden" name="sub${i}" value="${esc(sub)}"></td><td><input class="input sm" type="date" name="date${i}" value="${r?.date ?? ''}" ${ctl ? '' : 'disabled'}></td><td><input class="input sm" type="time" name="start${i}" value="${r?.start ?? '09:30'}" ${ctl ? '' : 'disabled'}></td><td><input class="input sm" type="time" name="end${i}" value="${r?.end ?? '12:30'}" ${ctl ? '' : 'disabled'}></td></tr>`; }).join('')}
      </tbody></table></div>${ctl ? `<button class="btn sm primary" style="width:max-content">${icon('check', 14)} Save date sheet</button>` : ''}</form>`)}
    <div class="stack-lg">
      ${ctl ? card(`${icon('plus', 16)} New exam`, `<form class="stack" data-form="exCreate"><div class="form-grid">
        <label class="field">Name<input class="input" name="name" required placeholder="Annual Exam"></label><label class="field">Code<input class="input" name="short" required maxlength="6" placeholder="ANN"></label>
        <label class="field">Type<select class="input" name="type">${Object.keys(EXAM_TYPES).map(k => `<option value="${k}">${EXAM_TYPES[k]}</option>`).join('')}</select></label><label class="field">Maximum marks<input class="input" type="number" name="max" value="80" min="1" max="200"></label>
        <label class="field">From<input class="input" type="date" name="from" required></label><label class="field">To<input class="input" type="date" name="to" required></label>
        <fieldset class="field full" style="border:0;padding:0;margin:0"><legend class="small">Classes</legend><div class="row wrap">${S.classes.filter(c => c.sections.length).map(c => `<label class="check-row"><input type="checkbox" class="check" name="levels" value="${c.level}" checked> ${esc(c.name)}</label>`).join('')}</div></fieldset></div>
        <button class="btn primary" style="width:max-content">${icon('plus', 16)} Create exam</button></form>`) : ''}
      ${card(`${icon('door', 16)} Rooms and seating`, `${ctl ? `<form class="stack" data-form="exRooms"><input type="hidden" name="exam" value="${e.id}"><textarea class="input" name="rooms" rows="3" placeholder="One room per line: Room 101, 30">${esc((e.rooms ?? []).map(r => `${r.name}, ${r.capacity}`).join('\n'))}</textarea><div class="row wrap"><button class="btn sm">${icon('check', 14)} Save rooms</button><button type="button" class="btn sm" data-act="exSeat" data-k="${e.id}">Seat ${studs.length} students</button><button type="button" class="btn sm" data-act="exDuty" data-k="${e.id}">Roster invigilators</button></div></form>` : ''}
        ${Object.keys(e.seating ?? {}).length ? `<p class="small" style="margin:10px 0 0">${(e.rooms ?? []).map(r => `${esc(r.name)}: ${Object.values(e.seating).filter(x => x.room === r.id).length}/${r.capacity}`).join(' · ')}</p>` : '<p class="tiny faint" style="margin:8px 0 0">No seating plan yet.</p>'}
        ${e.duty?.length ? `<details style="margin-top:8px"><summary class="small">Invigilation roster (${e.duty.length})</summary><div class="table-wrap"><table class="table"><tbody>${e.duty.map(d => `<tr><td class="small">${fdateY(d.date)}</td><td class="small">${esc(d.sub)}</td><td class="small">${esc(roomName(d.room))}</td><td class="small">${esc(staff(d.staffId)?.name ?? '')}</td></tr>`).join('')}</tbody></table></div></details>` : ''}`)}
      ${card(`${icon('file', 16)} Admit cards`, `<form class="stack" data-form="exHolds"><input type="hidden" name="exam" value="${e.id}"><label class="check-row"><input type="checkbox" class="check" name="fees" ${e.holds?.fees ? 'checked' : ''} ${ctl ? '' : 'disabled'}> Hold for overdue fees</label><label class="check-row"><input type="checkbox" class="check" name="attendance" ${e.holds?.attendance ? 'checked' : ''} ${ctl ? '' : 'disabled'}> Hold for attendance below the pack’s threshold</label>${ctl ? `<button class="btn sm" style="width:max-content">Save holds</button>` : ''}</form>
        <p class="small" style="margin:10px 0">${studs.length - held.length} ready · ${held.length} held</p>
        ${held.length ? `<div class="list">${held.slice(0, 8).map(s => { const a = admitStatus(e, s.id); return `<div class="item"><div class="grow"><div class="t">${esc(s.name)} · ${s.sec}</div><div class="s">${esc(a.reasons.join(' · '))}</div></div>${isPrincipal() ? `<button class="btn sm" data-act="exRelease" data-k="${e.id}" data-id="${s.id}">Release</button>` : ''}</div>`; }).join('')}</div>` : ''}
        <div class="row wrap" style="margin-top:10px"><select class="input sm" style="width:auto" id="acSec"><option value="">All sections</option>${sectionsOf(e).map(s => `<option>${s}</option>`).join('')}</select><button class="btn sm primary" data-act="exAdmit" data-k="${e.id}">${icon('print', 14)} Print admit cards</button><button class="btn sm ghost" data-act="exPaper" data-k="${e.id}">Paper attendance</button></div>`)}
    </div>
  </div>`;
}
function admitCardDoc(e, s) {
    const seat = e.seating?.[s.id];
    const room = e.rooms?.find(r => r.id === seat?.room)?.name;
    return `<article class="doc"><header class="doc-head">${schoolMark(SCHOOL, 48)}<div><h1>${esc(SCHOOL.name)}</h1><p>${esc(e.name)} · ${AY}</p></div></header>
    <h2 class="doc-title">Admit card</h2>
    <table class="doc-kv"><tr><td>Name</td><td><b>${esc(s.name)}</b></td><td>Class</td><td>${esc(classOfSection(s.sec)?.name ?? s.sec)} · ${s.sec} · Roll ${s.roll}</td></tr>
      <tr><td>Admission no.</td><td>${esc(s.adm)}</td><td>Room · seat</td><td>${room ? `${esc(room)} · ${seat.seat}` : '—'}</td></tr></table>
    <table class="doc-table"><thead><tr><th>Date</th><th>Subject</th><th>Time</th></tr></thead><tbody>${(e.schedule ?? []).filter(p => takes(s.id, p.sub)).map(p => `<tr><td>${fdateY(p.date)}</td><td>${esc(p.sub)}</td><td>${p.start}–${p.end}</td></tr>`).join('') || '<tr><td colspan="3">Date sheet not published</td></tr>'}</tbody></table>
    <p class="doc-note">Bring this card to every paper. Reach the room 15 minutes early.</p>
    <footer class="doc-sign"><div><span></span>Exam controller</div><div><span></span>Principal</div></footer></article>`;
}
function resultsTab(e) {
    const which = ui.exRes === 'year' ? 'year' : e.id;
    const secs = sectionsOf(e);
    const sec = secs.includes(ui.exSec) ? ui.exSec : secs[0];
    if (!sec)
        return card('', empty('No sections', 'users'));
    const a = analytics(which, sec);
    const subs = subjectsFor(sec);
    const rank = showRank(sec);
    return `<div class="row wrap" style="margin-bottom:12px">${tabs('exRes', [['exam', esc(e.name)], ['year', 'Year so far']], which === 'year' ? 'year' : 'exam')}<select class="input sm" style="width:auto" data-change="exSecPick" aria-label="Section">${secs.map(s => `<option ${s === sec ? 'selected' : ''}>${s}</option>`).join('')}</select></div>
  <div class="grid g-main">
    ${card(`${icon('chart', 16)} ${sec} · ${which === 'year' ? 'year so far (weights from the pack)' : esc(e.name)}`, `<div class="table-wrap"><table class="table"><thead><tr><th>Student</th>${subs.map(x => `<th class="num">${esc(x.slice(0, 4))}</th>`).join('')}<th class="num">%</th><th class="num">Grade</th>${rank ? '<th class="num">Rank</th>' : ''}</tr></thead><tbody>
      ${a.rows.map(r => `<tr><td class="small"><b>${esc(r.name)}</b>${r.fails.length ? `<div class="tiny" style="color:var(--bad)">Below pass: ${esc(r.fails.join(', '))}</div>` : ''}</td>${subs.map(x => { const c = r.subjects[x]; return `<td class="num small ${c && !c.pass ? 'bad' : ''}">${c ? (c.pct ?? c.grade) : ''}</td>`; }).join('')}<td class="num"><b>${r.pct ?? '—'}</b></td><td class="num">${esc(r.grade)}</td>${rank ? `<td class="num">${r.rank ?? '—'}</td>` : ''}</tr>`).join('')}
    </tbody></table></div>${rank ? '' : '<p class="tiny faint" style="margin:8px 0 0">No rank: the board pack doesn’t rank this stage.</p>'}`)}
    <div class="stack-lg">
      ${card(`${icon('award', 16)} Toppers`, a.toppers.length ? `<div class="list">${a.toppers.map((r, i) => `<div class="item"><span class="item-ic ok">${i + 1}</span><div class="grow"><div class="t">${esc(r.name)}</div><div class="s">${r.pct}% · ${esc(r.grade)}</div></div></div>`).join('')}</div>` : empty('No locked marks yet', 'award'))}
      ${card(`${icon('chart', 16)} Grades`, Object.keys(a.grades).length ? bars(Object.entries(a.grades).sort().map(([g, n]) => ({ label: g, value: n })), { fmt: v => String(v) }) : empty('—', 'chart'))}
      ${card(`${icon('alert', 16)} Remedial list (below 40%)`, a.remedial.length ? `<div class="list">${a.remedial.slice(0, 12).map(x => `<div class="item"><div class="grow"><div class="t">${esc(x.name)}</div><div class="s">${esc(x.sub)} · ${x.pct}%</div></div></div>`).join('')}</div>` : empty('Nobody below 40%', 'checkCircle'))}
    </div>
  </div>`;
}
function remarksTab() {
    const secs = enrolledSections();
    return card(`${icon('pen', 16)} Report-card remarks`, `<div class="table-wrap"><table class="table"><thead><tr><th>Section</th><th>Written</th><th>Waiting</th><th>Approved</th><th></th></tr></thead><tbody>
    ${secs.map(sec => {
        const list = studentsOf(sec).filter(s => !s.left);
        const st = (k) => list.filter(s => S.remarks?.[s.id]?.status === k).length;
        return `<tr><td><b>${sec}</b><div class="tiny faint">${esc(classTeacherName(sec))}</div></td><td>${list.filter(s => S.remarks?.[s.id]).length}/${list.length}</td><td>${st('submitted') ? chip(String(st('submitted')), 'warn') : '0'}</td><td>${st('approved') ? chip(String(st('approved')), 'ok') : '0'}</td>
      <td class="right">${st('submitted') && isPrincipal() ? `<div class="row" style="justify-content:flex-end"><button class="btn sm" data-act="exRemView" data-k="${sec}">Read</button><button class="btn sm primary" data-act="exRemOk" data-k="${sec}">Approve</button><button class="btn sm ghost" data-act="exRemNo" data-k="${sec}">Send back</button></div>` : ''}</td></tr>`;
    }).join('')}
  </tbody></table></div>
  <form class="row wrap" data-form="exPolicy" style="margin-top:12px"><label class="check-row"><input type="checkbox" class="check" name="rank" ${S.examPolicy?.rankToParents ? 'checked' : ''} ${isPrincipal() ? '' : 'disabled'}> Show class rank to parents and students (where the board pack ranks)</label>${isPrincipal() ? '<button class="btn sm">Save</button>' : ''}</form>`);
}
const classTeacherName = (sec) => S.staff.find(x => x.classTeacher === sec)?.name ?? 'No class teacher';
function publishTab(e) {
    const secs = sectionsOf(e);
    const term = isTermEnd(e);
    return card(`${icon('send', 16)} Publish ${esc(e.name)}`, `<p class="small muted" style="margin:0 0 10px">Every subject must be locked${term ? ' and the principal must have approved the remarks' : ''}. Cards of students with overdue fees are held until the dues are cleared or the principal releases them.</p>
    <div class="table-wrap"><table class="table"><thead><tr><th>Section</th><th>Subjects locked</th>${term ? '<th>Remarks</th>' : ''}<th>Fee holds</th><th></th></tr></thead><tbody>
    ${secs.map(sec => {
        const subs = subjectsFor(sec);
        const lk = subs.filter(x => S.marks[e.id]?.[sec]?.[x]?.status === 'locked').length;
        const list = studentsOf(sec).filter(s => !s.left);
        const rem = list.filter(s => S.remarks?.[s.id]?.status === 'approved').length;
        const holds = list.filter(s => holdFor(s.id)).length;
        const p = e.published?.[sec];
        const ready = lk === subs.length && (!term || rem === list.length);
        return `<tr><td><b>${sec}</b></td><td>${lk}/${subs.length}</td>${term ? `<td>${rem}/${list.length}</td>` : ''}<td>${holds ? chip(String(holds), 'warn') : '0'}</td>
      <td class="right">${p ? `${chip('Published', 'ok')} <span class="tiny faint">${ago(p.at)}${p.held.length ? ` · ${p.held.length} held` : ''}</span>` : isController() || isPrincipal() ? `<button class="btn sm primary" data-act="exPublish" data-k="${e.id}" data-v="${sec}" ${ready ? '' : 'disabled'}>Publish</button>` : ''}</td></tr>`;
    }).join('')}
  </tbody></table></div>`);
}
// ---------- Teacher portal ----------
/** Head of department: sheets from their department waiting for verification. */
export function teacherVerify() {
    const items = S.exams.flatMap(e => Object.entries(S.marks[e.id] ?? {}).flatMap(([sec, subs]) => Object.entries(subs).filter(([sub, m]) => m.status === 'submitted' && reviewersOf(sec, sub).includes(me())).map(([sub, m]) => ({ e, sec, sub, m }))));
    return `${pageHead('Verify marks', 'Marks your department’s teachers have submitted. Verify them, or send them back with what to fix.')}
  ${card('', items.length ? `<div class="list">${items.map(({ e, sec, sub, m }) => {
        const vals = Object.values(m.entries).filter((v) => typeof v === 'number');
        const avg = vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length * 10) / 10 : 0;
        return `<div class="item"><span class="item-ic info">${icon('award', 16)}</span><div class="grow"><div class="t">${esc(e.name)} · ${sec} · ${esc(sub)}</div><div class="s">${esc(staff(teacherFor(sec, sub))?.name ?? '')} · ${vals.length} scored · average ${avg}/${e.max} · ${Object.values(m.entries).filter(v => v === 'AB').length} absent · ${ago(m.at)}</div></div>
    <div class="row"><button class="btn sm" data-act="exSheet" data-id="${e.id}" data-k="${sec}" data-v="${esc(sub)}">Open</button><button class="btn sm primary" data-act="exVerify" data-id="${e.id}" data-k="${sec}" data-v="${esc(sub)}">Verify</button><button class="btn sm ghost" data-act="exReturn" data-id="${e.id}" data-k="${sec}" data-v="${esc(sub)}">Send back</button></div></div>`;
    }).join('')}</div>` : empty('Nothing waiting for you', 'checkCircle'))}`;
}
/** Class teacher: remarks and co-scholastic grades for the report card. */
export function teacherRemarks() {
    const sec = S.staff.find(x => x.id === me())?.classTeacher;
    if (!sec)
        return `${pageHead('Report remarks')}${card('', empty('You are not a class teacher.', 'users'))}`;
    const r = stageForSection(sec);
    const areas = r?.stage.coScholastic.areas ?? [];
    const scale = r?.stage.coScholastic.scale ?? [];
    const list = studentsOf(sec).filter(s => !s.left);
    const pend = list.filter(s => S.remarks?.[s.id]?.status === 'rejected');
    return `${pageHead(`Report remarks · ${sec}`, 'Write a remark and co-scholastic grades for each student. The principal approves them before they reach the report card. Suggestions are only a starting point.')}
  ${pend.length ? `<div class="notice">${icon('alert', 16)}<div class="small"><b>Sent back:</b> ${esc(S.remarks[pend[0].id].note ?? '')}</div></div>` : ''}
  ${card(`${icon('pen', 16)} ${list.length} students`, `<div class="list">${list.map(s => {
        const rm = S.remarks?.[s.id];
        const locked = rm?.status === 'submitted' || rm?.status === 'approved';
        return `<form class="item stack" data-form="exRemark" style="align-items:stretch"><input type="hidden" name="sid" value="${s.id}"><div class="row between"><b class="small">${esc(s.name)}</b>${rm ? statusChip(rm.status === 'submitted' ? 'pending' : rm.status === 'approved' ? 'approved' : rm.status === 'rejected' ? 'rejected' : 'draft') : ''}</div>
      <textarea class="input" name="text" rows="2" maxlength="400" ${locked ? 'disabled' : ''} aria-label="Remark for ${esc(s.name)}">${esc(rm?.text ?? '')}</textarea>
      <div class="row wrap">${areas.map(a => `<label class="tiny">${esc(a)} <select class="input sm" style="width:auto" name="co:${esc(a)}" ${locked ? 'disabled' : ''}><option value="">—</option>${scale.map(g => `<option ${rm?.co[a] === g ? 'selected' : ''}>${esc(g)}</option>`).join('')}</select></label>`).join('')}</div>
      ${locked ? '' : `<div class="row"><button class="btn sm">Save</button><button type="button" class="btn sm ghost" data-act="exSuggest" data-id="${s.id}">Suggest</button></div>`}</form>`;
    }).join('')}</div>
    <button class="btn primary" style="margin-top:12px" data-act="exRemSubmit" data-k="${sec}">${icon('send', 16)} Send ${sec} to the principal</button>`)}`;
}
// ---------- actions ----------
const examOf = (d) => d.id && S.exams.some(e => e.id === d.id) ? d.id : pickExam().id;
export const examActions = {
    exPick: (_d, el) => { ui.exId = el.value; rerender(); },
    exSecPick: (_d, el) => { ui.exSec = el.value; rerender(); },
    exCreate: (fd) => { const lv = Array.isArray(fd.levels) ? fd.levels : fd.levels ? [fd.levels] : []; done(EX.createExam({ name: String(fd.name), short: String(fd.short), type: fd.type, max: Number(fd.max), levels: lv.map(Number), from: String(fd.from), to: String(fd.to) }), () => { ui.exId = S.exams[S.exams.length - 1].id; }); },
    exSchedule: (fd) => { const rows = Object.keys(fd).filter(k => /^sub\d+$/.test(k)).map(k => { const i = k.slice(3); return { sub: fd[k], date: fd[`date${i}`], start: fd[`start${i}`], end: fd[`end${i}`] }; }).filter(r => r.date); done(EX.setSchedule(fd.exam, rows)); },
    exRooms: (fd) => done(EX.setRooms(fd.exam, String(fd.rooms || '').split('\n').map(l => { const [name, cap] = l.split(','); return { name: (name || '').trim(), capacity: Number((cap || '').trim()) }; }).filter(r => r.name))),
    exSeat: (d) => done(EX.autoSeat(d.k || '')),
    exDuty: (d) => done(EX.autoDuty(d.k || '')),
    exHolds: (fd) => done(EX.setHolds(fd.exam, { fees: !!fd.fees, attendance: !!fd.attendance })),
    exRelease: async (d) => { const r = await ask('Release the admit card?', 'The reason is kept with the exam record.', { ok: 'Release', input: 'Reason', required: true }); if (typeof r === 'string')
        done(EX.releaseAdmit(d.k || '', d.id || '', r)); },
    exAdmit: (d) => {
        const e = S.exams.find(x => x.id === d.k);
        if (!e)
            return;
        const sec = document.getElementById('acSec')?.value;
        const list = examStudents(e).filter(s => (!sec || s.sec === sec) && admitStatus(e, s.id).ok);
        if (!list.length)
            return toast('No admit cards to print.', 'bad');
        printDocs(`Admit cards · ${e.name}${sec ? ` · ${sec}` : ''}`, list.map(s => admitCardDoc(e, s)));
    },
    exPaper: (d) => {
        const e = S.exams.find(x => x.id === d.k);
        if (!e)
            return;
        const secs = sectionsOf(e);
        const subs = [...new Set(secs.flatMap(subjectsFor))];
        openModal(`${modalHead(`Paper attendance · ${esc(e.name)}`, 'Absent and medical fill the marks sheet with AB; malpractice is reported to the exam cell')}<form class="stack" data-form="exPaperSave"><input type="hidden" name="exam" value="${e.id}">
      <div class="form-grid"><label class="field">Section<select class="input" name="sec" data-change="exPaperSec">${secs.map(s => `<option>${s}</option>`).join('')}</select></label><label class="field">Subject<select class="input" name="sub">${subs.map(s => `<option>${esc(s)}</option>`).join('')}</select></label></div>
      <div id="paperList">${paperList(e, secs[0])}</div>
      <div class="modal-foot"><button type="button" class="btn ghost" data-act="close">Cancel</button><button class="btn primary">Save</button></div></form>`, 'wide');
    },
    exPaperSec: (_d, el) => { const e = S.exams.find(x => x.id === el.form?.querySelector('input[name=exam]')?.value); const box = document.getElementById('paperList'); if (e && box)
        box.innerHTML = paperList(e, el.value); },
    exPaperSave: (fd) => { const entries = {}; Object.entries(fd).filter(([k]) => k.startsWith('pa:')).forEach(([k, v]) => { entries[k.slice(3)] = v; }); done(EX.markPaper(fd.exam, fd.sub, fd.sec, entries), closeModal); },
    exVerify: (d) => done(EX.verifyMarks(examOf(d), d.k || '', d.v || '')),
    exReturn: async (d) => { const r = await ask('Send the marks back?', 'Say what needs fixing. The teacher is told.', { ok: 'Send back', input: 'What to fix', required: true }); if (typeof r === 'string')
        done(EX.returnMarks(examOf(d), d.k || '', d.v || '', r)); },
    exLock: async (d) => {
        const e = pickExam();
        const r = await ask(`Lock ${d.k} ${d.v}?`, `Optional moderation: marks to add to every score (up to ${Math.floor(e.max * 0.1)}, or negative). Leave 0 for none.`, { ok: 'Lock', input: 'Moderation, e.g. 0 or +2' });
        if (r === null)
            return;
        const n = typeof r === 'string' ? Number(r.replace('+', '')) || 0 : 0;
        let note = '';
        if (n) {
            const x = await ask('Moderation note', 'Why the marks are moderated (kept in the version history).', { ok: 'Lock', input: 'Note', required: true });
            if (typeof x !== 'string')
                return;
            note = x;
        }
        done(EX.lockMarks(e.id, d.k || '', d.v || '', n, note));
    },
    exHistory: (d) => {
        const e = pickExam();
        const m = S.marks[e.id]?.[d.k || '']?.[d.v || ''];
        if (!m)
            return;
        openModal(`${modalHead(`History · ${esc(d.k ?? '')} ${esc(d.v ?? '')}`, `${esc(e.name)} · append-only`)}<div class="list">${(m.versions ?? []).slice().reverse().map(v => `<div class="item"><div class="grow"><div class="t">${esc(v.status)} · ${esc(v.by)}</div><div class="s">${new Date(v.at).toLocaleString('en-IN')}${v.note ? ` · ${esc(v.note)}` : ''} · ${Object.keys(v.entries).length} entries</div></div></div>`).join('')}</div><div class="modal-foot"><button class="btn primary" data-act="close">Close</button></div>`);
    },
    exSheet: (d) => {
        const e = S.exams.find(x => x.id === d.id);
        const m = e && S.marks[e.id]?.[d.k || '']?.[d.v || ''];
        if (!e || !m)
            return;
        openModal(`${modalHead(`${esc(e.name)} · ${esc(d.k ?? '')} · ${esc(d.v ?? '')}`, `out of ${e.max}`)}<div class="table-wrap" style="max-height:55vh;overflow:auto"><table class="table"><tbody>${studentsOf(d.k || '').filter(s => takes(s.id, d.v || '')).map(s => `<tr><td class="small">${s.roll}</td><td class="small">${esc(s.name)}</td><td class="num"><b>${m.entries[s.id] ?? '—'}</b></td></tr>`).join('')}</tbody></table></div><div class="modal-foot"><button class="btn primary" data-act="close">Close</button></div>`);
    },
    exRemark: (fd) => { const co = {}; Object.entries(fd).filter(([k]) => k.startsWith('co:')).forEach(([k, v]) => { co[k.slice(3)] = v; }); done(EX.saveRemark(fd.sid, fd.text, co)); },
    exSuggest: (d) => { const inp = document.querySelector(`form[data-form=exRemark] input[value="${d.id}"]`); const t = inp?.form?.querySelector('textarea'); if (t)
        t.value = remark(d.id || ''); },
    exRemSubmit: (d) => done(EX.submitRemarks(d.k || '')),
    exRemView: (d) => openModal(`${modalHead(`Remarks · ${esc(d.k ?? '')}`, 'Waiting for your approval')}<div class="list">${studentsOf(d.k || '').filter(s => S.remarks?.[s.id]?.status === 'submitted').map(s => `<div class="item"><div class="grow"><div class="t">${esc(s.name)}</div><div class="s">${esc(S.remarks[s.id].text)}${Object.keys(S.remarks[s.id].co).length ? ` · ${Object.entries(S.remarks[s.id].co).map(([a, g]) => `${esc(a)} ${esc(g)}`).join(', ')}` : ''}</div></div></div>`).join('')}</div><div class="modal-foot"><button class="btn primary" data-act="close">Close</button></div>`, 'wide'),
    exRemOk: (d) => done(EX.decideRemarks(d.k || '', true)),
    exRemNo: async (d) => { const r = await ask('Send the remarks back?', 'Say what to change.', { ok: 'Send back', input: 'What to change', required: true }); if (typeof r === 'string')
        done(EX.decideRemarks(d.k || '', false, r)); },
    exPolicy: (fd) => done(EX.setExamPolicy({ rankToParents: !!fd.rank })),
    exPublish: async (d) => { if (await ask(`Publish ${d.v}?`, 'Families are told and the report cards appear in their apps. Cards held for fees stay hidden.', { ok: 'Publish' }))
        done(EX.publishResults(d.k || '', d.v || '')); },
};
function paperList(e, sec) {
    return `<div class="table-wrap" style="max-height:45vh;overflow:auto"><table class="table"><tbody>${studentsOf(sec).filter(s => !s.left).map(s => `<tr><td class="small">${s.roll}</td><td class="small">${esc(s.name)}</td><td><select class="input sm" style="width:auto" name="pa:${s.id}">${Object.keys(PAPER_LABEL).map(k => `<option value="${k}">${PAPER_LABEL[k]}</option>`).join('')}</select></td></tr>`).join('')}</tbody></table></div>`;
}
export const examPerms = {
    exCreate: ['exams', 'approve'], exSchedule: ['exams', 'approve'], exRooms: ['exams', 'approve'], exSeat: ['exams', 'approve'], exDuty: ['exams', 'approve'], exHolds: ['exams', 'approve'],
    exLock: ['exams', 'approve'], exPublish: ['exams', 'approve'], exPaperSave: ['exams', 'edit'], exVerify: ['exams', 'edit'], exReturn: ['exams', 'edit'],
};
