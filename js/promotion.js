import { S, AY, uid, emit, notify, commit, todayISO, actorName, must, student, studentsOf, classOfSection, onSchoolLoad, setYear, addSectionTo, markNum, examMax, SECTIONS, syncSections, subjectsOfStudent, studentAttPct, classTeacherOf, roleHolders, rupee, lateFee, PRE_SUBJECTS, SUBJECTS, principals } from './store.js';
import { clearance, certHooks } from './ops.js';
import { raiseFeesFor } from './fees.js';
import { postRefund } from './finance.js';
import { stageForSection, levelOfSection, boardBest } from './packs.js';
export const DECISION_LABEL = { promote: 'Promote', detain: 'Detain', conditional: 'Re-exam', graduate: 'Passed out' };
onSchoolLoad(st => {
    st.detention ||= { classes: [5, 8], on: true };
    st.archive ||= {};
    st.progression ||= {};
    st.results ||= {};
    st.refunds ||= [];
    st.studentIssues ||= [];
    st.promotionHistory ||= [];
    st.students.forEach(s => { if (s.left && !s.exit)
        s.exit = { kind: 'transferred', date: s.left, lastClass: s.sec }; });
});
export const nextAyOf = (ay) => { const y = Number(ay.slice(0, 4)) + 1; return `${y}-${String((y + 1) % 100).padStart(2, '0')}`; };
const topLevel = () => Math.max(...S.classes.filter(c => c.sections.length).map(c => c.level));
const nextClass = (level) => S.classes.filter(c => c.level > level).sort((a, b) => a.level - b.level)[0];
/** The year's result in one subject: exams weighted as the pack says, over the exams that have locked marks. */
export function subjectPct(sid, sub) {
    const s = student(sid);
    const r = stageForSection(s.sec);
    const exams = r?.stage.terms.flatMap(t => t.exams) ?? S.exams.map(e => ({ id: e.id, weight: 1 }));
    let w = 0, sum = 0;
    exams.forEach(e => { const m = markNum(e.id, s.sec, sub, sid); if (m == null || !S.exams.some(x => x.id === e.id))
        return; w += e.weight; sum += (m / examMax(e.id)) * 100 * e.weight; });
    return w ? Math.round(sum / w * 10) / 10 : null;
}
/** Overall result and failed subjects under the pack's pass rule (best-of where the pack says). */
export function yearResult(sid) {
    const s = student(sid);
    const r = stageForSection(s.sec);
    const subs = subjectsOfStudent(sid);
    const subjects = {};
    subs.forEach(x => { subjects[x] = subjectPct(sid, x); });
    const pass = r?.stage.pass.subject ?? 33;
    const grace = r?.stage.pass.grace ?? 0;
    const all = Object.entries(subjects).filter(([, v]) => v != null);
    // every subject must be passed; best-of only decides the overall percentage
    const fails = all.filter(([, v]) => v + grace < pass).map(([k]) => k);
    let vals = all;
    if (r?.stage.pass.bestOf && vals.length > r.stage.pass.bestOf)
        vals = vals.slice().sort((a, b) => b[1] - a[1]).slice(0, r.stage.pass.bestOf);
    const pct = vals.length ? Math.round(vals.reduce((a, [, v]) => a + v, 0) / vals.length * 10) / 10 : null;
    return { pct, fails, subjects };
}
/** What the rules say for one student. Fees never decide promotion. */
export function proposeFor(s) {
    const level = levelOfSection(s.sec);
    const r = stageForSection(s.sec);
    const att = studentAttPct(s.id);
    const res = yearResult(s.id);
    const reasons = [];
    const needAtt = r?.pack.attendancePct ?? 75;
    const det = S.detention;
    if (level <= 0 || r?.stage.assessment === 'observation')
        return { proposal: level >= topLevel() ? 'graduate' : 'promote', reasons: ['Pre-primary: no exams, moves up with the age group'], pct: null, fails: [], att };
    if (level >= topLevel()) {
        const best = boardBest(s.id);
        const be = r?.stage.boardExam;
        const failedBoard = Object.entries(best).filter(([, b]) => b.mark === 'AB' || b.mark < (r?.stage.pass.subject ?? 33)).map(([k]) => k);
        if (be && Object.keys(best).length && failedBoard.length)
            return { proposal: 'conditional', reasons: [`Board exam not cleared in ${failedBoard.join(', ')}; supplementary or next attempt`], pct: res.pct, fails: failedBoard, att };
        return { proposal: 'graduate', reasons: [Object.keys(best).length ? 'Board exam passed' : 'Final class of the school'], pct: res.pct, fails: res.fails, att };
    }
    if (res.pct == null)
        reasons.push('No locked marks this year');
    // elementary classes (1–8): RTE no-detention, except the state's detention classes after a re-exam
    if (level <= 8) {
        if (res.fails.length && det.on && det.classes.includes(level))
            return { proposal: 'conditional', reasons: [`Below ${r?.stage.pass.subject}% in ${res.fails.join(', ')}: re-exam within two months, detained only if not cleared (RTE s.16)`], pct: res.pct, fails: res.fails, att };
        if (res.fails.length)
            reasons.push(`Below the pass mark in ${res.fails.join(', ')}: remedial support (no detention in Class ${level})`);
        if (att < needAtt)
            reasons.push(`Attendance ${att}% (below ${needAtt}%); no detention for attendance in elementary classes`);
        return { proposal: 'promote', reasons: reasons.length ? reasons : ['Passed'], pct: res.pct, fails: res.fails, att };
    }
    // secondary: compartment for one or two subjects, detain for more; attendance shortfall needs condonation
    if (res.fails.length > 2)
        return { proposal: 'detain', reasons: [`Failed ${res.fails.length} subjects (${res.fails.join(', ')})`], pct: res.pct, fails: res.fails, att };
    if (res.fails.length)
        reasons.push(`Compartment in ${res.fails.join(', ')}`);
    if (att < needAtt)
        reasons.push(`Attendance ${att}% below ${needAtt}%: needs the principal's condonation`);
    return { proposal: reasons.length ? 'conditional' : 'promote', reasons: reasons.length ? reasons : ['Passed'], pct: res.pct, fails: res.fails, att };
}
const label = (sec) => `${classOfSection(sec)?.name ?? sec}`;
const run = () => S.promotion?.status === 'draft' ? S.promotion : undefined;
export const PR = {
    saveDetention(classes, on) {
        const c = [...new Set((classes || []).map(Number))].filter(n => [5, 8].includes(n));
        S.detention = { classes: c, on: !!on };
        const ev = emit('DetentionRuleSaved', on && c.length ? `Detention after re-exam in Class ${c.join(' and ')}` : 'No detention in classes 1–8', ['Year-end proposals use this rule']);
        commit();
        return { ev };
    },
    /** Principal or coordinator starts the year-end run: every active student gets a proposal. */
    proposePromotion() {
        if (run())
            return { error: 'A promotion run is already open. Finish or discard it first.' };
        const rows = {};
        S.students.filter(s => !s.left).forEach(s => { rows[s.id] = proposeFor(s); });
        S.promotion = { from: AY, to: nextAyOf(AY), status: 'draft', at: Date.now(), by: actorName(), rows, confirmed: {} };
        const n = (d) => Object.values(rows).filter(r => r.proposal === d).length;
        const secs = [...new Set(S.students.filter(s => !s.left).map(s => s.sec))];
        secs.forEach(sec => { const ct = classTeacherOf(sec); if (ct)
            notify(ct.id, 'Promotion list to confirm', `${sec}: check each student's proposed result for ${nextAyOf(AY)}`, 'award', 'teacher/promotion'); });
        const ev = emit('PromotionProposed', `${AY} → ${nextAyOf(AY)}: ${n('promote')} promote, ${n('conditional')} re-exam, ${n('detain')} detain, ${n('graduate')} passed out`, [
            `Class teachers of ${secs.length} section(s) asked to confirm`, 'Pending fees don’t affect promotion; they carry forward as arrears'
        ]);
        commit();
        return { ev };
    },
    /** Class teacher (or principal) sets the final decision for one student, with a note when it differs. */
    setDecision(sid, d, note = '') {
        const p = run();
        if (!p?.rows[sid])
            return { error: 'No open promotion run for this student.' };
        if (!DECISION_LABEL[d])
            return { error: 'Unknown decision.' };
        const s = must(student(sid));
        const row = p.rows[sid];
        if (p.confirmed[s.sec])
            return { error: `${s.sec} is already confirmed; the principal can reopen it.` };
        const level = levelOfSection(s.sec);
        if (d === 'detain' && level >= 1 && level <= 8 && !(S.detention.on && S.detention.classes.includes(level)))
            return { error: `Class ${level} can’t detain a student (RTE no-detention).` };
        if (d === 'detain' && level >= 1 && level <= 8 && row.proposal !== 'conditional' && row.final !== 'conditional')
            return { error: 'Detention in classes 5 and 8 needs a re-exam first.' };
        if (d === 'graduate' && level < topLevel())
            return { error: 'Only the final class can pass out.' };
        if (d !== row.proposal && !note.trim())
            return { error: 'Give a reason when the decision differs from the proposal.' };
        row.final = d;
        row.note = note.trim() || undefined;
        const ev = emit('PromotionDecision', `${s.name} (${s.sec}): ${DECISION_LABEL[d]}${note ? ` — ${note.trim()}` : ''}`, ['Recorded on the promotion list']);
        commit();
        return { ev };
    },
    confirmSection(sec) {
        const p = run();
        if (!p)
            return { error: 'No open promotion run.' };
        const list = studentsOf(sec).filter(s => !s.left && p.rows[s.id]);
        if (!list.length)
            return { error: 'No students in this section.' };
        const open = list.filter(s => (p.rows[s.id].final ?? p.rows[s.id].proposal) === 'conditional');
        if (open.length)
            return { error: `${open.length} re-exam result(s) still open: ${open.slice(0, 3).map(s => s.name).join(', ')}. Record promote or detain after the re-exam.` };
        p.confirmed[sec] = { by: actorName(), at: Date.now() };
        const all = [...new Set(Object.keys(p.rows).map(id => student(id).sec))];
        const left = all.filter(x => !p.confirmed[x]);
        if (!left.length)
            principals().forEach(id => notify(id, 'Promotion ready', `All ${all.length} sections confirmed for ${p.to}`, 'award', 'school/promotion'));
        const ev = emit('PromotionSectionConfirmed', `${sec}: ${list.length} student(s) confirmed`, [left.length ? `${left.length} section(s) still to confirm` : 'All sections confirmed; the principal can run the promotion']);
        commit();
        return { ev };
    },
    reopenSection(sec) {
        const p = run();
        if (!p?.confirmed[sec])
            return { error: 'This section is not confirmed.' };
        delete p.confirmed[sec];
        const ev = emit('PromotionSectionReopened', `${sec} reopened by ${actorName()}`, ['The class teacher can change decisions again']);
        commit();
        return { ev };
    },
    discardPromotion() {
        if (!run())
            return { error: 'No open promotion run.' };
        S.promotion = undefined;
        const ev = emit('PromotionDiscarded', 'Promotion run discarded', ['Nothing was moved']);
        commit();
        return { ev };
    },
    /** Principal runs the promotion once every section is confirmed. */
    confirmPromotion() {
        const p = run();
        if (!p)
            return { error: 'No open promotion run.' };
        const secsNow = [...new Set(Object.keys(p.rows).map(id => student(id)?.sec).filter(Boolean))];
        const missing = secsNow.filter(x => !p.confirmed[x]);
        if (missing.length)
            return { error: `Waiting for class teachers to confirm: ${missing.join(', ')}.` };
        const from = p.from, to = p.to;
        const today = todayISO();
        const decided = Object.entries(p.rows).map(([sid, r]) => ({ s: must(student(sid)), d: (r.final ?? r.proposal), r }));
        if (decided.some(x => x.d === 'conditional'))
            return { error: 'Re-exam results are still open.' };
        // 1. archive the year
        S.archive[from] = { timetable: structuredClone(S.timetable ?? {}), allocations: structuredClone(S.allocations ?? {}), marks: structuredClone(S.marks), iaMarks: structuredClone(S.iaMarks ?? {}), hpc: structuredClone(S.hpc ?? {}) };
        S.results[from] = Object.fromEntries(decided.map(({ s, d, r }) => [s.id, { cls: label(s.sec), sec: s.sec, pct: r.pct, decision: d, att: r.att }]));
        S.progression[from] = Object.fromEntries(decided.map(({ s, d }) => [s.id, d === 'promote' ? 'promoted' : d === 'detain' ? 'detained' : 'passed out']));
        // 2. arrears: every unpaid demand of the closing year is carried forward
        let arrears = 0;
        S.demands.forEach(dm => { dm.ay ||= from; if (dm.status === 'due' && dm.ay === from) {
            dm.arrear = true;
            if (!/^Arrears/.test(dm.title))
                dm.title = `Arrears ${from} · ${dm.title}`;
            arrears += dm.amount + lateFee(dm);
        } });
        // 3. move students: passed out leave; promoted go to the next class (same section letter when it has room)
        const sectionsAdded = [];
        const load = {};
        const stays = decided.filter(x => x.d === 'detain').map(x => x.s);
        stays.forEach(s => { load[s.sec] = (load[s.sec] ?? 0) + 1; });
        const exitDate = S.years?.find(y => y.id === from)?.end ?? today;
        decided.filter(x => x.d === 'graduate').forEach(({ s }) => {
            s.left = exitDate;
            s.exit = { kind: 'passed out', date: exitDate, lastClass: label(s.sec) };
            s.route = null;
            if (S.hostel)
                S.hostel.beds = S.hostel.beds.filter(b => b.sid !== s.id);
            // future fees of a student who has passed out are cancelled
            S.demands = S.demands.filter(dm => !(dm.sid === s.id && dm.status === 'due' && dm.due > exitDate));
        });
        const movers = decided.filter(x => x.d === 'promote').sort((a, b) => b.s.sec.localeCompare(a.s.sec) || a.s.name.localeCompare(b.s.name));
        const plan = movers.map(({ s }) => {
            const cur = must(classOfSection(s.sec));
            const nx = must(nextClass(cur.level));
            const letter = cur.sections.find(x => x.id === s.sec)?.name ?? 'A';
            return { s, nx, letter };
        });
        plan.forEach(({ s, nx, letter }) => {
            let target = nx.sections.find(x => x.name === letter && (load[x.id] ?? 0) < x.capacity) ?? nx.sections.find(x => (load[x.id] ?? 0) < x.capacity);
            if (!target) {
                target = addSectionTo(nx, 40);
                sectionsAdded.push(target.id);
            }
            load[target.id] = (load[target.id] ?? 0) + 1;
            if (levelOfSection(s.sec) <= 8 && nx.level >= 9)
                s.boardSubjects = undefined; // board subjects are chosen afresh in Class 9
            s.sec = target.id;
        });
        syncSections();
        // roll numbers by name in every section
        [...new Set(S.students.filter(s => !s.left).map(s => s.sec))].forEach(sec => studentsOf(sec).filter(s => !s.left).sort((a, b) => a.name.localeCompare(b.name)).forEach((s, i) => { s.roll = i + 1; }));
        // 4. the new year: current → closed, next → current; exams and fee instalments move a year on
        const shift = (d) => d && /^\d{4}/.test(d) ? `${Number(d.slice(0, 4)) + 1}${d.slice(4)}` : d;
        const cur = S.years.find(y => y.id === from);
        if (cur)
            cur.status = 'closed';
        let nextY = S.years.find(y => y.id === to);
        if (!nextY) {
            nextY = { id: to, start: shift(cur?.start ?? `${from.slice(0, 4)}-06-01`), end: shift(cur?.end ?? `${Number(from.slice(0, 4)) + 1}-03-31`), status: 'current' };
            S.years.push(nextY);
        }
        nextY.status = 'current';
        setYear(to);
        S.exams.forEach(e => { e.date = shift(e.date); });
        if (S.fees)
            S.fees.instalments.forEach(i => { i.due = shift(i.due); });
        // fresh mark sheets and internal marks; last year's are in the archive
        S.marks = Object.fromEntries(S.exams.map(e => [e.id, Object.fromEntries(SECTIONS.map(sec => [sec, Object.fromEntries((classOfSection(sec)?.subjects?.length ? classOfSection(sec).subjects : classOfSection(sec)?.wing === 'Pre-primary' ? PRE_SUBJECTS : SUBJECTS).map(sub => [sub, { entries: {}, status: 'open', at: Date.now() }]))]))]));
        S.iaMarks = {};
        S.iaLock = {};
        S.hpc = {};
        // 5. next year's fee plan for everyone still on roll
        let raised = 0;
        S.students.filter(s => !s.left).forEach(s => { raised += raiseFeesFor(s, { isNew: false }).demands.reduce((a, d) => a + d.amount, 0); });
        // 6. tell families
        decided.forEach(({ s, d }) => notify(s.parentId, d === 'graduate' ? 'Congratulations!' : 'Result for the year', d === 'promote' ? `${s.name} moves to ${label(s.sec)} (${s.sec}) for ${to}.` : d === 'detain' ? `${s.name} will repeat ${label(s.sec)} in ${to}. The class teacher will call you.` : `${s.name} has passed out. The record stays available as alumni.`, 'award', 'parent/home'));
        const promoted = movers.length, detained = stays.length, graduated = decided.filter(x => x.d === 'graduate').length;
        p.status = 'done';
        p.done = { at: Date.now(), by: actorName(), promoted, detained, graduated, arrears, sectionsAdded };
        S.promotionHistory.unshift(p);
        S.promotion = undefined;
        const ev = emit('PromotionCompleted', `${from} → ${to}: ${promoted} promoted, ${detained} detained, ${graduated} passed out`, [
            `${to} is now the current year; ${from} timetable, marks and internal marks archived`,
            `${sectionsAdded.length ? `New section(s): ${sectionsAdded.join(', ')}; ` : ''}roll numbers reassigned by name`,
            `${rupee(arrears)} unpaid carried forward as arrears`, `New fee plans raised: ${rupee(raised)}`,
            'UDISE+ progression recorded (promoted, detained, passed out)', `${graduated} student(s) moved to alumni; their logins close`
        ]);
        commit();
        return { ev };
    },
    // ---------- exit and transfer certificate ----------
    /** A department signs off a TC request once its own check is clear. */
    clearTc(certId, dept) {
        const c = S.certificates?.find(x => x.id === certId && x.kind === 'tc' && x.status === 'requested');
        if (!c)
            return { error: 'No open TC request.' };
        const row = exitClearance(c.sid).find(x => x.dept === dept);
        if (!row)
            return { error: 'Unknown department.' };
        if (!row.ok)
            return { error: `${dept} can’t sign off: ${row.detail}.` };
        (c.clear ||= {})[dept] = { by: actorName(), at: Date.now() };
        const left = exitClearance(c.sid).filter(x => !c.clear?.[x.dept]);
        if (!left.length)
            principals().forEach(id => notify(id, 'TC ready to approve', `${student(c.sid).name}: every department has cleared`, 'file', 'school/certificates'));
        const ev = emit('TcCleared', `${student(c.sid).name}: ${dept} cleared`, [left.length ? `Waiting for ${left.map(x => x.dept).join(', ')}` : 'All departments cleared; the principal can issue the TC']);
        commit();
        return { ev };
    },
    /** Ends transport and hostel for a leaving student (future fees for them are cancelled). */
    endServices(sid) {
        const s = must(student(sid));
        const out = [];
        if (s.route) {
            out.push(`Transport route ${s.route} ended`);
            s.route = null;
        }
        if (S.hostel?.beds.some(b => b.sid === sid)) {
            S.hostel.beds = S.hostel.beds.filter(b => b.sid !== sid);
            out.push('Hostel bed released');
        }
        const today = todayISO();
        const before = S.demands.length;
        S.demands = S.demands.filter(d => !(d.sid === sid && d.status === 'due' && d.due > today && /transport|hostel/i.test(d.head)));
        if (before !== S.demands.length)
            out.push(`${before - S.demands.length} future transport or hostel instalment(s) cancelled`);
        if (!out.length)
            return { error: 'No transport or hostel service to end.' };
        const ev = emit('ServicesEnded', `${s.name}: ${out.join(', ')}`, ['Route roster and hostel register updated']);
        commit();
        return { ev };
    },
    lendToStudent(sid, item) {
        const s = must(student(sid));
        if (!item?.trim())
            return { error: 'Name the item.' };
        S.studentIssues.push({ id: uid('si'), sid, item: item.trim().slice(0, 60), at: Date.now(), by: actorName() });
        const ev = emit('StoresLent', `${item.trim()} lent to ${s.name}`, ['Must be returned before a transfer certificate']);
        commit();
        return { ev };
    },
    returnFromStudent(id) {
        const x = S.studentIssues.find(i => i.id === id && !i.returned);
        if (!x)
            return { error: 'Nothing to return.' };
        x.returned = Date.now();
        const ev = emit('StoresReturned', `${x.item} returned by ${student(x.sid).name}`, ['Stores clearance updated']);
        commit();
        return { ev };
    },
    /** Accountant pays out a refundable deposit after the TC. */
    payRefund(id, mode) {
        const t = S.refunds.find(x => x.id === id && x.status === 'open');
        if (!t)
            return { error: 'No open refund.' };
        if (!/^(cash|bank|neft|upi|cheque)$/i.test(mode))
            return { error: 'Choose cash, bank transfer, UPI or cheque.' };
        t.voucher = postRefund(t.amount, mode, `Deposit refund · ${student(t.sid).name}`, t.id);
        t.status = 'paid';
        t.paidAt = Date.now();
        t.by = actorName();
        notify(student(t.sid).parentId, 'Deposit refunded', `${rupee(t.amount)} for ${student(t.sid).name} by ${mode}`, 'rupee', 'parent/fees');
        const ev = emit('DepositRefunded', `${student(t.sid).name}: ${rupee(t.amount)} by ${mode}`, [t.voucher ? `Payment voucher ${t.voucher} (deposits liability cleared)` : 'Recorded']);
        commit();
        return { ev };
    },
};
/** Departments that clear a student before a TC: the original checks plus transport and stores. */
export function exitClearance(sid) {
    const s = must(student(sid));
    const base = clearance(sid);
    const lent = S.studentIssues?.filter(i => i.sid === sid && !i.returned) ?? [];
    const perms = { Accounts: ['fees', 'edit'], Library: ['library', 'edit'], Hostel: ['hostel', 'edit'], Transport: ['transport', 'edit'], Stores: ['inventory', 'edit'] };
    return [
        ...base,
        { dept: 'Transport', ok: !s.route, detail: s.route ? `still on route ${s.route}; end the service first` : 'No transport' },
        { dept: 'Stores', ok: !lent.length, detail: lent.length ? `${lent.map(i => i.item).join(', ')} not returned` : 'Nothing lent' },
    ].map(x => ({ ...x, perm: perms[x.dept] }));
}
/** Refundable deposits the family has paid (caution money), net of refunds already made. */
export function depositHeld(sid) {
    const refundable = new Set(S.fees?.heads.filter(h => h.refundable).map(h => h.id));
    const paid = S.demands.filter(d => d.sid === sid && d.status === 'paid' && ((d.headId && refundable.has(d.headId)) || /caution|deposit/i.test(d.head))).reduce((a, d) => a + d.amount, 0);
    const back = S.refunds?.filter(r => r.sid === sid).reduce((a, r) => a + r.amount, 0) ?? 0;
    return Math.max(0, paid - back);
}
// TC issue: every department must have signed off; afterwards services end, future fees go, a refund task opens
certHooks.canIssue = c => {
    const waiting = exitClearance(c.sid).filter(x => !c.clear?.[x.dept]);
    const blocked = waiting.filter(x => !x.ok);
    if (blocked.length)
        return `Not cleared: ${blocked.map(b => `${b.dept} (${b.detail})`).join('; ')}.`;
    return waiting.length ? `Waiting for sign-off from ${waiting.map(x => x.dept).join(', ')}.` : null;
};
certHooks.afterIssue = c => {
    const s = must(student(c.sid));
    const date = c.tc.leavingDate;
    const fx = [];
    s.exit = { kind: 'transferred', date, lastClass: label(s.sec), certNo: c.no, reason: c.tc.reason };
    if (s.route) {
        s.route = null;
        fx.push('Transport ended');
    }
    const before = S.demands.length;
    S.demands = S.demands.filter(d => !(d.sid === s.id && d.status === 'due' && d.due > date));
    if (before !== S.demands.length)
        fx.push(`${before - S.demands.length} future instalment(s) cancelled`);
    (S.progression[AY] ||= {})[s.id] = 'transferred';
    const dep = depositHeld(s.id);
    if (dep > 0) {
        S.refunds.push({ id: uid('rf'), sid: s.id, amount: dep, status: 'open', at: Date.now() });
        roleHolders('accountant').forEach(a => notify(a, 'Deposit refund due', `${s.name}: ${rupee(dep)} caution deposit to refund`, 'rupee', 'school/fees'));
        fx.push(`Deposit refund of ${rupee(dep)} sent to accounts`);
    }
    return fx;
};
// alumni records are read-only: changes to a student who has left are refused
export const isAlumnus = (sid) => !!S.students.find(s => s.id === sid)?.left;
export const alumni = () => S.students.filter(s => s.left).sort((a, b) => (b.left ?? '').localeCompare(a.left ?? ''));
