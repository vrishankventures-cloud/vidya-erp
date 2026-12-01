import { S, A, AY, uid, emit, notify, commit, todayISO, nowHM, actorName, me, must, student, studentsOf, classTeacherOf, onSchoolLoad, approvals, admissionHooks, roleHolders, dfmt, addDays, duesOf, sectionDef, can, currentRole, RUNTIME } from './store.js';
import { onJobs } from './attn.js';
import { postIncome } from './finance.js';
import { yearPlan } from './fees.js';
export const QUOTAS = { general: 'General', rte: 'RTE 12(1)(c) — 25%', management: 'Management', staff: 'Staff ward', sibling: 'Sibling' };
export const DOC_KINDS = {
    birth: { label: 'Birth certificate', required: true, identity: true }, photo: { label: 'Passport photo', required: true }, address: { label: 'Address proof' },
    tc: { label: 'Transfer certificate (previous school)' }, report: { label: 'Last report card' }, aadhaar: { label: 'Aadhaar (child)' },
    caste: { label: 'Caste / EWS certificate' }, income: { label: 'Income certificate' }, medical: { label: 'Medical / immunisation record' }, other: { label: 'Other' },
};
/** Fields only the principal may change (with a document); everything else the front office updates directly. */
export const IDENTITY_FIELDS = ['name', 'dob', 'gender'];
// raw domain functions, captured before the app wraps actions for the server
const rawConfirm = A.confirmAdmission;
const rawPay = A.payDemands;
const nextJune = () => { const t = todayISO(); const y = Number(t.slice(0, 4)) + (Number(t.slice(5, 7)) >= 6 ? 1 : 0); return `${y}-06-01`; };
onSchoolLoad(st => {
    st.admissions ||= {
        quotas: { general: 65, rte: 25, management: 5, staff: 3, sibling: 2 }, ageCutoff: nextJune(),
        minAge: { pn: 2, nur: 3, lkg: 4, ukg: 5 }, appFee: 500, counsellors: st.staff.filter(x => x.role === 'office').map(x => x.id),
    };
    st.profileReqs ||= [];
    st.visitors ||= [];
    st.handovers ||= [];
    st.enquiries.forEach((e, i) => {
        e.status ||= 'open';
        e.quota ||= 'general';
        e.gender ||= i % 2 ? 'F' : 'M';
        if (e.stage === 'Offer' && !e.offer)
            e.offer = { at: e.at, deadline: addDays(todayISO(), 5) };
        if (e.stage !== 'Enquiry' && !e.appNo)
            e.appNo = `APP/${AY}/${String(i + 1).padStart(4, '0')}`;
        e.token ||= tok();
    });
});
const ADM = () => S.admissions;
const tok = () => Array.from({ length: 24 }, () => 'abcdefghjkmnpqrstuvwxyz23456789'[Math.floor(Math.random() * 31)]).join('');
const digits = (p) => p.replace(/\D/g, '').slice(-10);
const enq = (id) => { const e = must(S.enquiries.find(x => x.id === id)); e.status ||= 'open'; e.token ||= tok(); return e; };
/** In-app note to the family; in server mode `enq:<id>` also goes by SMS to the enquiry's mobile. */
const tellFamily = (e, title, body) => notify(`enq:${e.id}`, title, body, 'send', '', { ref: e.id });
// ---------- seats and age ----------
export const classOfEnq = (e) => S.classes.find(c => c.id === e.cls || String(c.level) === e.cls);
/** Minimum age on the cut-off date for a class (Class n: n + 5 years; pre-primary from settings). */
export function minAgeFor(classId) {
    const c = S.classes.find(x => x.id === classId);
    if (!c)
        return 0;
    return ADM().minAge[c.id] ?? (c.level >= 1 ? c.level + 5 : c.level + 5);
}
/** Age in completed years on a date. */
export function ageOn(dob, on) {
    const [y, m, d] = dob.split('-').map(Number), [Y, M, D] = on.split('-').map(Number);
    return Y - y - (M < m || (M === m && D < d) ? 1 : 0);
}
export function ageProblem(e) {
    const c = classOfEnq(e);
    if (!c)
        return 'Class not found.';
    if (!e.dob)
        return 'Date of birth is needed to check the age rule.';
    const min = minAgeFor(c.id), age = ageOn(e.dob, ADM().ageCutoff);
    if (age < min)
        return `${e.child} will be ${age} on ${dfmt(ADM().ageCutoff)}; ${c.name} needs ${min}+.`;
    if (age > min + 2)
        return `${e.child} will be ${age} on ${dfmt(ADM().ageCutoff)} — over the usual age for ${c.name} (${min}–${min + 2}). Check the previous school record.`;
    return null;
}
const holdsSeat = (e) => e.status === 'open' && (e.stage === 'Accepted' || e.stage === 'Offer');
/** RTE section 12(1)(c): 25% of seats in the entry class (the school's lowest class) are for disadvantaged children. */
export const rteEntryClass = () => S.classes.filter(c => c.sections.length).sort((a, b) => a.level - b.level)[0]?.id;
/** Seat matrix for a class: capacity, admitted, held by offers, and per-quota reservation. */
export function seatMatrix(classId) {
    const c = must(S.classes.find(x => x.id === classId));
    const capacity = c.sections.reduce((a, x) => a + (sectionDef(x.id)?.capacity ?? 40), 0);
    const studs = c.sections.flatMap(x => studentsOf(x.id));
    const offers = S.enquiries.filter(e => holdsSeat(e) && classOfEnq(e)?.id === classId);
    const entry = classId === rteEntryClass();
    const quota = Object.fromEntries(Object.keys(QUOTAS).map(q => [q, {
            seats: q === 'general' || (q === 'rte' && !entry) ? 0 : Math.floor(capacity * (ADM().quotas[q] ?? 0) / 100),
            used: studs.filter(s => (s.quota ?? 'general') === q).length + offers.filter(e => (e.quota ?? 'general') === q).length,
        }]));
    quota.general.seats = Math.max(0, capacity - Object.keys(quota).filter(q => q !== 'general').reduce((a, q) => a + quota[q].seats, 0));
    const filled = studs.length, held = offers.length;
    return { capacity, filled, held, free: Math.max(0, capacity - filled - held), quota };
}
/** Why a seat can't be offered under this quota, or null. RTE seats are kept for RTE; other quotas share the rest. */
export function seatProblem(e) {
    const c = classOfEnq(e);
    if (!c)
        return 'Class not found.';
    const m = seatMatrix(c.id);
    const q = e.quota ?? 'general';
    if (m.free <= 0)
        return `${c.name} is full (${m.filled} admitted, ${m.held} offers out of ${m.capacity}).`;
    if (q === 'rte' && c.id !== rteEntryClass())
        return `RTE admission is to the entry class (${S.classes.find(x => x.id === rteEntryClass())?.name}); apply under another quota for ${c.name}.`;
    if (q === 'rte')
        return m.quota.rte.used >= m.quota.rte.seats ? `All ${m.quota.rte.seats} RTE seats in ${c.name} are taken.` : null;
    const rteOpen = Math.max(0, m.quota.rte.seats - m.quota.rte.used);
    if (m.free - rteOpen <= 0)
        return `Only reserved RTE seats are left in ${c.name}.`;
    if (q !== 'general' && m.quota[q].seats && m.quota[q].used >= m.quota[q].seats)
        return `The ${QUOTAS[q]} quota in ${c.name} is full.`;
    return null;
}
// ---------- admission hooks ----------
admissionHooks.canConfirm = e => {
    if (e.status && e.status !== 'open')
        return `This application is ${e.status}.`;
    if (e.stage !== 'Accepted')
        return e.stage === 'Offer' ? 'The family has not accepted the offer yet.' : 'Admission follows an accepted offer.';
    const age = ageProblem(e);
    if (age && /needs/.test(age))
        return age;
    const missing = Object.entries(DOC_KINDS).filter(([k, d]) => d.required && !(e.docs ?? []).some(x => x.kind === k && x.status === 'verified')).map(([, d]) => d.label);
    if (missing.length)
        return `Verify these documents first: ${missing.join(', ')}.`;
    return null;
};
admissionHooks.afterConfirm = (e, s) => {
    const out = [];
    if (e.app?.transport) {
        roleHolders('office', 'principal').slice(0, 2).forEach(id => notify(id, 'Transport needed', `${s.name} (${s.sec}) needs the bus from ${e.app.transport}`, 'bus', 'school/transport'));
        out.push(`Transport request from ${e.app.transport} sent to the transport desk`);
    }
    if (e.app?.hostel) {
        S.staff.filter(x => /warden/i.test(x.desig)).forEach(x => notify(x.id, 'Hostel admission', `${s.name} (${s.sec}) has asked for a hostel bed`, 'home'));
        out.push('Hostel bed request sent to the warden');
    }
    if (e.app?.waConsent && S.comms)
        S.comms.waOptIn[s.parentId] = { on: true, at: Date.now(), by: 'Admission form' };
    if (e.quota === 'rte')
        out.push('Counted against the RTE 25% seats; listed for the state reimbursement claim');
    // the family's tracking link and anything addressed to the enquiry now belong to the parent
    S.notifications.filter(n => n.to === `enq:${e.id}`).forEach(n => { n.to = s.parentId; });
    return out;
};
// ---------- actions ----------
export const AD = {
    saveAdmissionSettings(cfg) {
        const a = ADM();
        const q = { ...a.quotas, ...(cfg.quotas ?? {}) };
        if ((q.rte ?? 0) < 25)
            return { error: 'The RTE Act reserves at least 25% of entry-class seats.' };
        const sum = Object.values(q).reduce((x, y) => x + y, 0);
        if (sum !== 100)
            return { error: `Quota shares add up to ${sum}%, not 100%.` };
        if (cfg.ageCutoff && !/^\d{4}-\d{2}-\d{2}$/.test(cfg.ageCutoff))
            return { error: 'Cut-off date is not valid.' };
        if (cfg.appFee != null && (cfg.appFee < 0 || cfg.appFee > 5000))
            return { error: 'Application fee must be between ₹0 and ₹5,000.' };
        if (cfg.counsellors?.some(id => !S.staff.find(x => x.id === id)))
            return { error: 'Unknown counsellor.' };
        Object.assign(a, { quotas: q, ageCutoff: cfg.ageCutoff ?? a.ageCutoff, minAge: { ...a.minAge, ...(cfg.minAge ?? {}) }, appFee: cfg.appFee ?? a.appFee, counsellors: cfg.counsellors ?? a.counsellors });
        const ev = emit('AdmissionSettingsSaved', `Quotas ${Object.entries(q).map(([k, v]) => `${k} ${v}%`).join(', ')} · age cut-off ${dfmt(a.ageCutoff)}`, ['Seat matrix recalculated for every class', 'Offers check the new age rules', 'Audit entry written']);
        commit();
        return { ev };
    },
    /** Enquiry from the desk, a phone call, or the public form. Same child (name + date of birth or mobile) is flagged, not duplicated. */
    capture(f) {
        const child = f.child?.trim(), parent = f.parent?.trim();
        if (!child || !parent)
            return { error: 'Child and parent names are needed.' };
        if (digits(f.phone ?? '').length !== 10 || !/^[6-9]/.test(digits(f.phone)))
            return { error: 'Enter a 10-digit Indian mobile number.' };
        const c = S.classes.find(x => x.id === f.cls || String(x.level) === f.cls);
        if (!c)
            return { error: 'Choose a class.' };
        if (f.dob && (!/^\d{4}-\d{2}-\d{2}$/.test(f.dob) || f.dob > todayISO()))
            return { error: 'Date of birth is not valid.' };
        const same = S.enquiries.find(x => x.status !== 'withdrawn' && x.child.trim().toLowerCase() === child.toLowerCase() && (digits(x.phone) === digits(f.phone) || (!!f.dob && x.dob === f.dob)));
        if (same && same.stage !== 'Admitted') {
            same.followUps ||= [];
            same.followUps.push({ id: uid('fu'), due: todayISO(), note: `Enquired again via ${f.source}`, by: actorName(), at: Date.now() });
            const ev = emit('EnquiryRepeated', `${child} enquired again via ${f.source}`, [`Linked to the existing enquiry (${same.stage}, ${dfmt(new Date(same.at).toISOString().slice(0, 10))}) — not duplicated`, 'Follow-up added for today']);
            commit();
            return { ev, id: same.id, token: same.token };
        }
        const cs = ADM().counsellors.filter(id => S.staff.find(x => x.id === id));
        // round robin: the counsellor with the fewest open enquiries
        const counsellor = cs.sort((a, b) => S.enquiries.filter(e => e.counsellor === a && e.status === 'open').length - S.enquiries.filter(e => e.counsellor === b && e.status === 'open').length)[0];
        const e = { id: uid('en'), child, parent, phone: digits(f.phone), cls: c.id, source: f.source || 'Walk-in', stage: 'Enquiry', at: Date.now(), notes: f.notes ?? '',
            gender: f.gender, dob: f.dob, email: f.email?.trim() || undefined, quota: f.quota ?? 'general', counsellor, status: 'open', token: tok(),
            followUps: [{ id: uid('fu'), due: addDays(todayISO(), 1), note: 'First call: share the fee structure and invite for a visit', by: 'System', at: Date.now() }] };
        S.enquiries.unshift(e);
        const sibling = S.students.find(x => !x.left && digits(x.guardian.phone) === digits(f.phone));
        if (sibling && e.quota === 'general')
            e.quota = 'sibling';
        if (counsellor)
            notify(counsellor, 'New enquiry', `${child} · ${c.name} · ${f.source} — call by tomorrow`, 'inbox', 'school/admissions');
        const age = e.dob ? ageProblem(e) : null;
        const ev = emit('EnquiryCaptured', `${child} · ${c.name} · via ${f.source}`, ['Added to the admissions pipeline',
            counsellor ? `Assigned to ${S.staff.find(x => x.id === counsellor).name}, follow-up due tomorrow` : 'No counsellor set — add one in Admissions → Settings',
            sibling ? `Sibling in school: ${sibling.name} (${sibling.sec}) — sibling quota` : 'No sibling found by mobile',
            ...(age ? [`Age check: ${age}`] : [])]);
        commit();
        return { ev, id: e.id, token: e.token };
    },
    assignCounsellor(id, staffId) {
        const e = enq(id);
        const st = S.staff.find(x => x.id === staffId);
        if (!st)
            return { error: 'Choose a counsellor.' };
        e.counsellor = staffId;
        notify(staffId, 'Enquiry assigned to you', `${e.child} · ${classOfEnq(e)?.name}`, 'inbox', 'school/admissions');
        const ev = emit('EnquiryAssigned', `${e.child} → ${st.name}`, ['Counsellor notified']);
        commit();
        return { ev };
    },
    addFollowUp(id, due, note) {
        const e = enq(id);
        if (!note?.trim())
            return { error: 'What is the follow-up about?' };
        if (!due || due < todayISO())
            return { error: 'Pick today or a later date.' };
        (e.followUps ||= []).push({ id: uid('fu'), due, note: note.trim(), by: actorName(), at: Date.now() });
        const ev = emit('FollowUpAdded', `${e.child} · ${dfmt(due)} · ${note.trim()}`, ['Shows on the counsellor’s follow-up list']);
        commit();
        return { ev };
    },
    doneFollowUp(id, fid, outcome = '') {
        const e = enq(id);
        const f = e.followUps?.find(x => x.id === fid);
        if (!f)
            return { error: 'Follow-up not found.' };
        f.done = true;
        if (outcome.trim())
            f.note += ` — ${outcome.trim()}`;
        const ev = emit('FollowUpDone', `${e.child}: ${f.note}`, ['Follow-up closed']);
        commit();
        return { ev };
    },
    /** Book a pre-primary trial class for the child and add a follow-up for that day. */
    bookTrial(id, date, time, note) {
        const e = enq(id);
        if (e.stage === 'Admitted')
            return { error: 'The child is already admitted.' };
        if (!date || date < todayISO())
            return { error: 'Pick today or a later date for the trial class.' };
        e.trial = { date, time: time || '10:00', note: (note || '').trim() || undefined, by: actorName(), at: Date.now() };
        (e.followUps ||= []).push({ id: uid('fu'), due: date, note: `Trial class${note.trim() ? `: ${note.trim()}` : ''}`, by: actorName(), at: Date.now() });
        if (e.counsellor)
            notify(e.counsellor, 'Trial class booked', `${e.child} · ${dfmt(date)} ${time || ''}`.trim(), 'calendar', 'school/admissions');
        const ev = emit('TrialBooked', `${e.child} · ${dfmt(date)} ${time || ''}`.trim(), ['Trial class added to the admissions record', 'Follow-up created for that day']);
        commit();
        return { ev };
    },
    markTrial(id, attended) {
        const e = enq(id);
        if (!e.trial)
            return { error: 'No trial class is booked.' };
        e.trial.attended = attended;
        const ev = emit('TrialOutcome', `${e.child} · ${attended ? 'attended the trial' : 'did not attend'}`, ['Noted on the admissions record']);
        commit();
        return { ev };
    },
    /** Application form (desk or the family's tracking link). */
    apply(id, form) {
        const e = enq(id);
        if (e.status !== 'open')
            return { error: `This enquiry is ${e.status}.` };
        if (!['Enquiry', 'Applied'].includes(e.stage))
            return { error: 'The application can no longer be edited.' };
        if (!form.dob || form.dob > todayISO())
            return { error: 'Date of birth is needed.' };
        if (!/^\d{6}$/.test(form.pin ?? ''))
            return { error: 'PIN code must be 6 digits.' };
        if (!form.address?.trim() || !form.city?.trim())
            return { error: 'Address and city are needed.' };
        const gs = (form.guardians ?? []).filter(g => g.name?.trim());
        if (!gs.length)
            return { error: 'Add at least one parent or guardian.' };
        if (gs.some(g => digits(g.phone ?? '').length !== 10))
            return { error: 'Each guardian needs a 10-digit mobile.' };
        e.gender = form.gender;
        e.dob = form.dob;
        if (form.email)
            e.email = form.email;
        if (form.quota)
            e.quota = form.quota;
        e.app = { address: form.address.trim(), city: form.city.trim(), pin: form.pin, prevSchool: form.prevSchool?.trim() ?? '', nationality: form.nationality?.trim() || 'Indian',
            guardians: gs.map(g => ({ ...g, phone: digits(g.phone) })), apaarConsent: !!form.apaarConsent, waConsent: !!form.waConsent, transport: form.transport?.trim() || undefined, hostel: !!form.hostel };
        const first = e.stage === 'Enquiry';
        if (first) {
            S.seq.app = Math.max(S.seq.app ?? 0, S.enquiries.filter(x => x.appNo).length) + 1;
            e.appNo = `APP/${AY}/${String(S.seq.app).padStart(4, '0')}`;
            e.stage = 'Applied';
        }
        const age = ageProblem(e);
        if (first)
            tellFamily(e, 'Application received', `${e.appNo} for ${e.child}. ${ADM().appFee ? `Application fee ₹${ADM().appFee} at the counter or online.` : ''} Upload the birth certificate and photo from your tracking link.`);
        const ev = emit('ApplicationSubmitted', `${e.child} · ${e.appNo}`, [first ? `Application number ${e.appNo} issued` : 'Application updated',
            age ? `Age check: ${age}` : `Age check passed (${ageOn(e.dob, ADM().ageCutoff)} on ${dfmt(ADM().ageCutoff)})`,
            `Quota: ${QUOTAS[e.quota ?? 'general']}`, e.app.apaarConsent ? 'APAAR ID consent recorded' : 'APAAR consent not given — the ID is not created', 'Family can track status with the link sent by SMS']);
        commit();
        return { ev };
    },
    recordAppFee(id, mode, ref = '') {
        const e = enq(id);
        const amount = ADM().appFee;
        if (!amount)
            return { error: 'No application fee is set.' };
        if (e.appFee)
            return { error: 'The application fee is already paid.' };
        if (!e.appNo)
            return { error: 'Submit the application first.' };
        if (!can('admissions', 'edit') && !can('fees', 'create'))
            return { error: 'You can’t take payments.' };
        e.appFee = { amount, mode, ref: ref.trim() || undefined, at: Date.now(), by: actorName() };
        const v = postIncome(amount, mode, `Application fee · ${e.child} · ${e.appNo}`, e.appNo, '4099');
        tellFamily(e, 'Application fee received', `₹${amount} for ${e.appNo}, ${mode}`);
        const ev = emit('ApplicationFeePaid', `${e.child} · ₹${amount} · ${mode}`, [v ? `Ledger voucher ${v} (other fee income)` : 'Recorded', 'Acknowledgement to the family']);
        commit();
        return { ev };
    },
    scheduleTest(id, date, time, panel) {
        const e = enq(id);
        if (e.stage !== 'Applied' && e.stage !== 'Test')
            return { error: 'Schedule an interaction after the application.' };
        if (!date || date < todayISO())
            return { error: 'Pick today or a later date.' };
        if (ADM().appFee && !e.appFee)
            return { error: 'The application fee is not paid yet.' };
        const p = S.staff.find(x => x.id === panel);
        if (!p)
            return { error: 'Choose who meets the child.' };
        e.test = { date, time: time || '10:00' };
        e.panel = panel;
        e.stage = 'Test';
        notify(panel, 'Admission interaction', `${e.child} (${classOfEnq(e)?.name}) · ${dfmt(date)} ${e.test.time}`, 'users', 'school/admissions');
        tellFamily(e, 'Interaction scheduled', `${e.child}: ${dfmt(date)} at ${e.test.time}. Please bring the original birth certificate.`);
        const ev = emit('InteractionScheduled', `${e.child} · ${dfmt(date)} ${e.test.time} with ${p.name}`, ['Panel member notified', 'Family notified']);
        commit();
        return { ev };
    },
    recordScore(id, score, note = '') {
        const e = enq(id);
        if (e.stage !== 'Test')
            return { error: 'No interaction is scheduled.' };
        if (!(score >= 0 && score <= 100))
            return { error: 'Score is out of 100.' };
        if (currentRole() !== 'admin' && e.panel && e.panel !== me() && !can('admissions', 'approve') && !can('admissions', 'edit'))
            return { error: 'Only the panel can record the score.' };
        e.score = score;
        if (note.trim())
            e.notes = (e.notes ? e.notes + '\n' : '') + note.trim();
        const ev = emit('InteractionScored', `${e.child} · ${score}/100`, ['Ready for an offer decision']);
        commit();
        return { ev };
    },
    /** Offer a seat (age rule and seat matrix checked); with no seat the child joins the waitlist. */
    makeOffer(id, days = 7) {
        const e = enq(id);
        if (e.status !== 'open' && e.status !== 'waitlisted')
            return { error: `This application is ${e.status}.` };
        if (!['Applied', 'Test'].includes(e.stage))
            return { error: 'Offers follow an application.' };
        if (ADM().appFee && !e.appFee && e.quota !== 'rte')
            return { error: 'The application fee is not paid yet.' };
        const age = ageProblem(e);
        if (age && /needs|is needed/.test(age))
            return { error: age };
        if (e.quota === 'rte' && classOfEnq(e)?.id !== rteEntryClass())
            return { error: seatProblem(e) ?? 'RTE admission is to the entry class only.' };
        const seat = seatProblem(e);
        if (seat) {
            if (e.status === 'waitlisted')
                return { error: seat };
            e.status = 'waitlisted';
            e.waitRank = Math.max(0, ...S.enquiries.filter(x => x !== e && x.status === 'waitlisted' && classOfEnq(x)?.id === classOfEnq(e)?.id).map(x => x.waitRank ?? 0)) + 1;
            tellFamily(e, 'Waitlisted', `${e.child} is number ${e.waitRank} on the ${classOfEnq(e)?.name} waitlist. We will message you when a seat opens.`);
            const ev = emit('Waitlisted', `${e.child} · ${classOfEnq(e)?.name} · #${e.waitRank}`, [seat, 'Promoted automatically when an offer lapses or a seat opens']);
            commit();
            return { ev };
        }
        return offer(e, days);
    },
    /** RTE lottery for a class: draws among RTE applicants for the open RTE seats; the rest are waitlisted in draw order. */
    rteLottery(classId, seed = Date.now()) {
        const c = S.classes.find(x => x.id === classId);
        if (!c)
            return { error: 'Class not found.' };
        const pool = S.enquiries.filter(e => e.quota === 'rte' && e.status === 'open' && ['Applied', 'Test'].includes(e.stage) && classOfEnq(e)?.id === classId);
        if (!pool.length)
            return { error: `No RTE applications waiting for ${c.name}.` };
        const m = seatMatrix(classId);
        let open = Math.max(0, m.quota.rte.seats - m.quota.rte.used);
        let r = seed % 2147483647 || 1;
        const rnd = () => (r = r * 16807 % 2147483647) / 2147483647;
        const order = pool.map(e => ({ e, k: rnd() })).sort((a, b) => a.k - b.k).map(x => x.e);
        const won = [], wait = [];
        order.forEach(e => { if (open > 0 && !ageProblem(e)?.match(/needs/)) {
            offer(e, 7, true);
            won.push(e.child);
            open--;
        }
        else {
            e.status = 'waitlisted';
            e.waitRank = wait.length + 1;
            wait.push(e.child);
            tellFamily(e, 'RTE lottery result', `${e.child} is number ${e.waitRank} on the RTE waitlist for ${c.name}.`);
        } });
        const ev = emit('RteLotteryDrawn', `${c.name}: ${won.length} seat(s) from ${pool.length} applicant(s) · draw ${seed}`, [`Selected: ${won.join(', ') || 'none'}`, `Waitlisted in draw order: ${wait.join(', ') || 'none'}`, 'Draw number kept so the result can be reproduced for the inspection']);
        commit();
        return { ev };
    },
    /** The family accepts (desk, or the tracking link with its token). */
    acceptOffer(id, token) {
        const e = enq(id);
        if (token !== undefined && token !== e.token)
            return { error: 'This link is not valid.' };
        if (e.stage !== 'Offer' || e.status !== 'open')
            return { error: e.status === 'lapsed' ? 'The offer has lapsed.' : 'There is no open offer.' };
        if (e.offer && e.offer.deadline < todayISO())
            return { error: `The offer lapsed on ${dfmt(e.offer.deadline)}.` };
        e.stage = 'Accepted';
        e.offer = { ...(e.offer ?? { at: Date.now(), deadline: todayISO() }), accepted: Date.now() };
        roleHolders('office').forEach(x => notify(x, 'Offer accepted', `${e.child} (${classOfEnq(e)?.name}) — verify documents and admit`, 'check', 'school/admissions'));
        const ev = emit('OfferAccepted', `${e.child} · ${classOfEnq(e)?.name}`, ['Seat held until admission', 'Front office asked to verify documents and admit']);
        commit();
        return { ev };
    },
    /** Admit: creates the student, logins and fee demands; optionally collects what is due at joining. */
    admit(id, pay) {
        const e = enq(id);
        let ev;
        try {
            ev = rawConfirm(id);
        }
        catch (x) {
            return { error: x.message };
        }
        if (!ev)
            return { error: `No section of ${classOfEnq(e)?.name} has room.` };
        const s = student(e.sid);
        if (pay) {
            const due = duesOf(s.id).filter(d => d.due <= addDays(todayISO(), 7)); // what is due at joining (raised with a week to pay)
            if (due.length) {
                const r = rawPay(due.map(d => d.id), pay.mode, { ref: pay.ref });
                if (r && 'rec' in r)
                    ev.effects.push(`Receipt ${r.rec.no} for the joining fees (${pay.mode})`);
                else if (r && 'error' in r)
                    ev.effects.push(`Fees not collected: ${r.error}`);
            }
        }
        promoteWaitlist(classOfEnq(e).id);
        commit();
        return { ev, sid: s.id };
    },
    withdraw(id, reason, token) {
        const e = enq(id);
        if (token !== undefined && token !== e.token)
            return { error: 'This link is not valid.' };
        if (e.stage === 'Admitted')
            return { error: 'Already admitted — issue a transfer certificate instead.' };
        if (!reason?.trim())
            return { error: 'Give a reason.' };
        const held = holdsSeat(e);
        e.status = 'withdrawn';
        e.lostReason = reason.trim();
        e.notes = (e.notes ? e.notes + '\n' : '') + `Withdrawn: ${reason.trim()}`;
        const more = held ? promoteWaitlist(classOfEnq(e).id) : [];
        const ev = emit('ApplicationWithdrawn', `${e.child} · ${reason.trim()}`, [held ? 'Seat released' : 'Removed from the pipeline', ...more]);
        commit();
        return { ev };
    },
    reject(id, reason) {
        const e = enq(id);
        if (e.stage === 'Admitted')
            return { error: 'Already admitted.' };
        if (!reason?.trim())
            return { error: 'Give a reason (shared with the family).' };
        if (!can('admissions', 'approve') && !can('admissions', 'edit'))
            return { error: 'You can’t decide applications.' };
        const held = holdsSeat(e);
        e.status = 'rejected';
        e.lostReason = reason.trim();
        e.notes = (e.notes ? e.notes + '\n' : '') + `Not offered: ${reason.trim()}`;
        tellFamily(e, 'Application update', `We are unable to offer ${e.child} a seat this year. ${reason.trim()}`);
        const more = held ? promoteWaitlist(classOfEnq(e).id) : [];
        const ev = emit('ApplicationRejected', `${e.child} · ${reason.trim()}`, ['Family informed', ...more]);
        commit();
        return { ev };
    },
    // ---------- documents ----------
    /** Records an uploaded document on an enquiry (`enq:<id>`) or a student (`stu:<id>`). The file itself goes to /api/school/docs. */
    attachDoc(target, d, token) {
        const [t, id] = target.split(':');
        if (!DOC_KINDS[d.kind])
            return { error: 'Choose what the document is.' };
        if (!d.name?.trim())
            return { error: 'File name missing.' };
        if ((d.size ?? 0) > 5 * 1024 * 1024)
            return { error: 'Files must be under 5 MB.' };
        const holder = t === 'enq' ? S.enquiries.find(x => x.id === id) : t === 'stu' ? student(id) : undefined;
        if (!holder)
            return { error: 'Not found.' };
        if (t === 'enq' && token !== undefined && token !== holder.token)
            return { error: 'This link is not valid.' };
        if (t === 'stu' && S.session?.portal === 'parent' && holder.parentId !== me())
            return { error: 'Not your child.' };
        const doc = { id: d.id || uid('doc'), kind: d.kind, name: d.name.trim().slice(0, 120), status: 'uploaded', expiry: d.expiry, at: Date.now(), by: token !== undefined ? 'Family (tracking link)' : actorName(), size: d.size, stored: !!d.stored };
        const list = (holder.docs ||= []);
        // a new upload of the same kind replaces a rejected one
        const old = list.findIndex(x => x.kind === d.kind && x.status === 'rejected');
        if (old >= 0)
            list.splice(old, 1);
        list.push(doc);
        const name = t === 'enq' ? holder.child : holder.name;
        roleHolders('office').forEach(x => notify(x, 'Document to verify', `${name}: ${DOC_KINDS[d.kind].label}`, 'file', 'school/admissions'));
        const ev = emit('DocumentUploaded', `${name} · ${DOC_KINDS[d.kind].label}`, [doc.stored ? 'Stored encrypted on the school server' : 'Recorded (file kept on this device in the demo)', 'Front office asked to verify']);
        commit();
        return { ev, id: doc.id };
    },
    verifyDoc(target, docId, ok, note = '') {
        const [t, id] = target.split(':');
        const holder = t === 'enq' ? S.enquiries.find(x => x.id === id) : student(id);
        if (!holder)
            return { error: 'Not found.' };
        const d = holder.docs?.find(x => x.id === docId);
        if (!d)
            return { error: 'Document not found.' };
        if (!ok && !note.trim())
            return { error: 'Say what is wrong so the family can re-upload.' };
        if (d.by === actorName() && d.by !== 'System')
            return { error: 'Someone else must verify a document you uploaded.' };
        d.status = ok ? 'verified' : 'rejected';
        d.verifiedBy = actorName();
        d.note = note.trim() || undefined;
        const name = t === 'enq' ? holder.child : holder.name;
        if (!ok) {
            if (t === 'enq')
                tellFamily(holder, 'Document needs re-upload', `${DOC_KINDS[d.kind].label}: ${note.trim()}`);
            else
                notify(holder.parentId, 'Document needs re-upload', `${DOC_KINDS[d.kind].label} for ${name}: ${note.trim()}`, 'file', 'parent/profile');
        }
        const ev = emit(ok ? 'DocumentVerified' : 'DocumentRejected', `${name} · ${DOC_KINDS[d.kind].label}`, [ok ? 'Marked verified against the original' : `Sent back: ${note.trim()}`]);
        commit();
        return { ev };
    },
    // ---------- student record ----------
    /** Non-identity fields the office keeps up to date (address, guardians, pickups, health, house…). */
    updateStudent(sid, patch) {
        const s = must(student(sid));
        if (s.left)
            return { error: `${s.name} has left; the alumni record is read-only.` };
        if (patch.address && !/^\d{6}$/.test(patch.address.pin ?? ''))
            return { error: 'PIN code must be 6 digits.' };
        if (patch.aadhaar && !/^\d{12}$/.test(patch.aadhaar.replace(/\s/g, '')))
            return { error: 'Aadhaar is 12 digits.' };
        if (patch.apaar && !/^\d{12}$/.test(patch.apaar.replace(/\s/g, '')))
            return { error: 'APAAR ID is 12 digits.' };
        if (patch.apaar && !s.apaarConsent?.given)
            return { error: 'Record the parent’s APAAR consent first.' };
        if (patch.pen && !/^\d{11}$/.test(patch.pen))
            return { error: 'PEN is 11 digits.' };
        if (patch.guardians?.some(g => g.name && digits(g.phone ?? '').length !== 10))
            return { error: 'Each guardian needs a 10-digit mobile.' };
        if (patch.pickups?.some(p => !p.name?.trim() || digits(p.phone ?? '').length !== 10))
            return { error: 'Each pickup person needs a name and mobile.' };
        const changed = Object.keys(patch).filter(k => patch[k] !== undefined);
        Object.entries(patch).forEach(([k, v]) => { if (v !== undefined)
            s[k] = typeof v === 'string' ? v.replace(/\s/g, k === 'aadhaar' || k === 'apaar' ? '' : ' ').trim() : v; });
        if (patch.apaar)
            s.apaarStatus = 'Linked';
        if (patch.guardians?.[0])
            s.guardian = { name: patch.guardians[0].name, relation: patch.guardians[0].relation, phone: digits(patch.guardians[0].phone) };
        const ev = emit('StudentRecordUpdated', `${s.name} (${s.sec}) · ${changed.join(', ')}`, ['Record updated', changed.some(k => ['aadhaar', 'apaar', 'pen'].includes(k)) ? 'Identifiers stored encrypted (server mode)' : 'Change in the audit trail', 'UDISE+ export picks up the change']);
        commit();
        return { ev };
    },
    /** Parent (or office) asks to change the record; name, date of birth and gender need the principal and a document. */
    requestProfileChange(sid, changes, docId) {
        const s = must(student(sid));
        if (s.left)
            return { error: `${s.name} has left; the alumni record is read-only.` };
        if (S.session?.portal === 'parent' && s.parentId !== me())
            return { error: 'Not your child.' };
        const clean = Object.fromEntries(Object.entries(changes).map(([k, v]) => [k, String(v ?? '').trim()]).filter(([k, v]) => v && String(s[k] ?? '') !== v));
        if (!Object.keys(clean).length)
            return { error: 'Nothing has changed.' };
        const allowed = [...IDENTITY_FIELDS, 'blood', 'tongue', 'phone', 'address', 'email', 'medical'];
        const bad = Object.keys(clean).filter(k => !allowed.includes(k));
        if (bad.length)
            return { error: `These can’t be requested here: ${bad.join(', ')}.` };
        if (clean.dob && (!/^\d{4}-\d{2}-\d{2}$/.test(clean.dob) || clean.dob > todayISO()))
            return { error: 'Date of birth is not valid.' };
        if (clean.gender && !['M', 'F'].includes(clean.gender))
            return { error: 'Gender is M or F.' };
        if (clean.phone && digits(clean.phone).length !== 10)
            return { error: 'Mobile must be 10 digits.' };
        const identity = Object.keys(clean).some(k => IDENTITY_FIELDS.includes(k));
        if (identity && !(docId && s.docs?.some(d => d.id === docId)))
            return { error: 'Attach a supporting document (birth certificate, gazette or court order) for a name, date of birth or gender change.' };
        if ((S.profileReqs ?? []).some(r => r.sid === sid && r.status === 'pending'))
            return { error: 'A change request for this student is already waiting.' };
        const r = { id: uid('pr'), sid, by: me(), byName: actorName(), at: Date.now(), changes: clean, docId, status: 'pending', identity };
        S.profileReqs.unshift(r);
        approvals.start('profileChange', r.id, `${s.name} (${s.sec}): ${Object.entries(clean).map(([k, v]) => `${k} → ${v}`).join(', ')}`, { amount: identity ? 1 : 0, sec: s.sec }, S.session?.portal === 'parent' ? me() : undefined);
        const ev = emit('ProfileChangeRequested', `${s.name} · ${Object.keys(clean).join(', ')}`, [identity ? 'Front office checks the document, then the principal approves' : 'Front office approves', 'Record changes only when approved']);
        commit();
        return { ev };
    },
    setApaarConsent(sid, given) {
        const s = must(student(sid));
        if (s.left)
            return { error: `${s.name} has left; the alumni record is read-only.` };
        if (S.session?.portal === 'parent' && s.parentId !== me())
            return { error: 'Not your child.' };
        if (S.session?.portal !== 'parent' && !can('admissions', 'edit'))
            return { error: 'Only the parent or the front office can record consent.' };
        s.apaarConsent = { given, at: Date.now(), by: actorName() };
        if (!given) {
            s.apaar = '';
            s.apaarStatus = 'Consent withdrawn';
        }
        else if (!s.apaar)
            s.apaarStatus = 'Consent given';
        const ev = emit('ApaarConsent', `${s.name} · consent ${given ? 'given' : 'withdrawn'}`, [given ? 'School may create and link the APAAR ID' : 'APAAR ID removed from the record; not shared further', 'Consent kept with time and who gave it']);
        commit();
        return { ev };
    },
    // ---------- gate ----------
    registerVisitor(v) {
        if (!v.name?.trim() || !v.purpose?.trim())
            return { error: 'Name and purpose are needed.' };
        if (digits(v.phone ?? '').length !== 10)
            return { error: 'Mobile must be 10 digits.' };
        const host = S.staff.find(x => x.id === v.host);
        if (!host)
            return { error: 'Whom are they meeting?' };
        S.seq.visitor = (S.seq.visitor ?? 0) + 1;
        const pass = `VP-${todayISO().slice(2).replace(/-/g, '')}-${String(S.seq.visitor).padStart(3, '0')}`;
        S.visitors.unshift({ id: uid('vis'), pass, name: v.name.trim(), phone: digits(v.phone), purpose: v.purpose.trim(), host: host.id, at: Date.now(), status: 'waiting', by: actorName() });
        notify(host.id, 'Visitor at the gate', `${v.name.trim()} — ${v.purpose.trim()}. Allow or decline in the app.`, 'users', S.session?.portal === 'teacher' ? 'teacher/gate' : 'school/gate');
        const ev = emit('VisitorRegistered', `${v.name.trim()} → ${host.name} · ${pass}`, ['Host asked to allow entry', 'Pass printed with photo and time (server mode)']);
        commit();
        return { ev, pass };
    },
    decideVisitor(id, ok) {
        const v = S.visitors.find(x => x.id === id);
        if (!v)
            return { error: 'Visitor not found.' };
        if (v.status !== 'waiting')
            return { error: 'Already decided.' };
        if (v.host !== me() && !can('admissions', 'edit') && currentRole() !== 'principal' && currentRole() !== 'admin')
            return { error: 'Only the host or the front office can decide.' };
        v.status = ok ? 'approved' : 'declined';
        const ev = emit(ok ? 'VisitorAllowed' : 'VisitorDeclined', `${v.name} · ${v.pass}`, [ok ? 'Gate may let them in' : 'Gate informed: entry declined']);
        commit();
        return { ev };
    },
    visitorIn(id) {
        const v = S.visitors.find(x => x.id === id);
        if (!v)
            return { error: 'Visitor not found.' };
        if (v.status !== 'approved')
            return { error: v.status === 'waiting' ? 'The host has not allowed entry yet.' : 'Entry was declined.' };
        v.status = 'in';
        v.inAt = Date.now();
        const ev = emit('VisitorIn', `${v.name} in at ${nowHM()}`, ['Inside the campus — shows on the gate board']);
        commit();
        return { ev };
    },
    visitorOut(id) {
        const v = S.visitors.find(x => x.id === id);
        if (!v)
            return { error: 'Visitor not found.' };
        if (v.status !== 'in')
            return { error: 'Not checked in.' };
        v.status = 'out';
        v.outAt = Date.now();
        const ev = emit('VisitorOut', `${v.name} out at ${nowHM()}`, [`On campus ${Math.round((v.outAt - (v.inAt ?? v.at)) / 60000)} min`]);
        commit();
        return { ev };
    },
    /** Hands a child over at the gate only to a guardian with custody or a listed pickup person; anyone else is refused and alerted. */
    logHandover(sid, to, phone = '', note = '') {
        const s = must(student(sid));
        const who = to?.trim();
        if (!who)
            return { error: 'Who is collecting the child?' };
        const auth = authorisedPickups(s);
        const m = auth.find(p => p.name.toLowerCase() === who.toLowerCase() || (!!phone && digits(p.phone) === digits(phone)));
        const blocked = (s.guardians ?? []).find(g => g.custody === 'no' && (g.name.toLowerCase() === who.toLowerCase() || (!!phone && digits(g.phone) === digits(phone))));
        const ok = !!m && !blocked;
        S.handovers.unshift({ id: uid('ho'), sid, to: who, relation: m?.relation ?? 'Not listed', at: Date.now(), by: actorName(), ok, note: note.trim() || undefined });
        if (!ok) {
            [...roleHolders('principal'), classTeacherOf(s.sec)?.id].filter(Boolean).forEach(id => notify(id, 'Pickup refused at the gate', `${who} tried to collect ${s.name} (${s.sec})${blocked ? ' — guardian without custody' : ' — not on the pickup list'}`, 'alert', 'school/gate'));
            notify(s.parentId, 'Pickup attempt', `${who} tried to collect ${s.name}. The school did not hand over. Call the office if you sent them.`, 'alert');
            const ev = emit('HandoverRefused', `${s.name} · ${who}`, [blocked ? 'Court-order / custody restriction on record' : 'Not a guardian or listed pickup person', 'Principal, class teacher and parent alerted']);
            commit();
            return { ev, error: `Do not hand over: ${who} is ${blocked ? 'restricted by a custody order' : 'not on the pickup list'}. The principal and parent are alerted.` };
        }
        notify(s.parentId, 'Child collected', `${s.name} handed to ${who} (${m.relation}) at ${nowHM()}`, 'check');
        const ev = emit('HandoverLogged', `${s.name} → ${who} (${m.relation})`, ['Time and gate staff recorded', 'Parent notified']);
        commit();
        return { ev };
    },
};
/** Guardians with custody plus the parent's pickup list. */
export function authorisedPickups(s) {
    const gs = s.guardians?.length ? s.guardians.filter(g => g.custody !== 'no' && g.custody !== 'restricted') : [s.guardian];
    return [...gs.map(g => ({ name: g.name, relation: g.relation, phone: g.phone })), ...(s.pickups ?? [])];
}
function offer(e, days, lottery = false) {
    e.stage = 'Offer';
    e.status = 'open';
    e.waitRank = undefined;
    e.offer = { at: Date.now(), deadline: addDays(todayISO(), Math.max(1, Math.min(30, days))) };
    const c = classOfEnq(e);
    const join = yearPlan(c.id, { isNew: true, transport: !!e.app?.transport })[0];
    tellFamily(e, 'Admission offer', `${e.child} is offered a seat in ${c.name}${lottery ? ' in the RTE lottery' : ''}. Accept by ${dfmt(e.offer.deadline)}${join && e.quota !== 'rte' ? `; ₹${join.total.toLocaleString('en-IN')} is due at joining` : ''}.`);
    const ev = emit('OfferMade', `${e.child} · ${c.name} · accept by ${dfmt(e.offer.deadline)}`, [`Seat held under ${QUOTAS[e.quota ?? 'general']}`, join ? `Offer letter with the fee schedule (₹${join.total.toLocaleString('en-IN')} at joining)` : 'Offer letter sent', 'Lapses automatically after the deadline; the next waitlisted child is offered']);
    commit();
    return { ev };
}
/** Offers freed seats to waitlisted children in order. */
function promoteWaitlist(classId) {
    const out = [];
    const wl = S.enquiries.filter(e => e.status === 'waitlisted' && classOfEnq(e)?.id === classId).sort((a, b) => (a.waitRank ?? 99) - (b.waitRank ?? 99));
    for (const e of wl) {
        if (seatProblem(e))
            continue;
        offer(e, 7);
        out.push(`Seat offered to ${e.child} from the waitlist`);
    }
    return out;
}
approvals.finals.profileChange = (ref, ok) => {
    const r = S.profileReqs?.find(x => x.id === ref);
    if (!r)
        return null;
    const s = student(r.sid);
    r.status = ok ? 'approved' : 'rejected';
    if (ok && s)
        Object.entries(r.changes).forEach(([k, v]) => {
            if (k === 'phone')
                s.guardian.phone = digits(v);
            else if (k === 'address')
                s.address = { ...(s.address ?? { city: '', pin: '' }), line: v };
            else if (k === 'email') {
                const g = s.guardians?.[0];
                if (g)
                    g.email = v;
            }
            else
                s[k] = v;
        });
    if (s)
        notify(r.by, ok ? 'Record updated' : 'Change not approved', `${s.name}: ${Object.keys(r.changes).join(', ')}`, ok ? 'check' : 'x', S.session?.portal === 'parent' ? 'parent/profile' : '');
    return true;
};
approvals.cancels.profileChange = ref => { const r = S.profileReqs?.find(x => x.id === ref); if (!r || r.status !== 'pending')
    return 'Only a pending request can be withdrawn.'; r.status = 'cancelled'; return null; };
