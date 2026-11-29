import { S, A, SCHOOL, AY, uid, emit, notify, commit, todayISO, actorName, must, me, staff, student, studentsOf, classOfSection, onSchoolLoad, teacherFor, subjectsFor, addDays, dfmt, roleHolders, enrolledSections, approvals, SECTIONS, delegatesOf } from './store.js';
import { onJobs } from './attn.js';
import { stageForSection, BP } from './packs.js';
import { boardById } from './boards.js';
/** Lesson plan fields per board; every template has the core five. */
const CORE = ['Learning objectives', 'Learning outcomes', 'Method / activities', 'Resources', 'Assessment'];
export const TEMPLATES = {
    cbse: [...CORE, 'Competency focus', 'Art-integrated / experiential learning'],
    cisce: [...CORE, 'Project or practical link'],
    kseab: [...CORE, 'Kalika Chetarike learning outcome code', 'Remedial plan'],
    default: CORE,
};
export const templateFor = (sec) => TEMPLATES[stageForSection(sec)?.pack.board ?? boardById(SCHOOL.board).id] ?? TEMPLATES.default;
// sample syllabus: real NCERT chapter names for the core subjects, generic units elsewhere
const NCERT = {
    Mathematics: { 6: ['Patterns in Mathematics', 'Lines and Angles', 'Number Play', 'Data Handling and Presentation', 'Prime Time', 'Perimeter and Area'], 7: ['Large Numbers Around Us', 'Arithmetic Expressions', 'A Peek Beyond the Point', 'Expressions using Letter-Numbers', 'Parallel and Intersecting Lines', 'Number Play'], 8: ['Rational Numbers', 'Linear Equations in One Variable', 'Understanding Quadrilaterals', 'Data Handling', 'Squares and Square Roots', 'Cubes and Cube Roots'], 9: ['Number Systems', 'Polynomials', 'Coordinate Geometry', 'Linear Equations in Two Variables', 'Lines and Angles', 'Triangles'], 10: ['Real Numbers', 'Polynomials', 'Pair of Linear Equations in Two Variables', 'Quadratic Equations', 'Arithmetic Progressions', 'Triangles'] },
    Science: { 8: ['Crop Production and Management', 'Microorganisms', 'Coal and Petroleum', 'Combustion and Flame', 'Force and Pressure', 'Friction'], 9: ['Matter in Our Surroundings', 'Is Matter Around Us Pure?', 'Atoms and Molecules', 'Structure of the Atom', 'The Fundamental Unit of Life', 'Tissues'], 10: ['Chemical Reactions and Equations', 'Acids, Bases and Salts', 'Metals and Non-metals', 'Carbon and its Compounds', 'Life Processes', 'Control and Coordination'] },
};
function sampleSyllabus(classId, level, subject) {
    const names = NCERT[subject]?.[level] ?? Array.from({ length: 6 }, (_, i) => `Unit ${i + 1}`);
    const months = ['06', '07', '08', '09', '10', '11', '12', '01'];
    const y = Number(AY.slice(0, 4));
    return names.map((n, i) => ({ id: `${classId}-${subject.slice(0, 3).toLowerCase()}-u${i + 1}`, name: n, topics: [1, 2].map(k => {
            const mm = months[Math.min(months.length - 1, i + (k === 2 && i > 3 ? 1 : 0))];
            return { id: `${classId}-${subject.slice(0, 3).toLowerCase()}-u${i + 1}t${k}`, name: k === 1 ? `${n}: concepts` : `${n}: practice and application`, outcomes: [k === 1 ? `Explains the key ideas of ${n.toLowerCase()}` : `Applies ${n.toLowerCase()} to solve problems`], periods: 4, month: `${Number(mm) >= 6 ? y : y + 1}-${mm}` };
        }) }));
}
onSchoolLoad((st, ctx) => {
    st.syllabus ||= {};
    st.lessonPlans ||= [];
    st.diary ||= {};
    st.resources ||= [];
    st.academicPolicy ||= { lagPct: 15 };
    if (ctx?.sample && !Object.keys(st.syllabus).length) {
        st.classes.filter(c => c.sections.length && c.level >= 1).forEach(c => {
            const subs = c.subjects?.length ? c.subjects : ['English', 'Hindi', 'Kannada', 'Mathematics', 'Science', 'Social Science', 'Computer'];
            st.syllabus[c.id] = Object.fromEntries(subs.map(sub => [sub, sampleSyllabus(c.id, c.level, sub)]));
        });
    }
    if (ctx?.sample && !Object.keys(st.diary).length) {
        // sample diary: most classes close to plan; two lag so the alerts and dashboards have something to show
        const now = todayISO().slice(0, 7);
        st.classes.filter(c => c.sections.length && c.level >= 1).forEach(c => c.sections.forEach(sec => Object.entries(st.syllabus[c.id] ?? {}).forEach(([sub, units]) => {
            const due = units.flatMap(u => u.topics).filter(t => t.month <= now);
            const ratio = (sec.id === '9A' && sub === 'Science') || (sec.id === '8B' && sub === 'Mathematics') ? 0.55 : 0.92;
            const take = due.slice(0, Math.floor(due.length * ratio));
            st.diary[`${sec.id}|${sub}`] = take.map((t, i) => ({ id: `dy-${sec.id}-${sub.slice(0, 3)}-${i}`, date: `${t.month}-${String(10 + (i % 15)).padStart(2, '0')}`, period: i % 6, topicIds: [t.id], note: '', by: '', at: Date.now() - 86400000 * 30 }));
        })));
        if (!st.resources.length)
            st.resources.push({ id: 'rs1', classId: 'c8', subject: 'Mathematics', title: 'Rational Numbers — DIKSHA textbook (QR content)', url: 'https://diksha.gov.in/', kind: 'diksha', by: 'stf_priya', at: Date.now() - 86400000 * 20 });
    }
});
// ---------- coverage ----------
export const syllabusOf = (sec, sub) => S.syllabus?.[classOfSection(sec)?.id ?? '']?.[sub] ?? [];
const diaryKey = (sec, sub) => `${sec}|${sub}`;
export const diaryOf = (sec, sub) => S.diary?.[diaryKey(sec, sub)] ?? [];
/** Covered and expected-by-now share of planned periods, for one section and subject. */
export function coverage(sec, sub, on = todayISO()) {
    const topics = syllabusOf(sec, sub).flatMap(u => u.topics);
    const total = topics.reduce((a, t) => a + t.periods, 0);
    const covered = new Set(diaryOf(sec, sub).flatMap(d => d.topicIds));
    const done = topics.filter(t => covered.has(t.id)).reduce((a, t) => a + t.periods, 0);
    const due = topics.filter(t => t.month <= on.slice(0, 7)).reduce((a, t) => a + t.periods, 0);
    const pct = total ? Math.round(done / total * 100) : 0;
    const expected = total ? Math.round(due / total * 100) : 0;
    return { pct, expected, lag: Math.max(0, expected - pct), covered, topics: topics.length };
}
/** Coverage across a student's subjects, for the student and parent views. */
export const studentCoverage = (sid) => { const s = student(sid); return subjectsFor(s.sec).map(sub => ({ sub, ...coverage(s.sec, sub) })).filter(x => x.topics); };
// ---------- homework load ----------
/** Minutes of homework due on a date for a student (or the busiest student in a section). */
export function loadOn(sec, date, sid) {
    const hws = S.homework.filter(h => h.sec === sec && (h.ext?.[sid ?? ''] ?? h.due) === date);
    const ids = sid ? [sid] : studentsOf(sec).filter(s => !s.left).map(s => s.id);
    return Math.max(0, ...ids.map(id => hws.filter(h => !h.to?.length || h.to.includes(id)).reduce((a, h) => a + (h.minutes ?? 30), 0)));
}
export const dueFor = (h, sid) => h.ext?.[sid] ?? h.due;
export const assignedTo = (h, sid) => !h.to?.length || h.to.includes(sid);
// ---------- jobs: lag alerts and missed homework ----------
onJobs(() => {
    const today = todayISO();
    const out = [];
    const week = `${today.slice(0, 4)}-W${Math.ceil((Number(today.slice(5, 7)) - 1) * 4.35 + Number(today.slice(8, 10)) / 7)}`;
    const lim = S.academicPolicy?.lagPct ?? 15;
    enrolledSections().forEach(sec => subjectsFor(sec).forEach(sub => {
        const c = coverage(sec, sub);
        const key = `lag:${week}:${sec}:${sub}`;
        if (c.topics && c.lag > lim && !S.seq[key]) {
            S.seq[key] = 1;
            const t = teacherFor(sec, sub);
            [t, ...roleHolders('coordinator')].filter(Boolean).forEach(id => notify(id, 'Syllabus behind plan', `${sec} ${sub}: ${c.pct}% covered, ${c.expected}% planned by now`, 'book', 'teacher/lessons'));
            out.push(`Lag alert: ${sec} ${sub}`);
        }
    }));
    S.homework.forEach(h => studentsOf(h.sec).filter(s => !s.left && assignedTo(h, s.id) && !h.subs[s.id] && dueFor(h, s.id) < today).forEach(s => {
        const key = `hwmiss:${h.id}:${s.id}`;
        if (S.seq[key])
            return;
        S.seq[key] = 1;
        notify(s.parentId, 'Homework not submitted', `${s.name.split(' ')[0]} · ${h.subject}: ${h.title} was due ${dfmt(dueFor(h, s.id))}`, 'book', 'parent/academics');
        out.push(`Missed homework: ${s.name}`);
    }));
    return out.length ? [`${out.length} academic alert(s) sent`] : [];
});
// student leave approved → homework due during the leave moves to two days after it
const prevLeave = approvals.finals.studentLeave;
approvals.finals.studentLeave = (ref, ok) => {
    const r = prevLeave?.(ref, ok) ?? null;
    const l = S.studentLeaves.find(x => x.id === ref);
    if (ok && l) {
        const s = student(l.sid);
        const moved = S.homework.filter(h => h.sec === s.sec && assignedTo(h, s.id) && !h.subs[s.id] && dueFor(h, s.id) >= l.from && dueFor(h, s.id) <= l.to);
        moved.forEach(h => { (h.ext ||= {})[s.id] = addDays(l.to, 2); notify(h.by, 'Homework extended', `${s.name} · ${h.title}: due ${dfmt(h.ext[s.id])} (on leave)`, 'book', 'teacher/homework'); });
        if (moved.length)
            notify(s.id, 'Homework extended', `${moved.length} piece(s) now due ${dfmt(addDays(l.to, 2))}`, 'book', 'student/homework');
    }
    return r;
};
const isTeacherOf = (sec, sub) => teacherFor(sec, sub) === me() || S.subs.some(x => x.to === me() && x.sec === sec && x.subject === sub && x.date === todayISO());
const reviewersOf = (teacher) => { const t = staff(teacher); const hod = S.staff.filter(x => !x.left && x.hodOf && x.hodOf === t?.dept && x.id !== teacher).map(x => x.id); return (hod.length ? [...new Set([...hod, ...delegatesOf(hod)])] : roleHolders('coordinator')).filter(id => id !== teacher); };
export const planReviewers = reviewersOf;
export const LP = {
    // ---------- syllabus ----------
    saveSyllabus(classId, subject, units) {
        const c = S.classes.find(x => x.id === classId);
        if (!c)
            return { error: 'Unknown class.' };
        if (!units?.length)
            return { error: 'Add at least one unit.' };
        const clean = [];
        let n = 0;
        for (const [ui, u] of units.entries()) {
            if (!u.name?.trim())
                return { error: `Unit ${ui + 1} needs a name.` };
            if (!u.topics?.length)
                return { error: `${u.name}: add a topic.` };
            const topics = [];
            for (const [ti, t] of u.topics.entries()) {
                if (!t.name?.trim())
                    return { error: `${u.name}: topic ${ti + 1} needs a name.` };
                if (!(t.periods >= 1 && t.periods <= 60))
                    return { error: `${t.name}: planned periods must be 1–60.` };
                if (!/^\d{4}-\d{2}$/.test(t.month))
                    return { error: `${t.name}: choose the month it is planned for.` };
                const old = syllabusOfClass(classId, subject).flatMap(x => x.topics).find(x => x.name === t.name.trim());
                topics.push({ id: old?.id ?? uid('tp'), name: t.name.trim(), outcomes: (t.outcomes || []).map(o => o.trim()).filter(Boolean), periods: Math.round(t.periods), month: t.month });
                n++;
            }
            clean.push({ id: syllabusOfClass(classId, subject)[ui]?.id ?? uid('un'), name: u.name.trim(), topics });
        }
        (S.syllabus[classId] ||= {})[subject] = clean;
        const ev = emit('SyllabusSaved', `${c.name} ${subject}: ${clean.length} unit(s), ${n} topic(s)`, ['Lesson plans and the teaching diary use these topics', 'Coverage recalculated']);
        commit();
        return { ev };
    },
    // ---------- lesson plans ----------
    savePlan(p) {
        if (!isTeacherOf(p.sec, p.subject))
            return { error: 'You don’t teach this subject in this section.' };
        if (!/^\d{4}-\d{2}-\d{2}$/.test(p.week))
            return { error: 'Choose the week.' };
        const valid = new Set(syllabusOf(p.sec, p.subject).flatMap(u => u.topics.map(t => t.id)));
        const topicIds = (p.topicIds || []).filter(t => valid.has(t));
        if (!topicIds.length)
            return { error: 'Pick at least one topic from the syllabus.' };
        const tpl = templateFor(p.sec);
        const missing = tpl.slice(0, 5).filter(f => !p.fields?.[f]?.trim());
        if (missing.length)
            return { error: `Fill in: ${missing.join(', ')}.` };
        const fields = Object.fromEntries(tpl.map(f => [f, (p.fields?.[f] ?? '').trim().slice(0, 1000)]));
        let plan = p.id ? S.lessonPlans.find(x => x.id === p.id) : undefined;
        if (plan && (plan.status === 'submitted' || plan.status === 'approved'))
            return { error: 'This plan is with the reviewer or approved.' };
        if (plan && plan.teacher !== me())
            return { error: 'Only the teacher who wrote the plan can edit it.' };
        if (!plan) {
            plan = { id: uid('lp'), sec: p.sec, subject: p.subject, teacher: me(), week: p.week, topicIds, fields, status: 'draft', at: Date.now() };
            S.lessonPlans.unshift(plan);
        }
        else
            Object.assign(plan, { week: p.week, topicIds, fields, at: Date.now(), status: 'draft', note: undefined });
        const ev = emit('LessonPlanSaved', `${p.sec} ${p.subject}: week of ${dfmt(p.week)}`, ['Draft; submit it for approval']);
        commit();
        return { ev, id: plan.id };
    },
    submitPlan(id) {
        const p = S.lessonPlans.find(x => x.id === id);
        if (!p || p.teacher !== me())
            return { error: 'Not your plan.' };
        if (p.status !== 'draft' && p.status !== 'returned')
            return { error: 'Already submitted.' };
        p.status = 'submitted';
        reviewersOf(p.teacher).forEach(r => notify(r, 'Lesson plan to approve', `${staff(p.teacher).name}: ${p.sec} ${p.subject}, week of ${dfmt(p.week)}`, 'book', 'teacher/lessons'));
        const ev = emit('LessonPlanSubmitted', `${p.sec} ${p.subject}: week of ${dfmt(p.week)}`, ['Sent to the head of department']);
        commit();
        return { ev };
    },
    decidePlan(id, ok, note = '') {
        const p = S.lessonPlans.find(x => x.id === id);
        if (!p || p.status !== 'submitted')
            return { error: 'Nothing to decide.' };
        if (p.teacher === me())
            return { error: 'You can’t approve your own plan.' };
        if (!ok && !note.trim())
            return { error: 'Say what to change.' };
        p.status = ok ? 'approved' : 'returned';
        p.reviewer = actorName();
        p.note = note.trim() || undefined;
        notify(p.teacher, ok ? 'Lesson plan approved' : 'Lesson plan returned', `${p.sec} ${p.subject}, week of ${dfmt(p.week)}${note ? ` · ${note.trim()}` : ''}`, 'book', 'teacher/lessons');
        const ev = emit(ok ? 'LessonPlanApproved' : 'LessonPlanReturned', `${staff(p.teacher).name}: ${p.sec} ${p.subject}`, [ok ? 'Counts towards lesson-plan compliance' : 'Teacher asked to revise']);
        commit();
        return { ev };
    },
    // ---------- teaching diary ----------
    logDiary(sec, sub, date, period, topicIds, note = '') {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > todayISO())
            return { error: 'The diary is for periods already taught.' };
        if (date < addDays(todayISO(), -7))
            return { error: 'Diary entries can be added up to a week late.' };
        const valid = new Set(syllabusOf(sec, sub).flatMap(u => u.topics.map(t => t.id)));
        const ids = (topicIds || []).filter(t => valid.has(t));
        if (!ids.length && !note.trim())
            return { error: 'Tick the topics covered or add a note.' };
        const list = (S.diary[diaryKey(sec, sub)] ||= []);
        if (list.some(d => d.date === date && d.period === period))
            return { error: 'This period is already in the diary.' };
        list.push({ id: uid('dy'), date, period: Number(period), topicIds: ids, note: note.trim().slice(0, 300), by: me(), at: Date.now() });
        const c = coverage(sec, sub);
        const ev = emit('DiaryLogged', `${sec} ${sub} · ${dfmt(date)} P${Number(period) + 1}: ${ids.length} topic(s)`, [`Coverage ${c.pct}% (plan ${c.expected}% by now)`, 'Parent and student syllabus progress updated']);
        commit();
        return { ev };
    },
    // ---------- resources ----------
    addResource(r) {
        if (!S.classes.some(c => c.id === r.classId))
            return { error: 'Choose a class.' };
        if (!r.title?.trim())
            return { error: 'Give it a title.' };
        let u;
        try {
            u = new URL(r.url);
        }
        catch {
            return { error: 'Give a full link starting with https://' };
        }
        if (u.protocol !== 'https:')
            return { error: 'Only https links are allowed.' };
        const kind = /(^|\.)diksha\.gov\.in$/.test(u.hostname) ? 'diksha' : /(youtube\.com|youtu\.be|vimeo\.com)$/.test(u.hostname) ? 'video' : 'link';
        S.resources.unshift({ id: uid('rs'), classId: r.classId, subject: r.subject, topicId: r.topicId || undefined, title: r.title.trim().slice(0, 120), url: u.toString(), kind, by: me(), at: Date.now() });
        const ev = emit('ResourceAdded', `${r.subject}: ${r.title.trim()}${kind === 'diksha' ? ' (DIKSHA)' : ''}`, ['Shown to students of the class under Learning']);
        commit();
        return { ev };
    },
    removeResource(id) {
        const r = S.resources.find(x => x.id === id);
        if (!r)
            return { error: 'Not found.' };
        S.resources = S.resources.filter(x => x !== r);
        const ev = emit('ResourceRemoved', r.title, []);
        commit();
        return { ev };
    },
    // ---------- homework ----------
    /** Assigns homework; returns a warning (and assigns nothing) when the day's load would pass the cap, unless forced. */
    assign(h) {
        if (!h.title?.trim())
            return { error: 'Give the homework a title.' };
        if (!/^\d{4}-\d{2}-\d{2}$/.test(h.due) || h.due < todayISO())
            return { error: 'Choose a due date from today.' };
        const minutes = Math.round(Number(h.minutes) || 30);
        if (minutes < 5 || minutes > 240)
            return { error: 'Estimated time must be 5–240 minutes.' };
        const max = Number(h.max) || 10;
        const rubric = (h.rubric || []).filter(r => r.criterion?.trim() && r.max > 0).map(r => ({ criterion: r.criterion.trim().slice(0, 60), max: Math.round(r.max) }));
        if (rubric.length && rubric.reduce((a, r) => a + r.max, 0) !== max)
            return { error: `The rubric adds to ${rubric.reduce((a, r) => a + r.max, 0)}, not the maximum of ${max}.` };
        const inSec = new Set(studentsOf(h.sec).filter(s => !s.left).map(s => s.id));
        const to = (h.to || []).filter(id => inSec.has(id));
        if (h.to?.length && !to.length)
            return { error: 'Pick students from this section.' };
        const cap = S.policy.homeworkCap;
        const ids = to.length ? to : [...inSec];
        const worst = Math.max(0, ...ids.map(id => loadOn(h.sec, h.due, id))) + minutes;
        if (cap && worst > cap && !h.force)
            return { error: `That day would have ${worst} minutes of homework, over the ${cap}-minute cap.`, over: worst };
        A.assignHomework({ sec: h.sec, subject: h.subject, title: h.title, desc: h.desc, due: h.due, max, to: to.length ? to : undefined, minutes });
        const hw = S.homework[0];
        if (rubric.length)
            hw.rubric = rubric;
        if (h.files?.length)
            hw.files = h.files.map(f => f.slice(0, 120));
        const ev = emit('HomeworkLoadChecked', `${h.sec} ${h.subject}: ${minutes} min · ${to.length ? `${to.length} student(s)` : 'whole section'}`, [worst > (cap || Infinity) ? `Over the ${cap}-minute cap (${worst} min), assigned anyway` : `Load on ${dfmt(h.due)}: ${worst} of ${cap || '—'} minutes`, rubric.length ? `${rubric.length}-criterion rubric` : 'Marked out of the maximum']);
        commit();
        return { ev };
    },
    /** Teacher grades one submission (by rubric when there is one) and returns it with feedback. */
    returnWork(hwId, sid, x) {
        const hw = must(S.homework.find(h => h.id === hwId));
        const sub = hw.subs[sid];
        if (!sub)
            return { error: 'No submission to return.' };
        let grade = Number(x.grade);
        if (hw.rubric?.length) {
            for (const r of hw.rubric) {
                const v = Number(x.scores?.[r.criterion]);
                if (!(v >= 0 && v <= r.max))
                    return { error: `${r.criterion}: 0–${r.max}.` };
            }
            grade = hw.rubric.reduce((a, r) => a + Number(x.scores[r.criterion]), 0);
            sub.scores = { ...x.scores };
        }
        if (!(grade >= 0 && grade <= hw.max))
            return { error: `Grade must be 0–${hw.max}.` };
        if (!x.feedback?.trim())
            return { error: 'Add feedback for the student.' };
        sub.grade = grade;
        sub.feedback = x.feedback.trim().slice(0, 500);
        sub.returnedAt = Date.now();
        sub.resubmit = !!x.resubmit;
        notify(sid, x.resubmit ? 'Homework returned: redo it' : 'Homework returned', `${hw.title}: ${grade}/${hw.max} · ${sub.feedback}`, 'award', 'student/homework');
        const ev = emit('HomeworkReturned', `${student(sid).name} · ${hw.title}: ${grade}/${hw.max}`, [x.resubmit ? 'Student asked to resubmit' : 'Feedback sent', 'Marks available for internal assessment']);
        commit();
        return { ev };
    },
    resubmit(hwId, sid, text, file) {
        const hw = must(S.homework.find(h => h.id === hwId));
        const sub = hw.subs[sid];
        if (!sub?.resubmit)
            return { error: 'This homework wasn’t returned for a redo.' };
        (sub.history ||= []).push({ at: sub.at, text: sub.text, file: sub.file, grade: sub.grade, feedback: sub.feedback });
        Object.assign(sub, { at: Date.now(), text, file, grade: null, resubmit: false, feedback: undefined, returnedAt: undefined, scores: undefined });
        notify(hw.by, 'Homework resubmitted', `${student(sid).name} · ${hw.title}`, 'inbox', 'teacher/homework');
        const ev = emit('HomeworkResubmitted', `${student(sid).name} · ${hw.title}`, ['Back in the review queue']);
        commit();
        return { ev };
    },
    /** Fills a teacher-entered internal-assessment component from the average of graded homework in the subject. */
    homeworkToIa(sec, sub, comp) {
        const r = stageForSection(sec);
        const c = r?.stage.components.find(x => x.id === comp);
        if (!c || c.fromExams)
            return { error: 'Choose a component the teacher fills in.' };
        const hws = S.homework.filter(h => h.sec === sec && h.subject === sub);
        if (!hws.length)
            return { error: 'No homework in this subject yet.' };
        const entries = {};
        studentsOf(sec).filter(s => !s.left).forEach(s => {
            const g = hws.filter(h => assignedTo(h, s.id)).map(h => { const x = h.subs[s.id]; return x && typeof x.grade === 'number' ? x.grade / h.max : 0; });
            if (g.length)
                entries[s.id] = Math.round(g.reduce((a, b) => a + b, 0) / g.length * c.max * 10) / 10;
        });
        const res = BP.recordIa(sec, sub, comp, entries);
        if (res.error && !res.ev)
            return res;
        const ev = emit('HomeworkToInternalMarks', `${sec} ${sub}: ${c.name} from ${hws.length} homework(s)`, ['Missing homework counts as zero', 'Teacher can still adjust before locking']);
        commit();
        return { ev };
    },
    setHomeworkCap(minutes) {
        if (!(minutes >= 0 && minutes <= 600))
            return { error: 'Cap must be 0–600 minutes (0 for no cap).' };
        S.policy.homeworkCap = Math.round(minutes);
        const ev = emit('HomeworkCapSet', minutes ? `${Math.round(minutes)} minutes a day per student` : 'No daily cap', ['Teachers are warned before going over']);
        commit();
        return { ev };
    },
    setLagThreshold(pct) {
        if (!(pct >= 1 && pct <= 100))
            return { error: 'Threshold must be 1–100%.' };
        S.academicPolicy = { lagPct: Math.round(pct) };
        const ev = emit('LagThresholdSet', `Lag alert at ${Math.round(pct)}% behind plan`, ['Checked weekly for every section and subject']);
        commit();
        return { ev };
    },
};
const syllabusOfClass = (classId, sub) => S.syllabus?.[classId]?.[sub] ?? [];
/** Lesson-plan compliance per teacher: approved plans this term against the weeks taught. */
export function planCompliance() {
    const teachers = new Map();
    SECTIONS.forEach(sec => Object.values(S.allocations?.[sec] ?? {}).forEach(t => { if (t)
        teachers.set(t, (teachers.get(t) ?? 0) + 1); }));
    return [...teachers.entries()].map(([t, n]) => ({ teacher: t, name: staff(t)?.name ?? t, approved: S.lessonPlans.filter(p => p.teacher === t && p.status === 'approved').length, pending: S.lessonPlans.filter(p => p.teacher === t && p.status === 'submitted').length, classes: n }));
}
