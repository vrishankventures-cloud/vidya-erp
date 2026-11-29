import { S, uid, emit, notify, commit, todayISO, addDays, studentsOf, sectionId, addSectionTo, syncSections, onSchoolLoad, SCHOOL, rupee, dfmt, duesOf, lateFee, STANDARD_CLASSES, actorName, must, nextAdmissionNo, classTeacherOf, approvals, principals, } from './store.js';
import { raiseFeesFor } from './fees.js';
import { postPurchase } from './finance.js';
const QUARTERS = [['Q1', '2026-04-10'], ['Q2', '2026-07-10'], ['Q3', '2026-10-10'], ['Q4', '2027-01-10']];
export const CERT_LABEL = { bonafide: 'Bonafide certificate', character: 'Character certificate', study: 'Study certificate', fee: 'Fee paid certificate', tc: 'Transfer certificate' };
// ---------- module registration & migration ----------
const NEW_MODULES = {
    certificates: ['Certificates & TC', { school: true, student: true, parent: true }],
    hostel: ['Hostel', { school: true, student: true, parent: true }],
    inventory: ['Inventory & assets', { school: true }],
};
const ALLP = ['view', 'create', 'edit', 'approve', 'export'];
function addPerm(st, roleId, mod, acts) {
    const r = st.roles.find(x => x.id === roleId);
    if (!r)
        return;
    if (!r.perms[mod]?.length)
        r.perms[mod] = acts;
}
function addRole(st, r) { if (!st.roles.some(x => x.id === r.id))
    st.roles.splice(Math.max(1, st.roles.findIndex(x => x.portal === 'Teacher')), 0, r); }
