import { coverToConfirm, isWorkingDay, canApproveRegister, S, uid, emit, notify, commit, todayISO, nowHM, dfmt, actorName, me, staff, student, roleHolders, proposeSubs, addDays, onSchoolLoad, classTeacherOf } from './store.js';
const hr = () => { const h = roleHolders('hr'); return h.length ? h : ['stf_principal']; };
const approvers = () => { const c = roleHolders('coordinator'); return c.length ? c : ['stf_principal']; };
/** Other modules' daily jobs (e.g. fee reminders); each returns a line per thing it did. */
const extraJobs = [];
export const onJobs = (fn) => { extraJobs.push(fn); };
onSchoolLoad(st => {
    st.devices ||= {};
    st.deviceRequests ||= [];
    st.attFixes ||= [];
    st.attLocks ||= {};
    st.jobs ||= {};
    const p = st.policy.attendance;
    p.grace ??= 10;
    p.offlineHours ??= 12;
    p.latesPerHalfDay ??= 3;
    p.consecutiveAbsent ??= 3;
    p.keepCoordsDays ??= 365;
    p.keepSelfieDays ??= 90;
    p.earliestOut ??= p.halfDay;
    // sample schools stay testable from a desk (demo locations); real (empty) schools start strict
    p.allowDemoLocation ??= !st.emptySchool;
    p.studentFence ??= false;
});
export const T = {
    // ---------- devices ----------
    /** Registers the phone a staff member punches from, after they accept the location notice. */
    registerDevice(device, label, consent) {
        if (!consent)
            return { error: 'Read and accept the location notice to register this phone.' };
        if (!/^[A-Za-z0-9_-]{16,64}$/.test(device || ''))
            return { error: 'This app has no device ID yet. Reload and try again.' };
        const id = me();
        const cur = S.devices[id];
        if (cur && cur.id !== device)
            return { error: `You already have a registered phone (${cur.label}). Ask HR to approve a change.` };
        S.devices[id] = { id: device, label: (label || 'Phone').slice(0, 40), at: Date.now(), consent: Date.now(), counter: cur?.counter ?? 0 };
        const ev = emit('DeviceRegistered', `${actorName()} · ${S.devices[id].label}`, ['Location notice accepted (time recorded)', 'Punches are accepted only from this phone']);
        commit();
        return { ev };
    },
    requestDeviceChange(device, label, reason) {
        if (!/^[A-Za-z0-9_-]{16,64}$/.test(device || ''))
            return { error: 'This app has no device ID yet.' };
        if (!reason?.trim())
            return { error: 'Say why you are changing phone.' };
        const id = me();
        if (S.deviceRequests.some(r => r.staffId === id && r.status === 'pending'))
            return { error: 'A change of phone is already waiting for HR.' };
        const r = { id: uid('dr'), staffId: id, device, label: (label || 'Phone').slice(0, 40), reason: reason.trim().slice(0, 200), status: 'pending', at: Date.now() };
        S.deviceRequests.unshift(r);
        hr().forEach(h => notify(h, 'Change of phone to approve', `${actorName()}: ${r.label} — ${r.reason}`, 'phone', 'school/hrms'));
        const ev = emit('DeviceChangeRequested', `${actorName()} · ${r.label}`, ['Sent to HR for approval', 'The old phone keeps working until then']);
        commit();
        return { ev };
    },
    decideDeviceChange(id, ok) {
        const r = S.deviceRequests.find(x => x.id === id);
        if (!r || r.status !== 'pending')
            return { error: 'This request is no longer pending.' };
        if (r.staffId === me())
            return { error: 'Someone else must approve your change of phone.' };
        r.status = ok ? 'approved' : 'rejected';
        r.decidedBy = actorName();
        if (ok)
            S.devices[r.staffId] = { id: r.device, label: r.label, at: Date.now(), consent: Date.now(), counter: 0 };
        notify(r.staffId, ok ? 'New phone approved' : 'Change of phone not approved', ok ? `Punch from ${r.label} from now on.` : 'Keep using your registered phone.', 'phone', 'teacher/punch');
        const ev = emit(ok ? 'DeviceChangeApproved' : 'DeviceChangeRejected', `${staff(r.staffId).name} · ${r.label}`, ok ? ['Old phone can no longer punch', 'Staff notified'] : ['Staff notified']);
        commit();
        return { ev };
    },
    // ---------- register corrections ----------
    /**
     * Asks for a change to a submitted register. A parent reports an error for their child (“was present”);
     * a teacher asks after the 30-minute window. The coordinator decides; originals stay in the history.
     */
    requestCorrection(date, sec, changes, reason) {
        const day = S.att[date]?.[sec];
        if (!day?.submitted)
            return { error: 'That register has not been submitted.' };
        if (S.attLocks[date.slice(0, 7)])
            return { error: `Attendance for ${date.slice(0, 7)} is locked.` };
        const ids = Object.keys(changes || {}).filter(sid => sid in day.marks && day.marks[sid] !== changes[sid]);
        if (!ids.length)
            return { error: 'Nothing to change.' };
        if (!reason?.trim())
            return { error: 'Give a reason.' };
        const isParent = S.session?.portal === 'parent';
        const c = { id: uid('ac'), date, sec, changes: Object.fromEntries(ids.map(i => [i, changes[i]])), reason: reason.trim().slice(0, 300), by: actorName(), byKind: isParent ? 'parent' : 'teacher', status: 'pending', at: Date.now() };
        S.attFixes.unshift(c);
        const ct = classTeacherOf(sec);
        new Set([...approvers(), ...(isParent && ct ? [ct.id] : [])]).forEach(w => notify(w, isParent ? 'Attendance error reported' : 'Attendance correction to approve', `${sec} · ${dfmt(date)} · ${ids.map(i => student(i).name).join(', ')} — ${c.reason}`, 'checkCircle', 'school/attendance'));
        const ev = emit('AttendanceCorrectionRequested', `${sec} · ${dfmt(date)} · ${ids.length} student(s)`, ['Sent to the coordinator', 'The register is unchanged until approved']);
        commit();
        return { ev };
    },
    decideCorrection(id, ok) {
        const c = S.attFixes.find(x => x.id === id);
        if (!c || c.status !== 'pending')
            return { error: 'This request is no longer pending.' };
        if (!canApproveRegister())
            return { error: 'Register corrections are decided by the coordinator or principal.' };
        if (c.by === actorName())
            return { error: 'Someone other than the requester must decide.' };
        const day = S.att[c.date]?.[c.sec];
        if (!day)
            return { error: 'Register not found.' };
        c.status = ok ? 'approved' : 'rejected';
        c.decidedBy = actorName();
        if (ok) {
            const changes = Object.fromEntries(Object.entries(c.changes).map(([sid, v]) => [sid, [day.marks[sid], v]]));
            Object.assign(day.marks, c.changes);
            (day.history ||= []).push({ at: Date.now(), by: actorName(), reason: `${c.byKind === 'parent' ? 'Parent report' : 'Correction'}: ${c.reason}`, changes });
        }
        Object.keys(c.changes).forEach(sid => notify(student(sid).parentId, ok ? 'Attendance corrected' : 'Attendance unchanged', `${student(sid).name} · ${dfmt(c.date)}: ${ok ? `now ${c.changes[sid] === 'P' ? 'present' : c.changes[sid]}` : 'the register stands'}`, 'checkCircle', 'parent/academics'));
        const ev = emit(ok ? 'AttendanceCorrected' : 'AttendanceCorrectionRejected', `${c.sec} · ${dfmt(c.date)} · ${Object.keys(c.changes).length} student(s)`, ok ? ['Register updated; original values kept in its history', 'Attendance % recalculated', 'Parents notified'] : ['Parents notified']);
        commit();
        return { ev };
    },
    // ---------- month lock ----------
    lockAttendanceMonth(month) {
        if (!/^\d{4}-\d{2}$/.test(month))
            return { error: 'Choose a month.' };
        if (S.attLocks[month])
            return { error: `${month} is already locked.` };
        const openRegs = S.regs.filter(r => r.date.startsWith(month) && r.status === 'pending').length;
        const openFix = S.attFixes.filter(r => r.date.startsWith(month) && r.status === 'pending').length;
        if (openRegs || openFix)
            return { error: `Decide the ${openRegs} regularisation(s) and ${openFix} correction(s) still pending for ${month} first.` };
        S.attLocks[month] = { by: actorName(), at: Date.now() };
        const ev = emit('AttendanceMonthLocked', month, ['Punches, registers and corrections for the month are frozen', 'Payroll uses these paid days, loss-of-pay days and late marks']);
        commit();
        return { ev };
    },
    unlockAttendanceMonth(month, reason) {
        if (!S.attLocks[month])
            return { error: `${month} isn't locked.` };
        if (S.payroll[month]?.status === 'locked')
            return { error: `Payroll for ${month} is already locked.` };
        if (!reason?.trim())
            return { error: 'Give a reason for unlocking.' };
        delete S.attLocks[month];
        const ev = emit('AttendanceMonthUnlocked', `${month} · ${reason.trim()}`, ['Changes allowed again; this is in the audit trail']);
        commit();
        return { ev };
    },
    // ---------- scheduled jobs ----------
    /**
     * Runs whatever is due. Safe to call often: each job records the day it last ran.
     *  - after the cut-off on a working day: staff with no punch and no leave are marked absent, cover is
     *    arranged for their periods, and HR and the person are told;
     *  - an hour after the shift ends: punches never closed are closed at shift end and the person is asked to regularise;
     *  - once a day: punch coordinates and selfie references older than the retention period are removed.
     * Returns { error } when nothing was due, so a no-op is not saved as a change.
     */
    runDueJobs(now = Date.now()) {
        const pol = S.policy.attendance;
        const day = todayISO();
        const t = nowHM();
        const jobs = S.jobs;
        const done = [];
        const working = isWorkingDay(day, 'staff');
        if (working && t >= pol.cutoff && jobs.cutoff !== day && !S.attLocks[day.slice(0, 7)]) {
            jobs.cutoff = day;
            S.staffAtt[day] ||= {};
            const missing = S.staff.filter(st => st.role && !S.staffAtt[day][st.id]);
            missing.forEach(st => { S.staffAtt[day][st.id] = { status: 'A', auto: 'absent', method: `No punch by ${pol.cutoff}` }; notify(st.id, 'Marked absent', `No punch by the ${pol.cutoff} cut-off today. If you are at work, punch in now or ask for a regularisation.`, 'alert', 'teacher/punch'); });
            const subs = missing.flatMap(st => proposeSubs(st.id, [day]));
            S.subs.push(...subs);
            const byT = {};
            subs.forEach(x => byT[x.to] = (byT[x.to] ?? 0) + 1);
            if (subs.some(x => x.status === 'proposed'))
                coverToConfirm(subs, `${missing.length} absent staff`);
            else
                Object.entries(byT).forEach(([to, n]) => notify(to, 'Substitution assigned', `${n} period(s) today (cover for absent staff)`, 'calendar', 'teacher/day'));
            if (missing.length)
                hr().forEach(h => notify(h, 'Staff absent at cut-off', `${missing.map(x => x.name).join(', ')} — no punch by ${pol.cutoff}`, 'alert', 'school/hrms'));
            done.push(`${missing.length} staff marked absent at ${pol.cutoff}; ${subs.length} period(s) covered`);
        }
        const closeAt = (() => { const [h, m] = pol.end.split(':').map(Number); const x = h * 60 + m + 60; return `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`; })();
        // today after shift end + 1 h, and any earlier day not yet closed
        const daysToClose = Object.keys(S.staffAtt).filter(d => d < day || (d === day && t >= closeAt)).filter(d => jobs[`close:${d}`] !== 'done');
        daysToClose.forEach(d => {
            jobs[`close:${d}`] = 'done';
            Object.entries(S.staffAtt[d]).forEach(([sid, rec]) => {
                if (!rec.in || rec.out)
                    return;
                rec.out = pol.end;
                rec.auto = 'closed';
                if (rec.sessions?.length)
                    rec.sessions[rec.sessions.length - 1].out = pol.end;
                notify(sid, 'Punch-out missing', `${dfmt(d)}: no punch-out, so it was closed at ${pol.end}. If you left at another time, ask for a regularisation.`, 'clock', 'teacher/punch');
                done.push(`closed ${staff(sid).name}'s punch for ${d}`);
            });
        });
        if (jobs.retention !== day) {
            jobs.retention = day;
            const coordsBefore = addDays(day, -(pol.keepCoordsDays ?? 365));
            const selfieBefore = addDays(day, -(pol.keepSelfieDays ?? 90));
            let n = 0;
            Object.entries(S.staffAtt).forEach(([d, v]) => Object.values(v).forEach(rec => {
                if (d < coordsBefore && (rec.lat !== undefined || rec.dist !== undefined)) {
                    delete rec.lat;
                    delete rec.lng;
                    delete rec.acc;
                    delete rec.dist;
                    n++;
                }
                if (d < selfieBefore && rec.selfieId) {
                    delete rec.selfieId;
                    n++;
                }
            }));
            if (n)
                done.push(`${n} old location/selfie record(s) removed`);
        }
        // other modules' jobs, at most once an hour
        const hourKey = `${day}T${t.slice(0, 2)}`;
        if (jobs.extra !== hourKey) {
            jobs.extra = hourKey;
            extraJobs.forEach(fn => done.push(...fn()));
        }
        if (!done.length)
            return { error: 'Nothing due.' };
        const ev = emit('ScheduledJobsRan', done.join(' · '), done);
        commit();
        return { ev, done };
    },
};
/** Can the current person decide corrections? */
export const canCorrect = () => canApproveRegister();
