import { holidayNotice, calendarView } from './acadui.js';
import { myVisitors, admActions } from './admui.js';
import { me, roleName, attendanceMin, fencesFor, takes, otherRequests } from '../store.js';
import { guarded, accessCard } from '../guard.js';
import { B } from '../ops.js';
import { HPC_DOMAINS } from '../types.js';
import { S, A, SECTIONS, PERIODS, DAYS, todayISO, addDays, nowHM, dayIdx, staff, student, studentsOf, slotsFor, subjectAt, teacherFor, checkFence, studentAttPct, studentAttDays, markNum, examMax, monthKey, ATT_LABEL } from '../store.js';
import { T } from '../attn.js';
import { approvalsInbox, approvalActions, decideRef, chainChip } from './approvals.js';
import { myQueue } from '../workflow.js';
import { teacherParents, teacherPtmCard, comActions } from './comui.js';
import { server, deviceId, deviceLabel, queuePunch, queuedPunches, uploadSelfie, errMsg } from '../api.js';
import { ask, ui, icon, esc, inr, fdate, fwd, ago, ftime, chip, statusChip, kpi, card, pageHead, tabs, empty, progress, toast, toastEvent, rerender, openModal, closeModal, modalHead, avatar, monthName, bars } from '../ui.js';
import { fenceSVG, noticesView, payslipModal, idCardPanel } from './shared.js';
import { teacherIa, packActions } from './packui.js';
import { teacherPromotion, promoActions } from './promoui.js';
import { teacherVerify, teacherRemarks, examActions } from './examui.js';
import { selfTax, selfClaims, leaveOptions, hrActions } from './hrui.js';
import { teacherLessons, assignCard, homeworkToIaCard, lessonActions } from './lessonui.js';
import { boardedToday } from '../transport.js';
import { LEAVE_RULES } from '../payroll.js';
const self = () => staff(me());
/** The signed-in teacher's class-teacher section, or '' for a subject teacher. */
/** The section whose register I mark: as class teacher, or as co-class teacher. */
const ctSec = () => staff(me()).classTeacher ?? (S.classes.flatMap(c => c.sections).find(x => x.coTeacher === me())?.id ?? '');
/** Every (section, subject) this teacher teaches in the timetable. */
const myClasses = () => { const seen = new Set(); const out = []; SECTIONS.forEach(sec => DAYS.forEach((_, di) => PERIODS.forEach((p, pi) => { const sub = subjectAt(sec, di, pi); if (sub && teacherFor(sec, sub) === me() && !seen.has(sec + '|' + sub)) {
    seen.add(sec + '|' + sub);
    out.push({ sec, sub });
} }))); return out; };
/** Classes with students and an exam sheet, for marks entry. */
const markClasses = (ex) => myClasses().filter(c => studentsOf(c.sec).length && S.marks[ex]?.[c.sec]?.[c.sub]);
const mySections = () => SECTIONS.filter(sec => DAYS.some((_, di) => PERIODS.some((p, pi) => { const s = subjectAt(sec, di, pi); return s && teacherFor(sec, s) === me(); })));
const myRec = () => S.staffAtt[todayISO()]?.[me()];
/** Marks a tap can apply; the teacher picks one, then taps the exceptions (everyone starts present). */
const TAP_MARKS = [['A', 'Absent'], ['T', 'Late'], ['H', 'Half day'], ['OD', 'On duty'], ['M', 'Medical'], ['L', 'Leave']];
function attDraft() {
    const sec = ctSec();
    const day = todayISO();
    const saved = S.att[day]?.[sec];
    if (!ui.attDraft || ui.attDraftKey !== day + sec) {
        const marks = {};
        studentsOf(sec).forEach(s => {
            const onLeave = S.studentLeaves.some(l => l.sid === s.id && l.status === 'approved' && l.from <= day && l.to >= day);
            marks[s.id] = saved?.marks[s.id] || (onLeave ? 'L' : 'P');
        });
        ui.attDraft = marks;
        ui.attDraftKey = day + sec;
    }
    return ui.attDraft;
}
// ---------- my day ----------
function day() {
    const t = todayISO(), now = nowHM();
    const slots = slotsFor(me(), t);
    const rec = myRec();
    const sec = ctSec();
    const attDone = S.att[t]?.[sec]?.submitted;
    const marksOpen = markClasses('pt2').filter(c => S.marks.pt2[c.sec][c.sub].status !== 'locked');
    const toReview = S.homework.filter(h => h.by === me()).reduce((a, h) => a + Object.values(h.subs).filter(x => x.grade == null).length, 0);
    const sLeaves = S.studentLeaves.filter(l => l.status === 'pending' && student(l.sid).sec === sec);
    const subsToday = S.subs.filter(x => x.to === me() && x.date >= t);
    const tasks = [
        !rec?.in && ['bad', 'pin', 'Punch in', 'Geo-fenced attendance for today', 'teacher/punch'],
        sec && !attDone && [now > S.policy.attendance.cutoff ? 'bad' : 'warn', 'checkCircle', `Mark ${sec} attendance`, `Cut-off ${S.policy.attendance.cutoff}`, 'teacher/attendance'],
        sec && sLeaves.length && ['info', 'calendar', `${sLeaves.length} student leave request(s)`, `Class ${sec}`, 'teacher/class'],
        marksOpen.length && ['warn', 'award', 'Enter Periodic Test 2 marks', marksOpen.map(c => `${c.sec} ${c.sub}`).join(', '), 'teacher/marks'],
        toReview && ['info', 'inbox', `${toReview} homework submission(s) to review`, 'Your subjects', 'teacher/homework'],
    ].filter((x) => Array.isArray(x));
    return `${holidayNotice('staff')}<section class="card hero"><div><h2>Hello, ${esc(self().name.split(' ')[0])}</h2><p>${fwd(t)} · ${slots.length} period(s) today · ${sec ? `Class teacher of ${sec}` : esc(roleName(staff(me()).role) || 'Subject teacher')}</p></div>
    <a class="btn ${rec?.in ? '' : 'primary'} lg" href="#/teacher/punch">${icon('pin', 18)} ${rec?.in ? (rec.out ? `Out at ${rec.out}` : `In at ${rec.in}`) : 'Punch in'}</a></section>
  <div class="grid g4">
    ${kpi('My status', rec ? ATT_LABEL[rec.status] || rec.status : 'Not punched', rec?.in ? `${esc(rec.fence || rec.method || '')} · ${rec.in}` : 'Inside the fence only', 'pin', rec ? (rec.status === 'P' ? 'ok' : 'warn') : 'bad')}
    ${!sec ? kpi('My subjects', [...new Set(myClasses().map(c => c.sub))].join(', ') || '—', `${myClasses().length} class(es)`, 'book') : kpi(`${sec} attendance`, attDone ? S.att[t][sec] && Object.values(S.att[t][sec].marks).filter(v => v === 'P' || v === 'T').length + '/' + studentsOf(sec).length : 'Pending', attDone ? 'Submitted ' + ftime(S.att[t][sec].at) : `Due by ${S.policy.attendance.cutoff}`, 'checkCircle', attDone ? 'ok' : 'warn')}
    ${kpi('Leave balance', `${self().leave.CL.bal} CL`, `${self().leave.SL.bal} SL · ${self().leave.EL.bal} EL`, 'calendar', 'info')}
    ${kpi('Substitutions', subsToday.length, 'Assigned to you', 'refresh')}
  </div>
  ${accessCard()}
  <div class="grid g-main">
    ${card(`${icon('clock', 18)} Today's periods`, slots.length ? `<div class="periods">${slots.map(s => { const st = now >= s.s && now < s.e ? 'now' : now >= s.e ? 'past' : ''; return `<div class="period ${st}"><div class="tm"><b>${s.s}</b>${s.e}</div><div><b>${esc(s.sub)}</b> · ${s.sec}${s.substitute ? ` <span class="chip warn">Substitution · for ${esc(staff(s.for ?? '').name.split(' ')[0])}</span>` : ''}${s.coveredBy ? ` <span class="chip info">Covered by ${esc(staff(s.coveredBy).name.split(' ')[0])}</span>` : ''}<div class="tiny faint">Period ${s.pi + 1}</div></div>${st === 'now' ? chip('Now', 'accent') : ''}</div>`; }).join('')}</div>` : empty(dayIdx(t) < 0 ? 'Sunday — no classes' : 'No periods today', 'calendar'))}
    ${card(`${icon('checkCircle', 18)} To do`, tasks.length ? `<div class="list">${tasks.map(([tone, ic, a, b, link]) => `<a class="item" href="#/${link}" style="text-decoration:none"><span class="item-ic ${tone}">${icon(ic, 18)}</span><div class="grow"><div class="t small">${a}</div><div class="s">${b}</div></div>${icon('chev', 16)}</a>`).join('')}</div>` : empty('All caught up', 'checkCircle'))}
  </div>`;
}
// ---------- geo-fenced punch ----------
function punch() {
    const rec = myRec();
    const loc = ui.loc;
    const pol = S.policy.attendance;
    const fences = fencesFor(me());
    const chk = loc ? checkFence(loc) : null;
    const state = !rec?.in ? 'in' : !rec.out ? 'out' : 'done';
    const month = monthKey();
    const [y, m] = month.split('-').map(Number);
    const first = new Date(y, m - 1, 1);
    const days = new Date(y, m, 0).getDate();
    const lead = (first.getDay() + 6) % 7;
    const cells = Array.from({ length: lead }, () => '<div></div>').concat(Array.from({ length: days }, (_, i) => {
        const iso = `${month}-${String(i + 1).padStart(2, '0')}`;
        const v = S.staffAtt[iso]?.[me()];
        return `<div class="d ${v?.status || ''} ${iso === todayISO() ? 'today' : ''} ${new Date(iso + 'T00:00').getDay() === 0 ? 'off' : ''}" title="${iso}: ${v ? ATT_LABEL[v.status] || v.status : '—'}">${i + 1}</div>`;
    }));
    const monthVals = Object.entries(S.staffAtt).filter(([d]) => d.startsWith(month)).map(([, v]) => v[me()]?.status).filter(Boolean);
    const cnt = (k) => monthVals.filter(v => v === k).length;
    return `${pageHead('My attendance', `Punch inside ${fences.map(f => esc(f.name)).join(' or ')} · window ${pol.start}–${pol.halfDay} · late after ${pol.late}`)}
  <div class="grid g-main">
    ${card('', `<div class="punch-wrap">
      ${state === 'done' ? `<button class="punch-btn done" disabled>${icon('checkCircle', 40)}<span>Day complete</span><span class="tiny" style="font-weight:500">${rec.in} – ${rec.out} · ${rec.hours} h</span></button>`
        : `<button class="punch-btn ${state === 'out' ? 'out' : ''}" data-act="punch" data-k="${state}">${icon(state === 'in' ? 'pin' : 'logout', 40)}<span>Punch ${state}</span><span class="tiny" style="font-weight:500">${nowHM()}</span></button>`}
      ${rec?.in ? `<div class="row wrap" style="justify-content:center">${statusChip(rec.status)}${chip(`In ${rec.in}`)}${rec.out ? chip(`Out ${rec.out}`) : ''}${rec.fence ? chip(rec.fence, 'accent') : ''}</div>` : ''}
      <div class="geo-readout">
        <div><b class="${chk ? (chk.inside ? 'ok-t' : 'bad-t') : ''}">${chk ? (chk.inside ? 'Inside' : (chk.edge ?? 0) > 9999 ? ((chk.edge ?? 0) / 1000).toFixed(0) + ' km' : Math.round(chk.edge ?? 0) + ' m') : '—'}</b><span>${chk ? (chk.inside ? esc(chk.fence?.name) : 'outside fence') : 'Fence'}</span></div>
        <div><b class="${chk ? (chk.accOk ? 'ok-t' : 'bad-t') : ''}">${loc ? '±' + Math.round(loc.acc) + ' m' : '—'}</b><span>GPS accuracy (≤${pol.accuracy})</span></div>
        <div><b>${loc ? (loc.sim ? 'Demo' : ago(loc.at)) : '—'}</b><span>${loc?.sim ? 'simulated fix' : 'last fix'}</span></div>
      </div>
      <div class="row wrap" style="justify-content:center"><button class="btn" data-act="getLoc">${icon('target', 16)} Read my location</button>
        ${pol.allowDemoLocation === false && server.on ? '' : `<select class="input" style="width:auto" data-change="simLoc" aria-label="Simulate location"><option value="">Demo: simulate…</option><option value="inside">Inside main campus</option><option value="outside">220 m outside</option><option value="poor">Inside, poor GPS (±120 m)</option></select>`}</div>
      ${ui.reject ? `<div class="notice bad" style="text-align:left;width:100%">${icon('alert', 18)}<div class="grow"><b>Punch rejected.</b> ${esc(ui.reject.reason)}${pol.outside === 'approve' ? `<div style="margin-top:8px"><button class="btn sm" data-act="regularise">${icon('send', 14)} Request regularisation</button></div>` : '<div class="tiny">The school blocks punches outside the fence.</div>'}</div></div>` : ''}
      ${pol.deviceBinding ? `<p class="small" style="margin:0">${S.devices?.[me()] ? `${icon('phone', 14)} Registered phone: <b>${esc(S.devices[me()].label)}</b>${S.devices[me()].id !== deviceId() && !S.devices[me()].id.endsWith('…') ? ` · <a href="#" data-act="devChangeOpen">this is a different phone — ask HR</a>` : ''}` : `<a href="#" data-act="devRegister">${icon('phone', 14)} Register this phone for attendance</a>`}</p>` : ''}
      ${queuedPunches().length ? `<div class="notice">${icon('clock', 16)}<div class="small">${queuedPunches().length} offline punch(es) waiting to be sent.</div></div>` : ''}
      <p class="tiny faint" style="margin:0;max-width:52ch">Location is read only when you punch — never in the background. ${pol.selfie ? 'A selfie is captured with each punch. ' : ''}${pol.deviceBinding ? 'This device is registered to you. ' : ''}Server time is used; device time is ignored.</p>
    </div>`)}
    <div class="stack-lg">
      ${card(`${icon('map', 18)} Fence`, fenceSVG(fences, [], loc), `<span class="tiny faint">${fences[0] ? fences[0].radius + ' m radius' : ''}</span>`)}
      ${card(`${icon('calendar', 18)} ${monthName(month)}`, `<div class="cal">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(d => `<div class="dh">${d}</div>`).join('')}${cells.join('')}</div>
        <div class="legend" style="margin-top:12px"><span><i style="background:var(--line-2)"></i>Present ${cnt('P')}</span><span><i style="background:var(--warn)"></i>Late ${cnt('Late') + cnt('Half')}</span><span><i style="background:var(--info)"></i>Leave ${cnt('L')}</span><span><i style="background:var(--bad)"></i>Absent ${cnt('A')}</span></div>`)}
    </div>
  </div>`;
}
// ---------- class attendance ----------
function attendance() {
    const sec = ctSec();
    const t = todayISO();
    if (!sec)
        return `${pageHead('Class attendance')}${card('', empty('You are not a class teacher, so there is no class register to mark. Your own attendance is under My attendance.', 'checkCircle'))}`;
    const saved = S.att[t]?.[sec];
    const editing = !saved?.submitted || ui.attEdit;
    const marks = attDraft();
    const list = studentsOf(sec);
    const c = (k) => Object.values(marks).filter(v => v === k).length;
    const inFence = myRec()?.in;
    return `${pageHead(`Class ${sec} attendance`, `${fwd(t)} · ${list.length} students · cut-off ${S.policy.attendance.cutoff}`, editing ? `<button class="btn" data-act="allPresent">${icon('checkCircle', 16)} All present</button><button class="btn primary" data-act="submitAtt">${icon('send', 16)} ${saved?.submitted ? 'Submit correction' : 'Submit'}</button>` : `<button class="btn" data-act="editAtt">${icon('pen', 16)} Correct</button>`)}
  ${S.policy.attendance.studentFence && !ui.loc ? `<div class="notice warn">${icon('pin', 18)}<div>Your school requires your device to be inside the fence to submit the register. <a href="#/teacher/punch">Read your location</a> first.</div></div>` : ''}
  ${saved?.submitted && !editing && Date.now() - saved.at > 30 * 60_000 ? `<div class="row"><button class="btn sm" data-act="attFix">${icon('pen', 14)} Request a correction</button></div>` : ''}
  ${saved?.history?.length ? card(`${icon('clock', 16)} Changes after submission`, `<div class="list">${saved.history.map(h => `<div class="item"><div class="grow"><div class="t small">${esc(h.by)} · ${ftime(h.at)}</div><div class="s">${Object.entries(h.changes).map(([sid, [a, b]]) => `${esc(student(sid).name)}: ${a ?? '—'} → ${b}`).join(' · ')} — ${esc(h.reason)}</div></div></div>`).join('')}</div>`) : ''}
  ${saved?.submitted && !ui.attEdit ? `<div class="notice ok">${icon('checkCircle', 18)}<div>Submitted at ${ftime(saved.at)}${saved.late ? ' (after cut-off)' : ''}. Parents of absent students were alerted. Corrections keep the original value in the audit trail.</div></div>` : ''}
  ${card('', `<div class="row between wrap" style="margin-bottom:12px"><div class="row wrap">${chip(`${c('P')} present`, 'ok')}${chip(`${c('A')} absent`, 'bad')}${chip(`${c('T')} late`, 'warn')}${chip(`${c('L')} leave`, 'info')}${c('H') ? chip(`${c('H')} half day`, 'warn') : ''}${c('OD') ? chip(`${c('OD')} on duty`, 'info') : ''}${c('M') ? chip(`${c('M')} medical`, 'info') : ''}</div><span class="tiny faint">${editing ? 'Everyone starts present. Pick a mark, then tap students.' : 'Read-only'}</span></div>
  ${editing ? `<div class="row wrap" style="gap:6px;margin-bottom:12px" role="radiogroup" aria-label="Mark to apply">${TAP_MARKS.map(([k, l]) => `<button class="btn sm ${(ui.attMode || 'A') === k ? 'primary' : ''}" data-act="attMode" data-k="${k}" role="radio" aria-checked="${(ui.attMode || 'A') === k}">${l}</button>`).join('')}</div>` : ''}
  <div class="roll">${list.map(s => `<button class="stu" data-s="${marks[s.id]}" ${editing ? `data-act="cycle" data-id="${s.id}"` : 'disabled'} aria-label="${esc(s.name)}: ${ATT_LABEL[marks[s.id]]}">${avatar(s.name, 32)}<div style="min-width:0"><div class="nm">${esc(s.name)}</div><div class="rl">Roll ${s.roll}${s.route ? ' · ' + s.route + (boardedToday(s.id) === 'boarded' ? ' ✓ bus' : boardedToday(s.id) === 'absent' ? ' · not on bus' : '') : ''}</div></div><span class="mk">${marks[s.id]}</span></button>`).join('')}</div>`)}`;
}
// ---------- my class ----------
function myClass() {
    const sec = ctSec();
    if (!sec)
        return `${pageHead('My class')}${card('', empty('You are not a class teacher of any section.', 'users'))}`;
    const list = studentsOf(sec);
    const pend = S.studentLeaves.filter(l => student(l.sid).sec === sec).sort((a, b) => b.at - a.at);
    const avg = (sid) => { const v = ['pt1', 'hy'].flatMap(e => ['Mathematics', 'Science', 'English', 'Social Science'].map(sub => { const m = markNum(e, sec, sub, sid); return m == null ? null : m / examMax(e); })).filter((x) => x != null); return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length * 100) : null; };
    return `${pageHead(`My class · ${sec}`, `${list.length} students · class-teacher tools`)}
  <div class="grid g-main">
    ${card(`${icon('users', 18)} Students`, `<div class="table-wrap"><table class="table"><thead><tr><th>Student</th><th class="num">Attendance</th><th class="num">Avg score</th><th class="hide-sm">Notes</th><th>Progress card</th></tr></thead><tbody>${list.map(s => { const p = studentAttPct(s.id); const a = avg(s.id); const last3 = studentAttDays(s.id).slice(-3); const streak = last3.length === 3 && last3.every(x => x.v === 'A'); return `<tr><td><div class="row">${avatar(s.name, 30)}<div><b class="small">${esc(s.name)}</b><div class="tiny faint">Roll ${s.roll}</div></div></div></td><td class="num ${p < attendanceMin(sec) ? 'bad-t' : ''}">${p}%</td><td class="num ${a != null && a < 40 ? 'bad-t' : ''}">${a ?? '—'}%</td><td class="hide-sm">${streak ? chip('3 days absent', 'bad') : ''}${s.medical ? chip(s.medical.split('—')[0].trim(), 'info') : ''}${a != null && a < 50 ? chip('Remedial', 'warn') : ''}</td><td><button class="btn sm" data-act="tHpc" data-id="${s.id}">${S.hpc?.[s.id]?.ratings && Object.keys(S.hpc[s.id].ratings).length ? 'Edit' : 'Assess'}</button></td></tr>`; }).join('')}</tbody></table></div>`)}
    <div class="stack-lg">
      ${card(`${icon('calendar', 18)} Leave requests`, pend.length ? `<div class="list">${pend.slice(0, 6).map(l => { const s = student(l.sid); return `<div class="item" style="align-items:flex-start"><div class="grow"><div class="t small">${esc(s.name)}</div><div class="s">${fdate(l.from)}${l.to !== l.from ? '–' + fdate(l.to) : ''} · “${esc(l.reason)}”</div>${l.status === 'pending' ? `<div class="row" style="margin-top:8px"><button class="btn sm ok" data-act="sleave" data-id="${l.id}" data-ok="1">Approve</button><button class="btn sm danger" data-act="sleave" data-id="${l.id}" data-ok="0">Reject</button></div>` : ''}</div>${statusChip(l.status)}</div>`; }).join('')}</div>` : empty('No requests', 'calendar'))}
      ${teacherPtmCard()}
    </div>
  </div>`;
}
// ---------- Holistic Progress Card (class teacher) ----------
const LEVELS = ['Beginner', 'Developing', 'Proficient', 'Advanced'];
function hpcModal(sid) {
    const st = student(sid);
    const h = S.hpc?.[sid];
    openModal(`${modalHead(`Holistic Progress Card · ${st.name}`, 'NEP 2020 · teacher assessment across five domains')}
  <form class="stack" data-form="tHpcSave"><input type="hidden" name="sid" value="${sid}">
    <div class="list">${HPC_DOMAINS.map((d, i) => `<div class="item"><span class="grow small">${d}</span><select class="input sm" style="width:150px" name="d${i}">${LEVELS.map(l => `<option ${h?.ratings[d] === l ? 'selected' : ''}>${l}</option>`).join('')}</select></div>`).join('')}</div>
    <label class="field">Teacher's note<textarea class="input" name="note" maxlength="600" placeholder="Strengths, interests and next steps">${esc(h?.teacherNote ?? '')}</textarea></label>
    ${h?.self ? `<div class="notice">${icon('user', 16)}<div class="small"><b>Student's reflection:</b> ${esc(h.self)}</div></div>` : ''}
    ${h?.parent ? `<div class="notice">${icon('heart', 16)}<div class="small"><b>Parent's input:</b> ${esc(h.parent)}</div></div>` : ''}
    <div class="modal-foot"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn primary">Save</button></div>
  </form>`, 'wide');
}
// ---------- homework ----------
function homework() {
    const mine = S.homework.filter(h => h.by === me());
    return `${pageHead('Homework', 'Assign to a section; students and parents are notified and the daily load cap is checked.')}
  <div class="grid g-main">
    ${card(`${icon('book', 18)} My assignments`, mine.length ? `<div class="list">${mine.map(h => { const n = h.to?.length || studentsOf(h.sec).length, sub = Object.keys(h.subs).length, ungraded = Object.values(h.subs).filter(x => x.grade == null).length; return `<div class="item" style="align-items:flex-start"><span class="item-ic">${icon('book', 18)}</span><div class="grow"><div class="t small">${esc(h.title)}</div><div class="s">${h.sec} · ${esc(h.subject)} · due ${fwd(h.due)} · max ${h.max}</div><div class="row" style="margin-top:8px">${progress(sub / n * 100)}<span class="tiny mono">${sub}/${n}</span></div></div><button class="btn sm" data-act="review" data-id="${h.id}">${ungraded ? `Review (${ungraded})` : 'View'}</button></div>`; }).join('')}</div>` : empty('No homework yet'))}
    <div class="stack-lg">${assignCard()}${homeworkToIaCard()}</div>
  </div>`;
}
function reviewModal(id) {
    const h = S.homework.find(x => x.id === id);
    if (!h)
        return;
    const list = studentsOf(h.sec).filter(s => !h.to?.length || h.to.includes(s.id));
    openModal(`${modalHead(h.title, `${h.sec} · ${h.subject} · due ${fwd(h.due)}`)}
    <form data-form="grade" class="stack"><input type="hidden" name="hw" value="${h.id}"><div class="table-wrap"><table class="table"><thead><tr><th>Student</th><th>Submission</th><th class="num">Grade /${h.max}</th><th></th></tr></thead><tbody>
    ${list.map(s => { const x = h.subs[s.id]; return `<tr><td class="small"><b>${esc(s.name)}</b></td><td class="small">${x ? `${chip(x.late ? 'Late' : 'Submitted', x.late ? 'warn' : 'ok')} <span class="faint tiny">${ago(x.at)}${x.file ? ' · ' + esc(x.file) : ''}</span>${x.text ? `<div class="tiny muted">${esc(x.text)}</div>` : ''}` : chip('Not submitted')}</td><td class="num">${x ? (h.rubric?.length ? `<b>${x.grade ?? '—'}</b>` : `<input class="input sm" style="width:72px;text-align:right" type="number" min="0" max="${h.max}" name="g_${s.id}" value="${x.grade ?? ''}">`) : '—'}</td><td>${x ? `<button type="button" class="btn sm" data-act="lsOpenReturn" data-id="${h.id}" data-k="${s.id}">${x.returnedAt ? 'Returned' : 'Return'}</button>` : ''}</td></tr>`; }).join('')}
    </tbody></table></div><div class="modal-foot"><button type="button" class="btn" data-act="close">Close</button><button class="btn primary">${icon('check', 16)} Save grades</button></div></form>`, 'wide');
}
// ---------- marks entry ----------
function marks() {
    const ex = S.exams.find(e => e.id === (ui.mExam || 'pt2')) || S.exams[0];
    const opts = markClasses(ex.id);
    if (!opts.length)
        return `${pageHead('Marks entry', ex.name)}${card('', empty('You have no classes with students for this exam.', 'award'))}`;
    const pick = opts.find(c => `${c.sec}|${c.sub}` === ui.mSec) || opts.find(c => S.marks[ex.id][c.sec][c.sub].status !== 'locked') || opts[0];
    const sec = pick.sec, sub = pick.sub;
    const m = S.marks[ex.id][sec][sub];
    const locked = ['submitted', 'verified', 'locked'].includes(m.status);
    const key = `${ex.id}|${sec}|${sub}`;
    ui.mDraft ||= {};
    ui.mDraft[key] ||= { ...m.entries };
    const draft = ui.mDraft[key];
    const list = studentsOf(sec).filter(s => takes(s.id, sub)); // electives: only students who chose the subject
    const vals = Object.values(m.entries).filter(v => v !== 'AB' && v !== '').map(Number);
    return `${pageHead('Marks entry', `${ex.name} · max ${ex.max} · ${sub}`, `<select class="input" style="width:auto" data-change="mExam">${S.exams.map(e => `<option value="${e.id}" ${e.id === ex.id ? 'selected' : ''}>${e.name}</option>`).join('')}</select>`)}
  <div class="row wrap">${opts.map(c => { const st = S.marks[ex.id][c.sec][c.sub].status; const on = c.sec === sec && c.sub === sub; return `<button class="btn sm ${on ? 'primary' : ''}" data-act="ui" data-k="mSec" data-v="${c.sec}|${esc(c.sub)}">${c.sec} · ${esc(c.sub)} ${st === 'locked' ? icon('lock', 12) : ''}</button>`; }).join('')}</div>
  ${m.status === 'locked' ? `<div class="notice ok">${icon('lock', 18)}<div>Locked by ${esc(m.lockedBy ?? 'the exam cell')}. Families see them once the results are published. To change them, ask for an unlock (reason required).</div></div>` : m.status === 'verified' ? `<div class="notice">${icon('check', 18)}<div>Verified by ${esc(m.verifiedBy ?? 'the head of department')}; waiting for the exam controller to lock.</div></div>` : m.status === 'submitted' ? `<div class="notice">${icon('clock', 18)}<div>Submitted; waiting for the head of department to verify.</div></div>` : `<div class="notice">${icon('info', 18)}<div>${m.returned ? `<b>Sent back:</b> ${esc(m.returned)}<br>` : ''}Enter 0–${ex.max}, or <b>AB</b> for absent. <b>Save draft</b> keeps marks private; <b>Submit</b> sends them to the head of department, then the exam controller locks them.</div></div>`}
  <div class="grid g-main">
    ${card(`${icon('pen', 18)} ${sec} · ${list.length} students`, `<div class="table-wrap"><table class="table"><thead><tr><th>Roll</th><th>Student</th><th class="num">Marks /${ex.max}</th><th class="num hide-sm">%</th></tr></thead><tbody>
      ${list.map(s => { const v = locked ? m.entries[s.id] : draft[s.id]; const pct = v === 'AB' || v === '' || v == null ? '' : Math.round(v / ex.max * 100); return `<tr><td class="mono small">${s.roll}</td><td class="small"><b>${esc(s.name)}</b></td><td class="num">${locked ? `<b>${v ?? '—'}</b>` : `<input class="input sm mono" style="width:80px;text-align:right" inputmode="numeric" value="${v ?? ''}" data-input="markIn" data-k="${key}" data-id="${s.id}" data-max="${ex.max}" aria-label="Marks for ${esc(s.name)}">`}</td><td class="num hide-sm faint" id="pct_${s.id}">${pct !== '' ? pct + '%' : ''}</td></tr>`; }).join('')}
    </tbody></table></div>${locked ? '' : `<div class="row wrap" style="margin-top:14px"><label class="btn ghost">${icon('install', 16)} Fill from CSV<input type="file" accept=".csv,text/csv" hidden data-change="marksCsv" data-k="${key}"></label><button class="btn" data-act="saveMarks" data-lock="0">${icon('file', 16)} Save draft</button><button class="btn primary" data-act="saveMarks" data-lock="1">${icon('send', 16)} Submit for verification</button></div>`}`)}
    ${card(`${icon('chart', 18)} Distribution`, locked && vals.length ? `${bars([['0–39%', 0, .4], ['40–59%', .4, .6], ['60–79%', .6, .8], ['80–100%', .8, 1.01]].map(([l, a, b]) => ({ label: l, value: vals.filter(v => v / ex.max >= a && v / ex.max < b).length, tone: a === 0 ? 'bad' : '' })), { fmt: v => String(v) })}<dl class="kv" style="margin-top:12px"><dt>Average</dt><dd>${(vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1)} / ${ex.max}</dd><dt>Highest</dt><dd>${Math.max(...vals)}</dd><dt>Below 40%</dt><dd>${vals.filter(v => v / ex.max < .4).length}</dd></dl>` : empty('Distribution appears after marks are locked', 'chart'))}
  </div>`;
}
// ---------- timetable ----------
function timetableView() {
    const di0 = dayIdx(todayISO()), now = nowHM();
    return `${pageHead('My timetable', `${self().name} · ${mySections().join(', ')}`)}
  ${card('', `<div class="table-wrap"><table class="tt"><thead><tr><th></th>${PERIODS.map((p, i) => `<th>P${i + 1}<div class="tiny faint" style="text-transform:none;font-weight:500">${p.s}</div></th>`).join('')}</tr></thead><tbody>
  ${DAYS.map((d, di) => `<tr><th>${d}</th>${PERIODS.map((p, pi) => { const sec = SECTIONS.find(s => { const sub = subjectAt(s, di, pi); return sub && teacherFor(s, sub) === me(); }); const cur = di === di0 && now >= p.s && now < p.e; return sec ? `<td class="${cur ? 'now' : ''}"><b>${sec}</b><span>${esc(subjectAt(sec, di, pi))}</span></td>` : `<td style="opacity:.35"><span>Free</span></td>`; }).join('')}</tr>`).join('')}
  </tbody></table></div>`)}`;
}
// ---------- HR self-service ----------
function hr() {
    const st = self();
    const t = ui.thr || 'leave';
    const mine = S.leaves.filter(l => l.staffId === me()).sort((a, b) => b.at - a.at);
    const slips = Object.entries(S.payroll).filter(([, p]) => p.status === 'locked' && p.slips[me()]).map(([m, p]) => p.slips[me()]).sort((a, b) => b.month.localeCompare(a.month));
    return `${pageHead('Leave & payslips', `${esc(st.desig)} · ${esc(st.qual || '')} · UAN ${esc(st.uan)}`, tabs('thr', [['leave', 'Leave'], ['pay', 'Payslips'], ['tax', 'Tax'], ['claims', 'Claims & exit']], t))}
  ${t === 'tax' ? selfTax() : t === 'claims' ? selfClaims() : ''}
  ${t === 'tax' || t === 'claims' ? '' : t === 'leave' ? `<div class="grid g3">${Object.entries(st.leave).filter(([, v]) => v.total > 0).map(([k, v]) => `<div class="card kpi"><div class="kpi-top"><span class="kpi-ic">${icon('calendar', 18)}</span><span class="label">${esc(LEAVE_RULES[k]?.name ?? k)}</span></div><div class="value">${v.bal}<span class="faint" style="font-size:15px"> / ${v.total}</span></div>${progress(v.bal / v.total * 100)}</div>`).join('')}</div>
  <div class="grid g-main">
    ${card(`${icon('clock', 18)} My requests`, mine.length ? `<div class="list">${mine.map(l => `<div class="item"><span class="item-ic">${icon('calendar', 16)}</span><div class="grow"><div class="t small">${l.type} · ${fdate(l.from)}${l.to !== l.from ? '–' + fdate(l.to) : ''} (${l.days} day(s))</div><div class="s">${esc(l.reason)}${l.decidedBy ? ' · by ' + esc(l.decidedBy) : ''}${l.lop ? ` · ${l.lop} day(s) LOP` : ''}</div></div>${(chainChip(l.id) || statusChip(l.status))}</div>`).join('')}</div>` : empty('No requests'))}
    ${card(`${icon('plus', 18)} Apply for leave`, `<form class="stack" data-form="applyLeave"><label class="field">Type<select class="input" name="type">${leaveOptions(st)}</select></label>
      <div class="form-grid"><label class="field">From<input class="input" type="date" name="from" min="${todayISO()}" value="${addDays(todayISO(), 1)}" required></label><label class="field">To<input class="input" type="date" name="to" min="${todayISO()}" value="${addDays(todayISO(), 1)}" required></label></div>
      <label class="check-row"><input type="checkbox" class="check" name="half"> Half day (one date only)</label>
      <label class="field">Reason<input class="input" name="reason" required placeholder="Short reason"></label>
      <p class="tiny faint" style="margin:0">On approval, your periods are covered automatically by the substitution engine and the balance is debited. Leave beyond balance becomes loss of pay.</p>
      <button class="btn primary" type="submit">${icon('send', 16)} Submit request</button></form>`)}
  </div>` : card(`${icon('file', 18)} Payslips`, slips.length ? `<div class="list">${slips.map(x => `<div class="item"><span class="item-ic ok">${icon('rupee', 18)}</span><div class="grow"><div class="t">${monthName(x.month)}</div><div class="s">Gross ${inr(x.gross)} · deductions ${inr(x.ded)} · paid days ${x.paid}/${x.wd}</div></div><b class="mono">${inr(x.net)}</b><button class="btn sm" data-act="slip" data-m="${x.month}">View</button></div>`).join('')}</div>` : empty('No payslips published yet'))}`;
}
function startPunch(kind) {
    if (!ui.loc) {
        toast('Read your location first (or pick a demo location).', 'info');
        return;
    }
    if (!ui.loc.sim && Date.now() - ui.loc.at > 120000) {
        toast('Your location fix is old — read it again.', 'info');
        return;
    }
    if (!checkFence(ui.loc).ok) {
        void finishPunch(kind);
        return;
    } // reject before asking for a selfie
    if (S.policy.attendance.selfie) {
        openModal(`${modalHead(`Punch ${kind} — selfie`, 'The school requires a selfie with each punch. It is kept for 90 days, then deleted.')}
      <form class="stack" data-form="confirmPunch"><input type="hidden" name="kind" value="${kind}">
      <label class="field">Take a selfie<input class="input" type="file" name="selfie" accept="image/*" capture="user"></label>
      <div class="notice">${icon('info', 18)}<div class="tiny">On a phone this opens the front camera. On desktop you may skip it in this demo.</div></div>
      <div class="modal-foot"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn primary">${icon('pin', 16)} Confirm punch ${kind}</button></div></form>`);
    }
    else
        void finishPunch(kind);
}
/** Punches with this phone's ID and (on the server) a stored selfie. Offline on the server: kept and sent later. */
async function finishPunch(kind, selfie) {
    let selfieId;
    if (selfie && server.on && navigator.onLine) {
        try {
            selfieId = await uploadSelfie(selfie);
        }
        catch (e) {
            toast(`Selfie not saved: ${esc(errMsg(e))}`, 'bad');
            return;
        }
    }
    const loc = { ...ui.loc, selfie: !!selfie, selfieId, device: deviceId() };
    if (server.on && !navigator.onLine) {
        queuePunch(kind, loc);
        toast(`<strong>Punch ${kind} saved on this phone</strong><div class="tiny muted">No connection. It is sent with the time you punched when you are back online, and HR reviews offline punches.</div>`, 'info', 7000);
        return;
    }
    const res = A.punch(kind, loc);
    if (res.ok) {
        ui.reject = null;
        toastEvent(res.ev, `Punched ${kind} · ${res.status ? ATT_LABEL[res.status] : ''}`);
        return;
    }
    if (res.needDevice) {
        deviceModal(res.needDevice);
        return;
    }
    ui.reject = { reason: res.reason, dist: Math.round(res.edge || 0) };
    rerender();
    toast(esc(res.reason), 'bad');
}
/** Registers this phone (with the location notice) or asks HR to approve a new one. */
function deviceModal(mode) {
    const cur = S.devices?.[me()];
    openModal(mode === 'register'
        ? `${modalHead('Register this phone for attendance', 'Punches are accepted only from your registered phone')}<form class="stack" data-form="devReg">
        <div class="notice">${icon('shield', 18)}<div class="small"><b>Location notice.</b> When you punch, the app reads this phone's location once and checks it against the school fence. It never tracks you in the background. Punch locations are visible only to HR approvers and kept ${S.policy.attendance.keepCoordsDays ?? 365} days; selfies ${S.policy.attendance.keepSelfieDays ?? 90} days. You can ask HR for a correction at any time.</div></div>
        <label class="field">Name for this phone<input class="input" name="label" value="${esc(deviceLabel())}" maxlength="40" required></label>
        <label class="check-row"><input type="checkbox" class="check" name="consent" value="1" required> I have read the notice and agree to location checks when I punch</label>
        <div class="modal-foot"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn primary">${icon('check', 16)} Register this phone</button></div></form>`
        : `${modalHead('Use a new phone', cur ? `Your registered phone is ${esc(cur.label)}` : '')}<form class="stack" data-form="devChange">
        <label class="field">Name for this phone<input class="input" name="label" value="${esc(deviceLabel())}" maxlength="40" required></label>
        <label class="field">Why are you changing?<input class="input" name="reason" required placeholder="e.g. Old phone lost / replaced" maxlength="200"></label>
        <p class="tiny faint" style="margin:0">HR approves the change. Until then, punch from your registered phone or ask for a regularisation.</p>
        <div class="modal-foot"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn primary">${icon('send', 16)} Ask HR</button></div></form>`);
}
/** Ask the coordinator to change marks after the 30-minute window. */
function attFixModal() {
    const sec = ctSec();
    const day = S.att[todayISO()]?.[sec];
    if (!day)
        return;
    const opts = (cur) => `<option value="">No change (${cur})</option>${['P', ...TAP_MARKS.map(x => x[0])].filter(k => k !== cur).map(k => `<option value="${k}">${ATT_LABEL[k]}</option>`).join('')}`;
    openModal(`${modalHead(`Correct ${sec} · today`, 'The coordinator approves; the original marks stay in the history')}<form class="stack" data-form="attFixSave">
    <div class="list">${studentsOf(sec).map(s => `<div class="item"><div class="grow small">${esc(s.name)}</div><select class="input sm" style="width:auto" name="m_${s.id}">${opts(day.marks[s.id])}</select></div>`).join('')}</div>
    <label class="field">Reason<input class="input" name="reason" required placeholder="e.g. Arrived after the register was taken"></label>
    <div class="modal-foot"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn primary">${icon('send', 16)} Send for approval</button></div></form>`, 'wide');
}
function simulate(kind) {
    const f = S.fences.filter(x => x.active)[0];
    if (!f)
        return;
    const dLat = (m) => m / 110540;
    const pos = { inside: [f.lat + dLat(f.radius * .3), f.lng, 12], outside: [f.lat + dLat(f.radius + 220), f.lng, 14], poor: [f.lat - dLat(f.radius * .2), f.lng, 120] }[kind];
    ui.loc = { lat: pos[0], lng: pos[1], acc: pos[2], sim: true, at: Date.now() };
    ui.reject = null;
    rerender();
}
const portal = {
    id: 'teacher', label: 'Teacher', icon: 'users',
    counts: () => ({ attendance: !ctSec() || S.att[todayISO()]?.[ctSec()]?.submitted ? 0 : 1, approvals: myQueue().length + otherRequests().length }),
    nav: [
        { id: 'day', label: 'My day', short: 'Today', icon: 'home', view: day },
        { id: 'punch', label: 'My attendance', short: 'Punch', icon: 'pin', view: punch, module: 'attendance' },
        { id: 'attendance', label: 'Class attendance', short: 'Class', icon: 'checkCircle', view: attendance, module: 'attendance', perm: 'attendance:create' },
        { id: 'marks', label: 'Marks entry', short: 'Marks', icon: 'award', view: marks, module: 'exams', perm: 'exams:edit' },
        { id: 'ia', label: 'Internal marks', icon: 'award', view: teacherIa, module: 'exams', group: 'Teaching', perm: 'exams:edit' },
        { id: 'verify', label: 'Verify marks', icon: 'check', view: teacherVerify, module: 'exams', group: 'Teaching', perm: 'exams:edit' },
        { id: 'remarks', label: 'Report remarks', icon: 'pen', view: teacherRemarks, module: 'exams', group: 'Teaching', perm: 'attendance:approve' },
        { id: 'promotion', label: 'Promotion', icon: 'award', view: teacherPromotion, group: 'Teaching', perm: 'attendance:approve' },
        { id: 'class', label: 'My class', icon: 'users', view: myClass, group: 'Teaching', perm: 'attendance:approve' },
        { id: 'lessons', label: 'Lessons', icon: 'book', view: teacherLessons, module: 'academics', group: 'Teaching' },
        { id: 'homework', label: 'Homework', icon: 'book', view: homework, module: 'homework', group: 'Teaching', perm: 'homework:create' },
        { id: 'timetable', label: 'Timetable', icon: 'calendar', view: timetableView, module: 'academics', group: 'Teaching' },
        { id: 'calendar', label: 'Calendar', icon: 'calendar', view: () => calendarView('staff') },
        { id: 'hr', label: 'Leave & payslips', icon: 'briefcase', view: hr, module: 'hrms', group: 'Me' },
        { id: 'approvals', label: 'Approvals', icon: 'inbox', view: () => approvalsInbox('Student leave for your class, and leave and regularisations from your department if you head it.') },
        { id: 'parents', label: 'Parent messages', short: 'Parents', icon: 'send', view: () => teacherParents(), module: 'communication' },
        { id: 'notices', label: 'Notices', icon: 'megaphone', view: () => `${pageHead('Notices', 'Circulars for staff and your class')}${noticesView('teacher')}`, module: 'communication', group: 'Me' },
        { id: 'idcard', label: 'My ID card', short: 'ID card', icon: 'file', view: () => `${pageHead('My ID card', 'Your school identity card')}${idCardPanel('staff', me(), 'My identity card')}`, group: 'Me' },
        { id: 'gate', label: 'Visitors', icon: 'door', view: myVisitors, group: 'Me' },
    ],
    actions: guarded({
        visDec: admActions.visDec, bpIa: packActions.bpIa, bpIaLock: packActions.bpIaLock, yeDecide: promoActions.yeDecide, yeConfirm: promoActions.yeConfirm,
        exVerify: examActions.exVerify, exReturn: examActions.exReturn, exSheet: examActions.exSheet, exRemark: examActions.exRemark, exSuggest: examActions.exSuggest, exRemSubmit: examActions.exRemSubmit,
        ...lessonActions,
        pyDecl: hrActions.pyDecl, pyProofUp: hrActions.pyProofUp, pyClaimNew: hrActions.pyClaimNew, pyResign: hrActions.pyResign, pyLetters: hrActions.pyLetters,
        marksCsv: async (d, el) => {
            const f = el.files?.[0];
            if (!f)
                return;
            const [ex, sec, sub] = (d.k || '').split('|');
            const max = S.exams.find(e => e.id === ex)?.max ?? 100;
            const lines = (await f.text()).split(/\r?\n/).map(l => l.split(',').map(c => c.trim().replace(/^"|"$/g, ''))).filter(r => r.length >= 2 && r[0]);
            const draft = (ui.mDraft ||= {})[d.k || ''] ||= {};
            let n = 0;
            const bad = [];
            lines.forEach(([key, val]) => { const s = studentsOf(sec).find(x => x.adm === key || String(x.roll) === key); if (!s || !takes(s.id, sub))
                return; const v = val.toUpperCase() === 'AB' ? 'AB' : Number(val); if (v !== 'AB' && !(v >= 0 && v <= max)) {
                bad.push(`${s.name}: ${val}`);
                return;
            } draft[s.id] = v; n++; });
            el.value = '';
            rerender();
            toast(`${n} mark(s) filled from the file${bad.length ? `; ${bad.length} out of range: ${esc(bad.slice(0, 3).join(', '))}` : ''}. Check and save.`, bad.length ? 'bad' : 'ok', 6000);
        },
        tHpc: (d) => hpcModal(d.id || ''),
        tHpcSave: (fd) => { const ratings = Object.fromEntries(HPC_DOMAINS.map((d, i) => [d, fd[`d${i}`]])); const r = B.saveHpc(fd.sid, 'teacher', { ratings, note: fd.note }); if (r.error)
            toast(esc(r.error), 'bad');
        else {
            closeModal();
            toastEvent(r.ev);
        } },
        getLoc: () => {
            if (!navigator.geolocation)
                return toast('Geolocation is not available here.', 'bad');
            toast('Reading GPS…', 'info', 1800);
            navigator.geolocation.getCurrentPosition(p => { ui.loc = { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy, sim: false, at: Date.now() }; ui.reject = null; rerender(); }, err => toast(`Location unavailable: ${esc(err.message)}. Use a demo location instead.`, 'bad', 5000), { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
        },
        simLoc: (d, el) => el.value && simulate(el.value),
        punch: d => startPunch(d.k),
        confirmPunch: (fd, f) => { const file = f.querySelector("input[type=file]")?.files?.[0]; closeModal(); finishPunch(fd.kind, file); },
        devRegister: () => deviceModal('register'),
        devChangeOpen: () => deviceModal('change'),
        devReg: (fd) => { const r = T.registerDevice(deviceId(), fd.label, fd.consent === '1'); if (r.error)
            toast(esc(r.error), 'bad');
        else {
            closeModal();
            toastEvent(r.ev);
        } },
        devChange: (fd) => { const r = T.requestDeviceChange(deviceId(), fd.label, fd.reason); if (r.error)
            toast(esc(r.error), 'bad');
        else {
            closeModal();
            toastEvent(r.ev);
        } },
        regularise: () => openModal(`${modalHead('Request regularisation', 'Goes to HOD → HR with your location and note')}<form class="stack" data-form="sendReg"><label class="field">Reason<input class="input" name="note" required autofocus placeholder="e.g. On exam duty at the external centre"></label><label class="field">Actual arrival time<input class="input" type="time" name="time" value="${nowHM()}"></label><div class="modal-foot"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn primary">${icon('send', 16)} Send</button></div></form>`),
        sendReg: fd => { closeModal(); toastEvent(A.requestRegularisation({ note: fd.note, time: fd.time, dist: ui.reject?.dist })); ui.reject = null; },
        cycle: d => { const m = attDraft(); const mode = (ui.attMode || 'A'); m[d.id] = m[d.id] === mode ? 'P' : mode; rerender(); },
        attMode: d => { ui.attMode = d.k; rerender(); },
        attFix: () => attFixModal(),
        attFixSave: (fd) => { const changes = {}; Object.entries(fd).forEach(([k, v]) => { if (k.startsWith('m_') && v)
            changes[k.slice(2)] = v; }); const r = T.requestCorrection(todayISO(), ctSec(), changes, fd.reason); if (r.error)
            toast(esc(r.error), 'bad');
        else {
            closeModal();
            toastEvent(r.ev);
        } },
        allPresent: () => { const m = attDraft(); Object.keys(m).forEach(k => { if (m[k] !== 'L')
            m[k] = 'P'; }); rerender(); },
        submitAtt: () => { const r = A.submitStudentAttendance(ctSec(), attDraft(), { loc: ui.loc ? { ...ui.loc, device: deviceId() } : undefined }); if ('error' in r) {
            toast(esc(r.error), 'bad', 6000);
            return;
        } ui.attEdit = false; toastEvent(r); },
        editAtt: () => { ui.attEdit = true; ui.attDraft = null; rerender(); },
        sleave: d => decideRef(d.id, d.ok === '1'),
        assign: (fd, f) => { const [sec, subject] = String(fd.pair || '').split('|'); if (!sec || !subject)
            return toast('Choose a class and subject.', 'bad'); toastEvent(A.assignHomework({ ...fd, sec, subject })); f.reset(); },
        review: d => reviewModal(d.id),
        grade: fd => { const grades = {}; Object.entries(fd).forEach(([k, v]) => { if (k.startsWith('g_'))
            grades[k.slice(2)] = v === '' ? '' : Number(v); }); closeModal(); toastEvent(A.gradeHomework(fd.hw, grades)); },
        mExam: (d, el) => { ui.mExam = el.value; rerender(); },
        markIn: (d, el) => {
            let v = el.value.trim().toUpperCase();
            const max = Number(d.max);
            const ok = v === '' || v === 'AB' || (/^\d+(\.\d)?$/.test(v) && Number(v) <= max);
            el.style.borderColor = ok ? '' : 'var(--bad)';
            if (ok) {
                ui.mDraft[d.k][d.id] = v === '' ? '' : v === 'AB' ? 'AB' : Number(v);
                const p = document.getElementById('pct_' + d.id);
                if (p)
                    p.textContent = v && v !== 'AB' ? Math.round(Number(v) / max * 100) + '%' : '';
            }
        },
        saveMarks: async (d) => {
            const ex = ui.mExam || 'pt2';
            const opts = markClasses(ex);
            const pick = opts.find(c => `${c.sec}|${c.sub}` === ui.mSec) || opts.find(c => S.marks[ex][c.sec][c.sub].status !== 'locked') || opts[0];
            if (!pick)
                return;
            const sec = pick.sec, sub = pick.sub;
            const key = `${ex}|${sec}|${sub}`;
            const draft = ui.mDraft?.[key];
            if (!draft)
                return toast('Open the marks sheet first.', 'info');
            const lock = d.lock === '1';
            const missing = studentsOf(sec).filter(s => takes(s.id, sub) && (draft[s.id] === '' || draft[s.id] == null));
            if (lock && missing.length)
                return toast(`${missing.length} student(s) have no marks. Enter a score or AB.`, 'bad');
            if (lock && !await ask(`Submit ${sec} ${sub} marks?`, 'The head of department verifies them, then the exam controller locks them. You can’t edit them unless they are sent back.', { ok: 'Submit' }))
                return;
            try {
                toastEvent(A.saveMarks(ex, sec, sub, draft, lock));
            }
            catch (e) {
                return toast(esc(e.message), 'bad');
            }
        },
        applyLeave: (fd, f) => { const r = A.applyStaffLeave(fd); if ('error' in r)
            return toast(esc(r.error), 'bad', 6000); toastEvent(r); f.reset(); },
        ...approvalActions, ...comActions,
        slip: d => payslipModal(S.payroll[d.m].slips[me()]),
        ack: d => toastEvent(A.ackCircular(d.id)),
    }, {
        attMode: ['attendance', 'create'], attFix: ['attendance', 'create'], attFixSave: ['attendance', 'create'], devReg: ['attendance', 'view'], devChange: ['attendance', 'view'],
        cycle: ['attendance', 'create'], allPresent: ['attendance', 'create'], submitAtt: ['attendance', 'create'], editAtt: ['attendance', 'edit'],
        sleave: ['attendance', 'approve'], tHpc: ['attendance', 'approve'], tHpcSave: ['attendance', 'approve'], assign: ['homework', 'create'], review: ['homework', 'edit'], grade: ['homework', 'edit'], saveMarks: ['exams', 'edit'],
    }),
};
export default portal;