function newStaff(id, name, desig, dept, basic, role, phone) {
    return { id, name, desig, dept, subjects: [], basic, da: basic * .1, hra: basic * .4, special: basic * .2, role, phone, joined: '2020-06-01', leave: { CL: { bal: 9, total: 12 }, SL: { bal: 7, total: 10 }, EL: { bal: 11, total: 15 } }, police: 'Verified', pocso: true, type: 'Non-teaching', uan: '1009' + phone.slice(-8), regime: 'New' };
}
export function ensurePhase2(st, { sample }) {
    const paid = st.modules.hrms?.on ?? true; // Starter plans don't include the new modules
    for (const [k, [label, portals]] of Object.entries(NEW_MODULES))
        if (!st.modules[k])
            st.modules[k] = { label, on: paid, portals: { ...portals } };
    addRole(st, { id: 'warden', name: 'Hostel Warden', portal: 'School', users: 1, system: true, perms: { hostel: ALLP, attendance: ['view'], communication: ['view', 'create'] } });
    addRole(st, { id: 'storekeeper', name: 'Store Keeper', portal: 'School', users: 1, system: true, perms: { inventory: ['view', 'create', 'edit', 'export'] } });
    for (const m of Object.keys(NEW_MODULES))
        addPerm(st, 'principal', m, ALLP);
    addPerm(st, 'office', 'certificates', ['view', 'create', 'edit']);
    addPerm(st, 'coordinator', 'certificates', ['view']);
    addPerm(st, 'accountant', 'inventory', ['view', 'approve', 'export']);
    addPerm(st, 'accountant', 'hostel', ['view']);
    addPerm(st, 'classteacher', 'certificates', ['view']);
    addPerm(st, 'parent', 'certificates', ['view', 'create']);
    addPerm(st, 'parent', 'hostel', ['view', 'approve']);
    addPerm(st, 'student', 'certificates', ['view', 'create']);
    addPerm(st, 'student', 'hostel', ['view', 'create']);
    st.hpc ||= {};
    if (sample) {
        if (!st.staff.some(s => s.id === 'stf_mahesh'))
            st.staff.push(newStaff('stf_mahesh', 'Mahesh Kumar', 'Hostel Warden', 'Hostel', 26000, 'warden', '9845000333'));
        if (!st.staff.some(s => s.id === 'stf_anil'))
            st.staff.push(newStaff('stf_anil', 'Anil Joshi', 'Store Keeper', 'Administration', 22000, 'storekeeper', '9845000444'));
    }
    st.certificates ||= sample ? sampleCertificates(st) : [];
    st.hostel ||= sample ? sampleHostel(st) : { rooms: [], beds: [], outpasses: [], rollCalls: {}, feePerQuarter: 18000 };
    st.inventory ||= sample ? sampleInventory() : { items: [], moves: [], purchases: [], assets: [] };
}
onSchoolLoad(ensurePhase2);
const code = () => `${SCHOOL.tenantId || 'demo'}-${Math.random().toString(36).slice(2, 8).toUpperCase()}${Date.now().toString(36).slice(-3).toUpperCase()}`;
function sampleCertificates(st) {
    const a = st.students.find(s => s.id === 'stu_aarav');
    const b = st.students.find(s => s.sec === '10A');
    const out = [];
    if (a)
        out.push({ id: 'cert1', no: `${st.school.code}/BON/2026/0012`, kind: 'bonafide', sid: a.id, purpose: 'Passport application', status: 'issued', requestedBy: 'Rajesh Sharma', requestedAt: Date.now() - 9 * 86400000, decidedBy: 'Dr. Meera Iyer', issuedAt: Date.now() - 8 * 86400000, code: `${st.school.tenantId}-BONA12` });
    if (b)
        out.push({ id: 'cert2', no: '', kind: 'character', sid: b.id, purpose: 'Junior college admission', status: 'requested', requestedBy: b.guardian.name, requestedAt: Date.now() - 2 * 3600000, code: `${st.school.tenantId}-CHAR07` });
    return out;
}
function sampleHostel(st) {
    const rooms = [
        ...['101', '102', '103', '104'].map(r => ({ id: `B-${r}`, block: 'Boys block', room: `B-${r}`, beds: 4, gender: 'M' })),
        ...['101', '102', '103'].map(r => ({ id: `G-${r}`, block: 'Girls block', room: `G-${r}`, beds: 4, gender: 'F' })),
    ];
    const h = { rooms, beds: [], outpasses: [], rollCalls: {}, feePerQuarter: 18000 };
    const boarders = st.students.filter(s => ['9A', '10A'].includes(s.sec)).slice(0, 10);
    boarders.forEach(s => {
        const room = rooms.find(r => r.gender === s.gender && h.beds.filter(b => b.roomId === r.id).length < r.beds);
        if (room)
            h.beds.push({ sid: s.id, roomId: room.id, bed: h.beds.filter(b => b.roomId === room.id).length + 1, from: '2026-06-01' });
    });
    const first = h.beds[0];
    if (first)
        h.outpasses.push({ id: 'op1', sid: first.sid, from: addDays(todayISO(), 2), to: addDays(todayISO(), 3), reason: 'Cousin’s wedding in Mysuru', status: 'parent-approved', at: Date.now() - 5 * 3600000, by: 'Parent' });
    return h;
}
function sampleInventory() {
    const items = [
        ['Notebooks (200 pages)', 'Stationery', 'pcs', 420, 200, 45], ['Chalk boxes', 'Stationery', 'boxes', 18, 25, 60], ['Whiteboard markers', 'Stationery', 'pcs', 60, 50, 35],
        ['Printer paper', 'Office', 'reams', 12, 20, 260], ['Lab beakers (250 ml)', 'Science lab', 'pcs', 35, 20, 120], ['Footballs', 'Sports', 'pcs', 22, 10, 650],
        ['Uniform shirts', 'Uniforms', 'pcs', 140, 80, 450],
    ].map(([name, category, unit, stock, reorder, price], i) => ({ id: `it${i}`, name: name, category: category, unit: unit, stock: stock, reorder: reorder, price: price }));
    return {
        items, moves: [],
        purchases: [
            { id: 'pr1', itemId: 'it1', qty: 50, vendor: 'Sri Lakshmi Stationers', status: 'requested', at: Date.now() - 86400000, by: 'Anil Joshi', amount: 3000 },
            { id: 'pr2', itemId: 'it3', qty: 40, vendor: 'Office Depot Bengaluru', status: 'approved', at: Date.now() - 3 * 86400000, by: 'Anil Joshi', amount: 10400 },
        ],
        assets: [
            { id: 'as1', tag: 'AST-0001', name: 'Projector (AV room)', location: 'AV room', purchased: '2023-06-15', cost: 65000, lifeYears: 5, condition: 'Good' },
            { id: 'as2', tag: 'AST-0002', name: 'Computer lab — 30 desktops', location: 'Computer lab', purchased: '2022-04-01', cost: 900000, lifeYears: 4, condition: 'Good' },
            { id: 'as3', tag: 'AST-0003', name: 'School bus KA-01-F-4521', location: 'Transport', purchased: '2021-05-20', cost: 2800000, lifeYears: 10, condition: 'Good' },
            { id: 'as4', tag: 'AST-0004', name: 'Microscope set (12)', location: 'Biology lab', purchased: '2024-01-10', cost: 120000, lifeYears: 8, condition: 'Good' },
            { id: 'as5', tag: 'AST-0005', name: 'RO water purifier', location: 'Ground floor', purchased: '2023-02-01', cost: 45000, lifeYears: 5, condition: 'Needs repair' },
        ],
    };
}
/** Straight-line book value today. */
export function bookValue(a) {
    const years = (+new Date(todayISO()) - +new Date(a.purchased)) / (365.25 * 86400000);
    return Math.max(0, Math.round(a.cost * (1 - years / a.lifeYears)));
}
function normDate(v) {
    const s = v.trim();
    let m;
    let y, mo, d;
    if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)))
        [y, mo, d] = [m[1], m[2], m[3]];
    else if ((m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/)))
        [y, mo, d] = [m[3], m[2], m[1]];
    else
        return null;
    const iso = `${y}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`;
    const t = new Date(`${iso}T00:00:00Z`);
    // a real calendar date (no 30 Feb), not in the future, and not absurdly old
    if (Number.isNaN(t.getTime()) || t.toISOString().slice(0, 10) !== iso || iso > todayISO() || Number(y) < 1900)
        return null;
    return iso;
}
const normGender = (g) => /^(m|male|boy)$/i.test(g.trim()) ? 'M' : /^(f|female|girl)$/i.test(g.trim()) ? 'F' : null;
const normPhone = (p) => p.replace(/[^\d]/g, '').replace(/^91(?=\d{10}$)/, '');
function findClass(name) {
    const n = name.trim().toLowerCase().replace(/^class\s*/, '').replace(/^std\.?\s*/, '');
    return S.classes.find(c => c.name.toLowerCase() === name.trim().toLowerCase() || c.name.toLowerCase().replace(/^class\s*/, '') === n || (STANDARD_CLASSES.find(x => x.id === c.id)?.code ?? '').toLowerCase() === n);
}
/** Validates (and with `commit`, saves) student rows. Siblings are linked by guardian mobile. */
export function checkStudents(rows, opts) {
    const errors = [];
    const ok = [];
    const newSections = [];
    const admSeen = new Set(S.students.map(s => s.adm.toLowerCase()));
    const keySeen = new Set(S.students.map(s => `${s.name.toLowerCase()}|${s.dob}`));
    const seq0 = S.seq.adm;
    const rollNext = {};
    rows.forEach((r, i) => {
        const row = i + 2;
        const bad = (m) => { errors.push({ row, message: m }); };
        const name = (r.name || '').trim();
        if (!name)
            return bad('Name is missing.');
        const gender = normGender(r.gender || '');
        if (!gender)
            return bad(`Gender “${r.gender}” — use M or F.`);
        const dob = normDate(r.dob || '');
        if (!dob)
            return bad(`Date of birth “${r.dob}” isn’t a valid past date — use YYYY-MM-DD or DD/MM/YYYY.`);
        const cls = findClass(r.class || '');
        if (!cls)
            return bad(`Class “${r.class}” is not set up — add it in Classes & sections.`);
        const letter = (r.section || 'A').trim().toUpperCase();
        if (!/^[A-Z]$/.test(letter))
            return bad(`Section “${r.section}” — use a single letter.`);
        const sec = sectionId(cls, letter);
        const exists = cls.sections.some(x => x.id === sec) || newSections.some(x => x.classId === cls.id && x.letter === letter);
        if (!exists) {
            if (!opts.createSections)
                return bad(`Section ${sec} doesn't exist — tick “create missing sections” or add it first.`);
            newSections.push({ classId: cls.id, letter });
        }
        const phone = normPhone(r.phone || '');
        if (!/^\d{10}$/.test(phone))
            return bad(`Guardian mobile “${r.phone}” — 10 digits needed.`);
        const guardian = (r.guardianName || '').trim();
        if (!guardian)
            return bad('Guardian name is missing.');
        const line = (r.address || '').trim();
        const city = (r.city || '').trim();
        const pin = (r.pin || '').replace(/\s/g, '');
        if (opts.requireAddress && (!line || !city))
            return bad('Address and city are needed.');
        if (pin && !/^[1-9]\d{5}$/.test(pin))
            return bad(`PIN code “${r.pin}” — 6 digits needed.`);
        const address = line || city || pin ? { line, area: (r.area || '').trim() || undefined, city, state: (r.state || '').trim() || undefined, pin } : undefined;
        const adm = (r.admissionNo || '').trim() || nextAdmissionNo(admSeen);
        if (admSeen.has(adm.toLowerCase()))
            return bad(`Admission number ${adm} is already used.`);
        const key = `${name.toLowerCase()}|${dob}`;
        if (keySeen.has(key))
            return bad(`${name} (${dob}) is already in the school records.`);
        admSeen.add(adm.toLowerCase());
        keySeen.add(key);
        rollNext[sec] ??= Math.max(0, ...S.students.filter(s => s.sec === sec).map(s => s.roll));
        const roll = Number(r.roll) || ++rollNext[sec];
        const sibling = S.students.find(s => normPhone(s.guardian.phone) === phone) || ok.find(s => normPhone(s.guardian.phone) === phone);
        ok.push({
            id: uid('stu'), name, gender, dob, sec, roll, adm, blood: (r.bloodGroup || '—').trim(), apaar: (r.apaar || '').replace(/\D/g, ''), apaarStatus: r.apaar ? 'Generated' : 'Pending consent', pen: (r.pen || '').trim(),
            route: null, ability: .7, guardian: { name: guardian, relation: (r.relation || 'Parent').trim(), phone }, mother: (r.motherName || '').trim(), parentId: sibling?.parentId ?? `par_${phone}`,
            category: (r.category || 'General').trim(), aadhaar: '', tongue: (r.motherTongue || '—').trim(), joined: todayISO(), address,
        });
    });
    const seqEnd = S.seq.adm;
    S.seq.adm = seq0; // checking never uses up numbers; importStudents applies seqEnd
    return { ok, newSections, seqEnd, report: { added: ok.length, createdSections: [], errors } };
}
export function checkStaff(rows) {
    const errors = [];
    const ok = [];
    const seen = new Set(S.staff.map(s => s.phone));
    rows.forEach((r, i) => {
        const row = i + 2;
        const bad = (m) => { errors.push({ row, message: m }); };
        const name = (r.name || '').trim();
        if (!name)
            return bad('Name is missing.');
        const role = S.roles.find(x => x.id === (r.role || '').trim() || x.name.toLowerCase() === (r.role || '').trim().toLowerCase());
        if (!role || !['School', 'Teacher'].includes(role.portal))
            return bad(`Role “${r.role}” — use a School or Teacher role from Roles & access.`);
        const basic = Number(String(r.basic).replace(/[,₹\s]/g, ''));
        if (!(basic > 0))
            return bad(`Basic pay “${r.basic}” must be a number.`);
        const phone = normPhone(r.phone || '');
        if (!/^\d{10}$/.test(phone))
            return bad(`Mobile “${r.phone}” — 10 digits needed.`);
        if (seen.has(phone))
            return bad(`Mobile ${phone} already belongs to a staff member.`);
        const ct = (r.classTeacherOf || '').trim().toUpperCase();
        if (ct && !S.classes.some(c => c.sections.some(x => x.id === ct)))
            return bad(`Class-teacher section ${ct} doesn't exist.`);
        seen.add(phone);
        const subjects = (r.subjects || '').split(/[;|]/).map(x => x.trim()).filter(Boolean);
        const id = `stf_${name.toLowerCase().replace(/[^a-z]+/g, '').slice(0, 10)}${Math.random().toString(36).slice(2, 5)}`;
        ok.push({ ...newStaff(id, name, (r.designation || role.name).trim(), (r.department || 'General').trim(), basic, role.id, phone), subjects, type: role.portal === 'Teacher' || subjects.length || /teach/i.test(r.type || '') ? 'Teaching' : 'Non-teaching', classTeacher: ct || undefined, joined: todayISO() });
    });
    return { ok, report: { added: ok.length, createdSections: [], errors } };
}
// ---------- actions ----------
export const B = {
    importStudents(rows, opts) {
        const { ok, report, newSections, seqEnd } = checkStudents(rows, opts);
        if (report.errors.length)
            return { ...report, error: `${report.errors.length} row(s) need fixing; nothing was imported.` }; // all-or-nothing, so a file can be fixed and re-imported
        newSections.forEach(({ classId, letter }) => { const c = must(S.classes.find(x => x.id === classId)); if (!c.sections.some(x => x.name === letter)) {
            const sec = addSectionTo(c, 40);
            report.createdSections.push(sec.id);
        } });
        syncSections();
        S.students.push(...ok);
        S.seq.adm = seqEnd;
        // students brought in by import are existing students: only the instalments still to come, no admission fee
        if (opts.fees)
            ok.forEach(s => raiseFeesFor(s, { isNew: false }));
        report.ev = emit('StudentsImported', `${ok.length} student(s) imported${report.createdSections.length ? ` · ${report.createdSections.length} section(s) created` : ''}`, [
            `${new Set(ok.map(s => s.parentId)).size} families linked by guardian mobile`, opts.fees ? 'Fees raised per the fee structure for the instalments still to come' : 'No fee demands raised', 'Attendance registers and mark sheets include them', 'Create their logins in Users & logins',
        ]);
        commit();
        return report;
    },
    /** Enrols one student from the office form. Same checks as a CSV row; the class teacher is told. */
    enrolStudent(row, opts) {
        // the form offers "new section" for a class that has none (e.g. Pre-Nursery in its first year)
        const { ok, report, seqEnd, newSections } = checkStudents([row], { createSections: true, requireAddress: true });
        if (report.errors.length)
            return { ...report, error: report.errors[0].message };
        newSections.forEach(({ classId, letter }) => { const c = must(S.classes.find(x => x.id === classId)); if (!c.sections.some(x => x.name === letter)) {
            const sec = addSectionTo(c, 40);
            report.createdSections.push(sec.id);
            ok[0].sec = sec.id;
        } });
        if (newSections.length)
            syncSections();
        const s = ok[0];
        S.students.push(s);
        S.seq.adm = seqEnd;
        const fees = opts.fees ? raiseFeesFor(s, { isNew: true }).summary : 'No fees raised';
        const sibling = S.students.some(x => x.id !== s.id && x.parentId === s.parentId);
        const ct = classTeacherOf(s.sec);
        notify(ct?.id ?? principals()[0], ct ? 'New student in your class' : `New student in ${s.sec} — no class teacher yet`, `${s.name} joins ${s.sec} as roll ${s.roll}`, 'users', ct ? 'teacher/class' : 'admin/classes');
        report.ev = emit('StudentEnrolled', `${s.name} · ${s.sec} · roll ${s.roll} · ${s.adm}`, [
            ...(report.createdSections.length ? [`New section ${report.createdSections[0]} created`] : []), sibling ? 'Linked to an existing family by guardian mobile' : 'New family record created', fees,
            'Added to the attendance register and mark sheets', ct ? `Class teacher ${ct.name} notified` : `No class teacher for ${s.sec} yet — assign one in Admin → Classes & sections`,
        ]);
        commit();
        return { ...report, sid: s.id };
    },
    importStaff(rows) {
        const { ok, report } = checkStaff(rows);
        if (report.errors.length)
            return { ...report, error: `${report.errors.length} row(s) need fixing; nothing was imported.` };
        ok.forEach(st => { if (st.classTeacher)
            S.staff.forEach(x => { if (x.classTeacher === st.classTeacher)
                x.classTeacher = undefined; }); });
        S.staff.push(...ok);
        report.ev = emit('StaffImported', `${ok.length} staff member(s) imported`, ['Roles assigned from the file', 'Included in payroll from this month', 'Create their logins in Users & logins']);
        commit();
        return report;
    },
    // certificates
    requestCertificate({ sid, kind, purpose }) {
        const s = S.students.find(x => x.id === sid);
        if (!s)
            return { error: 'Student not found.' };
        if (!CERT_LABEL[kind])
            return { error: 'Unknown certificate.' };
        if (S.certificates.some(c => c.sid === sid && c.kind === kind && c.status === 'requested'))
            return { error: 'This certificate is already requested.' };
        const c = { id: uid('cert'), no: '', kind, sid, purpose: purpose.trim() || '—', status: 'requested', requestedBy: actorName(), requestedAt: Date.now(), code: code() };
        S.certificates.unshift(c);
        principals().forEach(id => notify(id, 'Certificate request', `${CERT_LABEL[kind]} for ${s.name} (${s.sec}) — ${c.purpose}`, 'file', 'school/certificates'));
        const ev = emit('CertificateRequested', `${CERT_LABEL[kind]} · ${s.name}`, [kind === 'tc' ? 'Dues clearance check runs before issue (fees, library, hostel)' : 'Routed to the office for approval', 'Requester can track the status']);
        commit();
        return { ev };
    },
    /** Issues a certificate. A transfer certificate needs every due cleared first. */
    issueCertificate(id, tc) {
        const c = S.certificates.find(x => x.id === id);
        if (!c || c.status !== 'requested')
            return { error: 'Nothing to issue.' };
        const s = must(S.students.find(x => x.id === c.sid));
        if (c.kind === 'tc') {
            const blocks = clearance(s.id).filter(x => !x.ok);
            if (blocks.length)
                return { error: `Not cleared: ${blocks.map(b => `${b.dept} (${b.detail})`).join('; ')}.` };
            const wait = certHooks.canIssue(c);
            if (wait)
                return { error: wait };
            if (!tc?.leavingDate || !tc.reason)
                return { error: 'Leaving date and reason are required for a TC.' };
            c.tc = tc;
        }
        const n = S.certificates.filter(x => x.kind === c.kind && x.status === 'issued').length + 1;
        c.no = `${SCHOOL.code}/${c.kind.toUpperCase()}/${todayISO().slice(0, 4)}/${String(n).padStart(4, '0')}`;
        c.status = 'issued';
        c.issuedAt = Date.now();
        c.decidedBy = actorName();
        const fx = [`Number ${c.no} issued`, `Verification code ${c.code} is live`, 'Parent notified; printable copy available'];
        if (c.kind === 'tc') {
            s.left = tc.leavingDate;
            if (S.hostel)
                S.hostel.beds = S.hostel.beds.filter(b => b.sid !== s.id);
            fx.push('Student moved to alumni (read-only record)', 'UDISE+ progression marked “transferred”', 'Student login closed, and the parent’s once no child remains', ...certHooks.afterIssue(c));
        }
        notify(s.parentId, `${CERT_LABEL[c.kind]} issued`, `${s.name} · ${c.no}`, 'file', 'parent/requests');
        const ev = emit('CertificateIssued', `${CERT_LABEL[c.kind]} · ${s.name} · ${c.no}`, fx);
        commit();
        return { ev };
    },
    rejectCertificate(id, reason) {
        const c = S.certificates.find(x => x.id === id);
        if (!c || c.status !== 'requested')
            return { error: 'Nothing to reject.' };
        c.status = 'rejected';
        c.reason = reason.trim() || 'Not approved';
        c.decidedBy = actorName();
        const s = S.students.find(x => x.id === c.sid);
        if (s)
            notify(s.parentId, `${CERT_LABEL[c.kind]} not approved`, `${s.name}: ${c.reason}`, 'x', 'parent/requests');
        const ev = emit('CertificateRejected', `${CERT_LABEL[c.kind]} · ${s?.name ?? ''} — ${c.reason}`, ['Requester notified']);
        commit();
        return { ev };
    },
    // Holistic Progress Card
    saveHpc(sid, part, data) {
        const s = S.students.find(x => x.id === sid);
        if (!s)
            return { error: 'Student not found.' };
        const e = S.hpc[sid] ||= { ratings: {}, teacherNote: '', self: '', parent: '', updatedAt: 0 };
        if (part === 'teacher') {
            e.ratings = { ...e.ratings, ...(data.ratings || {}) };
            e.teacherNote = (data.note ?? e.teacherNote).slice(0, 600);
            e.by = actorName();
        }
        if (part === 'self')
            e.self = (data.text || '').slice(0, 600);
        if (part === 'parent')
            e.parent = (data.text || '').slice(0, 600);
        e.updatedAt = Date.now();
        const ev = emit('HolisticProgressUpdated', `${s.name} · ${part === 'teacher' ? 'teacher assessment' : part === 'self' ? 'self-reflection' : 'parent input'}`, ['Holistic Progress Card updated', 'Appears on the printed report card']);
        commit();
        return { ev };
    },
    // hostel
    addRoom({ block, room, beds, gender }) {
        const h = S.hostel;
        const id = room.trim().toUpperCase();
        if (!id || h.rooms.some(r => r.id === id))
            return { error: 'Room number missing or already used.' };
        h.rooms.push({ id, block: block.trim() || 'Main block', room: id, beds: Math.max(1, Math.min(12, Math.round(beds))), gender });
        const ev = emit('HostelRoomAdded', `${id} · ${beds} bed(s) · ${gender === 'M' ? 'boys' : 'girls'}`, ['Available for allocation']);
        commit();
        return { ev };
    },
    allocateBed(sid, roomId) {
        const h = S.hostel;
        const s = S.students.find(x => x.id === sid);
        const r = h.rooms.find(x => x.id === roomId);
        if (!s || !r)
            return { error: 'Student or room not found.' };
        if (h.beds.some(b => b.sid === sid))
            return { error: `${s.name} already has a bed.` };
        if (r.gender !== s.gender)
            return { error: `${r.room} is a ${r.gender === 'M' ? 'boys' : 'girls'} room.` };
        const used = h.beds.filter(b => b.roomId === roomId).map(b => b.bed);
        const bed = Array.from({ length: r.beds }, (_, i) => i + 1).find(n => !used.includes(n));
        if (!bed)
            return { error: `${r.room} is full.` };
        h.beds.push({ sid, roomId, bed, from: todayISO() });
        const quarters = (S.fees?.instalments ?? QUARTERS.map(([name, due]) => ({ name, due }))).filter(i => i.due >= todayISO()).map(i => [i.name, i.due]);
        quarters.forEach(([q, due]) => S.demands.push({ id: uid('dm'), sid, title: `Hostel fee — ${q}`, head: 'Hostel fee', q, amount: h.feePerQuarter, due, status: 'due' }));
        notify(s.parentId, 'Hostel bed allotted', `${s.name}: ${r.room}, bed ${bed}`, 'home', 'parent/hostel');
        const ev = emit('HostelBedAllotted', `${s.name} → ${r.room} bed ${bed}`, [`Hostel fee raised for ${quarters.length} instalment(s) (${rupee(h.feePerQuarter)} each)`, 'Added to roll call', 'Parent notified']);
        commit();
        return { ev };
    },
    vacateBed(sid) {
        const h = S.hostel;
        const b = h.beds.find(x => x.sid === sid);
        if (!b)
            return { error: 'No bed allotted.' };
        h.beds = h.beds.filter(x => x.sid !== sid);
        const s = S.students.find(x => x.id === sid);
        const ev = emit('HostelBedVacated', `${s?.name ?? sid} left ${b.roomId}`, ['Bed free for allocation', 'Future hostel demands remain until cancelled by accounts']);
        commit();
        return { ev };
    },
    requestOutpass({ sid, from, to, reason }) {
        const h = S.hostel;
        const s = S.students.find(x => x.id === sid);
        if (!s || !h.beds.some(b => b.sid === sid))
            return { error: 'Only hostel students can request an outpass.' };
        if (!from || !to || to < from)
            return { error: 'Check the dates.' };
        const byParent = S.session?.portal === 'parent';
        h.outpasses.unshift({ id: uid('op'), sid, from, to, reason: reason.trim(), status: byParent ? 'parent-approved' : 'requested', at: Date.now(), by: actorName() });
        if (!byParent)
            notify(s.parentId, 'Outpass approval needed', `${s.name}: ${dfmt(from)}–${dfmt(to)} · ${reason}`, 'home', 'parent/hostel');
        const ev = emit('OutpassRequested', `${s.name} · ${dfmt(from)}–${dfmt(to)}`, [byParent ? 'Parent-approved; waiting for the warden' : 'Waiting for parent approval, then the warden']);
        commit();
        return { ev };
    },
    decideOutpass(id, ok) {
        const h = S.hostel;
        const o = h.outpasses.find(x => x.id === id);
        if (!o)
            return { error: 'Outpass not found.' };
        const s = must(S.students.find(x => x.id === o.sid));
        const asParent = S.session?.portal === 'parent';
        if (asParent && o.status !== 'requested')
            return { error: 'Already decided.' };
        if (!asParent && o.status !== 'parent-approved')
            return { error: 'The parent must approve first.' };
        o.status = !ok ? 'rejected' : asParent ? 'parent-approved' : 'approved';
        notify(asParent ? 'stf_mahesh' : s.parentId, `Outpass ${ok ? (asParent ? 'approved by parent' : 'approved') : 'rejected'}`, `${s.name} · ${dfmt(o.from)}–${dfmt(o.to)}`, 'home', asParent ? 'school/hostel' : 'parent/hostel');
        const ev = emit(ok ? 'OutpassApproved' : 'OutpassRejected', `${s.name} · ${asParent ? 'parent' : 'warden'}`, ok ? [asParent ? 'Sent to the warden' : 'Gate can let the student out on the date'] : ['Student and parent notified']);
        commit();
        return { ev };
    },
    gateOutpass(id, dir) {
        const o = S.hostel.outpasses.find(x => x.id === id);
        if (!o)
            return { error: 'Outpass not found.' };
        if (dir === 'out' && o.status !== 'approved')
            return { error: 'Outpass is not approved.' };
        if (dir === 'in' && o.status !== 'out')
            return { error: 'Student is not marked out.' };
        const s = must(S.students.find(x => x.id === o.sid));
        o.status = dir === 'out' ? 'out' : 'returned';
        if (dir === 'out')
            o.outAt = Date.now();
        else
            o.inAt = Date.now();
        notify(s.parentId, dir === 'out' ? 'Left the hostel' : 'Back at the hostel', `${s.name} · ${new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}`, 'home', 'parent/hostel');
        const ev = emit(dir === 'out' ? 'HostelCheckOut' : 'HostelCheckIn', s.name, ['Gate log updated', 'Parent notified']);
        commit();
        return { ev };
    },
    saveRollCall(date, present) {
        const h = S.hostel;
        h.rollCalls[date] = present;
        const absent = h.beds.map(b => b.sid).filter(sid => !present.includes(sid) && !h.outpasses.some(o => o.sid === sid && o.status === 'out'));
        absent.forEach(sid => { const s = S.students.find(x => x.id === sid); if (s)
            notify(s.parentId, 'Missed hostel roll call', `${s.name} was not present at roll call on ${dfmt(date)}.`, 'alert', 'parent/hostel'); });
        const ev = emit('HostelRollCall', `${dfmt(date)} · ${present.length} present · ${absent.length} unaccounted`, [`${absent.length} parent alert(s) sent`, 'Students on approved outpass excluded']);
        commit();
        return { ev };
    },
    // inventory & assets
    addItem({ name, category, unit, stock, reorder, price }) {
        const inv = S.inventory;
        if (!name.trim())
            return { error: 'Item name is required.' };
        if (inv.items.some(i => i.name.toLowerCase() === name.trim().toLowerCase()))
            return { error: 'This item already exists.' };
        inv.items.push({ id: uid('it'), name: name.trim(), category: category.trim() || 'General', unit: unit.trim() || 'pcs', stock: Math.max(0, stock), reorder: Math.max(0, reorder), price: Math.max(0, price) });
        const ev = emit('StockItemAdded', name.trim(), ['Opening stock recorded']);
        commit();
        return { ev };
    },
    requestPurchase({ itemId, qty, vendor }) {
        const inv = S.inventory;
        const it = inv.items.find(i => i.id === itemId);
        if (!it || !(qty > 0))
            return { error: 'Choose an item and quantity.' };
        const p = { id: uid('pr'), itemId, qty: Math.round(qty), vendor: vendor.trim() || '—', status: 'requested', at: Date.now(), by: actorName(), amount: Math.round(qty) * it.price };
        inv.purchases.unshift(p);
        approvals.start('purchase', p.id, `${it.name} × ${p.qty} from ${p.vendor} · ${rupee(p.amount)}`, { amount: p.amount });
        const ev = emit('PurchaseRequested', `${it.name} × ${qty} · ${rupee(qty * it.price)}`, ['Sent to its approval chain']);
        commit();
        return { ev };
    },
    decidePurchase(id, ok) {
        const p = S.inventory.purchases.find(x => x.id === id);
        if (!p || p.status !== 'requested')
            return { error: 'Nothing to decide.' };
        if (approvals.blocks(id))
            return { error: 'This purchase goes through its approval chain. Decide it in Approvals.' };
        p.status = ok ? 'approved' : 'rejected';
        const it = S.inventory.items.find(i => i.id === p.itemId);
        const ev = emit(ok ? 'PurchaseApproved' : 'PurchaseRejected', `${it?.name} × ${p.qty} · ${rupee(p.amount)}`, ok ? ['Purchase order can be placed', 'Vendor liability recorded on receipt'] : ['Requester notified']);
        commit();
        return { ev };
    },
    receivePurchase(id) {
        const inv = S.inventory;
        const p = inv.purchases.find(x => x.id === id);
        if (!p || p.status !== 'approved')
            return { error: 'Only approved purchases can be received.' };
        const it = must(inv.items.find(i => i.id === p.itemId));
        p.status = 'received';
        it.stock += p.qty;
        inv.moves.unshift({ id: uid('mv'), itemId: it.id, qty: p.qty, kind: 'purchase', note: p.vendor, at: Date.now(), by: actorName() });
        const jv = postPurchase(p.amount, p.vendor, p.id);
        const ev = emit('GoodsReceived', `${it.name} +${p.qty} ${it.unit} · stock ${it.stock}`, ['Stock updated', jv ? `Vendor bill of ${rupee(p.amount)} posted (${jv})` : `Vendor bill of ${rupee(p.amount)}`, it.stock >= it.reorder ? 'Back above reorder level' : 'Still below reorder level']);
        commit();
        return { ev };
    },
    issueStock({ itemId, qty, to }) {
        const inv = S.inventory;
        const it = inv.items.find(i => i.id === itemId);
        if (!it || !(qty > 0))
            return { error: 'Choose an item and quantity.' };
        if (qty > it.stock)
            return { error: `Only ${it.stock} ${it.unit} in stock.` };
        const wasAbove = it.stock >= it.reorder;
        it.stock -= Math.round(qty);
        inv.moves.unshift({ id: uid('mv'), itemId, qty: -Math.round(qty), kind: 'issue', note: to.trim() || '—', at: Date.now(), by: actorName() });
        const low = wasAbove && it.stock < it.reorder;
        if (low)
            S.staff.filter(s => s.role === 'storekeeper').forEach(s => notify(s.id, 'Reorder needed', `${it.name}: ${it.stock} ${it.unit} left (reorder at ${it.reorder})`, 'alert', 'school/inventory'));
        const ev = emit('StockIssued', `${it.name} −${qty} to ${to || '—'} · ${it.stock} left`, [low ? 'Fell below reorder level — store keeper alerted' : 'Stock updated', 'Department consumption recorded']);
        commit();
        return { ev };
    },
    addAsset({ name, location, purchased, cost, lifeYears }) {
        const inv = S.inventory;
        if (!name.trim() || !(cost > 0) || !(lifeYears > 0))
            return { error: 'Name, cost and useful life are required.' };
        const tag = `AST-${String(inv.assets.length + 1).padStart(4, '0')}`;
        inv.assets.push({ id: uid('as'), tag, name: name.trim(), location: location.trim() || '—', purchased: purchased || todayISO(), cost, lifeYears, condition: 'Good' });
        const ev = emit('AssetRegistered', `${tag} · ${name.trim()} · ${rupee(cost)}`, ['Tag ready to print', 'Depreciation starts from purchase date']);
        commit();
        return { ev };
    },
    setAssetCondition(id, condition) {
        const a = S.inventory.assets.find(x => x.id === id);
        if (!a)
            return { error: 'Asset not found.' };
        a.condition = condition;
        const ev = emit('AssetUpdated', `${a.tag} · ${condition}`, [condition === 'Needs repair' ? 'Marked for repair' : condition === 'Disposed' ? 'Removed from book value' : 'Condition recorded']);
        commit();
        return { ev };
    },
};
approvals.finals.purchase = B.decidePurchase;
approvals.cancels.purchase = ref => { const p = S.inventory?.purchases.find(x => x.id === ref); if (!p || p.status !== 'requested')
    return 'Only a pending purchase can be withdrawn.'; p.status = 'rejected'; return null; };
/** Set by promotion.ts: department sign-off before a TC, and what happens to services and fees after it. */
export const certHooks = { canIssue: (_c) => null, afterIssue: (_c) => [] };
/** Departments that must clear a student before a transfer certificate. */
export function clearance(sid) {
    const dues = duesOf(sid).filter(d => d.due <= todayISO());
    const owed = dues.reduce((a, d) => a + d.amount + lateFee(d), 0);
    const loans = S.loans.filter(l => l.sid === sid && !l.returned);
    const bed = S.hostel?.beds.find(b => b.sid === sid);
    return [
        { dept: 'Accounts', ok: owed === 0, detail: owed ? `${rupee(owed)} due` : 'No dues' },
        { dept: 'Library', ok: !loans.length, detail: loans.length ? `${loans.length} book(s) not returned` : 'No books out' },
        { dept: 'Hostel', ok: !bed, detail: bed ? `bed ${bed.roomId} still allotted` : 'Not a boarder' },
    ];
}
export const activeStudents = (sec) => (sec ? studentsOf(sec) : S.students).filter(s => !s.left);