// lapsed offers release the seat and promote the waitlist; overdue follow-ups remind the counsellor
onJobs(() => {
    if (!S.admissions)
        return [];
    const out = [];
    const t = todayISO();
    S.enquiries.filter(e => e.stage === 'Offer' && e.status === 'open' && e.offer && e.offer.deadline < t).forEach(e => {
        e.status = 'lapsed';
        tellFamily(e, 'Offer lapsed', `The offer for ${e.child} lapsed on ${dfmt(e.offer.deadline)}. Contact the office if you still want a seat.`);
        out.push(`Offer for ${e.child} lapsed`, ...promoteWaitlist(classOfEnq(e).id));
    });
    const key = `fu:${t}`;
    if (!S.seq[key]) {
        S.seq[key] = 1;
        const due = new Map();
        S.enquiries.filter(e => e.status === 'open' && e.counsellor).forEach(e => (e.followUps ?? []).filter(f => !f.done && f.due <= t).forEach(() => due.set(e.counsellor, (due.get(e.counsellor) ?? 0) + 1)));
        due.forEach((n, id) => { notify(id, 'Follow-ups due', `${n} admission follow-up(s) due today`, 'inbox', 'school/admissions'); out.push(`${n} follow-up reminder(s) to ${S.staff.find(x => x.id === id)?.name}`); });
    }
    return out;
});
void RUNTIME;
