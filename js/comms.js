import { S, uid, emit, notify, commit, todayISO, nowHM, actorName, me, staff, student, childrenOf, studentsOf, teacherFor, classTeacherOf, subjectsFor, onSchoolLoad, approvals, sendCircular, roleHolders, dfmt } from './store.js';
import { onJobs } from './attn.js';
export const GRIEVANCE_CATS = { academics: 'Teaching and academics', fees: 'Fees and payments', transport: 'Transport', safety: 'Safety and wellbeing', facilities: 'Facilities and food', other: 'Something else' };
/** Default routing: which alerts also go out on which channel (in-app always). */
export const DEFAULT_ROUTES = {
    'Absent alert': ['push', 'sms', 'whatsapp'], 'Late arrival': ['push', 'whatsapp'], 'Fee reminder': ['push', 'sms', 'whatsapp'], 'Payment received': ['push', 'whatsapp', 'email'],
    'Leave approved': ['push', 'sms'], 'Leave rejected': ['push', 'sms'], 'Payslip available': ['push', 'email'], 'Welcome to': ['sms', 'email'],
    'Marks published': ['push'], 'Approval needed': ['push'], 'Substitution assigned': ['push'], 'New circular': ['push'], 'Emergency': ['push', 'sms', 'whatsapp'],
    'Grievance': ['push', 'email'], 'New message': ['push'], 'PTM': ['push', 'whatsapp'], 'Survey': ['push'],
    // admissions: families without a login get SMS / email at the enquiry's mobile
    'Application received': ['sms', 'email'], 'Application fee received': ['sms'], 'Interaction scheduled': ['sms', 'whatsapp'], 'Admission offer': ['sms', 'whatsapp', 'email'],
    'Waitlisted': ['sms'], 'RTE lottery result': ['sms'], 'Offer lapsed': ['sms'], 'Application update': ['sms', 'email'], 'Document needs re-upload': ['sms', 'push'],
    'Pickup attempt': ['push', 'sms'], 'Child collected': ['push'], 'Pickup refused at the gate': ['push'], 'Visitor at the gate': ['push'],
};
onSchoolLoad(st => {
    st.comms ||= {
        routes: { ...DEFAULT_ROUTES }, templates: {}, senderId: '', waOptIn: {},
        chat: { from: '08:00', to: '18:00', days: [1, 2, 3, 4, 5, 6], idleDays: 7 },
        grievance: { owners: { academics: 'coordinator', fees: 'accountant', transport: 'office', safety: 'principal', facilities: 'office', other: 'principal' }, slaHours: 48 },
        circularApproval: false,
    };
    // sample school: parents consented to WhatsApp at admission
    if (st.staff.some(x => x.id === 'stf_principal') && !Object.keys(st.comms.waOptIn).length)
        new Set(st.students.map(s => s.parentId)).forEach(p => { st.comms.waOptIn[p] = { on: true, at: Date.now(), by: 'Admission form (sample)' }; });
    for (const [k, v] of Object.entries(DEFAULT_ROUTES))
        if (!(k in st.comms.routes))
            st.comms.routes[k] = v; // new alerts get their default routing
    st.grievances ||= [];
    st.broadcasts ||= [];
    st.surveys ||= [];
    st.chats ||= [];
    st.accessLog ||= [];
    if (!st.ptms) {
        // the earlier single PTM becomes the first scheduled one
        const p = st.ptm;
        const slots = p.slots ?? [];
        st.ptms = [{ id: 'ptm1', title: 'Term parent–teacher meeting', date: p.date, from: slots[0] ?? '09:00', to: slots.length ? addMin(slots[slots.length - 1], 10) : '11:00', slotMin: 10, mode: 'classTeachers', secs: [], bookings: { ...p.bookings }, by: 'School', at: Date.now(), status: 'open' }];
    }
});
const addMin = (t, n) => { const [h, m] = t.split(':').map(Number); const x = h * 60 + m + n; return `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`; };
const CM = () => S.comms;
approvals.finals.circular = (ref, ok) => {
    const c = S.circulars.find(x => x.id === ref);
    if (!c)
        return null;
    if (ok)
        sendCircular(c);
    else
        c.status = 'rejected';
    notify(S.staff.find(x => x.name === c.by)?.id ?? '', ok ? 'Circular approved' : 'Circular not approved', c.title, 'megaphone', 'school/communication');
    return null;
};
// ---------- PTM ----------
export const ptmSlots = (p) => { const out = []; for (let t = p.from; t < p.to; t = addMin(t, p.slotMin))
    out.push(t); return out; };
