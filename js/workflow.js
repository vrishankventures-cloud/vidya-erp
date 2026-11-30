import { S, uid, emit, notify, commit, todayISO, actorName, me, staff, student, onSchoolLoad, approvals, classTeacherOf, dfmt, rupee } from './store.js';
import { onJobs } from './attn.js';
export const KIND_LABEL = { staffLeave: 'Staff leave', regularisation: 'Attendance regularisation', concession: 'Fee concession', marksUnlock: 'Marks unlock', studentLeave: 'Student leave', purchase: 'Purchase', circular: 'Circular', profileChange: 'Student record change' };
export const KIND_MODULE = { staffLeave: 'hrms', regularisation: 'attendance', concession: 'fees', marksUnlock: 'exams', studentLeave: 'attendance', purchase: 'inventory', circular: 'communication', profileChange: 'admissions' };
const KIND_LINK = { staffLeave: 'teacher/hr', regularisation: 'teacher/punch', concession: 'school/fees', marksUnlock: 'teacher/marks', studentLeave: 'parent/requests', purchase: 'school/inventory', circular: 'school/communication', profileChange: 'parent/connect' };
/** Chains a school starts with (it edits them in the Workflow centre). */
const DEFAULT_STEPS = {
    wf1: { kind: 'staffLeave', steps: [{ who: 'hod', label: 'Head of department' }, { who: 'role', role: 'principal', label: 'Principal', onlyIf: { daysOver: 2 } }], escalateTo: 'principal' },
    wf2: { kind: 'regularisation', steps: [{ who: 'hod', label: 'Head of department' }, { who: 'role', role: 'hr', label: 'HR' }], escalateTo: 'principal' },
    wf3: { kind: 'concession', steps: [{ who: 'role', role: 'accountant', label: 'Accounts check' }, { who: 'role', role: 'principal', label: 'Principal' }], escalateTo: 'principal' },
    wf4: { kind: 'marksUnlock', steps: [{ who: 'role', role: 'coordinator', label: 'Academic coordinator' }, { who: 'role', role: 'principal', label: 'Principal' }], escalateTo: 'principal' },
    wf5: { kind: 'studentLeave', steps: [{ who: 'classTeacher', label: 'Class teacher' }, { who: 'role', role: 'coordinator', label: 'Coordinator', onlyIf: { daysOver: 3 } }], escalateTo: 'coordinator' },
    // identity changes (name, date of birth) carry meta.amount = 1, so the principal step applies only to them
    wf9: { kind: 'profileChange', steps: [{ who: 'role', role: 'office', label: 'Front office' }, { who: 'role', role: 'principal', label: 'Principal (name or date of birth)', onlyIf: { amountOver: 0 } }], escalateTo: 'principal' },
    wf8: { kind: 'circular', steps: [{ who: 'role', role: 'principal', label: 'Principal' }], escalateTo: 'principal' },
    wf7: { kind: 'purchase', steps: [{ who: 'role', role: 'accountant', label: 'Accounts check' }, { who: 'role', role: 'principal', label: 'Principal', onlyIf: { amountOver: 25000 } }], escalateTo: 'principal' },
};
onSchoolLoad(st => {
    st.approvals ||= [];
    st.delegations ||= [];
    st.policy.leave ??= { notice: { CL: 1, EL: 7 }, maxDays: { CL: 3, SL: 10, EL: 15 }, blackout: [] };
    for (const [id, d] of Object.entries(DEFAULT_STEPS)) {
        let w = st.workflows.find(x => x.id === id);
        if (!w && id === 'wf7') {
            w = { id, name: 'Purchase', levels: [], sla: 48, note: 'Above ₹25,000 also needs the Principal' };
            st.workflows.push(w);
        }
        if (!w && id === 'wf9') {
            w = { id, name: 'Student record change', levels: [], sla: 48, note: 'Name and date of birth also need the principal and a document' };
            st.workflows.push(w);
        }
        if (!w && id === 'wf8') {
            w = { id, name: 'Circular', levels: [], sla: 6, note: 'Only when the school requires approval for circulars from staff' };
            st.workflows.push(w);
        }
        if (w && !w.kind)
            Object.assign(w, d, { levels: d.steps.map(s => s.label) });
    }
    const tc = st.workflows.find(x => x.id === 'wf6');
    if (tc && !tc.kind)
        tc.note = 'Dues clearance (fees, library, hostel) is checked automatically when the TC is issued';
    // sample school: the most senior teacher of each department heads it
    if (st.staff.some(x => x.id === 'stf_principal') && !st.staff.some(x => x.hodOf)) {
        const depts = [...new Set(st.staff.filter(x => x.type === 'Teaching').map(x => x.dept))];
        depts.forEach(dp => { const t = st.staff.filter(x => x.dept === dp && x.type === 'Teaching' && x.role !== 'principal').sort((a, b) => a.joined.localeCompare(b.joined))[0]; if (t && st.staff.filter(x => x.dept === dp).length > 1)
            t.hodOf = dp; });
    }
});
const wfFor = (kind) => S.workflows.find(w => w.kind === kind);
const holders = (role) => S.staff.filter(x => x.role === role).map(x => x.id);
const today = () => todayISO();
/** Staff who can act on a step for this request (the requester never approves their own). */
function stepPeople(a, step) {
    let ids = [];
    if (step.who === 'role' && step.role)
        ids = holders(step.role);
    if (step.who === 'hod')
        ids = S.staff.filter(x => x.hodOf && x.hodOf === a.meta.dept).map(x => x.id);
    if (step.who === 'classTeacher' && a.meta.sec) {
        // the co-class teacher acts when the class teacher is on leave or absent today
        const ct = classTeacherOf(a.meta.sec);
        const co = S.classes.flatMap(c => c.sections).find(x => x.id === a.meta.sec)?.coTeacher;
        const away = ct && ['L', 'A'].includes(S.staffAtt[todayISO()]?.[ct.id]?.status ?? '');
        ids = [...(ct && !away ? [ct.id] : []), ...(co && (away || !ct) ? [co] : [])];
    }
    return ids.filter(id => id !== a.by);
}
/** People who may act on the current step now: the step's people and anyone they delegated to today. */
export function approversOf(a) {
    const step = a.steps[a.step];
    if (!step || a.status !== 'pending')
        return [];
    const base = stepPeople(a, step);
    const d = today();
    const delegates = (S.delegations ?? []).filter(x => base.includes(x.from) && x.fromDate <= d && x.toDate >= d).map(x => x.to).filter(id => id !== a.by);
    return [...new Set([...base, ...delegates])];
}
/** Can the signed-in person decide this request now? (The school admin can act on any step.) */
export function canDecide(a) { return a.status === 'pending' && (S.session?.portal === 'admin' || approversOf(a).includes(me())); }
/** Requests waiting for the signed-in person. */
export const myQueue = () => (S.approvals ?? []).filter(a => a.status === 'pending' && approversOf(a).includes(me()));
/** Moves to the next step anyone can act on; finishes (approved) when none is left. */
function advance(a) {
    while (a.step < a.steps.length && !stepPeople(a, a.steps[a.step]).length) {
        a.trail.push({ step: a.step, label: a.steps[a.step].label, by: '', byName: 'System', ok: null, note: 'Skipped — nobody holds this step', at: Date.now() });
        a.step++;
    }
    if (a.step >= a.steps.length)
        return;
    const w = wfFor(a.kind);
    a.dueAt = Date.now() + (w?.sla ?? 24) * 3600_000;
    a.escalated = false;
    approversOf(a).forEach(id => notify(id, 'Approval needed', `${KIND_LABEL[a.kind]} · ${a.title}`, 'inbox', S.staff.find(x => x.id === id)?.role && ['classteacher', 'subjectteacher'].includes(S.staff.find(x => x.id === id).role) ? 'teacher/approvals' : 'school/approvals'));
}
let deciding = false;
/** Runs the original action for the final decision; nothing in a chain can be decided directly. */
function finish(a, ok) {
    const fn = approvals.finals[a.kind];
    if (!fn)
        return null;
    deciding = true;
    try {
        return fn(a.ref, ok);
    }
    finally {
        deciding = false;
    }
}
approvals.blocks = ref => !deciding && (S.approvals ?? []).some(a => a.ref === ref && a.status === 'pending');
approvals.start = (kind, ref, title, meta, by) => {
    const w = wfFor(kind);
    const requester = by ?? me();
    const all = (w?.steps ?? [{ who: 'role', role: 'principal', label: 'Principal' }]);
    const steps = all.filter(s => (!s.onlyIf?.daysOver || (meta.days ?? 0) > s.onlyIf.daysOver) && (s.onlyIf?.amountOver == null || (meta.amount ?? 0) > s.onlyIf.amountOver));
    const name = S.staff.find(x => x.id === requester)?.name ?? S.students.find(x => x.parentId === requester)?.guardian.name ?? actorName();
    const a = { id: uid('ap'), kind, ref, title, by: requester, byName: name, at: Date.now(), steps, step: 0, status: 'pending', dueAt: 0, trail: [], meta };
    (S.approvals ||= []).unshift(a);
    advance(a);
    // nobody can approve (a school without the roles yet): the principal, or failing that the school admin, decides
    if (a.step >= a.steps.length) {
        a.steps.push({ who: 'role', role: 'principal', label: 'Principal (fallback)' });
        advance(a);
    }
    if (a.step >= a.steps.length) {
        a.steps.push({ who: 'role', role: '__admin', label: 'School admin' });
        a.dueAt = Date.now() + 72 * 3600_000;
    }
};
// legacy requests made before chains existed join their chain on load
onSchoolLoad(st => {
    const has = new Set((st.approvals ?? []).map(a => a.ref));
    st.leaves.filter(l => l.status === 'pending' && !has.has(l.id)).forEach(l => { const s = st.staff.find(x => x.id === l.staffId); if (s)
        approvals.start('staffLeave', l.id, `${s.name}: ${l.type} ${dfmt(l.from)}${l.to !== l.from ? '–' + dfmt(l.to) : ''} (${l.days} day(s)) · “${l.reason}”`, { days: l.days, dept: s.dept }, s.id); });
    st.regs.filter(r => r.status === 'pending' && !has.has(r.id)).forEach(r => { const s = st.staff.find(x => x.id === r.staffId); if (s)
        approvals.start('regularisation', r.id, `${s.name}: ${r.kind} · ${dfmt(r.date)} — “${r.note}”`, { dept: s.dept }, s.id); });
    st.studentLeaves.filter(l => l.status === 'pending' && !has.has(l.id)).forEach(l => { const s = st.students.find(x => x.id === l.sid); if (s)
        approvals.start('studentLeave', l.id, `${s.name} (${s.sec}) · ${dfmt(l.from)}: ${l.reason}`, { days: 1, sec: s.sec }, s.parentId); });
    (st.fees?.concessions ?? []).filter(c => c.status === 'requested' && !has.has(c.id)).forEach(c => { const s = st.students.find(x => x.id === c.sid); const r = st.fees.rules.find(x => x.id === c.ruleId); if (s && r)
        approvals.start('concession', c.id, `${r.name} for ${s.name} (${s.sec})`, { sec: s.sec }, st.staff.find(x => x.name === c.requestedBy)?.id); });
    (st.inventory?.purchases ?? []).filter(p => p.status === 'requested' && !has.has(p.id)).forEach(p => approvals.start('purchase', p.id, `${st.inventory.items.find(i => i.id === p.itemId)?.name ?? 'Item'} × ${p.qty} · ${rupee(p.amount)}`, { amount: p.amount }, st.staff.find(x => x.name === p.by)?.id));
});
// SLA: a step past its time is escalated once
onJobs(() => {
    const now = Date.now();
    const late = (S.approvals ?? []).filter(a => a.status === 'pending' && a.dueAt && a.dueAt < now && !a.escalated);
    late.forEach(a => {
        a.escalated = true;
        const w = wfFor(a.kind);
        const to = holders(w?.escalateTo ?? 'principal');
        (to.length ? to : holders('principal')).forEach(id => notify(id, 'Approval overdue', `${KIND_LABEL[a.kind]} waiting at “${a.steps[a.step]?.label}” for over ${w?.sla ?? 24} h: ${a.title}`, 'alert', 'school/approvals'));
        approversOf(a).forEach(id => notify(id, 'Reminder: approval overdue', a.title, 'alert', 'school/approvals'));
        a.trail.push({ step: a.step, label: a.steps[a.step]?.label ?? '', by: '', byName: 'System', ok: null, note: `Escalated to ${S.roles.find(r => r.id === (w?.escalateTo ?? 'principal'))?.name ?? 'Principal'} — over ${w?.sla ?? 24} h`, at: now });
    });
    return late.length ? [`${late.length} overdue approval(s) escalated`] : [];
});
export const W = {
    /** Approve or reject the current step. The last approval (or any rejection) runs the request's own action. */
    decideApproval(id, ok, note = '') {
        const a = (S.approvals ?? []).find(x => x.id === id);
        if (!a || a.status !== 'pending')
            return { error: 'This request is no longer pending.' };
        if (!canDecide(a))
            return { error: `This is waiting for ${a.steps[a.step]?.label ?? 'another approver'}.` };
        if (!ok && !note.trim())
            return { error: 'Say why you are rejecting it.' };
        const base = stepPeople(a, a.steps[a.step]);
        const self = me();
        const isAdmin = S.session?.portal === 'admin';
        const onBehalf = !isAdmin && !base.includes(self) ? (S.delegations ?? []).find(x => x.to === self && base.includes(x.from))?.from : undefined;
        a.trail.push({ step: a.step, label: a.steps[a.step].label, by: self, byName: actorName(), ok, note: note.trim().slice(0, 300), at: Date.now(), onBehalfOf: onBehalf ? staff(onBehalf).name : undefined });
        const snapshot = { step: a.step, trail: a.trail.length };
        const undo = (err) => { a.status = 'pending'; a.step = snapshot.step; a.trail.length = snapshot.trail; return { error: err }; };
        if (!ok) {
            a.status = 'rejected';
            const r = finish(a, false);
            if (r && r.error)
                return undo(r.error);
            notifyRequester(a, false, note);
        }
        else {
            a.step++;
            advance(a);
            if (a.step >= a.steps.length) {
                a.status = 'approved';
                const r = finish(a, true);
                if (r && r.error)
                    return undo(r.error);
                notifyRequester(a, true, note);
            }
        }
        const ev = emit(ok ? (a.status === 'approved' ? 'ApprovalCompleted' : 'ApprovalStepApproved') : 'ApprovalRejected', `${KIND_LABEL[a.kind]} · ${a.title}`, [
            `${a.trail.at(-1).label}: ${ok ? 'approved' : 'rejected'} by ${actorName()}${onBehalf ? ` (for ${staff(onBehalf).name})` : ''}`,
            a.status === 'pending' ? `Now waiting for ${a.steps[a.step].label}` : a.status === 'approved' ? 'Chain complete; the request takes effect' : 'Chain stopped; the requester is told'
        ]);
        commit();
        return { ev };
    },
    /** The requester withdraws a request; an approved leave not yet started is reversed. */
    cancelApproval(id, reason) {
        const a = (S.approvals ?? []).find(x => x.id === id);
        if (!a)
            return { error: 'Request not found.' };
        if (a.by !== me() && S.session?.portal !== 'admin')
            return { error: 'Only the person who asked can withdraw it.' };
        if (a.status !== 'pending' && !(a.status === 'approved' && (a.kind === 'staffLeave' || a.kind === 'studentLeave')))
            return { error: 'This request can no longer be withdrawn.' };
        const fn = approvals.cancels[a.kind];
        if (!fn)
            return { error: 'This request type can’t be withdrawn.' };
        const was = a.status;
        const err = fn(a.ref);
        if (err)
            return { error: err };
        a.status = 'cancelled';
        a.trail.push({ step: a.step, label: 'Withdrawn', by: me(), byName: actorName(), ok: null, note: reason?.trim() || '', at: Date.now() });
        if (was === 'pending')
            approversOf({ ...a, status: 'pending' }).forEach(p => notify(p, 'Request withdrawn', a.title, 'x', 'school/approvals'));
        const ev = emit('ApprovalWithdrawn', `${KIND_LABEL[a.kind]} · ${a.title}`, [was === 'approved' ? 'Approved leave cancelled: balance restored, cover removed, attendance marks cleared' : 'Removed from the approvers’ queue']);
        commit();
        return { ev };
    },
    /** Hand your approvals to a colleague for a period (e.g. while on leave). */
    delegate(to, fromDate, toDate) {
        const self = me();
        if (!S.staff.find(x => x.id === to) || to === self)
            return { error: 'Choose a colleague.' };
        if (!fromDate || !toDate || toDate < fromDate)
            return { error: 'Choose the dates.' };
        const d = { id: uid('dg'), from: self, to, fromDate, toDate, at: Date.now() };
        (S.delegations ||= []).push(d);
        notify(to, 'Approvals delegated to you', `${actorName()}'s approvals, ${dfmt(fromDate)}–${dfmt(toDate)}`, 'inbox', 'school/approvals');
        const ev = emit('ApprovalsDelegated', `${actorName()} → ${staff(to).name} · ${dfmt(fromDate)}–${dfmt(toDate)}`, ['The colleague sees and decides your approvals in those dates; decisions record “for you”']);
        commit();
        return { ev };
    },
    endDelegation(id) {
        const d = (S.delegations ?? []).find(x => x.id === id);
        if (!d)
            return { error: 'Not found.' };
        if (d.from !== me() && S.session?.portal !== 'admin')
            return { error: 'Only the person who delegated can end it.' };
        S.delegations = S.delegations.filter(x => x.id !== id);
        const ev = emit('DelegationEnded', `${staff(d.from).name} → ${staff(d.to).name}`, ['Approvals return to you']);
        commit();
        return { ev };
    },
    /** Admin: edit a chain. Requests already in flight keep their steps. */
    saveChain(id, steps, sla, escalateTo) {
        const w = S.workflows.find(x => x.id === id);
        if (!w?.kind)
            return { error: 'Workflow not found.' };
        if (!steps.length || steps.length > 6)
            return { error: 'Have between 1 and 6 steps.' };
        for (const s of steps) {
            if (!['role', 'hod', 'classTeacher'].includes(s.who))
                return { error: 'Unknown step type.' };
            if (s.who === 'role' && !S.roles.some(r => r.id === s.role))
                return { error: 'Choose a role for each role step.' };
            if (s.who === 'classTeacher' && w.kind !== 'studentLeave' && w.kind !== 'concession' && w.kind !== 'marksUnlock')
                return { error: 'A class-teacher step only fits requests about a student or class.' };
        }
        if (!(sla >= 1 && sla <= 240))
            return { error: 'SLA must be 1–240 hours.' };
        w.steps = steps.map(s => ({ who: s.who, role: s.who === 'role' ? s.role : undefined, label: s.label?.trim() || (s.who === 'hod' ? 'Head of department' : s.who === 'classTeacher' ? 'Class teacher' : S.roles.find(r => r.id === s.role).name), onlyIf: s.onlyIf?.daysOver || s.onlyIf?.amountOver ? s.onlyIf : undefined }));
        w.levels = w.steps.map(s => s.label);
        w.sla = Math.round(sla);
        w.escalateTo = escalateTo || 'principal';
        const ev = emit('WorkflowUpdated', `${w.name}: ${w.levels.join(' → ')} · SLA ${w.sla} h`, ['New requests follow this chain', 'Requests already in flight keep theirs']);
        commit();
        return { ev };
    },
    /** Admin: who heads a department (approves its staff's leave and regularisations). */
    setHod(staffId, dept) {
        S.staff.filter(x => x.hodOf === dept).forEach(x => { x.hodOf = undefined; });
        if (staffId) {
            const s = S.staff.find(x => x.id === staffId);
            if (!s)
                return { error: 'Choose a staff member.' };
            s.hodOf = dept;
        }
        const ev = emit('HodAssigned', `${dept}: ${staffId ? staff(staffId).name : 'no head'}`, ['Leave and regularisation requests from this department go to them first']);
        commit();
        return { ev };
    },
    /** Admin: leave rules. */
    saveLeavePolicy(p) {
        for (const b of p.blackout)
            if (!b.from || !b.to || b.to < b.from || !b.reason?.trim())
                return { error: 'Each blackout needs dates and a reason.' };
        S.policy.leave = p;
        const ev = emit('LeavePolicyChanged', `Notice ${Object.entries(p.notice).map(([k, v]) => `${k} ${v}d`).join(', ')} · max ${Object.entries(p.maxDays).map(([k, v]) => `${k} ${v}d`).join(', ')} · ${p.blackout.length} blackout(s)`, ['Applies to new leave requests']);
        commit();
        return { ev };
    },
};
function notifyRequester(a, ok, note) {
    // the domain action tells the person; this adds who decided and why for rejections
    if (!ok && note.trim())
        notify(a.by, `${KIND_LABEL[a.kind]} not approved`, `${a.title} — ${note.trim()}`, 'x', KIND_LINK[a.kind]);
}
export const stepWho = (s) => s.who === 'hod' ? 'Head of the requester’s department' : s.who === 'classTeacher' ? 'The student’s class teacher' : S.roles.find(r => r.id === s.role)?.name ?? s.role ?? '';
export const studentName = (sid) => student(sid).name;
