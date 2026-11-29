import { S, AY, SCHOOL, emit, notify, commit, todayISO, actorName, must, student, studentsOf, classOfSection, onSchoolLoad, subjectsFor, takes, teacherFor, staff, me, examMax, enrolledSections, SECTIONS, PRE_SUBJECTS, SUBJECTS, gradeOf, studentAttPct, dfmt, rupee, lateFee, addDays, classTeacherOf, roleHolders, approvals, marksHooks, principals, routeTo, delegatesOf } from './store.js';
import { stageForSection, levelOfSection } from './packs.js';
import { subjectPct, yearResult } from './promotion.js';
import { holdFor } from './finance.js';
export const EXAM_TYPES = { periodic: 'Periodic test', term: 'Term exam', 'half-yearly': 'Half-yearly', 'pre-board': 'Pre-board', annual: 'Annual', practical: 'Practical', project: 'Project', oral: 'Oral' };
export const PAPER_LABEL = { P: 'Present', AB: 'Absent', M: 'Medical', UFM: 'Malpractice' };
const TERM_END = ['term', 'half-yearly', 'pre-board', 'annual'];
export const isTermEnd = (e) => TERM_END.includes(e.type ?? (e.id === 'hy' || e.id === 'ann' ? 'half-yearly' : 'periodic'));
onSchoolLoad((st, ctx) => {
    st.remarks ||= {};
    st.reportCodes ||= {};
    st.examPolicy ||= { rankToParents: false };
    st.exams.forEach(e => {
        e.type ||= e.id.startsWith('pt') ? 'periodic' : e.id === 'hy' ? 'half-yearly' : e.id === 'ann' ? 'annual' : 'term';
        // once, for exams from before publishing existed (and the sample): sections already locked count as published
        if (e.published)
            return;
        e.published = {};
        Object.entries(st.marks[e.id] ?? {}).forEach(([sec, subs]) => {
            const sheets = Object.values(subs);
            if (sheets.length && sheets.every(m => m.status === 'locked') && !e.published[sec])
                e.published[sec] = { at: Date.now(), by: 'Exam cell', held: [] };
        });
    });
    if (ctx?.sample && !st.staff.some(x => x.id === 'stf_kiran')) {
        const b = 32000;
        st.staff.push({ id: 'stf_kiran', name: 'Kiran Desai', desig: 'Exam Controller', dept: 'Academics', subjects: [], basic: b, da: b * .1, hra: b * .4, special: b * .2, role: 'examcontroller', phone: '9845000555', joined: '2019-06-01', leave: { CL: { bal: 8, total: 12 }, SL: { bal: 9, total: 10 }, EL: { bal: 12, total: 15 } }, police: 'Verified', pocso: true, type: 'Non-teaching', uan: '100945000555', regime: 'New', qual: 'M.Sc, B.Ed' });
    }
    if (!st.roles.some(r => r.id === 'examcontroller'))
        st.roles.splice(2, 0, { id: 'examcontroller', name: 'Exam Controller', portal: 'School', users: 1, system: true, perms: { exams: ['view', 'create', 'edit', 'approve', 'export'], academics: ['view'], attendance: ['view'], communication: ['view', 'create'] } });
});
// ---------- who reviews ----------
/** Head of the subject teacher's department; the coordinator when the department has none. */
export function reviewersOf(sec, sub) {
    const t = staff(teacherFor(sec, sub));
    const hod = S.staff.filter(x => !x.left && x.hodOf && x.hodOf === t?.dept && x.id !== t?.id).map(x => x.id);
    return hod.length ? [...new Set([...hod, ...delegatesOf(hod)])].filter(id => id !== t?.id) : roleHolders('coordinator').filter(id => id !== t?.id);
}
const controllers = () => routeTo('examcontroller');
marksHooks.submitted = (exam, sec, sub) => reviewersOf(sec, sub).forEach(id => notify(id, 'Marks to verify', `${S.exams.find(e => e.id === exam)?.name} · ${sec} · ${sub}`, 'award', 'teacher/verify'));
// ---------- admit cards ----------
/** Whether a student gets an admit card, and why not. */
export function admitStatus(e, sid) {
    const s = student(sid);
    const reasons = [];
    const h = e.holds ?? { fees: false, attendance: false };
    if (h.fees) {
        const days = S.policy.fee.holds?.overdueDays ?? 30;
        const limit = addDays(todayISO(), -days);
        const old = S.demands.filter(d => d.sid === sid && d.status === 'due' && d.due < limit);
        if (old.length)
            reasons.push(`Fees of ${rupee(old.reduce((a, d) => a + d.amount + lateFee(d), 0))} over ${days} days overdue`);
    }
    if (h.attendance) {
        const need = stageForSection(s.sec)?.pack.attendancePct ?? 75;
        const pct = studentAttPct(sid);
        if (need && pct < need)
            reasons.push(`Attendance ${pct}% below ${need}%`);
    }
    const o = e.holdOverride?.[sid];
    return { ok: !reasons.length || !!o, reasons, overridden: o ? `${o.by}: ${o.reason}` : undefined };
}
export const examStudents = (e) => S.students.filter(s => !s.left && (!e.levels?.length || e.levels.includes(levelOfSection(s.sec))));
/** Results for one exam (marks out of the exam's maximum) or for the year so far (`'year'`: weighted by the pack). */
export function results(exam, sec) {
    const r = stageForSection(sec);
    const pass = r?.stage.pass.subject ?? 33;
    const grace = r?.stage.pass.grace ?? 0;
    const rows = studentsOf(sec).filter(s => !s.left).map(s => {
        const subs = subjectsFor(sec).filter(x => takes(s.id, x));
        const subjects = {};
        if (exam === 'year') {
            const y = yearResult(s.id);
            subs.forEach(x => { const p = subjectPct(s.id, x); subjects[x] = { pct: p, grade: p == null ? '—' : gradeOf(p, sec), pass: p == null || p + grace >= pass }; });
            return { sid: s.id, name: s.name, roll: s.roll, subjects, pct: y.pct, grade: y.pct == null ? '—' : gradeOf(y.pct, sec), fails: y.fails, att: studentAttPct(s.id) };
        }
        subs.forEach(x => {
            const m = S.marks[exam]?.[sec]?.[x];
            const v = m?.status === 'locked' ? m.entries[s.id] : undefined;
            const n = typeof v === 'number' ? v : null;
            const p = n == null ? null : Math.round(n / examMax(exam) * 1000) / 10;
            subjects[x] = { pct: p, grade: p == null ? (v === 'AB' ? 'AB' : '—') : gradeOf(p, sec), pass: p == null ? v !== 'AB' : p + grace >= pass, mark: v };
        });
        let vals = Object.values(subjects).map(x => x.pct).filter((x) => x != null);
        if (r?.stage.pass.bestOf && vals.length > r.stage.pass.bestOf)
            vals = vals.sort((a, b) => b - a).slice(0, r.stage.pass.bestOf);
        const pct = vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length * 10) / 10 : null;
        return { sid: s.id, name: s.name, roll: s.roll, subjects, pct, grade: pct == null ? '—' : gradeOf(pct, sec), fails: Object.entries(subjects).filter(([, x]) => !x.pass).map(([k]) => k), att: studentAttPct(s.id) };
    });
    if (r?.stage.rank !== false) {
        const ranked = rows.filter(x => x.pct != null && !x.fails.length).sort((a, b) => b.pct - a.pct);
        ranked.forEach((x, i) => { x.rank = i && ranked[i - 1].pct === x.pct ? ranked[i - 1].rank : i + 1; });
    }
    return rows.sort((a, b) => a.roll - b.roll);
}
/** Controller's view: marks completion, grade spread, toppers, failures and the remedial list. */
export function analytics(exam, sec) {
    const rows = results(exam, sec);
    const subs = subjectsFor(sec);
    const sheets = subs.map(sub => ({ sub, status: S.marks[exam]?.[sec]?.[sub]?.status ?? 'open' }));
    const grades = {};
    rows.forEach(r => { if (r.grade !== '—')
        grades[r.grade] = (grades[r.grade] ?? 0) + 1; });
    const remedial = rows.flatMap(r => Object.entries(r.subjects).filter(([, x]) => x.pct != null && x.pct < 40).map(([sub, x]) => ({ sid: r.sid, name: r.name, sub, pct: x.pct })));
    return { rows, sheets, grades, toppers: rows.filter(r => r.pct != null).sort((a, b) => b.pct - a.pct).slice(0, 3), failures: rows.filter(r => r.fails.length), remedial };
}
// ---------- report card verification ----------
/** A short fingerprint of what the card says, printed on it and returned by the public check. */
export function fingerprint(text) {
    let h1 = 0x811c9dc5, h2 = 0x01000193;
    for (let i = 0; i < text.length; i++) {
        const c = text.charCodeAt(i);
        h1 = Math.imul(h1 ^ c, 16777619);
        h2 = Math.imul(h2 ^ c, 2246822519);
    }
    return ((h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0')).toUpperCase().replace(/(.{4})/g, '$1 ').trim();
}
const cardCode = () => `${SCHOOL.tenantId || 'demo'}-R${Math.random().toString(36).slice(2, 8).toUpperCase()}${Date.now().toString(36).slice(-3).toUpperCase()}`;
/** The code of a student's latest published card for an exam (null when not published or on hold). */
export const cardOf = (sid, exam) => {
    const hit = Object.entries(S.reportCodes ?? {}).filter(([, r]) => r.sid === sid && r.exam === exam).sort((a, b) => b[1].at - a[1].at)[0];
    return hit ? { code: hit[0], fp: hit[1].fp, at: hit[1].at } : null;
};
/** What families see: published, and not held for fees. */
export function cardVisible(sid, exam) {
    const s = student(sid);
    const e = S.exams.find(x => x.id === exam);
    const p = e?.published?.[s.sec];
    if (!p)
        return { ok: false, why: 'Not published yet' };
    if (p.held.includes(sid))
        return { ok: false, why: holdFor(sid) ?? 'On hold: speak to the school office' };
    return { ok: true };
}
const examById = (id) => must(S.exams.find(e => e.id === id));
const sheet = (exam, sec, sub) => must(S.marks[exam]?.[sec]?.[sub]);
const version = (m, status, note) => { (m.versions ||= []).push({ at: Date.now(), by: actorName(), status, entries: { ...m.entries }, note }); };
const openSheets = (e) => {
    S.marks[e.id] ||= {};
    SECTIONS.forEach(sec => {
        if (e.levels?.length && !e.levels.includes(levelOfSection(sec)))
            return;
        const subs = classOfSection(sec)?.subjects?.length ? classOfSection(sec).subjects : classOfSection(sec)?.wing === 'Pre-primary' ? PRE_SUBJECTS : SUBJECTS;
        S.marks[e.id][sec] ||= Object.fromEntries(subs.map(sub => [sub, { entries: {}, status: 'open', at: Date.now() }]));
    });
};
export const EX = {
    // ---------- set-up (Exam Controller) ----------
    createExam(x) {
        const name = x.name?.trim();
        const short = x.short?.trim().toUpperCase().slice(0, 6);
        if (!name || !short)
            return { error: 'Give the exam a name and a short code.' };
        if (!EXAM_TYPES[x.type])
            return { error: 'Choose the exam type.' };
        if (!(x.max > 0 && x.max <= 200))
            return { error: 'Maximum marks must be 1–200.' };
        if (!/^\d{4}-\d{2}-\d{2}$/.test(x.from) || !/^\d{4}-\d{2}-\d{2}$/.test(x.to) || x.to < x.from)
            return { error: 'Give the exam window.' };
        const yr = S.years?.find(y => y.id === AY);
        if (yr && (x.from < yr.start || x.to > yr.end))
            return { error: `The window must fall inside ${AY}.` };
        let id = short.toLowerCase().replace(/[^a-z0-9]/g, '') || 'ex';
        let n = 2;
        while (S.exams.some(e => e.id === id))
            id = `${short.toLowerCase()}${n++}`;
        const levels = [...new Set((x.levels || []).map(Number))].filter(l => S.classes.some(c => c.level === l));
        const e = { id, name, short, max: Math.round(x.max), date: x.from, type: x.type, levels, window: { from: x.from, to: x.to }, schedule: [], rooms: [], seating: {}, duty: [], holds: { fees: false, attendance: false }, holdOverride: {}, paperAtt: {}, published: {} };
        S.exams.push(e);
        openSheets(e);
        const ev = emit('ExamCreated', `${name} (${EXAM_TYPES[x.type]}) · ${dfmt(x.from)}–${dfmt(x.to)} · /${e.max}`, ['Marks sheets opened for the classes', 'Add the date sheet, rooms and seating next']);
        commit();
        return { ev };
    },
    setSchedule(exam, rows) {
        const e = examById(exam);
        const w = e.window ?? { from: e.date, to: e.date };
        const seen = new Set();
        const clean = [];
        for (const r of rows || []) {
            if (!r.sub || !r.date)
                continue;
            if (seen.has(r.sub))
                return { error: `${r.sub} appears twice.` };
            seen.add(r.sub);
            if (r.date < w.from || r.date > w.to)
                return { error: `${r.sub}: ${dfmt(r.date)} is outside the exam window.` };
            if (!/^\d\d:\d\d$/.test(r.start) || !/^\d\d:\d\d$/.test(r.end) || r.end <= r.start)
                return { error: `${r.sub}: check the times.` };
            clean.push({ sub: r.sub, date: r.date, start: r.start, end: r.end });
        }
        const clash = clean.find((a, i) => clean.some((b, j) => j !== i && a.date === b.date && a.start < b.end && b.start < a.end));
        if (clash)
            return { error: `Two papers overlap on ${dfmt(clash.date)}.` };
        e.schedule = clean.sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start));
        const ev = emit('DateSheetSaved', `${e.name}: ${clean.length} paper(s)`, ['Shown on admit cards and in student and parent calendars']);
        commit();
        return { ev };
    },
    setRooms(exam, rooms) {
        const e = examById(exam);
        const list = (rooms || []).filter(r => r.name?.trim()).map((r, i) => ({ id: `r${i + 1}`, name: r.name.trim().slice(0, 30), capacity: Math.max(1, Math.round(Number(r.capacity) || 0)) }));
        if (!list.length)
            return { error: 'Add at least one room.' };
        e.rooms = list;
        e.seating = {};
        e.duty = [];
        const ev = emit('ExamRoomsSaved', `${e.name}: ${list.length} room(s), ${list.reduce((a, r) => a + r.capacity, 0)} seats`, ['Run the seating plan next']);
        commit();
        return { ev };
    },
    /** Seats students so neighbours come from different sections (taken in turn from each section). */
    autoSeat(exam) {
        const e = examById(exam);
        const studs = examStudents(e);
        const rooms = e.rooms ?? [];
        const cap = rooms.reduce((a, r) => a + r.capacity, 0);
        if (!rooms.length)
            return { error: 'Add rooms first.' };
        if (cap < studs.length)
            return { error: `${studs.length} students but only ${cap} seats.` };
        const bySec = new Map();
        studs.slice().sort((a, b) => a.roll - b.roll).forEach(s => bySec.set(s.sec, [...(bySec.get(s.sec) ?? []), s]));
        const order = [];
        const qs = [...bySec.values()];
        while (qs.some(q => q.length))
            qs.forEach(q => { const s = q.shift(); if (s)
                order.push(s); });
        e.seating = {};
        let ri = 0, seat = 0;
        order.forEach(s => { while (seat >= rooms[ri].capacity) {
            ri++;
            seat = 0;
        } e.seating[s.id] = { room: rooms[ri].id, seat: ++seat }; });
        const ev = emit('SeatingPlanned', `${e.name}: ${order.length} students in ${new Set(Object.values(e.seating).map(x => x.room)).size} room(s)`, ['Sections alternate so neighbours sit different papers or classes', 'Seat numbers printed on admit cards']);
        commit();
        return { ev };
    },
    /** One invigilator per room per paper, spreading the load, never the teacher of the subject being written. */
    autoDuty(exam) {
        const e = examById(exam);
        const rooms = (e.rooms ?? []).filter(r => Object.values(e.seating ?? {}).some(x => x.room === r.id));
        if (!rooms.length || !e.schedule?.length)
            return { error: 'Set the date sheet and the seating plan first.' };
        const pool = S.staff.filter(x => x.type === 'Teaching' && x.role !== 'principal');
        const load = new Map(pool.map(x => [x.id, 0]));
        const duty = [];
        for (const p of e.schedule)
            for (const r of rooms) {
                const busy = new Set(duty.filter(d => d.date === p.date).map(d => d.staffId));
                const pick = pool.filter(x => !x.subjects.includes(p.sub) && !busy.has(x.id)).sort((a, b) => load.get(a.id) - load.get(b.id))[0];
                if (!pick)
                    return { error: `Not enough invigilators for ${p.sub} on ${dfmt(p.date)}.` };
                duty.push({ date: p.date, sub: p.sub, room: r.id, staffId: pick.id });
                load.set(pick.id, load.get(pick.id) + 1);
            }
        e.duty = duty;
        [...new Set(duty.map(d => d.staffId))].forEach(id => notify(id, 'Exam duty', `${e.name}: ${duty.filter(d => d.staffId === id).map(d => `${dfmt(d.date)} ${d.sub}`).join(', ')}`, 'calendar', 'teacher/day'));
        const ev = emit('InvigilationRostered', `${e.name}: ${duty.length} duty slot(s) for ${new Set(duty.map(d => d.staffId)).size} teacher(s)`, ['Teachers notified', 'Duty counts towards workload and the exam-duty allowance']);
        commit();
        return { ev };
    },
    setHolds(exam, holds) {
        const e = examById(exam);
        e.holds = { fees: !!holds.fees, attendance: !!holds.attendance };
        const held = examStudents(e).filter(s => !admitStatus(e, s.id).ok).length;
        const ev = emit('AdmitHoldsSet', `${e.name}: holds for ${[e.holds.fees && 'overdue fees', e.holds.attendance && 'low attendance'].filter(Boolean).join(' and ') || 'nothing'}`, [`${held} admit card(s) held; the principal can release any of them`]);
        commit();
        return { ev };
    },
    releaseAdmit(exam, sid, reason) {
        const e = examById(exam);
        if (!reason?.trim())
            return { error: 'Give a reason.' };
        if (admitStatus(e, sid).ok)
            return { error: 'This admit card is not held.' };
        (e.holdOverride ||= {})[sid] = { by: actorName(), reason: reason.trim(), at: Date.now() };
        notify(student(sid).parentId, 'Admit card released', `${student(sid).name} · ${e.name}`, 'file', 'parent/academics');
        const ev = emit('AdmitHoldOverridden', `${student(sid).name} · ${e.name} — ${reason.trim()}`, ['Admit card can be printed']);
        commit();
        return { ev };
    },
    /** Exam-day attendance for one paper; absent or medical fills the marks sheet with AB. */
    markPaper(exam, sub, sec, entries) {
        const e = examById(exam);
        const m = S.marks[exam]?.[sec]?.[sub];
        if (!m)
            return { error: 'No marks sheet for this paper.' };
        for (const [sid, v] of Object.entries(entries || {})) {
            if (!PAPER_LABEL[v])
                return { error: 'Use P, AB, M or UFM.' };
            if (student(sid)?.sec !== sec)
                return { error: 'A student is not in this section.' };
        }
        ((e.paperAtt ||= {})[`${sub}|${sec}`] ||= {});
        Object.assign(e.paperAtt[`${sub}|${sec}`], entries);
        let filled = 0;
        if (m.status === 'open' || m.status === 'draft')
            Object.entries(entries).forEach(([sid, v]) => { if ((v === 'AB' || v === 'M') && m.entries[sid] !== 'AB') {
                m.entries[sid] = 'AB';
                filled++;
            } });
        const ufm = Object.entries(entries).filter(([, v]) => v === 'UFM').map(([sid]) => student(sid).name);
        if (ufm.length)
            [...new Set([...controllers(), ...principals()])].forEach(id => notify(id, 'Malpractice reported', `${e.name} · ${sub} · ${sec}: ${ufm.join(', ')}`, 'alert', 'school/exams'));
        const ev = emit('PaperAttendance', `${e.name} · ${sub} · ${sec}: ${Object.values(entries).filter(v => v === 'P').length} present`, [filled ? `${filled} absent mark(s) filled as AB` : 'Marks sheet unchanged', ...(ufm.length ? [`${ufm.length} malpractice case(s) reported to the exam cell`] : [])]);
        commit();
        return { ev };
    },
    // ---------- marks review ----------
    verifyMarks(exam, sec, sub) {
        const m = sheet(exam, sec, sub);
        if (m.status !== 'submitted')
            return { error: 'These marks are not waiting for verification.' };
        if (m.by === me())
            return { error: 'The person who entered the marks can’t verify them.' };
        m.status = 'verified';
        m.verifiedBy = actorName();
        version(m, 'verified');
        controllers().forEach(id => notify(id, 'Marks to lock', `${examById(exam).name} · ${sec} · ${sub} verified by ${actorName()}`, 'award', 'school/exams'));
        const ev = emit('MarksVerified', `${examById(exam).name} · ${sec} · ${sub}`, ['Sent to the exam controller to moderate and lock']);
        commit();
        return { ev };
    },
    returnMarks(exam, sec, sub, reason) {
        const m = sheet(exam, sec, sub);
        if (!['submitted', 'verified'].includes(m.status))
            return { error: 'Only submitted marks can be sent back.' };
        if (!reason?.trim())
            return { error: 'Say what needs fixing.' };
        m.status = 'draft';
        m.returned = reason.trim();
        version(m, 'draft', `Returned: ${reason.trim()}`);
        notify(teacherFor(sec, sub), 'Marks sent back', `${examById(exam).name} · ${sec} · ${sub}: ${reason.trim()}`, 'pen', 'teacher/marks');
        const ev = emit('MarksReturned', `${examById(exam).name} · ${sec} · ${sub} — ${reason.trim()}`, ['Teacher can correct and resubmit']);
        commit();
        return { ev };
    },
    /** Controller locks verified marks, optionally moderating (adding the same marks to every score, within the maximum). */
    lockMarks(exam, sec, sub, moderate = 0, note = '') {
        const m = sheet(exam, sec, sub);
        const ex = examById(exam);
        if (m.status !== 'verified')
            return { error: m.status === 'submitted' ? 'The head of department hasn’t verified these yet.' : 'Only verified marks can be locked.' };
        moderate = Number(moderate) || 0;
        if (moderate && !note.trim())
            return { error: 'Moderation needs a note.' };
        if (Math.abs(moderate) > ex.max * 0.1)
            return { error: `Moderation is limited to ${Math.floor(ex.max * 0.1)} marks.` };
        if (moderate)
            Object.entries(m.entries).forEach(([sid, v]) => { if (typeof v === 'number')
                m.entries[sid] = Math.max(0, Math.min(ex.max, Math.round((v + moderate) * 10) / 10)); });
        m.status = 'locked';
        m.lockedBy = actorName();
        m.at = Date.now();
        version(m, 'locked', moderate ? `Moderated ${moderate > 0 ? '+' : ''}${moderate}: ${note.trim()}` : note.trim() || undefined);
        const vals = Object.values(m.entries).filter((v) => typeof v === 'number');
        const avg = vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length * 10) / 10 : 0;
        const below = vals.filter(v => v / ex.max < 0.4).length;
        const allLocked = subjectsFor(sec).every(x => S.marks[exam]?.[sec]?.[x]?.status === 'locked');
        if (allLocked) {
            const ct = classTeacherOf(sec);
            if (ct)
                notify(ct.id, 'Results ready for remarks', `${ex.name} · ${sec}: every subject is locked`, 'award', 'teacher/remarks');
        }
        const ev = emit('MarksLocked', `${ex.name} · ${sec} · ${sub} · class average ${avg}/${ex.max}${moderate ? ` · moderated ${moderate > 0 ? '+' : ''}${moderate}` : ''}`, [
            `Result processing run for ${sec}`, `${below} student(s) below 40% added to the remedial list`, 'Board internal-assessment file regenerated', 'Holistic Progress Card input recorded',
            allLocked ? 'All subjects locked: class teacher asked for remarks' : 'Families see the marks once the results are published'
        ]);
        commit();
        return { ev };
    },
    // ---------- remarks and co-scholastic grades ----------
    saveRemark(sid, text, co = {}) {
        const s = must(student(sid));
        const r = stageForSection(s.sec);
        const scale = r?.stage.coScholastic.scale ?? [];
        if (!text?.trim())
            return { error: 'Write a remark.' };
        if (text.length > 400)
            return { error: 'Keep the remark under 400 characters.' };
        for (const [area, g] of Object.entries(co)) {
            if (g && !scale.includes(g))
                return { error: `${area}: use ${scale.join(', ')}.` };
            if (r && !r.stage.coScholastic.areas.includes(area))
                return { error: `${area} is not a co-scholastic area for this class.` };
        }
        const cur = S.remarks[sid];
        if (cur?.status === 'approved' || cur?.status === 'submitted')
            return { error: 'This remark is with the principal; ask for it to be sent back.' };
        S.remarks[sid] = { text: text.trim(), co: Object.fromEntries(Object.entries(co).filter(([, g]) => g)), by: actorName(), at: Date.now(), status: 'draft' };
        const ev = emit('RemarkSaved', `${s.name}`, ['Draft; the principal approves before it reaches the report card']);
        commit();
        return { ev };
    },
    submitRemarks(sec) {
        const list = studentsOf(sec).filter(s => !s.left);
        const missing = list.filter(s => !S.remarks[s.id]);
        if (missing.length)
            return { error: `${missing.length} student(s) have no remark: ${missing.slice(0, 3).map(s => s.name).join(', ')}${missing.length > 3 ? '…' : ''}.` };
        list.forEach(s => { const r = S.remarks[s.id]; if (r.status === 'draft' || r.status === 'rejected')
            r.status = 'submitted'; });
        principals().forEach(id => notify(id, 'Remarks to approve', `${sec}: ${list.length} report card remark(s)`, 'pen', 'school/exams'));
        const ev = emit('RemarksSubmitted', `${sec}: ${list.length} remark(s)`, ['Sent to the principal']);
        commit();
        return { ev };
    },
    decideRemarks(sec, ok, note = '') {
        const list = studentsOf(sec).filter(s => !s.left && S.remarks[s.id]?.status === 'submitted');
        if (!list.length)
            return { error: 'No remarks waiting from this section.' };
        if (!ok && !note.trim())
            return { error: 'Say what to change.' };
        list.forEach(s => { const r = S.remarks[s.id]; r.status = ok ? 'approved' : 'rejected'; r.note = ok ? undefined : note.trim(); if (ok)
            r.approvedBy = actorName(); });
        const ct = classTeacherOf(sec);
        if (ct)
            notify(ct.id, ok ? 'Remarks approved' : 'Remarks sent back', ok ? `${sec}: ready to publish` : `${sec}: ${note.trim()}`, 'pen', 'teacher/remarks');
        const ev = emit(ok ? 'RemarksApproved' : 'RemarksReturned', `${sec}: ${list.length} remark(s)${ok ? '' : ` — ${note.trim()}`}`, [ok ? 'Report cards can be published' : 'Class teacher asked to revise']);
        commit();
        return { ev };
    },
    setExamPolicy(p) {
        S.examPolicy = { rankToParents: !!p.rankToParents };
        const ev = emit('ExamPolicySaved', p.rankToParents ? 'Rank shown to families where the board pack allows it' : 'Rank hidden from families', ['Report cards and the parent app follow this']);
        commit();
        return { ev };
    },
    // ---------- publishing ----------
    /** Publishes one exam's results for a section: every subject locked; for term-end exams, remarks approved. */
    publishResults(exam, sec) {
        const e = examById(exam);
        const subs = subjectsFor(sec);
        const notLocked = subs.filter(x => S.marks[exam]?.[sec]?.[x]?.status !== 'locked');
        if (notLocked.length)
            return { error: `Not locked yet: ${notLocked.join(', ')}.` };
        const list = studentsOf(sec).filter(s => !s.left);
        if (isTermEnd(e)) {
            const pend = list.filter(s => S.remarks?.[s.id]?.status !== 'approved');
            if (pend.length)
                return { error: `${pend.length} remark(s) not approved by the principal yet.` };
        }
        if (e.published?.[sec])
            return { error: 'Already published for this section.' };
        const held = list.filter(s => holdFor(s.id)).map(s => s.id);
        const rows = results(exam, sec);
        list.filter(s => !held.includes(s.id)).forEach(s => {
            const r = rows.find(x => x.sid === s.id);
            const code = cardCode();
            const fp = fingerprint([SCHOOL.tenantId, s.adm, s.name, AY, e.id, r.pct ?? '', ...Object.entries(r.subjects).map(([k, v]) => `${k}:${v.mark ?? v.pct ?? ''}`)].join('|'));
            S.reportCodes[code] = { sid: s.id, exam: e.id, at: Date.now(), pct: r.pct, fp, ay: AY };
        });
        (e.published ||= {})[sec] = { at: Date.now(), by: actorName(), held };
        const ptm = (S.ptms || []).find(p => p.status === 'open' && p.secs.includes(sec) && p.date >= todayISO());
        list.forEach(s => {
            if (held.includes(s.id)) {
                notify(s.parentId, 'Report card on hold', `${s.name} · ${e.name}: ${holdFor(s.id)}`, 'lock', 'parent/fees');
                return;
            }
            notify(s.parentId, 'Report card published', `${s.name} · ${e.name}${ptm ? ` · book a PTM slot for ${dfmt(ptm.date)}` : ''}`, 'award', ptm ? 'parent/ptm' : 'parent/academics');
            notify(s.id, 'Results published', `${e.name}`, 'award', 'student/results');
        });
        const annualDone = e.type === 'annual' && enrolledSections().every(x => e.published?.[x]);
        if (annualDone)
            principals().forEach(id => notify(id, 'Annual results published', 'Every section is published. Start the year-end promotion run.', 'award', 'school/yearend'));
        const ev = emit('ReportCardsPublished', `${e.name} · ${sec}: ${list.length - held.length} card(s)${held.length ? `, ${held.length} held for fees` : ''}`, [
            'Parent and Student portals show the results', 'Each card carries a verification code and QR code', ptm ? `PTM booking open for ${dfmt(ptm.date)}` : 'No PTM open for this section',
            ...(annualDone ? ['All annual results out: promotion proposals can start'] : [])
        ]);
        commit();
        return { ev };
    },
};
/** The approved remark for a student (nothing written by the system reaches a report card unapproved). */
export const approvedRemark = (sid) => S.remarks?.[sid]?.status === 'approved' ? S.remarks[sid].text : '';
/** Latest published, unrevoked card code for the student this year. */
export function latestCard(sid) {
    const hit = Object.entries(S.reportCodes ?? {}).filter(([, r]) => r.sid === sid && !r.revoked && r.ay === AY).sort((a, b) => b[1].at - a[1].at)[0];
    return hit ? { code: hit[0], fp: hit[1].fp, exam: hit[1].exam, at: hit[1].at } : null;
}
/** What the public check returns for a report-card code. */
export function verifyCard(code) {
    const r = S.reportCodes?.[code];
    if (!r || r.revoked)
        return { valid: false };
    const s = S.students.find(x => x.id === r.sid);
    const e = S.exams.find(x => x.id === r.exam);
    return { valid: true, kind: `Report card · ${r.ay}`, no: e?.name ?? r.exam, student: s?.name ?? '', className: classOfSection(s?.sec ?? '')?.name ?? s?.sec ?? '', issuedAt: r.at, fingerprint: r.fp, result: r.pct != null ? `${r.pct}%` : undefined };
}
/** Rank is shown only where the pack allows it, and to families only if the school chooses. */
export function showRank(sec) { const r = stageForSection(sec); const fam = ['parent', 'student'].includes(S.session?.portal ?? ''); return r?.stage.rank !== false && (!fam || !!S.examPolicy?.rankToParents); }
// unlock approvals land on the marks sheet's version history too
const prevFinal = approvals.finals.marksUnlock;
approvals.finals.marksUnlock = (ref, ok) => {
    const r = prevFinal?.(ref, ok) ?? null;
    if (ok) {
        const [exam, sec, sub] = ref.split('|');
        const m = S.marks[exam]?.[sec]?.[sub];
        if (m)
            version(m, 'draft', 'Unlocked after approval');
        const e = S.exams.find(x => x.id === exam);
        if (e?.published?.[sec])
            delete e.published[sec];
        Object.values(S.reportCodes ?? {}).forEach(c => { if (c.exam === exam && student(c.sid)?.sec === sec)
            c.revoked = true; });
    }
    return r;
};
