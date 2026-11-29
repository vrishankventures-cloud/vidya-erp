import { S, inboxSources, actingFor, can, currentRole, me, student, staff } from './store.js';
import { CERT_LABEL } from './ops.js';
import { reviewersOf } from './exams.js';
import { planReviewers } from './lessons.js';
import { exitClearance } from './promotion.js';
import { exitChecks } from './payroll.js';
const portal = () => S.session?.portal ?? 'school';
const link = (school, teacher = school) => `#/${portal() === 'teacher' ? teacher : school}`;
const monthName = (m) => new Date(`${m}-01T00:00:00`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
inboxSources.push(() => {
    const mine = actingFor();
    const has = (ids) => ids.some(id => mine.includes(id));
    const role = currentRole();
    const out = [];
    const isAdmin = portal() === 'admin';
    // certificates and TC clearance
    (S.certificates ?? []).filter(c => c.status === 'requested').forEach(c => {
        const s = S.students.find(x => x.id === c.sid);
        if (c.kind === 'tc')
            exitClearance(c.sid).filter(x => !c.clear?.[x.dept] && x.ok && can(x.perm[0], x.perm[1])).forEach(x => out.push({ kind: 'TC clearance', title: `${x.dept} clearance for ${s?.name ?? ''}'s TC`, sub: x.detail, link: link('school/certificates'), at: c.requestedAt }));
        if (can('certificates', 'approve') && (c.kind !== 'tc' || exitClearance(c.sid).every(x => c.clear?.[x.dept])))
            out.push({ kind: 'Certificate', title: `${CERT_LABEL[c.kind]} for ${s?.name ?? ''}`, sub: c.purpose, link: link('school/certificates'), at: c.requestedAt });
    });
    // marks and remarks
    S.exams.forEach(e => Object.entries(S.marks[e.id] ?? {}).forEach(([sec, subs]) => Object.entries(subs).forEach(([sub, m]) => {
        if (m.status === 'submitted' && has(reviewersOf(sec, sub)))
            out.push({ kind: 'Marks', title: `Verify ${e.name} · ${sec} · ${sub}`, sub: `Submitted by ${staff(m.by ?? '')?.name ?? 'the teacher'}`, link: link('school/exams', 'teacher/verify'), at: m.at });
        if (m.status === 'verified' && (role === 'examcontroller' || isAdmin))
            out.push({ kind: 'Marks', title: `Lock ${e.name} · ${sec} · ${sub}`, sub: `Verified by ${m.verifiedBy ?? ''}`, link: link('school/exams'), at: m.at });
    })));
    if (role === 'principal' || isAdmin) {
        const secs = [...new Set(Object.entries(S.remarks ?? {}).filter(([, r]) => r.status === 'submitted').map(([sid]) => student(sid)?.sec).filter(Boolean))];
        secs.forEach(sec => out.push({ kind: 'Remarks', title: `Approve report-card remarks for ${sec}`, sub: 'Sent by the class teacher', link: link('school/exams'), at: Date.now() }));
    }
    // lesson plans
    (S.lessonPlans ?? []).filter(p => p.status === 'submitted' && has(planReviewers(p.teacher))).forEach(p => out.push({ kind: 'Lesson plan', title: `Lesson plan: ${staff(p.teacher)?.name ?? ''} · ${p.sec} ${p.subject}`, sub: `Week of ${p.week}`, link: link('school/syllabus', 'teacher/lessons'), at: p.at }));
    // payroll chain, claims, tax proofs, exits
    Object.entries(S.payroll).forEach(([m, p]) => {
        if (p.status === 'draft' && can('hrms', 'edit'))
            out.push({ kind: 'Payroll', title: `Review payroll for ${monthName(m)}`, sub: p.note ? `Sent back: ${p.note}` : 'Run is ready for HR review', link: link('school/hrms'), at: p.at });
        if (p.status === 'reviewed' && (role === 'accountant' || isAdmin) && !mine.includes(p.reviewedById ?? ''))
            out.push({ kind: 'Payroll', title: `Verify payroll for ${monthName(m)}`, sub: `Reviewed by ${p.reviewedBy ?? ''}`, link: link('school/hrms'), at: p.at });
        if (p.status === 'verified' && (role === 'principal' || isAdmin))
            out.push({ kind: 'Payroll', title: `Approve and lock payroll for ${monthName(m)}`, sub: `Verified by ${p.verifiedBy ?? ''}`, link: link('school/hrms'), at: p.at });
        if (p.reopenReq && isAdmin)
            out.push({ kind: 'Payroll', title: `Reopen payroll for ${monthName(m)}?`, sub: `${p.reopenReq.by}: ${p.reopenReq.reason}`, link: '#/admin/payreopen', at: p.reopenReq.at });
    });
    if (can('hrms', 'approve'))
        (S.claims ?? []).filter(c => c.status === 'pending' && !mine.includes(c.staffId)).forEach(c => out.push({ kind: 'Claim', title: `Reimbursement: ${staff(c.staffId)?.name ?? ''} · ${c.kind}`, sub: `₹${c.amount.toLocaleString('en-IN')}`, link: link('school/hrms'), at: c.at }));
    if (can('hrms', 'edit'))
        Object.entries(S.taxDecl ?? {}).forEach(([sid, years]) => Object.values(years).forEach(y => Object.entries(y.proofs).filter(([, p]) => p.status === 'submitted').forEach(([item, p]) => { if (!mine.includes(sid))
            out.push({ kind: 'Tax proof', title: `Tax proof: ${staff(sid)?.name ?? ''} · ${item}`, sub: p.doc, link: link('school/hrms'), at: p.at }); })));
    S.staff.filter(x => x.exit?.status === 'serving').forEach(x => exitChecks(x).filter(c => !x.exit.clear[c.dept] && c.ok && can(c.perm[0], c.perm[1])).forEach(c => out.push({ kind: 'Exit', title: `${c.dept} clearance for ${x.name}`, sub: `Last day ${x.exit.lastDay}`, link: link('school/hrms'), at: x.exit.at })));
    // refunds, promotion, visitors
    if (can('fees', 'edit'))
        (S.refunds ?? []).filter(r => r.status === 'open').forEach(r => out.push({ kind: 'Refund', title: `Refund deposit to ${student(r.sid)?.name ?? ''}`, sub: `₹${r.amount.toLocaleString('en-IN')}`, link: link('school/yearend'), at: r.at }));
    const p = S.promotion;
    const ct = S.staff.find(x => x.id === me())?.classTeacher;
    if (p?.status === 'draft' && ct && !p.confirmed[ct] && Object.keys(p.rows).some(id => student(id)?.sec === ct))
        out.push({ kind: 'Promotion', title: `Confirm ${ct}'s promotion list`, sub: `For ${p.to}`, link: link('school/yearend', 'teacher/promotion'), at: p.at });
    (S.visitors ?? []).filter(v => v.status === 'waiting' && has([v.host])).forEach(v => out.push({ kind: 'Visitor', title: `Visitor waiting: ${v.name}`, sub: v.purpose, link: link('school/gate', 'teacher/gate'), at: v.at }));
    return out;
});
export const inboxReady = true;
