import { S, uid, emit, notify, commit, todayISO, staff, student, studentsOf, classOfSection, sectionDef, SUBJECTS, PRE_SUBJECTS, PERIODS, WINGS, onSchoolLoad, publishTimetableDraft, dfmt, AY, isWorkingDay } from './store.js';
export const KIND_TEXT = { holiday: 'Holiday', vacation: 'Vacation', exam: 'Exams', event: 'Event', ptm: 'Parent–teacher meeting', term: 'Term', working: 'Working day' };
export const TYPE_TEXT = { scholastic: 'Scholastic', 'co-scholastic': 'Co-scholastic', language: 'Language', elective: 'Elective', skill: 'Skill', activity: 'Activity' };
const LANG = new Set(['English', 'Hindi', 'Kannada', 'Tamil', 'Telugu', 'Marathi', 'Sanskrit', 'French']);
onSchoolLoad(st => {
    const y = Number(AY.slice(0, 4));
    st.years ||= [{ id: AY, start: `${y}-06-01`, end: `${y + 1}-03-31`, status: 'current' }];
    st.week ||= { off: [0], secondSatOff: false };
    st.policy.subsConfirm ??= true;
    st.subjectMaster ||= [...new Set([...SUBJECTS, ...PRE_SUBJECTS])].map(n => ({ name: n, type: (LANG.has(n) ? 'language' : n === 'Art & craft' || n === 'Play' || n === 'Rhymes' ? 'activity' : n === 'Computer' ? 'skill' : 'scholastic') }));
    if (!st.calendar) {
        // national holidays on fixed dates, the two terms, and each exam's week; schools add their state and local holidays
        const ev = (from, to, kind, title, who = 'all') => ({ id: uid('cal'), from, to, kind, title, who });
        st.calendar = [
            ev(`${y}-06-01`, `${y}-09-30`, 'term', 'Term 1'), ev(`${y}-10-01`, `${y + 1}-03-31`, 'term', 'Term 2'),
            ev(`${y}-08-15`, `${y}-08-15`, 'holiday', 'Independence Day'), ev(`${y}-10-02`, `${y}-10-02`, 'holiday', 'Gandhi Jayanti'),
            ev(`${y}-12-25`, `${y}-12-25`, 'holiday', 'Christmas'), ev(`${y + 1}-01-26`, `${y + 1}-01-26`, 'holiday', 'Republic Day'),
            ...st.exams.filter(e => e.date).map(e => ev(e.date, e.date, 'exam', e.name)),
        ];
    }
});
const sortCal = () => S.calendar.sort((a, b) => a.from.localeCompare(b.from));
export const Y = {
    // ---------- years ----------
    /** Plans the next academic year (it becomes current when the year closes; see year-end promotion). */
    planYear(start, end) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end) || end <= start)
            return { error: 'Give a start and end date.' };
        const id = `${start.slice(0, 4)}-${String((Number(start.slice(0, 4)) + 1) % 100).padStart(2, '0')}`;
        if (S.years.some(y => y.id === id))
            return { error: `${id} already exists.` };
        if (S.years.some(y => y.status !== 'closed' && !(end < y.start || start > y.end)))
            return { error: 'The dates overlap another open year.' };
        S.years.push({ id, start, end, status: 'planned' });
        S.years.sort((a, b) => a.start.localeCompare(b.start));
        const ev = emit('AcademicYearPlanned', `${id} · ${dfmt(start)} – ${dfmt(end)}`, ['Add its holidays and terms in the calendar', 'It becomes current at year-end']);
        commit();
        return { ev };
    },
    // ---------- calendar ----------
    addCalEvent(e) {
        const to = e.to || e.from;
        if (!/^\d{4}-\d{2}-\d{2}$/.test(e.from) || to < e.from)
            return { error: 'Check the dates.' };
        if (!KIND_TEXT[e.kind] || !e.title?.trim())
            return { error: 'Choose a type and give a title.' };
        const x = { id: uid('cal'), from: e.from, to, kind: e.kind, title: e.title.trim().slice(0, 80), who: ['all', 'students', 'staff'].includes(e.who) ? e.who : 'all' };
        S.calendar.push(x);
        sortCal();
        // tell families about closures and events, staff about their days
        if (x.kind !== 'term' && x.to >= todayISO()) {
            const parents = x.who !== 'staff' ? [...new Set(S.students.filter(s => !s.left).map(s => s.parentId))] : [];
            const staffIds = x.who !== 'students' ? S.staff.filter(s => s.role).map(s => s.id) : [];
            [...parents, ...staffIds].forEach(id => notify(id, x.kind === 'holiday' || x.kind === 'vacation' ? 'Holiday' : 'School calendar', `${x.title} · ${dfmt(x.from)}${x.to !== x.from ? `–${dfmt(x.to)}` : ''}`, 'calendar', ''));
        }
        const ev = emit('CalendarUpdated', `${KIND_TEXT[x.kind]}: ${x.title} · ${dfmt(x.from)}${x.to !== x.from ? `–${dfmt(x.to)}` : ''}`, [
            x.kind === 'holiday' || x.kind === 'vacation' ? 'No attendance, periods or cut-off on these days; payroll working days and leave counts follow' : x.kind === 'working' ? 'These days count as school days' : 'Shown in every portal’s calendar'
        ]);
        commit();
        return { ev };
    },
    removeCalEvent(id) {
        const i = S.calendar.findIndex(e => e.id === id);
        if (i < 0)
            return { error: 'Not found.' };
        const [x] = S.calendar.splice(i, 1);
        const ev = emit('CalendarUpdated', `Removed: ${x.title}`, ['Working days recalculated']);
        commit();
        return { ev };
    },
    setWeek(off, secondSatOff) {
        const o = [...new Set(off)].filter(d => d >= 0 && d <= 6);
        if (o.length > 2)
            return { error: 'At most two weekly days off.' };
        S.week = { off: o, secondSatOff: !!secondSatOff };
        const ev = emit('WeekUpdated', `Weekly off: ${o.map(d => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d]).join(', ') || 'none'}${secondSatOff ? ' · second Saturdays off' : ''}`, ['Payroll working days and leave counts follow']);
        commit();
        return { ev };
    },
    // ---------- subjects ----------
    saveSubject(x) {
        const name = x.name?.trim();
        if (!name || name.length > 40)
            return { error: 'Give the subject a name.' };
        if (!TYPE_TEXT[x.type])
            return { error: 'Choose a type.' };
        const m = S.subjectMaster;
        const ex = m.find(s => s.name === (x.was ?? name));
        if (m.some(s => s !== ex && s.name.toLowerCase() === name.toLowerCase()))
            return { error: `“${name}” already exists.` };
        if (ex && x.was && x.was !== name && S.classes.some(c => c.subjects?.includes(x.was)))
            return { error: 'This subject is taught in a class; add a new one instead of renaming.' };
        if (ex)
            Object.assign(ex, { name, type: x.type, short: x.short?.trim() || undefined });
        else
            m.push({ name, type: x.type, short: x.short?.trim() || undefined });
        const ev = emit('SubjectSaved', `${name} · ${TYPE_TEXT[x.type]}`, ['Available to add to classes']);
        commit();
        return { ev };
    },
    /** Sets the subjects a class teaches and its elective groups. Mark sheets are created for new subjects. */
    setClassSubjects(classId, subjects, electives) {
        const c = S.classes.find(x => x.id === classId);
        if (!c)
            return { error: 'Class not found.' };
        const known = new Set(S.subjectMaster.map(s => s.name));
        const subs = [...new Set(subjects)].filter(s => known.has(s));
        if (subs.length < 2)
            return { error: 'Choose at least two subjects.' };
        for (const g of electives) {
            if (!g.name?.trim() || !(g.pick >= 1) || g.options.length <= g.pick)
                return { error: `Elective group “${g.name || '—'}” needs more options than students pick.` };
            if (g.options.some(o => !subs.includes(o)))
                return { error: `Every option in “${g.name}” must be one of the class's subjects.` };
        }
        if (subs.length > PERIODS.length * 6)
            return { error: 'Too many subjects for the week.' };
        c.subjects = subs;
        c.electives = electives.map(g => ({ name: g.name.trim(), pick: Math.round(g.pick), options: g.options }));
        // new subjects get empty mark sheets in every exam
        c.sections.forEach(sec => S.exams.forEach(e => { const m = ((S.marks[e.id] ||= {})[sec.id] ||= {}); subs.forEach(sub => { m[sub] ||= { entries: {}, status: 'open', at: Date.now() }; }); }));
        const ev = emit('ClassSubjectsSet', `${c.name}: ${subs.join(', ')}`, [c.electives.length ? `${c.electives.length} elective group(s); students choose in their record` : 'No electives', 'Timetable template and mark sheets follow', 'Report cards list each student’s own subjects']);
        commit();
        return { ev };
    },
    setElectives(sid, choice) {
        const s = S.students.find(x => x.id === sid);
        if (!s)
            return { error: 'Student not found.' };
        const c = classOfSection(s.sec);
        if (!c?.electives?.length)
            return { error: 'This class has no electives.' };
        const out = {};
        for (const g of c.electives) {
            const picked = [...new Set(choice[g.name] ?? [])].filter(o => g.options.includes(o));
            if (picked.length !== g.pick)
                return { error: `${g.name}: choose ${g.pick}.` };
            out[g.name] = picked;
        }
        s.electives = out;
        const ev = emit('ElectivesChosen', `${s.name} · ${Object.values(out).flat().join(', ')}`, ['Marks sheets and report card follow the choice']);
        commit();
        return { ev };
    },
    // ---------- sections and bells ----------
    setCoTeacher(secId, staffId) {
        const d = sectionDef(secId);
        if (!d)
            return { error: 'Section not found.' };
        if (staffId && S.staff.find(x => x.id === staffId)?.classTeacher === secId)
            return { error: 'That is already the class teacher.' };
        d.coTeacher = staffId || undefined;
        if (staffId)
            notify(staffId, 'Co-class teacher', `You are co-class teacher of ${secId}: you can mark its register and act when the class teacher is away.`, 'users', 'teacher/attendance');
        const ev = emit('CoTeacherSet', `${secId} · ${staffId ? staff(staffId).name : 'none'}`, ['Can mark the register', 'Takes class-teacher approvals when the class teacher is on leave']);
        commit();
        return { ev };
    },
    setBells(wing, periods) {
        if (!WINGS.includes(wing))
            return { error: 'Choose a wing.' };
        if (periods.length !== PERIODS.length)
            return { error: `Give all ${PERIODS.length} teaching periods.` };
        for (let i = 0; i < periods.length; i++) {
            const p = periods[i];
            if (!/^\d{2}:\d{2}$/.test(p.s) || !/^\d{2}:\d{2}$/.test(p.e) || p.e <= p.s || (i && p.s < periods[i - 1].e))
                return { error: `Period ${i + 1}: times must run forward without overlapping.` };
        }
        (S.bells ||= {})[wing] = periods;
        const gaps = periods.slice(1).map((p, i) => p.s > periods[i].e ? `${periods[i].e}–${p.s}` : '').filter(Boolean);
        const ev = emit('BellScheduleSet', `${wing}: ${periods[0].s}–${periods.at(-1).e}`, [gaps.length ? `Breaks ${gaps.join(', ')}` : 'No breaks', 'Timetables and day views show these times']);
        commit();
        return { ev };
    },
    // ---------- timetable ----------
    publishTimetable() {
        const r = publishTimetableDraft();
        if (!r)
            return { error: 'There are no unpublished changes.' };
        r.teachers.forEach(t => notify(t, 'Timetable updated', `Your timetable changed (${r.secs.join(', ')}).`, 'calendar', 'teacher/timetable'));
        const kids = S.students.filter(s => !s.left && r.secs.includes(s.sec));
        kids.forEach(s => notify(s.id, 'Timetable updated', `Class ${s.sec} timetable changed`, 'calendar', 'student/timetable'));
        new Set(kids.map(s => s.parentId)).forEach(p => notify(p, 'Timetable updated', 'Your child’s class timetable changed', 'calendar', 'parent/timetable'));
        const ev = emit('TimetablePublished', `${r.changes.length} change(s) · ${r.secs.length} section(s)`, [`${r.teachers.length} teacher(s) told`, `Students and parents of ${r.secs.join(', ') || '—'} told`, 'Day views and substitution use the new timetable']);
        commit();
        return { ev };
    },
    discardTimetable() {
        if (!S.ttDraft)
            return { error: 'Nothing to discard.' };
        S.ttDraft = undefined;
        const ev = emit('TimetableDraftDiscarded', 'Unpublished changes discarded', ['The published timetable is unchanged']);
        commit();
        return { ev };
    },
    // ---------- substitutes ----------
    /** The coordinator confirms a proposed substitute (or picks another); then the teacher is told. */
    confirmSub(id, to) {
        const x = S.subs.find(s => s.id === id);
        if (!x)
            return { error: 'Not found.' };
        if (to && to !== x.to) {
            if (to === x.from)
                return { error: 'That teacher is the one away.' };
            const busy = S.subs.some(s => s.date === x.date && s.period === x.period && s.to === to && s.id !== id);
            if (busy)
                return { error: `${staff(to).name} already covers that period.` };
            x.to = to;
        }
        x.status = 'confirmed';
        notify(x.to, 'Substitution assigned', `${x.sec} ${x.subject} P${x.period + 1} · ${dfmt(x.date)} (cover for ${staff(x.from).name})`, 'calendar', 'teacher/day');
        const ev = emit('SubstitutionConfirmed', `${x.sec} ${x.subject} P${x.period + 1} · ${dfmt(x.date)} → ${staff(x.to).name}`, ['Substitute notified', 'Shown in their day view', 'Counts toward substitution pay and workload']);
        commit();
        return { ev };
    },
    confirmAllSubs(date) {
        const list = S.subs.filter(s => s.date === date && s.status === 'proposed');
        if (!list.length)
            return { error: 'Nothing to confirm.' };
        list.forEach(x => { x.status = 'confirmed'; notify(x.to, 'Substitution assigned', `${x.sec} ${x.subject} P${x.period + 1} · ${dfmt(x.date)} (cover for ${staff(x.from).name})`, 'calendar', 'teacher/day'); });
        const ev = emit('SubstitutionConfirmed', `${list.length} period(s) · ${dfmt(date)}`, ['Substitutes notified']);
        commit();
        return { ev };
    },
    setSubsConfirm(on) { S.policy.subsConfirm = !!on; const ev = emit('SubstitutionPolicy', on ? 'Coordinator confirms substitutes' : 'Substitutes assigned automatically', ['Applies to new cover']); commit(); return { ev }; },
};
/** Upcoming calendar entries for a viewer. */
export function upcoming(who, days = 120) {
    const t = todayISO();
    return (S.calendar ?? []).filter(e => e.kind !== 'term' && e.to >= t && e.from <= addDaysIso(t, days) && (e.who === 'all' || e.who === who));
}
const addDaysIso = (iso, n) => { const d = new Date(iso + 'T00:00'); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
export { isWorkingDay, student, studentsOf };
