// Student portal — today, homework, results, attendance, library.
import { approvedRemark } from '../exams.js';
import { studentHwExtra, studentLearning, lessonActions } from './lessonui.js';
import { LB } from '../library.js';
import { holidayNotice, calendarView } from './acadui.js';
import { isWorkingDay, periodsFor } from '../store.js';
import { me as myId, attendanceMin } from '../store.js';
import { S, A, SUBJECTS, todayISO, nowHM, dayIdx, student, staff, subjectAt, teacherFor, studentAttPct, studentAttDays, markOf, markNum, examMax, gradeOf, monthKey, ATT_LABEL } from '../store.js';
import { ui, icon, esc, fdate, fwd, ago, chip, statusChip, kpi, card, pageHead, tabs, empty, toast, toastEvent, openModal, closeModal, modalHead, line, donut, monthName } from '../ui.js';
import { noticesView, timetable, idCardPanel } from './shared.js';
import { heldCard, printCardButton, hpcInputCard, certificatesCard, hostelCard, familyActions } from './family.js';
const self = () => student(myId());
export const myHomework = (sid) => S.homework.filter(h => h.sec === student(sid).sec && (!h.to?.length || h.to.includes(sid))).sort((a, b) => (a.ext?.[sid] ?? a.due).localeCompare(b.ext?.[sid] ?? b.due));
export function examPct(sid, examId) {
    const s = student(sid);
    const v = SUBJECTS.map(sub => markNum(examId, s.sec, sub, sid)).filter((x) => x != null);
    return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / (v.length * examMax(examId)) * 1000) / 10 : null;
}
export function reportCard(sid) {
    const s = student(sid);
    const rows = SUBJECTS.map(sub => {
        const cells = S.exams.map(e => { const v = markOf(e.id, s.sec, sub, sid); return { v, pct: typeof v === 'number' ? v / e.max * 100 : null, max: e.max }; });
        const ps = cells.map(c => c.pct).filter((x) => x != null);
        const avg = ps.length ? Math.round(ps.reduce((a, b) => a + b, 0) / ps.length) : null;
        return { sub, cells, avg, grade: avg != null ? gradeOf(avg, s.sec) : '—', teacher: staff(teacherFor(s.sec, sub))?.name };
    });
    return `<div class="table-wrap"><table class="table"><thead><tr><th>Subject</th>${S.exams.map(e => `<th class="num">${e.short}<div class="tiny faint" style="text-transform:none">/${e.max}</div></th>`).join('')}<th class="num">Avg</th><th>Grade</th></tr></thead><tbody>
    ${rows.map(r => `<tr><td><b class="small">${r.sub}</b><div class="tiny faint">${esc(r.teacher || '')}</div></td>${r.cells.map(c => `<td class="num ${c.pct != null && c.pct < 40 ? 'bad-t' : ''}">${c.v == null ? '<span class="faint">—</span>' : c.v}</td>`).join('')}<td class="num"><b>${r.avg ?? '—'}${r.avg != null ? '%' : ''}</b></td><td>${r.avg != null ? chip(r.grade, r.avg >= 81 ? 'ok' : r.avg >= 51 ? 'info' : r.avg >= 33 ? 'warn' : 'bad') : '—'}</td></tr>`).join('')}
  </tbody></table></div>`;
}
export function remark(sid) {
    const s = student(sid);
    const first = s.name.split(' ')[0];
    const subs = SUBJECTS.map(sub => { const v = ['pt1', 'hy', 'pt2'].map(e => { const m = markNum(e, s.sec, sub, sid); return m == null ? null : m / examMax(e); }).filter((x) => x != null); return { sub, avg: v.length ? v.reduce((a, b) => a + b, 0) / v.length : -1 }; }).filter(x => x.avg >= 0).sort((a, b) => b.avg - a.avg);
    if (!subs.length)
        return '';
    const best = subs.slice(0, 2).map(x => x.sub).join(' and '), weak = subs[subs.length - 1];
    return `${first} is doing well in ${best}. ${weak.avg < .6 ? `Regular practice in ${weak.sub} will help lift the overall score.` : `Keep up the steady effort across subjects.`} Attendance this term is ${studentAttPct(sid)}%.`;
}
export function attCalendar(sid) {
    const month = monthKey();
    const [y, m] = month.split('-').map(Number);
    const lead = (+new Date(y, m - 1, 1).getDay() + 6) % 7, days = new Date(y, m, 0).getDate();
    const map = Object.fromEntries(studentAttDays(sid).map(x => [x.date, x.v]));
    return `<div class="cal">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(d => `<div class="dh">${d}</div>`).join('')}${'<div></div>'.repeat(lead)}${Array.from({ length: days }, (_, i) => { const iso = `${month}-${String(i + 1).padStart(2, '0')}`; const v = map[iso]; return `<div class="d ${v || ''} ${iso === todayISO() ? 'today' : ''} ${new Date(iso + 'T00:00').getDay() === 0 ? 'off' : ''}" title="${iso}: ${v ? ATT_LABEL[v] : '—'}">${i + 1}</div>`; }).join('')}</div>
  <div class="legend" style="margin-top:12px"><span><i style="background:var(--line-2)"></i>Present</span><span><i style="background:var(--warn)"></i>Late</span><span><i style="background:var(--info)"></i>Leave</span><span><i style="background:var(--bad)"></i>Absent</span></div>`;
}
export function hwStatus(h, sid) {
    const x = h.subs[sid];
    const due = h.ext?.[sid] ?? h.due;
    if (x?.resubmit)
        return chip('Redo requested', 'warn');
    if (x?.grade != null && x.grade !== '')
        return chip(`Graded ${x.grade}/${h.max}`, 'ok');
    if (x)
        return chip('Submitted', 'info');
    return due < todayISO() ? chip('Missed', 'bad') : due === todayISO() ? chip('Due today', 'warn') : chip(`Due ${fdate(due)}`);
}
function today() {
    const s = self();
    const t = todayISO(), di = dayIdx(t), now = nowHM();
    const periods = isWorkingDay(t) ? periodsFor(s.sec).map((p, pi) => ({ ...p, pi, sub: subjectAt(s.sec, di, pi) ?? '' })).filter(p => p.sub) : [];
    const due = myHomework(myId()).filter(h => !h.subs[myId()] && h.due >= t);
    const pct = studentAttPct(myId());
    const todayAtt = S.att[t]?.[s.sec]?.submitted ? S.att[t][s.sec].marks[myId()] : null;
    const subs = S.subs.filter(x => x.date === t && x.sec === s.sec);
    return `${holidayNotice('students')}<section class="card hero"><div><h2>Hi ${esc(s.name.split(' ')[0])}!</h2><p>${fwd(t)} · Class ${s.sec} · Roll ${s.roll} · ${esc(s.house)} house</p></div>
    <div class="row wrap">${todayAtt ? statusChip(todayAtt) : chip('Attendance not marked yet')}${chip(`${due.length} homework due`, due.length ? 'warn' : 'ok')}</div></section>
  <div class="grid g4">
    ${kpi('Attendance', pct + '%', pct >= attendanceMin(student(myId())?.sec) ? `Above the ${attendanceMin(student(myId())?.sec)}% board threshold` : `Below ${attendanceMin(student(myId())?.sec)}% — talk to your class teacher`, 'checkCircle', pct >= attendanceMin(student(myId())?.sec) ? 'ok' : 'bad')}
    ${kpi('Homework due', due.length, due[0] ? `Next: ${esc(due[0].subject)} · ${fdate(due[0].due)}` : 'All done', 'book', due.length ? 'warn' : 'ok')}
    ${kpi('Last exam', (examPct(myId(), 'pt2') ?? examPct(myId(), 'hy') ?? '—') + '%', 'Periodic Test 2 (published subjects)', 'award', 'info')}
    ${kpi('Library', S.loans.filter(l => l.sid === myId() && !l.returned).length + ' book', 'On loan', 'library')}
  </div>
  <div class="grid g-main">
    ${card(`${icon('clock', 18)} Today's timetable`, periods.length ? `<div class="periods">${periods.map(p => { const st = now >= p.s && now < p.e ? 'now' : now >= p.e ? 'past' : ''; const sb = subs.find(x => x.period === p.pi); return `<div class="period ${st}"><div class="tm"><b>${p.s}</b>${p.e}</div><div><b>${esc(p.sub)}</b><div class="tiny faint">${esc(staff(sb ? sb.to : teacherFor(s.sec, p.sub))?.name || '')}${sb ? ' · substitute' : ''}</div></div>${st === 'now' ? chip('Now', 'accent') : ''}</div>`; }).join('')}</div>` : empty('No classes today ', 'calendar'))}
    ${card(`${icon('book', 18)} Due soon`, due.length ? `<div class="list">${due.slice(0, 5).map(h => `<a class="item" href="#/student/homework" style="text-decoration:none"><span class="item-ic">${icon('book', 18)}</span><div class="grow"><div class="t small">${esc(h.title)}</div><div class="s">${esc(h.subject)} · ${fwd(h.due)}</div></div>${hwStatus(h, myId())}</a>`).join('')}</div>` : empty('Nothing due — great work!', 'checkCircle'))}
  </div>`;
}
function homework() {
    const list = myHomework(myId());
    const t = ui.shw || 'pending';
    const shown = list.filter(h => t === 'pending' ? !h.subs[myId()] : !!h.subs[myId()]);
    return `${pageHead('Homework', `Class ${self().sec}`, tabs('shw', [['pending', `To do (${list.filter(h => !h.subs[myId()]).length})`], ['done', 'Submitted']], t))}
  ${shown.length ? `<div class="grid g2">${shown.map(h => `<article class="card stack"><div class="row between wrap"><div class="row">${chip(h.subject, 'accent')}<span class="tiny faint">by ${esc(staff(h.by)?.name || '')}</span></div>${hwStatus(h, myId())}</div><b>${esc(h.title)}</b><p class="muted small" style="margin:0">${esc(h.desc || '')}</p>${studentHwExtra(h, myId())}
    <div class="row between wrap"><span class="tiny faint">Due ${fwd(h.due)} · max ${h.max} marks</span>${h.subs[myId()] ? `<span class="tiny faint">Submitted ${ago(h.subs[myId()].at)}${h.subs[myId()].file ? ' · ' + esc(h.subs[myId()].file) : ''}</span>` : `<button class="btn sm primary" data-act="submitHw" data-id="${h.id}">${icon('send', 14)} Submit</button>`}</div></article>`).join('')}</div>` : card('', empty(t === 'pending' ? 'No pending homework' : 'Nothing submitted yet', 'book'))}`;
}
function results() {
    const data = S.exams.map(e => ({ label: e.short, value: examPct(myId(), e.id) })).filter((x) => x.value != null);
    return `${pageHead('Results', 'Marks appear here as soon as your teacher locks them.', printCardButton(myId()))}
  <div class="grid g-main">
    ${heldCard(myId()) ?? card(`${icon('award', 18)} Report card · AY 2026-27`, reportCard(myId()))}
    <div class="stack-lg">
      ${card(`${icon('activity', 18)} Overall trend`, data.length > 1 ? line(data, { min: 0, max: 100, fmt: v => v + '%' }) : empty('More exams needed'))}
      ${approvedRemark(myId()) ? card(`${icon('sparkle', 18)} Teacher's note`, `<p class="small" style="margin:0">${esc(approvedRemark(myId()))}</p><p class="tiny faint" style="margin:8px 0 0">— ${esc(S.remarks?.[myId()]?.by ?? 'Class teacher')}, approved by the principal</p>`) : ''}
      ${hpcInputCard(myId(), 'self')}
    </div>
  </div>`;
}
function attendance() {
    const pct = studentAttPct(myId());
    const days = studentAttDays(myId());
    const c = (k) => days.filter(d => d.v === k).length;
    return `${pageHead('Attendance', `${monthName(monthKey())} · board eligibility threshold ${attendanceMin(student(myId())?.sec)}%`)}
  <div class="grid g-main">
    ${card(`${icon('calendar', 18)} This month`, attCalendar(myId()))}
    ${card(`${icon('checkCircle', 18)} Term summary`, `<div class="row" style="justify-content:center;margin-bottom:14px">${donut(pct, { label: pct + '%', sub: pct >= attendanceMin(student(myId())?.sec) ? 'eligible' : `below ${attendanceMin(student(myId())?.sec)}%` })}</div><dl class="kv"><dt>Present</dt><dd>${c('P')}</dd><dt>Late</dt><dd>${c('T')}</dd><dt>Leave</dt><dd>${c('L')}</dd><dt>Absent</dt><dd>${c('A')}</dd><dt>Working days</dt><dd>${days.length}</dd></dl>`)}
  </div>`;
}
function library() {
    const loans = S.loans.filter(l => l.sid === myId() && !l.returned);
    return `${pageHead('Library', 'Search the catalogue and reserve a book for pickup.')}
  ${loans.length ? card(`${icon('book', 18)} On loan`, `<div class="list">${loans.map(l => { const b = S.books.find(x => x.id === l.bookId); return `<div class="item"><span class="item-ic">${icon('book', 18)}</span><div class="grow"><div class="t small">${esc(b.title)}</div><div class="s">${esc(b.author)} · due ${fwd(l.due)}${b.digitalUrl ? ` · <a href="${esc(b.digitalUrl)}" target="_blank" rel="noopener noreferrer">read online</a>` : ''}</div></div>${l.due >= todayISO() ? `<button class="btn sm ghost" data-act="renewBook" data-id="${l.id}">Renew</button>` : ''}${l.due < todayISO() ? chip(`Overdue · ₹${S.libraryPolicy?.finePerDay ?? 2}/day`, 'bad') : chip(`${Math.round((+new Date(l.due) - +new Date(todayISO())) / 86400000)} days left`, 'info')}</div>`; }).join('')}</div>`) : ''}
  ${card(`${icon('library', 18)} Catalogue`, `<div class="search" style="margin-bottom:12px">${icon('search', 18)}<input class="input" placeholder="Search by title or author" data-input="filterBooks"></div><div class="grid g3" id="bookGrid">${S.books.map(b => { const mine = b.reservations.includes(myId()); return `<div class="glass-inset" style="padding:14px;display:grid;gap:8px" data-q="${esc((b.title + ' ' + b.author).toLowerCase())}"><div class="row between">${chip(b.cat)}<span class="tiny ${b.available ? 'ok-t' : 'warn-t'}">${b.available ? `${b.available} available` : 'All issued'}</span></div><b class="small">${esc(b.title)}</b><span class="tiny faint">${esc(b.author)}</span>${mine ? chip('Reserved', 'ok') : `<button class="btn sm" data-act="reserve" data-id="${b.id}">${b.available ? 'Reserve' : 'Join wait-list'}</button>`}</div>`; }).join('')}</div>`)}`;
}
const portal = {
    id: 'student', label: 'Student', icon: 'cap',
    counts: () => ({ homework: myHomework(myId()).filter(h => !h.subs[myId()] && h.due >= todayISO()).length }),
    nav: [
        { id: 'today', label: 'Today', icon: 'home', view: today },
        { id: 'homework', label: 'Homework', icon: 'book', view: homework, module: 'homework' },
        { id: 'learning', label: 'Learning', icon: 'library', view: () => studentLearning(myId()), module: 'academics' },
        { id: 'results', label: 'Results', icon: 'award', view: results, module: 'exams' },
        { id: 'attendance', label: 'Attendance', icon: 'checkCircle', view: attendance, module: 'attendance' },
        { id: 'timetable', label: 'Timetable', icon: 'calendar', view: () => `${pageHead('Timetable', `Class ${self().sec}`)}${card('', timetable(self().sec))}`, module: 'academics' },
        { id: 'calendar', label: 'Calendar', icon: 'calendar', view: () => calendarView('students') },
        { id: 'library', label: 'Library', icon: 'library', view: library, module: 'library' },
        { id: 'certificates', label: 'Certificates', icon: 'file', view: () => `${pageHead('Certificates', 'Request bonafide, study or character certificates; print them once issued.')}${certificatesCard(myId(), false)}`, module: 'certificates' },
        { id: 'hostel', label: 'Hostel', icon: 'home', view: () => `${pageHead('Hostel', 'Room and outpasses. Your parent approves first, then the warden.')}${hostelCard(myId(), false)}`, module: 'hostel' },
        { id: 'notices', label: 'Notices', icon: 'megaphone', view: () => `${pageHead('Notices', 'Circulars for students')}${noticesView('student')}`, module: 'communication' },
        { id: 'idcard', label: 'ID card', icon: 'file', view: () => `${pageHead('ID card', 'Your school identity card')}${idCardPanel('student', myId(), 'My identity card')}` },
    ],
    actions: {
        ...familyActions, lsRedo: lessonActions.lsRedo, lsRedoSave: lessonActions.lsRedoSave,
        submitHw: d => {
            const h = S.homework.find(x => x.id === d.id);
            if (!h)
                return;
            openModal(`${modalHead('Submit homework', `${esc(h.subject)} · ${esc(h.title)}`)}<form class="stack" data-form="doSubmit"><input type="hidden" name="id" value="${h.id}">
        <label class="field">Your answer or note<textarea class="input" name="text" placeholder="Type your answer, or add a note for your teacher" autofocus></textarea></label>
        <label class="field">Attach a photo or file<input class="input" type="file" name="file" accept="image/*,.pdf" capture="environment"></label>
        <div class="modal-foot"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn primary">${icon('send', 16)} Submit</button></div></form>`);
        },
        doSubmit: (fd, f) => {
            const file = f.querySelector('input[type=file]').files[0];
            if (!fd.text?.trim() && !file)
                return toast('Add an answer or attach a file.', 'bad');
            closeModal();
            toastEvent(A.submitHomework(fd.id, myId(), fd.text, file?.name || ''), 'Homework submitted');
        },
        reserve: d => { const r = LB.reserve(d.id || '', myId()); if (r.error)
            return toast(esc(r.error), 'bad'); if (r.ev)
            toastEvent(r.ev); },
        renewBook: d => { const r = LB.renew(d.id || ''); if (r.error)
            return toast(esc(r.error), 'bad'); if (r.ev)
            toastEvent(r.ev); },
        filterBooks: (d, el) => { const q = el.value.trim().toLowerCase(); document.querySelectorAll('#bookGrid > div').forEach(x => { x.style.display = !q || (x.dataset.q ?? '').includes(q) ? '' : 'none'; }); },
        ack: d => toastEvent(A.ackCircular(d.id)),
    },
};
export default portal;