/** Teachers a parent can meet at a PTM for this child. */
export function ptmTeachers(p, sid) {
    const s = student(sid);
    if (p.secs.length && !p.secs.includes(s.sec))
        return [];
    const ct = classTeacherOf(s.sec)?.id;
    if (p.mode === 'classTeachers')
        return ct ? [ct] : [];
    return [...new Set([ct, ...subjectsFor(s.sec).map(sub => teacherFor(s.sec, sub))].filter((x) => !!x))];
}
// ---------- chat ----------
/** Is chat open right now under the school's hours? */
export function chatOpen(now = new Date()) {
    const c = S.comms?.chat;
    if (!c)
        return false;
    const t = now.toTimeString().slice(0, 5);
    return c.days.includes(now.getDay()) && t >= c.from && t < c.to;
}
const isParent = () => S.session?.portal === 'parent';
// ---------- scheduled: grievance SLA, idle chats, finished surveys ----------
onJobs(() => {
    const out = [];
    const now = Date.now();
    (S.grievances ?? []).filter(g => (g.status === 'open' || g.status === 'in-progress') && g.dueAt < now && !g.escalated).forEach(g => {
        g.escalated = true;
        roleHolders('principal').forEach(p => notify(p, 'Grievance overdue', `${g.no} · ${g.subject} — no reply within ${CM().grievance.slaHours} h`, 'alert', 'school/communication'));
        out.push(`grievance ${g.no} escalated`);
    });
    const idle = (S.comms?.chat.idleDays ?? 7) * 86400_000;
    (S.chats ?? []).filter(c => c.status === 'open' && now - c.lastAt > idle).forEach(c => { c.status = 'closed'; c.closedBy = 'Closed after no messages'; out.push('idle chat closed'); });
    return out;
});
export const C = {
    // ---------- channels ----------
    saveChannels(p) {
        if (p.senderId && !/^[A-Z]{6}$/.test(p.senderId))
            return { error: 'The SMS sender ID (header) is 6 capital letters, as registered on DLT.' };
        if (!/^\d{2}:\d{2}$/.test(p.chat.from) || !/^\d{2}:\d{2}$/.test(p.chat.to) || p.chat.to <= p.chat.from)
            return { error: 'Chat hours: “to” must be after “from”.' };
        if (!(p.slaHours >= 4 && p.slaHours <= 240))
            return { error: 'Grievance reply time must be 4–240 hours.' };
        Object.assign(CM(), { routes: p.routes, templates: p.templates, senderId: p.senderId, circularApproval: p.circularApproval, chat: { ...p.chat, days: p.chat.days.length ? p.chat.days : [1, 2, 3, 4, 5, 6] } });
        CM().grievance = { owners: p.owners, slaHours: Math.round(p.slaHours) };
        const ev = emit('ChannelsUpdated', `Routing for ${Object.keys(p.routes).length} alert(s)${p.senderId ? ` · sender ${p.senderId}` : ''}`, ['Applies to messages sent from now', p.circularApproval ? 'Circulars from staff need the principal’s approval' : 'Staff circulars go out directly']);
        commit();
        return { ev };
    },
    /** Parent's (or the office's, on the parent's word) WhatsApp consent. */
    setWhatsApp(parentId, on) {
        if (!S.students.some(s => s.parentId === parentId))
            return { error: 'Parent not found.' };
        CM().waOptIn[parentId] = { on, at: Date.now(), by: actorName() };
        const ev = emit(on ? 'WhatsAppOptIn' : 'WhatsAppOptOut', `${S.students.find(s => s.parentId === parentId).guardian.name}`, [on ? 'School messages may also come on WhatsApp' : 'No WhatsApp messages; app and SMS continue', 'Consent recorded with time and who recorded it']);
        commit();
        return { ev };
    },
    // ---------- PTM ----------
    createPtm(p) {
        if (!p.title?.trim())
            return { error: 'Give the meeting a title.' };
        if (!p.date || p.date < todayISO())
            return { error: 'Choose a date from today.' };
        if (!(p.slotMin >= 5 && p.slotMin <= 60) || !p.from || !p.to || p.to <= p.from)
            return { error: 'Set the times and a slot length of 5–60 minutes.' };
        const ptm = { id: uid('ptm'), title: p.title.trim().slice(0, 80), date: p.date, from: p.from, to: p.to, slotMin: Math.round(p.slotMin), mode: p.mode === 'allTeachers' ? 'allTeachers' : 'classTeachers', secs: p.secs ?? [], bookings: {}, by: actorName(), at: Date.now(), status: 'open' };
        (S.ptms ||= []).unshift(ptm);
        const parents = new Set(S.students.filter(s => !s.left && (!ptm.secs.length || ptm.secs.includes(s.sec))).map(s => s.parentId));
        parents.forEach(pid => notify(pid, 'PTM scheduled', `${ptm.title} · ${dfmt(ptm.date)}, ${ptm.from}–${ptm.to}. Book a slot in the app.`, 'calendar', 'parent/requests'));
        const ev = emit('PtmScheduled', `${ptm.title} · ${dfmt(ptm.date)} ${ptm.from}–${ptm.to}`, [`${parents.size} parent(s) invited to book`, `${ptmSlots(ptm).length} slots of ${ptm.slotMin} min per teacher`, ptm.mode === 'allTeachers' ? 'Every subject teacher meets parents' : 'Class teachers meet parents']);
        commit();
        return { ev };
    },
    closePtm(id) {
        const p = S.ptms?.find(x => x.id === id);
        if (!p)
            return { error: 'Not found.' };
        p.status = 'closed';
        const ev = emit('PtmClosed', p.title, ['No more bookings']);
        commit();
        return { ev };
    },
    /** A parent books (or moves) their child's slot with one teacher. */
    bookSlot(ptmId, sid, teacherId, time) {
        const p = S.ptms?.find(x => x.id === ptmId);
        if (!p || p.status !== 'open')
            return { error: 'Bookings for this meeting are closed.' };
        if (!ptmTeachers(p, sid).includes(teacherId))
            return { error: 'That teacher isn’t meeting parents of this class.' };
        if (!ptmSlots(p).includes(time))
            return { error: 'Choose a slot.' };
        const key = `${teacherId}|${time}`;
        if (p.bookings[key] && p.bookings[key] !== sid)
            return { error: 'That slot was just taken. Choose another.' };
        const mine = Object.entries(p.bookings).filter(([k, v]) => v === sid && k.startsWith(teacherId + '|')).map(([k]) => k);
        // one slot per teacher per child, and not two teachers at the same time
        if (Object.entries(p.bookings).some(([k, v]) => v === sid && k.endsWith('|' + time) && !k.startsWith(teacherId + '|')))
            return { error: 'You have another teacher at that time.' };
        mine.forEach(k => delete p.bookings[k]);
        p.bookings[key] = sid;
        const s = student(sid);
        notify(teacherId, 'PTM booked', `${s.name}'s parent · ${dfmt(p.date)} at ${time}`, 'calendar', 'teacher/day');
        const ev = emit('PtmBooked', `${s.name} with ${staff(teacherId).name} at ${time}`, ['Slot reserved', 'Teacher notified']);
        commit();
        return { ev };
    },
    // ---------- grievances ----------
    raiseGrievance(g) {
        if (!GRIEVANCE_CATS[g.cat])
            return { error: 'Choose a category.' };
        if (!g.subject?.trim() || !g.text?.trim())
            return { error: 'Add a subject and describe the issue.' };
        const by = me();
        if (g.sid && isParent() && !childrenOf(by).some(s => s.id === g.sid))
            return { error: 'Choose your child.' };
        const n = (S.grievances?.length ?? 0) + 1;
        const owner = CM().grievance.owners[g.cat] ?? 'principal';
        const t = { id: uid('gr'), no: `GRV-${String(n).padStart(4, '0')}`, by, byName: actorName(), sid: g.sid, cat: g.cat, subject: g.subject.trim().slice(0, 100), status: 'open', owner, at: Date.now(), dueAt: Date.now() + CM().grievance.slaHours * 3600_000, thread: [{ by, byName: actorName(), staff: false, text: g.text.trim().slice(0, 2000), at: Date.now() }] };
        (S.grievances ||= []).unshift(t);
        (roleHolders(owner).length ? roleHolders(owner) : roleHolders('principal')).forEach(h => notify(h, 'Grievance received', `${t.no} · ${GRIEVANCE_CATS[g.cat]} · ${t.subject}`, 'inbox', 'school/communication'));
        const ev = emit('GrievanceRaised', `${t.no} · ${t.subject}`, [`Assigned to ${S.roles.find(r => r.id === owner)?.name ?? owner}`, `Reply due within ${CM().grievance.slaHours} h; the principal is told if it isn’t`]);
        commit();
        return { ev };
    },
    replyGrievance(id, text, status) {
        const g = S.grievances?.find(x => x.id === id);
        if (!g)
            return { error: 'Ticket not found.' };
        if (!text?.trim())
            return { error: 'Write a reply.' };
        const staffSide = !isParent();
        if (!staffSide && g.by !== me())
            return { error: 'Not your ticket.' };
        if (g.status === 'closed')
            return { error: 'This ticket is closed.' };
        g.thread.push({ by: me(), byName: actorName(), staff: staffSide, text: text.trim().slice(0, 2000), at: Date.now() });
        if (staffSide) {
            g.assignee ??= me();
            g.status = status === 'resolved' ? 'resolved' : 'in-progress';
            notify(g.by, `Grievance ${g.status === 'resolved' ? 'resolved' : 'reply'}`, `${g.no} · ${g.subject}`, 'inbox', 'parent/connect');
        }
        else {
            if (g.status === 'resolved') {
                g.status = 'open';
                g.reopened = (g.reopened ?? 0) + 1;
                g.dueAt = Date.now() + CM().grievance.slaHours * 3600_000;
                g.escalated = false;
            }
            if (g.assignee)
                notify(g.assignee, 'Grievance reply', `${g.no} · ${g.subject}`, 'inbox', 'school/communication');
        }
        const ev = emit('GrievanceUpdated', `${g.no} · ${g.status}`, [staffSide ? 'Parent notified' : 'Assigned staff notified']);
        commit();
        return { ev };
    },
    closeGrievance(id, rating) {
        const g = S.grievances?.find(x => x.id === id);
        if (!g || g.by !== me())
            return { error: 'Not your ticket.' };
        if (g.status !== 'resolved')
            return { error: 'You can close it once the school marks it resolved.' };
        g.status = 'closed';
        g.rating = Math.max(1, Math.min(5, Math.round(rating || 0))) || undefined;
        const ev = emit('GrievanceClosed', `${g.no}${g.rating ? ` · rated ${g.rating}/5` : ''}`, ['Closed by the parent']);
        commit();
        return { ev };
    },
    // ---------- emergency broadcast ----------
    sendEmergency(b) {
        if (!b.title?.trim() || !b.body?.trim())
            return { error: 'Add a title and the message.' };
        const x = { id: uid('em'), title: b.title.trim().slice(0, 80), body: b.body.trim().slice(0, 600), by: actorName(), at: Date.now(), audience: b.audience || 'all', channels: ['push', 'sms', 'whatsapp'], acks: [], active: true };
        (S.broadcasts ||= []).unshift(x);
        const parents = new Set(S.students.filter(s => !s.left).map(s => s.parentId));
        const staffIds = S.staff.filter(s => s.role).map(s => s.id);
        const to = [...(x.audience !== 'staff' ? parents : []), ...(x.audience !== 'parents' ? staffIds : [])];
        to.forEach(id => notify(id, `Emergency: ${x.title}`, x.body, 'alert', '', { ref: x.id, channels: x.channels }));
        const ev = emit('EmergencyBroadcast', `${x.title} → ${to.length} people`, ['Shown at the top of every screen until acknowledged', 'Sent by push, SMS and WhatsApp (server mode) — WhatsApp consent is overridden for emergencies', 'Acknowledgements tracked']);
        commit();
        return { ev };
    },
    ackEmergency(id) {
        const x = S.broadcasts?.find(b => b.id === id);
        if (!x)
            return { error: 'Not found.' };
        if (!x.acks.includes(me()))
            x.acks.push(me());
        commit();
        return {};
    },
    endEmergency(id) {
        const x = S.broadcasts?.find(b => b.id === id);
        if (!x)
            return { error: 'Not found.' };
        x.active = false;
        const ev = emit('EmergencyEnded', x.title, [`${x.acks.length} acknowledgement(s)`]);
        commit();
        return { ev };
    },
    // ---------- surveys ----------
    createSurvey(v) {
        const opts = (v.options ?? []).map(o => o.trim()).filter(Boolean).slice(0, 8);
        if (!v.question?.trim() || opts.length < 2)
            return { error: 'Add a question and at least two options.' };
        if (!v.closes || v.closes < todayISO())
            return { error: 'Choose a closing date from today.' };
        const sv = { id: uid('sv'), question: v.question.trim().slice(0, 200), options: opts, audience: v.audience || 'parents', closes: v.closes, by: actorName(), at: Date.now(), anonymous: !!v.anonymous, votes: {} };
        (S.surveys ||= []).unshift(sv);
        const to = sv.audience === 'staff' ? S.staff.filter(s => s.role).map(s => s.id) : [...new Set(S.students.filter(s => !s.left && (sv.audience === 'parents' || s.sec === sv.audience)).map(s => s.parentId))];
        to.forEach(id => notify(id, 'Survey', sv.question, 'chart', sv.audience === 'staff' ? 'teacher/notices' : 'parent/connect'));
        const ev = emit('SurveyOpened', sv.question, [`${to.length} people asked`, `Closes ${dfmt(sv.closes)}`, sv.anonymous ? 'Answers are anonymous to the school' : 'Answers show who voted']);
        commit();
        return { ev };
    },
    vote(id, option) {
        const sv = S.surveys?.find(x => x.id === id);
        if (!sv)
            return { error: 'Survey not found.' };
        if (sv.closes < todayISO())
            return { error: 'This survey has closed.' };
        if (!(option >= 0 && option < sv.options.length))
            return { error: 'Choose an option.' };
        sv.votes[me()] = option;
        commit();
        return {};
    },
    // ---------- chat ----------
    /** Opens (or returns to) a thread between a teacher and a child's parent. */
    openChat(sid, teacherId) {
        const s = S.students.find(x => x.id === sid);
        if (!s)
            return { error: 'Student not found.' };
        const parentSide = isParent();
        if (parentSide && s.parentId !== me())
            return { error: 'Not your child.' };
        const teaches = classTeacherOf(s.sec)?.id === teacherId || subjectsFor(s.sec).some(sub => teacherFor(s.sec, sub) === teacherId);
        if (!teaches)
            return { error: 'You can message only your child’s own teachers.' };
        if (!parentSide && teacherId !== me())
            return { error: 'Open threads with your own students’ parents.' };
        let t = S.chats.find(c => c.sid === sid && c.teacherId === teacherId && c.status === 'open');
        if (!t) {
            t = { id: uid('ch'), teacherId, parentId: s.parentId, sid, at: Date.now(), lastAt: Date.now(), status: 'open', messages: [] };
            S.chats.unshift(t);
        }
        commit();
        return { id: t.id };
    },
    sendMessage(threadId, text) {
        const t = S.chats?.find(c => c.id === threadId);
        if (!t)
            return { error: 'Conversation not found.' };
        if (t.status !== 'open')
            return { error: 'This conversation is closed.' };
        if (!chatOpen())
            return { error: `Messages can be sent ${CM().chat.from}–${CM().chat.to} on school days.` };
        const self = me();
        if (self !== t.teacherId && self !== t.parentId)
            return { error: 'Not your conversation.' };
        if (!text?.trim())
            return { error: 'Write a message.' };
        t.messages.push({ id: uid('m'), by: self, staff: self === t.teacherId, text: text.trim().slice(0, 1000), at: Date.now() });
        t.lastAt = Date.now();
        notify(self === t.teacherId ? t.parentId : t.teacherId, 'New message', `${actorName()}: ${text.trim().slice(0, 80)}`, 'send', self === t.teacherId ? 'parent/connect' : 'teacher/parents');
        commit();
        return {};
    },
    flagMessage(threadId, msgId, reason) {
        const t = S.chats?.find(c => c.id === threadId);
        const m = t?.messages.find(x => x.id === msgId);
        if (!t || !m)
            return { error: 'Message not found.' };
        if (me() !== t.teacherId && me() !== t.parentId)
            return { error: 'Not your conversation.' };
        m.flagged = reason?.trim() || 'Reported';
        roleHolders('principal', 'coordinator').forEach(p => notify(p, 'Chat message reported', `${student(t.sid).name}'s parent ↔ ${staff(t.teacherId).name}: ${m.flagged}`, 'alert', 'school/communication'));
        const ev = emit('ChatMessageReported', `${student(t.sid).name} · ${staff(t.teacherId).name}`, ['The principal and coordinator can read the thread']);
        commit();
        return { ev };
    },
    closeChat(threadId) {
        const t = S.chats?.find(c => c.id === threadId);
        if (!t)
            return { error: 'Conversation not found.' };
        t.status = 'closed';
        t.closedBy = actorName();
        commit();
        return {};
    },
    // ---------- document access log ----------
    logAccess(what, ref) {
        (S.accessLog ||= []).unshift({ at: Date.now(), by: actorName(), what: what.slice(0, 60), ref: ref.slice(0, 80) });
        if (S.accessLog.length > 2000)
            S.accessLog.length = 2000;
        commit();
        return {};
    },
};
export { nowHM, studentsOf };
