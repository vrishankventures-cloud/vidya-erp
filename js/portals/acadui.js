import { S, todayISO, addDays, isWorkingDay, calendarOn, staff, student, classOfSection, sectionDef, SECTIONS, PERIODS, WINGS, AY, periodsFor, can, SUBJECTS, PRE_SUBJECTS } from '../store.js';
import { Y, KIND_TEXT, TYPE_TEXT, upcoming } from '../academic.js';
import { ui, icon, esc, fdate, chip, card, pageHead, tabs, empty, toast, toastEvent, rerender, openModal, closeModal, modalHead, ask, toggle } from '../ui.js';
const done = (r, ok) => { if (r.error)
    toast(esc(r.error), 'bad', 6000);
else {
    ok?.();
    toastEvent(r.ev);
} };
const DAYN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const tone = (k) => k === 'holiday' || k === 'vacation' ? 'bad' : k === 'exam' ? 'warn' : k === 'working' ? 'ok' : 'info';
/** “No school today” notice for day views. */
export function holidayNotice(who = 'students') {
    const t = todayISO();
    if (isWorkingDay(t, who))
        return '';
    const e = calendarOn(t).find(x => x.kind === 'holiday' || x.kind === 'vacation');
    return `<div class="notice">${icon('calendar', 16)}<div class="small"><b>${e ? esc(e.title) : 'No school today'}</b>${e && e.to !== e.from ? ` · until ${fdate(e.to)}` : ''}. No attendance or periods today.</div></div>`;
}
/** Month grid plus upcoming entries — used in every portal. */
export function calendarView(who) {
    const base = ui.calMonth || todayISO().slice(0, 7);
    const [y, m] = base.split('-').map(Number);
    const first = new Date(y, m - 1, 1);
    const days = new Date(y, m, 0).getDate();
    const lead = (first.getDay() + 6) % 7;
    const cells = Array.from({ length: lead }, () => '<div></div>').concat(Array.from({ length: days }, (_, i) => {
        const iso = `${base}-${String(i + 1).padStart(2, '0')}`;
        const ev = calendarOn(iso).filter(e => e.kind !== 'term' && (e.who === 'all' || e.who === who));
        const off = !isWorkingDay(iso, who);
        return `<div class="d ${off ? 'off' : ''} ${iso === todayISO() ? 'today' : ''} ${ev.some(e => e.kind === 'exam') ? 'Late' : ''}" title="${esc(ev.map(e => e.title).join(', ') || (off ? 'Day off' : ''))}">${i + 1}</div>`;
    }));
    const prev = new Date(y, m - 2, 1), next = new Date(y, m, 1);
    const key = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const list = upcoming(who);
    return `${pageHead('Calendar', `Academic year ${AY} · holidays, exams and events`)}
  <div class="grid g-main">${card(`${icon('calendar', 16)} ${first.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}`, `<div class="cal">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(d => `<div class="dh">${d}</div>`).join('')}${cells.join('')}</div>
    <div class="legend" style="margin-top:12px"><span><i style="background:var(--line-2)"></i>Day off / holiday</span><span><i style="background:var(--warn)"></i>Exams</span></div>`, `<div class="row"><button class="icon-btn" data-act="ui" data-k="calMonth" data-v="${key(prev)}" aria-label="Previous month">${icon('chevL', 16)}</button><button class="icon-btn" data-act="ui" data-k="calMonth" data-v="${key(next)}" aria-label="Next month">${icon('chev', 16)}</button></div>`)}
  ${card(`${icon('clock', 16)} Coming up`, list.length ? `<div class="list">${list.slice(0, 20).map(e => `<div class="item"><div class="grow"><div class="t small">${esc(e.title)}</div><div class="s">${fdate(e.from)}${e.to !== e.from ? ` – ${fdate(e.to)}` : ''}${e.who !== 'all' ? ` · ${e.who} only` : ''}</div></div>${chip(KIND_TEXT[e.kind], tone(e.kind))}</div>`).join('')}</div>` : empty('Nothing scheduled', 'calendar'))}</div>`;
}
// ---------- Admin → Academic set-up ----------
export function academicSetup() {
    const t = ui.asTab || 'calendar';
    const head = pageHead('Academic set-up', `Years, the calendar, subjects and electives, bell times and co-class teachers. Holidays and weekly offs drive attendance, payroll working days, leave counts and the substitution engine.`, tabs('asTab', [['calendar', 'Calendar'], ['subjects', 'Subjects'], ['bells', 'Bell times'], ['sections', 'Co-class teachers']], t));
    if (t === 'subjects')
        return head + subjectsTab();
    if (t === 'bells')
        return head + bellsTab();
    if (t === 'sections')
        return head + card(`${icon('users', 16)} Co-class teachers`, `<p class="small muted" style="margin:0 0 12px">A co-class teacher can mark the register and takes the class teacher’s approvals (student leave) when the class teacher is on leave or absent.</p><div class="table-wrap"><table class="table"><thead><tr><th>Section</th><th>Class teacher</th><th>Co-class teacher</th></tr></thead><tbody>
    ${SECTIONS.map(sec => { const ct = S.staff.find(x => x.classTeacher === sec); const co = sectionDef(sec)?.coTeacher; return `<tr><td><b>${sec}</b></td><td class="small">${esc(ct?.name ?? '—')}</td><td><select class="input sm" style="width:auto" data-change="coSet" data-s="${sec}"><option value="">None</option>${S.staff.filter(x => x.type === 'Teaching' && x.id !== ct?.id).map(x => `<option value="${x.id}" ${x.id === co ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></td></tr>`; }).join('')}</tbody></table></div>`);
    const wk = S.week ?? { off: [0], secondSatOff: false };
    const cal = (S.calendar ?? []).slice().sort((a, b) => a.from.localeCompare(b.from));
    return `${head}<div class="grid g-main">
    ${card(`${icon('calendar', 16)} Calendar entries (${cal.length})`, `<form class="stack" data-form="calAdd" style="margin-bottom:16px"><div class="form-grid">
        <label class="field">Type<select class="input" name="kind">${Object.keys(KIND_TEXT).map(k => `<option value="${k}">${KIND_TEXT[k]}</option>`).join('')}</select></label>
        <label class="field">For<select class="input" name="who"><option value="all">Everyone</option><option value="students">Students only</option><option value="staff">Staff only</option></select></label>
        <label class="field full">Title<input class="input" name="title" required maxlength="80" placeholder="e.g. Kannada Rajyotsava, Winter vacation, Annual day"></label>
        <label class="field">From<input class="input" type="date" name="from" required value="${todayISO()}"></label><label class="field">To<input class="input" type="date" name="to"></label></div>
        <button class="btn primary sm" style="width:max-content">Add to calendar</button><p class="tiny faint" style="margin:0">Vacation closes school for students but not staff. “Working day” makes a usual day off a school day (e.g. a compensatory Saturday).</p></form>
      <div class="list">${cal.map(e => `<div class="item"><div class="grow"><div class="t small">${esc(e.title)}</div><div class="s">${fdate(e.from)}${e.to !== e.from ? ` – ${fdate(e.to)}` : ''}${e.who !== 'all' ? ` · ${e.who} only` : ''}</div></div>${chip(KIND_TEXT[e.kind], tone(e.kind))}<button class="btn sm ghost" data-act="calDel" data-id="${e.id}">Remove</button></div>`).join('')}</div>`)}
    <div class="stack-lg">
    ${card(`${icon('clock', 16)} School week`, `<form class="stack" data-form="weekSave"><div class="row wrap">${DAYN.map((d, i) => `<label class="check-row"><input type="checkbox" class="check" name="off" value="${i}" ${wk.off.includes(i) ? 'checked' : ''}> ${d} off</label>`).join('')}</div>
      <label class="check-row">${toggle(wk.secondSatOff, 'name="sat2"')} Second Saturday of each month off</label><button class="btn sm primary" style="width:max-content">Save</button></form>`)}
    ${card(`${icon('layers', 16)} Academic years`, `<div class="list">${(S.years ?? []).map(y => `<div class="item"><div class="grow"><div class="t small">${esc(y.id)}</div><div class="s">${fdate(y.start)} – ${fdate(y.end)}</div></div>${chip(y.status, y.status === 'current' ? 'ok' : '')}</div>`).join('')}</div>
      <form class="row wrap" data-form="yearPlan" style="margin-top:12px"><input class="input" type="date" name="start" required style="width:auto"><input class="input" type="date" name="end" required style="width:auto"><button class="btn sm">Plan next year</button></form>`)}
    </div></div>`;
}
function subjectsTab() {
    const cls = S.classes.slice().sort((a, b) => a.level - b.level);
    const cid = ui.asClass || cls[0]?.id;
    const c = cls.find(x => x.id === cid);
    const master = S.subjectMaster ?? [];
    const subsOf = c ? (c.subjects?.length ? c.subjects : c.wing === 'Pre-primary' ? PRE_SUBJECTS : SUBJECTS) : [];
    return `<div class="grid g-main">
    ${card(`${icon('book', 16)} Subjects by class`, c ? `<div class="row wrap" style="margin-bottom:12px"><select class="input" style="width:auto" data-change="asCls">${cls.map(x => `<option value="${x.id}" ${x.id === cid ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>${c.subjects?.length ? chip('Custom list', 'accent') : chip('Wing default')}</div>
      <form class="stack" data-form="clsSubSave"><input type="hidden" name="cls" value="${c.id}"><div class="check-grid">${master.map(s => `<label class="check-row"><input type="checkbox" class="check" name="subs" value="${esc(s.name)}" ${subsOf.includes(s.name) ? 'checked' : ''}> ${esc(s.name)} <span class="tiny faint">${TYPE_TEXT[s.type]}</span></label>`).join('')}</div>
        <label class="field">Elective groups (one per line: name, how many to pick, options separated by |)<textarea class="input mono" name="groups" rows="3" placeholder="Second language, 1, Hindi | Kannada">${(c.electives ?? []).map(g => `${g.name}, ${g.pick}, ${g.options.join(' | ')}`).join('\n')}</textarea></label>
        <p class="tiny faint" style="margin:0">Students choose electives in their record (School → Students). Each student’s mark sheets and report card show only the subjects they take. Check combinations against your board’s rules.</p>
        <button class="btn primary sm" style="width:max-content">Save subjects for ${esc(c.name)}</button></form>` : empty('No classes', 'book'))}
    ${card(`${icon('layers', 16)} Subject master (${master.length})`, `<div class="list">${master.map(s => `<div class="item"><div class="grow small"><b>${esc(s.name)}</b></div>${chip(TYPE_TEXT[s.type])}</div>`).join('')}</div>
      <form class="row wrap" data-form="subAdd" style="margin-top:12px"><input class="input grow" name="name" required maxlength="40" placeholder="e.g. Sanskrit, Yoga, Robotics"><select class="input" name="type" style="width:auto">${Object.keys(TYPE_TEXT).map(k => `<option value="${k}">${TYPE_TEXT[k]}</option>`).join('')}</select><button class="btn sm primary">Add</button></form>`)}
  </div>`;
}
function bellsTab() {
    const w = ui.asWing || 'Primary';
    const ps = (S.bells?.[w]) ?? PERIODS;
    return card(`${icon('clock', 16)} Bell times · ${w}`, `<div class="row wrap" style="margin-bottom:12px">${WINGS.map(x => `<button class="btn sm ${x === w ? 'primary' : ''}" data-act="ui" data-k="asWing" data-v="${x}">${x}</button>`).join('')}</div>
    <form class="stack" data-form="bellSave"><input type="hidden" name="wing" value="${w}"><div class="table-wrap"><table class="table"><thead><tr><th>Period</th><th>Starts</th><th>Ends</th></tr></thead><tbody>
    ${ps.map((p, i) => `<tr><td class="small">P${i + 1}</td><td><input class="input sm" type="time" name="s${i}" value="${p.s}"></td><td><input class="input sm" type="time" name="e${i}" value="${p.e}"></td></tr>`).join('')}</tbody></table></div>
    <p class="tiny faint" style="margin:0">Gaps between periods are breaks. Every wing has ${PERIODS.length} teaching periods (5 on Saturdays); timetables and day views show these times.</p>
    <button class="btn primary sm" style="width:max-content">Save bell times</button></form>`);
}
/** Electives on a student's record (School → Students → profile). */
export function electivesBlock(sid) {
    const s = student(sid);
    const c = classOfSection(s.sec);
    if (!c?.electives?.length)
        return '';
    return `<form class="stack" data-form="elSave" style="margin-top:16px"><input type="hidden" name="sid" value="${sid}"><h4 class="small muted" style="margin:0">ELECTIVES</h4>
    ${c.electives.map(g => `<div class="field">${esc(g.name)} · choose ${g.pick}<div class="row wrap">${g.options.map(o => `<label class="check-row"><input type="checkbox" class="check" name="g:${esc(g.name)}" value="${esc(o)}" ${(s.electives?.[g.name] ?? []).includes(o) ? 'checked' : ''} ${can('academics', 'edit') ? '' : 'disabled'}> ${esc(o)}</label>`).join('')}</div></div>`).join('')}
    ${can('academics', 'edit') ? '<button class="btn sm" style="width:max-content">Save electives</button>' : ''}</form>`;
}
export const acadActions = {
    calAdd: (fd, f) => done(Y.addCalEvent({ from: fd.from, to: fd.to || fd.from, kind: fd.kind, title: fd.title, who: fd.who }), () => f.reset()),
    calDel: async (d) => { if (await ask('Remove this calendar entry?', 'Working days are recalculated.', { ok: 'Remove', danger: true }))
        done(Y.removeCalEvent(d.id || '')); },
    weekSave: (fd) => done(Y.setWeek([].concat(fd.off || []).map(Number), fd.sat2 === 'on')),
    yearPlan: (fd) => done(Y.planYear(fd.start, fd.end)),
    asCls: (_d, el) => { ui.asClass = el.value; rerender(); },
    clsSubSave: (fd) => {
        const groups = String(fd.groups || '').split('\n').map(l => l.trim()).filter(Boolean).map(l => { const [name, pick, opts] = l.split(','); return { name: (name ?? '').trim(), pick: Number(pick), options: String(opts ?? '').split('|').map(x => x.trim()).filter(Boolean) }; });
        done(Y.setClassSubjects(String(fd.cls), [].concat(fd.subs || []), groups));
    },
    subAdd: (fd, f) => done(Y.saveSubject({ name: fd.name, type: fd.type }), () => f.reset()),
    bellSave: (fd) => done(Y.setBells(fd.wing, PERIODS.map((_, i) => ({ s: fd['s' + i], e: fd['e' + i] })))),
    coSet: (d, el) => done(Y.setCoTeacher(d.s || '', el.value)),
    elSave: (fd) => { const choice = {}; Object.entries(fd).forEach(([k, v]) => { if (k.startsWith('g:'))
        choice[k.slice(2)] = [].concat(v); }); const s = student(String(fd.sid)); classOfSection(s.sec)?.electives?.forEach(g => { choice[g.name] ||= []; }); done(Y.setElectives(String(fd.sid), choice)); },
};
export { periodsFor, staff, closeModal, openModal, modalHead, addDays };
