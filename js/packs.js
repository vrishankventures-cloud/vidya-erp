import { BOARDS, boardById, SCHEMES } from './boards.js';
import { S, AY, uid, emit, notify, commit, todayISO, actorName, must, student, studentsOf, classOfSection, onSchoolLoad, boardHooks, studentAttPct, subjectsOfStudent, subjectsFor, markNum, examMax, SECTIONS, roleHolders, addDays, dfmt, RUNTIME } from './store.js';
import { onJobs } from './attn.js';
export const packKey = (p) => `${p.board}@${p.version}`;
export const vnum = (v) => { const [a, b] = v.split('.').map(Number); return (a || 0) * 1000 + (b || 0); };
// ---------- national exports (UDISE+), the same for every board ----------
const UDISE = [
    { id: 'udise-student', name: 'UDISE+ student profile', portal: 'UDISE+ SDMS', source: 'students', columns: [
            { h: 'Student Name', f: 'name', req: true, max: 100 }, { h: 'Gender', f: 'genderWord', req: true }, { h: 'Date of Birth (DD/MM/YYYY)', f: 'dobDMY', req: true },
            { h: 'Mother Name', f: 'mother', req: true }, { h: 'Father Name', f: 'father', req: true }, { h: 'Class', f: 'classNo', req: true }, { h: 'Section', f: 'sectionLetter', req: true },
            { h: 'Roll No', f: 'roll' }, { h: 'Admission No', f: 'adm', req: true }, { h: 'Admission Date', f: 'joinedDMY' }, { h: 'Social Category', f: 'categoryUdise', req: true },
            { h: 'Mother Tongue', f: 'tongue' }, { h: 'PEN', f: 'pen', re: '^(\\d{11})?$', hint: '11 digits' }, { h: 'APAAR ID', f: 'apaar', re: '^(\\d{12})?$', hint: '12 digits' },
            { h: 'CWSN', f: 'cwsn' }, { h: 'Mobile', f: 'phone', re: '^\\d{10}$', hint: '10 digits' }, { h: 'Address', f: 'addressLine' }, { h: 'PIN', f: 'pin', re: '^(\\d{6})?$' }
        ] },
    { id: 'udise-teacher', name: 'UDISE+ teacher profile', portal: 'UDISE+ SDMS', source: 'staff', columns: [
            { h: 'Teacher Name', f: 'name', req: true }, { h: 'Designation', f: 'desig', req: true }, { h: 'Nature of Appointment', f: 'appointment', req: true },
            { h: 'Highest Qualification', f: 'qual', req: true }, { h: 'Subjects Taught', f: 'subjects' }, { h: 'Date of Joining', f: 'joinedDMY', req: true },
            { h: 'Mobile', f: 'phone', req: true, re: '^\\d{10}$' }, { h: 'Police Verification', f: 'police' }, { h: 'POCSO Training', f: 'pocso' }
        ] },
    { id: 'udise-facility', name: 'UDISE+ facilities', portal: 'UDISE+ SDMS', source: 'facility', columns: [
            { h: 'Item', f: 'item', req: true }, { h: 'Value', f: 'value', req: true }
        ] },
    { id: 'udise-progression', name: 'UDISE+ progression', portal: 'UDISE+ SDMS', source: 'progression', columns: [
            { h: 'PEN', f: 'pen', req: true, re: '^\\d{11}$', hint: '11 digits' }, { h: 'Student Name', f: 'name', req: true }, { h: 'Class', f: 'classNo', req: true },
            { h: 'Status', f: 'progress', req: true }, { h: 'Attendance %', f: 'attPct' }, { h: 'Leaving Date', f: 'leftDMY' }
        ] },
];
const UDISE_CAL = [
    { id: 'udise', title: 'UDISE+ data entry window closes', due: '09-30', owner: 'office', exportId: 'udise-student', note: 'Student, teacher and facility profiles.' },
    { id: 'udise-prog', title: 'UDISE+ progression (promoted, detained, left)', due: '05-31', owner: 'office', exportId: 'udise-progression' },
    { id: 'apaar', title: 'APAAR IDs generated for classes 9–12', due: '08-31', owner: 'office', note: 'Needs parental consent; never blocks admission.' },
];
// ---------- seed packs ----------
const ALL_LANGS = ['English', 'Hindi', 'Kannada', 'Sanskrit', 'Tamil', 'Telugu', 'Marathi', 'Urdu', 'Malayalam', 'Bengali', 'Gujarati', 'Punjabi', 'Odia', 'French'];
const CORE = ['Mathematics', 'Science', 'Social Science'];
const PRE = {
    id: 'found', name: 'Foundational (pre-primary)', from: -3, to: 0, assessment: 'observation', terms: [{ id: 't1', name: 'Term 1', exams: [] }, { id: 't2', name: 'Term 2', exams: [] }],
    theory: 0, internal: 0, components: [], pass: { subject: 0, overall: 0 }, coScholastic: { areas: ['Physical development', 'Socio-emotional', 'Language and literacy', 'Numeracy', 'Creativity'], scale: ['Beginning', 'Progressing', 'Proficient'] },
    rank: false, hpc: true, ids: [],
};
const fourExams = (ann = 'Annual Exam') => [
    { id: 't1', name: 'Term 1', exams: [{ id: 'pt1', name: 'Periodic Test 1', short: 'PT1', max: 40, weight: 10 }, { id: 'hy', name: 'Half-Yearly Exam', short: 'HY', max: 80, weight: 40 }] },
    { id: 't2', name: 'Term 2', exams: [{ id: 'pt2', name: 'Periodic Test 2', short: 'PT2', max: 40, weight: 10 }, { id: 'ann', name: ann, short: 'ANN', max: 80, weight: 40 }] },
];
const CO = { areas: ['Work education', 'Art education', 'Health and physical education', 'Discipline'], scale: ['A', 'B', 'C'] };
const CBSE = {
    board: 'cbse', version: '2026.2', ay: '2026-27', owner: 'Academic content team (CBSE desk)', status: 'released', released: Date.parse('2026-10-12'), releasedBy: 'Platform team', scheme: 'cbse8', attendancePct: 75,
    notes: 'Class 10 now has two board exams from 2026: the first in February is compulsory, the second in May is optional for improving up to three subjects. The better score per subject counts. Internal assessment is done once for the year.',
    stages: [
        PRE,
        { id: 'prep', name: 'Preparatory and middle (Classes 1–8)', from: 1, to: 8, assessment: 'marks', terms: fourExams(), theory: 80, internal: 20,
            components: [{ id: 'pt', name: 'Periodic tests', max: 10, fromExams: ['pt1', 'pt2'] }, { id: 'nb', name: 'Notebook submission', max: 5 }, { id: 'se', name: 'Subject enrichment', max: 5 }],
            pass: { subject: 33, overall: 33 }, coScholastic: CO, rank: false, hpc: true, ids: ['pen'] },
        { id: 'sec', name: 'Secondary (Classes 9–10)', from: 9, to: 10, assessment: 'marks', terms: fourExams('Pre-board / Annual'), theory: 80, internal: 20,
            components: [{ id: 'pt', name: 'Periodic tests', max: 5, fromExams: ['pt1', 'pt2'] }, { id: 'ma', name: 'Multiple assessment', max: 5 }, { id: 'pf', name: 'Portfolio', max: 5 }, { id: 'se', name: 'Subject enrichment', max: 5 }],
            pass: { subject: 33, overall: 33, bestOf: 5 },
            boardExam: { level: 10, name: 'Class 10 board exam', attempts: 2, rule: 'best', supplementary: false, improvementMax: 3, note: 'Second exam is optional; up to three subjects may be improved.' },
            subjects: { groups: [{ name: 'Languages', min: 2, max: 2, options: ALL_LANGS }, { name: 'Core', min: 3, max: 3, options: CORE }, { name: 'Additional (skill or third language)', min: 0, max: 2, options: ['Computer', 'Information Technology', 'Artificial Intelligence', ...ALL_LANGS] }], minTotal: 5, maxTotal: 7, note: 'Five main subjects with an optional sixth (skill subject) and seventh.' },
            codes: { English: '184', Hindi: '002', Kannada: '018', Sanskrit: '122', Tamil: '006', Telugu: '007', Marathi: '009', Urdu: '003', Malayalam: '012', French: '018F', Mathematics: '041', Science: '086', 'Social Science': '087', Computer: '165', 'Information Technology': '402', 'Artificial Intelligence': '417' },
            coScholastic: CO, rank: true, hpc: false, ids: ['apaar', 'pen'] },
        { id: 'ssec', name: 'Senior secondary (Classes 11–12)', from: 11, to: 12, assessment: 'marks', terms: fourExams(), theory: 80, internal: 20,
            components: [{ id: 'pr', name: 'Project / internal', max: 20 }], practical: { subjects: ['Physics', 'Chemistry', 'Biology', 'Computer Science'], theory: 70, practical: 30 },
            pass: { subject: 33, overall: 33, bestOf: 5 }, boardExam: { level: 12, name: 'Class 12 board exam', attempts: 1, rule: 'latest', supplementary: true },
            subjects: { groups: [{ name: 'Language', min: 1, max: 2, options: ALL_LANGS }, { name: 'Electives', min: 4, max: 5, options: ['Physics', 'Chemistry', 'Mathematics', 'Biology', 'Computer Science', 'Accountancy', 'Business Studies', 'Economics', 'History', 'Political Science', 'Geography', 'Psychology', 'Physical Education'] }], minTotal: 5, maxTotal: 6 },
            codes: { English: '301', Physics: '042', Chemistry: '043', Mathematics: '041', Biology: '044', 'Computer Science': '083', Accountancy: '055', 'Business Studies': '054', Economics: '030', History: '027', 'Political Science': '028', Geography: '029', Psychology: '037', 'Physical Education': '048' },
            coScholastic: CO, rank: true, hpc: false, ids: ['apaar', 'pen'] },
    ],
    exports: [
        { id: 'cbse-reg', name: 'Registration (Classes 9 and 11)', portal: 'CBSE Pariksha Sangam', source: 'students', levels: [9, 11], checkSubjects: true, columns: [
                { h: 'Candidate Name', f: 'nameUpper', req: true, max: 50, re: "^[A-Z .']+$", hint: 'capital letters, spaces, dots' }, { h: "Mother's Name", f: 'motherUpper', req: true, max: 50 }, { h: "Father's/Guardian's Name", f: 'fatherUpper', req: true, max: 50 },
                { h: 'Date of Birth', f: 'dobDMY', req: true }, { h: 'Gender', f: 'gender', req: true }, { h: 'Category', f: 'categoryCbse', req: true }, { h: 'CWSN', f: 'cwsnYN' },
                { h: 'APAAR ID', f: 'apaar', req: true, re: '^\\d{12}$', hint: '12 digits' }, { h: 'Subject Codes', f: 'subjectCodes', req: true }, { h: 'Admission No', f: 'adm', req: true }, { h: 'Class', f: 'classNo', req: true }, { h: 'Section', f: 'sectionLetter' }
            ] },
        { id: 'cbse-loc', name: 'List of Candidates (Classes 10 and 12)', portal: 'CBSE Pariksha Sangam', source: 'students', levels: [10, 12], checkSubjects: true, columns: [
                { h: 'Registration No', f: 'boardRegNo', req: true, hint: 'from the Class 9 registration' }, { h: 'Candidate Name', f: 'nameUpper', req: true, max: 50, re: "^[A-Z .']+$" }, { h: "Mother's Name", f: 'motherUpper', req: true },
                { h: "Father's/Guardian's Name", f: 'fatherUpper', req: true }, { h: 'Date of Birth', f: 'dobDMY', req: true }, { h: 'Gender', f: 'gender', req: true }, { h: 'Category', f: 'categoryCbse', req: true },
                { h: 'APAAR ID', f: 'apaar', req: true, re: '^\\d{12}$', hint: '12 digits' }, { h: 'Subject Codes', f: 'subjectCodes', req: true }, { h: 'Attendance %', f: 'attPct' }, { h: 'Eligible (attendance)', f: 'attEligible' }
            ] },
        { id: 'cbse-ia', name: 'Internal assessment marks (Class 10)', portal: 'CBSE IA upload', source: 'ia', levels: [10], columns: [
                { h: 'Roll No / Registration No', f: 'boardRegNo', req: true }, { h: 'Candidate Name', f: 'nameUpper', req: true }, { h: 'Subject Code', f: 'subjectCode', req: true }, { h: 'Subject', f: 'subject' },
                { h: 'Internal (out of 20)', f: 'iaTotal', req: true, re: '^(\\d{1,2}(\\.\\d)?|AB)$' }
            ] },
        ...UDISE,
    ],
    calendar: [
        { id: 'reg9', title: 'Class 9 and 11 registration on Pariksha Sangam', due: '10-31', owner: 'office', exportId: 'cbse-reg' },
        { id: 'loc', title: 'List of Candidates for Classes 10 and 12', due: '09-30', owner: 'office', exportId: 'cbse-loc' },
        { id: 'ia', title: 'Internal assessment marks upload (Class 10)', due: '01-15', owner: 'coordinator', exportId: 'cbse-ia', note: 'Board window; marks locked after the window closes.' },
        { id: 'exam1', title: 'Class 10 first board exam starts', due: '02-17', owner: 'principal' },
        { id: 'exam2', title: 'Class 10 second (improvement) exam starts', due: '05-15', owner: 'principal' },
        ...UDISE_CAL,
    ],
};
const KSEAB = {
    board: 'kseab', version: '2026.1', ay: '2026-27', owner: 'Academic content team (Karnataka desk)', status: 'released', released: Date.parse('2026-06-02'), releasedBy: 'Platform team', scheme: 'six', attendancePct: 75, stateIdName: 'SATS ID',
    notes: 'SSLC has three exams in a year (Exam 1, 2 and 3) and the best result counts. Internal assessment is 20 marks from formative assessments. The three-language formula applies from Class 6.',
    stages: [
        PRE,
        { id: 'cce', name: 'CCE (Classes 1–8)', from: 1, to: 8, assessment: 'marks', theory: 80, internal: 20,
            terms: [{ id: 't1', name: 'Term 1', exams: [{ id: 'pt1', name: 'Formative Assessment 1', short: 'FA1', max: 40, weight: 10 }, { id: 'hy', name: 'Summative Assessment 1', short: 'SA1', max: 80, weight: 40 }] },
                { id: 't2', name: 'Term 2', exams: [{ id: 'pt2', name: 'Formative Assessment 3', short: 'FA3', max: 40, weight: 10 }, { id: 'ann', name: 'Summative Assessment 2', short: 'SA2', max: 80, weight: 40 }] }],
            components: [{ id: 'fa', name: 'Formative assessments', max: 15, fromExams: ['pt1', 'pt2'] }, { id: 'proj', name: 'Projects and activities', max: 5 }],
            pass: { subject: 35, overall: 35 }, coScholastic: { areas: ['Health and physical education', 'Art and music', 'Values and attitudes'], scale: ['A', 'B', 'C', 'D'] }, rank: false, hpc: true, ids: ['stateId', 'pen'] },
        { id: 'sslc', name: 'SSLC (Classes 9–10)', from: 9, to: 10, assessment: 'marks', theory: 80, internal: 20,
            terms: [{ id: 't1', name: 'Term 1', exams: [{ id: 'pt1', name: 'Formative Assessment 1', short: 'FA1', max: 40, weight: 10 }, { id: 'hy', name: 'Mid-term (SA1)', short: 'SA1', max: 80, weight: 40 }] },
                { id: 't2', name: 'Term 2', exams: [{ id: 'pt2', name: 'Formative Assessment 3', short: 'FA3', max: 40, weight: 10 }, { id: 'ann', name: 'Preparatory exam', short: 'PREP', max: 80, weight: 40 }] }],
            components: [{ id: 'fa', name: 'Formative assessments', max: 10, fromExams: ['pt1', 'pt2'] }, { id: 'proj', name: 'Projects', max: 5 }, { id: 'oral', name: 'Oral / practical', max: 5 }],
            pass: { subject: 35, overall: 35, grace: 10 },
            boardExam: { level: 10, name: 'SSLC exam', attempts: 3, rule: 'best', supplementary: false, note: 'Exam 1, 2 and 3; students may sit later exams to improve.' },
            subjects: { groups: [{ name: 'First language', min: 1, max: 1, options: ['Kannada', 'English', 'Hindi', 'Sanskrit', 'Urdu', 'Tamil', 'Telugu', 'Marathi'] }, { name: 'Second language', min: 1, max: 1, options: ['English', 'Kannada'] },
                    { name: 'Third language', min: 1, max: 1, options: ['Hindi', 'Kannada', 'English', 'Sanskrit', 'Urdu', 'Tamil', 'Telugu', 'Marathi'] }, { name: 'Core', min: 3, max: 3, options: CORE }, { name: 'Optional', min: 0, max: 1, options: ['Computer'] }], minTotal: 6, maxTotal: 7, note: 'Three-language formula: first, second and third language, plus mathematics, science and social science.' },
            codes: { Kannada: '01', English: '31', Hindi: '61', Sanskrit: '17', Urdu: '06', Mathematics: '81', Science: '83', 'Social Science': '85', Computer: '91' },
            coScholastic: { areas: ['Health and physical education', 'Art and music', 'Values and attitudes'], scale: ['A', 'B', 'C', 'D'] }, rank: true, hpc: false, ids: ['stateId', 'pen'] },
    ],
    exports: [
        { id: 'kseab-nominal', name: 'SSLC nominal roll (Class 10)', portal: 'KSEAB', source: 'students', levels: [10], checkSubjects: true, columns: [
                { h: 'SATS ID', f: 'stateId', req: true, re: '^\\d{9}$', hint: '9 digits' }, { h: 'Candidate Name', f: 'nameUpper', req: true, max: 40 }, { h: 'Father Name', f: 'fatherUpper', req: true }, { h: 'Mother Name', f: 'motherUpper', req: true },
                { h: 'Date of Birth', f: 'dobDMY', req: true }, { h: 'Gender', f: 'gender', req: true }, { h: 'Caste Category', f: 'categoryUdise', req: true }, { h: 'Subject Codes', f: 'subjectCodes', req: true }, { h: 'CWSN', f: 'cwsnYN' }
            ] },
        { id: 'sats-ia', name: 'SATS internal marks', portal: 'SATS (Karnataka)', source: 'ia', levels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], columns: [
                { h: 'SATS ID', f: 'stateId', req: true, re: '^\\d{9}$', hint: '9 digits' }, { h: 'Student Name', f: 'name', req: true }, { h: 'Class', f: 'classNo', req: true }, { h: 'Section', f: 'sectionLetter', req: true },
                { h: 'Subject', f: 'subject', req: true }, { h: 'Internal (out of 20)', f: 'iaTotal', req: true, re: '^(\\d{1,2}(\\.\\d)?|AB)$' }
            ] },
        ...UDISE,
    ],
    calendar: [
        { id: 'sats', title: 'SATS student data updated for the year', due: '07-31', owner: 'office', note: 'New admissions and promotions in SATS.' },
        { id: 'nominal', title: 'SSLC nominal roll submitted', due: '11-30', owner: 'office', exportId: 'kseab-nominal' },
        { id: 'ia', title: 'Internal marks uploaded to SATS', due: '02-28', owner: 'coordinator', exportId: 'sats-ia' },
        { id: 'exam1', title: 'SSLC Exam 1 starts', due: '03-20', owner: 'principal' },
        ...UDISE_CAL,
    ],
};
/** A v1 pack for any other board, from the board directory's published pattern. */
export function basePack(b) {
    const upper = /12/.test(b.classes);
    const top = upper ? 12 : 10;
    return {
        board: b.id, version: '2026.1', ay: '2026-27', owner: 'Academic content team', status: 'released', released: Date.parse('2026-06-01'), releasedBy: 'Platform team', scheme: b.scheme, attendancePct: b.attendancePct,
        notes: `${b.short} pack from the board's published pattern: pass mark ${b.passPct}%, internal assessment ${b.internal}, attendance ${b.attendancePct}%. ${b.note ?? ''}`.trim(),
        stateIdName: b.category === 'state' ? 'State student ID' : undefined,
        stages: [
            PRE,
            { id: 'elem', name: 'Classes 1–8', from: 1, to: 8, assessment: 'marks', terms: fourExams(), theory: 100 - b.internal, internal: b.internal,
                components: b.internal ? [{ id: 'pt', name: 'Periodic tests', max: Math.ceil(b.internal / 2), fromExams: ['pt1', 'pt2'] }, { id: 'act', name: 'Activities and projects', max: Math.floor(b.internal / 2) }] : [],
                pass: { subject: b.passPct, overall: b.passPct }, coScholastic: CO, rank: false, hpc: true, ids: ['pen'] },
            { id: 'sec', name: `Classes 9–${top}`, from: 9, to: top, assessment: 'marks', terms: fourExams(), theory: 100 - b.internal, internal: b.internal,
                components: b.internal ? [{ id: 'pt', name: 'Periodic tests', max: Math.ceil(b.internal / 2), fromExams: ['pt1', 'pt2'] }, { id: 'proj', name: 'Projects and practicals', max: Math.floor(b.internal / 2) }] : [],
                pass: { subject: b.passPct, overall: b.passPct }, boardExam: { level: 10, name: b.exams, attempts: 1, rule: 'latest', supplementary: true },
                subjects: { groups: [{ name: 'Languages', min: 2, max: 3, options: ALL_LANGS }, { name: 'Core', min: 3, max: 3, options: CORE }, { name: 'Optional', min: 0, max: 2, options: ['Computer', 'Information Technology', ...ALL_LANGS] }], minTotal: 5, maxTotal: 8 },
                coScholastic: CO, rank: true, hpc: false, ids: b.category === 'state' ? ['stateId', 'pen'] : ['apaar', 'pen'] },
        ],
        exports: [...UDISE], calendar: [...UDISE_CAL],
    };
}
export const SEED_PACKS = [CBSE, KSEAB, ...BOARDS.filter(b => !['cbse', 'kseab'].includes(b.id)).map(basePack)];
// ---------- catalog (server data in server mode; seeds on the device) ----------
let CATALOG = SEED_PACKS.map(p => structuredClone(p));
export const catalog = () => CATALOG;
export function setCatalog(list) { CATALOG = list.map(p => structuredClone(p)); }
export const packByKey = (key) => CATALOG.find(p => packKey(p) === key);
export const latestReleased = (board) => CATALOG.filter(p => p.board === board && p.status === 'released').sort((a, b) => vnum(b.version) - vnum(a.version))[0];
const FIELD_KEYS = new Set(['name', 'nameUpper', 'mother', 'motherUpper', 'father', 'fatherUpper', 'dobDMY', 'gender', 'genderWord', 'categoryCbse', 'categoryUdise', 'cwsn', 'cwsnYN', 'apaar', 'pen', 'stateId', 'boardRegNo',
    'subjectCodes', 'subjectCode', 'subject', 'iaTotal', 'adm', 'classNo', 'sectionLetter', 'roll', 'joinedDMY', 'tongue', 'phone', 'addressLine', 'pin', 'attPct', 'attEligible', 'progress', 'leftDMY',
    'desig', 'appointment', 'qual', 'subjects', 'police', 'pocso', 'item', 'value']);
/** Structural checks before a pack version can be saved or released. Returns the problems found. */
export function validatePack(p) {
    const out = [];
    if (!/^\d{4}\.\d+$/.test(p.version || ''))
        out.push('Version must look like 2026.3.');
    if (!BOARDS.some(b => b.id === p.board))
        out.push(`Unknown board “${p.board}”.`);
    if (!SCHEMES.some(s => s.id === p.scheme))
        out.push(`Unknown grading scheme “${p.scheme}”.`);
    if (!(p.attendancePct >= 0 && p.attendancePct <= 100))
        out.push('Attendance threshold must be 0–100.');
    if (!p.owner?.trim())
        out.push('Every pack needs a named owner who tracks the board’s circulars.');
    if (!p.notes?.trim())
        out.push('Add a plain-language note for schools.');
    if (!Array.isArray(p.stages) || !p.stages.length)
        out.push('A pack needs at least one stage.');
    const stages = (p.stages || []).slice().sort((a, b) => a.from - b.from);
    stages.forEach((s, i) => {
        const n = s.name || s.id;
        if (s.from > s.to)
            out.push(`${n}: “from” is after “to”.`);
        if (i && s.from <= stages[i - 1].to)
            out.push(`${n} overlaps ${stages[i - 1].name}.`);
        if (s.assessment === 'marks') {
            if (s.theory + s.internal !== 100)
                out.push(`${n}: theory ${s.theory} + internal ${s.internal} must be 100.`);
            const comp = (s.components || []).reduce((a, c) => a + c.max, 0);
            if (s.internal && comp !== s.internal)
                out.push(`${n}: internal components add to ${comp}, not ${s.internal}.`);
            const w = s.terms.flatMap(t => t.exams).reduce((a, e) => a + e.weight, 0);
            if (w !== 100)
                out.push(`${n}: exam weights add to ${w}%, not 100%.`);
            if (s.practical && s.practical.theory + s.practical.practical !== 100)
                out.push(`${n}: practical split must add to 100.`);
            if (!(s.pass.subject >= 0 && s.pass.subject <= 100))
                out.push(`${n}: pass mark must be 0–100.`);
        }
        s.subjects?.groups.forEach(g => { if (g.min > g.max)
            out.push(`${n} · ${g.name}: minimum is above maximum.`); });
        if (s.boardExam && (s.boardExam.level < s.from || s.boardExam.level > s.to))
            out.push(`${n}: board exam class is outside the stage.`);
    });
    const ids = new Set();
    (p.exports || []).forEach(x => {
        if (ids.has(x.id))
            out.push(`Export “${x.id}” appears twice.`);
        ids.add(x.id);
        x.columns.forEach(c => {
            if (!FIELD_KEYS.has(c.f))
                out.push(`Export ${x.name}: unknown field “${c.f}”.`);
            if (c.re) {
                try {
                    new RegExp(c.re);
                }
                catch {
                    out.push(`Export ${x.name}: bad pattern for ${c.h}.`);
                }
            }
        });
    });
    (p.calendar || []).forEach(c => {
        if (!/^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(c.due))
            out.push(`Calendar “${c.title}”: date must be MM-DD.`);
        if (c.exportId && !ids.has(c.exportId))
            out.push(`Calendar “${c.title}” points to a missing export.`);
    });
    return out;
}
export const levelOfSection = (sec) => classOfSection(sec)?.level ?? 0;
const ayStart = (ay) => Number(ay.slice(0, 4));
/** The attachment in force for a class level: this year's, else the latest earlier one (packs carry forward). */
export function attachmentFor(level, st = S) {
    const list = (st.packAttach || []).filter(a => level >= a.from && level <= a.to && ayStart(a.ay) <= ayStart(AY));
    return list.sort((a, b) => ayStart(b.ay) - ayStart(a.ay))[0];
}
export function packOf(level, st = S) { const a = attachmentFor(level, st); return a ? st.packSnap?.[a.key] ?? packByKey(a.key) : undefined; }
export function stageOf(level, st = S) {
    const pack = packOf(level, st);
    const stage = pack?.stages.find(s => level >= s.from && level <= s.to);
    return pack && stage ? { pack, stage } : undefined;
}
export const stageForSection = (sec) => stageOf(levelOfSection(sec));
const topLevel = () => Math.max(1, ...S.classes.filter(c => c.sections.length).map(c => c.level));
boardHooks.resolve = (sec) => {
    const r = sec ? stageForSection(sec) : stageOf(topLevel());
    return r ? { board: boardById(r.pack.board), scheme: r.pack.scheme, passPct: r.stage.pass.subject, attendancePct: r.pack.attendancePct, internal: r.stage.internal, label: `${boardById(r.pack.board).short} ${r.pack.version}` } : null;
};
onSchoolLoad((st, ctx) => {
    const board = boardById(st.school?.board).id;
    // sample school: Class 10 already registered with the board in Class 9
    if (ctx?.sample)
        st.students.forEach((x, i) => { const lv = st.classes.find(c => c.sections.some(y => y.id === x.sec))?.level; if (lv === 10 && !x.boardRegNo)
            x.boardRegNo = `B25${String(830100 + i).padStart(6, '0')}`; });
    if (!st.packAttach?.length) {
        const p = latestReleased(board);
        if (p) {
            st.packAttach = [{ id: uid('pa'), key: packKey(p), from: -3, to: 12, ay: AY, at: Date.now(), by: 'Onboarding' }];
            st.packSnap = { [packKey(p)]: structuredClone(p) };
        }
    }
    st.packSnap ||= {};
    (st.packAttach || []).forEach(a => { if (!st.packSnap[a.key]) {
        const p = packByKey(a.key);
        if (p)
            st.packSnap[a.key] = structuredClone(p);
    } });
    st.iaMarks ||= {};
    st.iaLock ||= {};
    st.boardResults ||= {};
    st.compliance ||= {};
    st.facility ||= { 'Classrooms': String(Math.max(1, st.classes.reduce((a, c) => a + c.sections.length, 0))), 'Girls toilets (functional)': '', 'Boys toilets (functional)': '', 'CWSN toilet': '', 'Drinking water': 'Yes', 'Electricity': 'Yes', 'Internet': 'Yes', 'Library': 'Yes', 'Ramp for CWSN': '', 'Playground': 'Yes', 'Science lab': '', 'Computer lab': 'Yes' };
    delete st.boards; // the old fixed pack list
    // circular watcher (on the device; the server sends packNotice when a version is released)
    if (!RUNTIME.server)
        (st.packAttach || []).forEach(a => {
            const cur = st.packSnap?.[a.key];
            if (!cur)
                return;
            const next = latestReleased(cur.board);
            if (next && vnum(next.version) > vnum(cur.version) && !st.seq[`pack:${packKey(next)}`]) {
                st.seq[`pack:${packKey(next)}`] = 1;
                st.notifications.unshift({ id: uid('nt'), to: 'usr_admin', title: `${boardById(next.board).short} pack ${next.version} released`, body: next.notes, icon: 'award', link: 'admin/boards', at: Date.now(), read: false });
            }
        });
});
/** Newer released versions for each attachment (shown with an Adopt button). */
export function updatesAvailable() {
    return (S.packAttach || []).flatMap(att => {
        const cur = S.packSnap?.[att.key];
        const next = cur && latestReleased(cur.board);
        return cur && next && vnum(next.version) > vnum(cur.version) ? [{ att, cur, next }] : [];
    });
}
// ---------- subject combinations ----------
/** Matches a student's subjects to the pack's groups (each subject fills one group) and reports what breaks the rules. */
export function checkCombination(level, subjects) {
    const st = stageOf(level)?.stage;
    const rules = st?.subjects;
    if (!rules)
        return [];
    const out = [];
    if (subjects.length < rules.minTotal)
        out.push(`Needs at least ${rules.minTotal} subjects (has ${subjects.length}).`);
    if (subjects.length > rules.maxTotal)
        out.push(`At most ${rules.maxTotal} subjects (has ${subjects.length}).`);
    const unknown = subjects.filter(x => !rules.groups.some(g => g.options.includes(x)));
    unknown.forEach(x => out.push(`${x} is not in any subject group for ${st.name}.`));
    const known = subjects.filter(x => !unknown.includes(x));
    // backtracking assignment: every group within its maximum, then check minimums
    const count = rules.groups.map(() => 0);
    let best = null;
    const fits = () => rules.groups.every((g, i) => count[i] >= g.min);
    const go = (i) => {
        if (i === known.length) {
            if (fits()) {
                best = count.slice();
                return true;
            }
            if (!best)
                best = count.slice();
            return false;
        }
        for (let g = 0; g < rules.groups.length; g++) {
            if (rules.groups[g].options.includes(known[i]) && count[g] < rules.groups[g].max) {
                count[g]++;
                if (go(i + 1))
                    return true;
                count[g]--;
            }
        }
        return false;
    };
    if (!go(0)) {
        const c = best ?? count;
        rules.groups.forEach((g, i) => { if (c[i] < g.min)
            out.push(`${g.name}: choose ${g.min === g.max ? g.min : `at least ${g.min}`} (from ${g.options.slice(0, 6).join(', ')}${g.options.length > 6 ? '…' : ''}).`); });
        if (rules.groups.every((g, i) => c[i] >= g.min))
            out.push('These subjects can’t be split across the groups within their limits.');
    }
    return out;
}
export const boardSubjectsOf = (s) => s.boardSubjects?.length ? s.boardSubjects : subjectsOfStudent(s.id);
// ---------- internal assessment ----------
/** One student's internal-assessment marks in a subject, by component, and the total out of the stage's internal share. */
export function iaOf(sid, sub) {
    const s = student(sid);
    const r = s && stageForSection(s.sec);
    if (!s || !r || !r.stage.internal)
        return { parts: [], total: null, max: 0 };
    const parts = r.stage.components.map(c => {
        if (c.fromExams?.length) {
            const pcts = c.fromExams.map(e => { const m = markNum(e, s.sec, sub, sid); return m == null ? null : m / examMax(e); }).filter((x) => x != null);
            return { c, v: pcts.length ? Math.round(Math.max(...pcts) * c.max * 10) / 10 : null };
        }
        return { c, v: S.iaMarks?.[sid]?.[sub]?.[c.id] ?? null };
    });
    if (parts.some(p => p.v === null))
        return { parts, total: null, max: r.stage.internal };
    if (parts.every(p => p.v === 'AB'))
        return { parts, total: 'AB', max: r.stage.internal };
    return { parts, total: Math.round(parts.reduce((a, p) => a + (typeof p.v === 'number' ? p.v : 0), 0) * 10) / 10, max: r.stage.internal };
}
const iaRef = (sec, sub) => `${AY}|${sec}|${sub}`;
export const iaLocked = (sec, sub) => !!S.iaLock?.[iaRef(sec, sub)];
// ---------- board exam attempts ----------
/** Best (or latest) mark per subject across a student's board-exam attempts, as the pack's rule says. */
export function boardBest(sid) {
    const s = student(sid);
    const r = s && stageForSection(s.sec);
    const rule = r?.stage.boardExam?.rule ?? 'best';
    const out = {};
    (S.boardResults?.[sid] || []).slice().sort((a, b) => a.n - b.n).forEach(at => Object.entries(at.marks).forEach(([sub, m]) => {
        const prev = out[sub];
        if (!prev || rule === 'latest' || prev.mark === 'AB' || (typeof m === 'number' && m > prev.mark))
            out[sub] = { mark: m, attempt: at.n };
    }));
    return out;
}
/** Who may sit the board exam: attendance against the pack's threshold, required identifiers and a valid subject combination. */
export function eligibilityFor(sec) {
    const r = stageForSection(sec);
    const level = levelOfSection(sec);
    return studentsOf(sec).filter(s => !s.left).map(s => {
        const problems = [];
        const pct = studentAttPct(s.id);
        const need = r?.pack.attendancePct ?? 0;
        if (need && pct < need)
            problems.push(`Attendance ${pct}% is below ${need}%`);
        (r?.stage.ids || []).forEach(k => {
            if (k === 'apaar' && !/^\d{12}$/.test(s.apaar || ''))
                problems.push('APAAR ID missing');
            if (k === 'pen' && !/^\d{11}$/.test(s.pen || ''))
                problems.push('PEN missing');
            if (k === 'stateId' && !s.stateId)
                problems.push(`${r?.pack.stateIdName ?? 'State ID'} missing`);
        });
        problems.push(...checkCombination(level, boardSubjectsOf(s)));
        return { sid: s.id, name: s.name, sec, attPct: pct, ok: !problems.length, problems };
    });
}
// ---------- exports ----------
const dmy = (iso) => iso && /^\d{4}-\d{2}-\d{2}/.test(iso) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '';
const relName = (s, rel) => s.guardians?.find(g => rel.test(g.relation))?.name || '';
const CBSE_CAT = { general: 'GEN', obc: 'OBC', sc: 'SC', st: 'ST', ews: 'GEN-EWS' };
const UDISE_CAT = { general: 'General', obc: 'OBC', sc: 'SC', st: 'ST', ews: 'General' };
function studentField(s, f, ctx) {
    const c = classOfSection(s.sec);
    const lvl = c?.level ?? 0;
    const cat = (s.category || '').toLowerCase();
    const father = relName(s, /father/i) || (/(father|guardian)/i.test(s.guardian?.relation ?? '') || !s.guardian?.relation ? s.guardian?.name : '') || '';
    const mother = s.mother || relName(s, /mother/i);
    switch (f) {
        case 'name': return s.name;
        case 'nameUpper': return s.name.toUpperCase();
        case 'mother': return mother || '';
        case 'motherUpper': return (mother || '').toUpperCase();
        case 'father': return father;
        case 'fatherUpper': return father.toUpperCase();
        case 'dobDMY': return dmy(s.dob);
        case 'gender': return s.gender;
        case 'genderWord': return s.gender === 'F' ? 'Girl' : 'Boy';
        case 'categoryCbse': return CBSE_CAT[cat] ?? (cat ? 'GEN' : '');
        case 'categoryUdise': return UDISE_CAT[cat] ?? (s.category || '');
        case 'cwsn': return s.cwsn ? 'Yes' : 'No';
        case 'cwsnYN': return s.cwsn ? 'Y' : 'N';
        case 'apaar': return s.apaar || '';
        case 'pen': return s.pen || '';
        case 'stateId': return s.stateId || '';
        case 'boardRegNo': return s.boardRegNo || '';
        case 'subjectCodes': return boardSubjectsOf(s).map(x => ctx.codes?.[x] ?? '?').join(' ');
        case 'subject': return ctx.subject ?? '';
        case 'subjectCode': return ctx.codes?.[ctx.subject ?? ''] ?? '';
        case 'iaTotal': {
            const t = iaOf(s.id, ctx.subject ?? '').total;
            return t == null ? '' : String(t);
        }
        case 'adm': return s.adm;
        case 'classNo': return lvl > 0 ? String(lvl) : (c?.name ?? '');
        case 'sectionLetter': return classOfSection(s.sec)?.sections.find(x => x.id === s.sec)?.name ?? s.sec;
        case 'roll': return String(s.roll || '');
        case 'joinedDMY': return dmy(s.joined);
        case 'tongue': return s.tongue || '';
        case 'phone': return s.guardian?.phone?.replace(/\D/g, '').slice(-10) || '';
        case 'addressLine': return s.address ? [s.address.line, s.address.area, s.address.city].filter(Boolean).join(', ') : '';
        case 'pin': return s.address?.pin || '';
        case 'attPct': return String(studentAttPct(s.id));
        case 'attEligible': {
            const need = stageForSection(s.sec)?.pack.attendancePct ?? 0;
            return studentAttPct(s.id) >= need ? 'Y' : 'N';
        }
        case 'progress': {
            const p = Object.entries(S.progression ?? {}).sort((x, y) => y[0].localeCompare(x[0])).find(([, m]) => m[s.id])?.[1][s.id];
            return p ? p[0].toUpperCase() + p.slice(1) : s.left ? 'Transferred' : 'Continuing';
        }
        case 'leftDMY': return dmy(s.left);
        default: return '';
    }
}
/** All export formats available to this school: the union of its attached packs' formats. */
export function schoolExports() {
    const seen = new Set();
    const out = [];
    // only this year's (or carried-forward) attachments, and only files for classes inside the attached range
    (S.packAttach || []).filter(a => attachmentFor(a.from) === a).forEach(a => {
        const p = S.packSnap?.[a.key];
        p?.exports.forEach(x => {
            if (x.levels && !x.levels.some(l => l >= a.from && l <= a.to))
                return;
            if (!seen.has(x.id)) {
                seen.add(x.id);
                out.push({ spec: x, pack: p });
            }
        });
    });
    return out;
}
/** Builds an export in the portal's column format and checks every row first. `sec` narrows student files to one section. */
export function buildExport(id, opts = {}) {
    const found = schoolExports().find(x => x.spec.id === id);
    if (!found)
        throw new Error('This export is not in your board packs.');
    const { spec } = found;
    const header = spec.columns.map(c => c.h);
    const rows = [];
    const problems = [];
    const check = (vals, who) => {
        const r = rows.length + 1;
        spec.columns.forEach((c, i) => {
            const v = vals[i];
            if (c.req && !v)
                problems.push({ row: r, who, message: `${c.h} is empty` });
            else if (v && c.max && v.length > c.max)
                problems.push({ row: r, who, message: `${c.h} is longer than ${c.max} characters` });
            else if (v && c.re && !new RegExp(c.re).test(v))
                problems.push({ row: r, who, message: `${c.h} “${v}” is not in the right format${c.hint ? ` (${c.hint})` : ''}` });
        });
        rows.push(vals);
    };
    if (spec.source === 'staff') {
        S.staff.filter(x => x.type === 'Teaching').forEach(x => check(spec.columns.map(c => staffField(x, c.f)), x.name));
        return { spec, header, rows, problems };
    }
    if (spec.source === 'facility') {
        Object.entries(S.facility || {}).forEach(([k, v]) => check(spec.columns.map(c => c.f === 'item' ? k : c.f === 'value' ? v : ''), k));
        return { spec, header, rows, problems };
    }
    const pool = S.students.filter(s => (spec.source === 'progression' || !s.left) && (!opts.sec || s.sec === opts.sec) && (!spec.levels || spec.levels.includes(levelOfSection(s.sec))))
        .filter(s => spec.source === 'progression' || spec.id.startsWith('udise') || packOf(levelOfSection(s.sec))?.exports.some(x => x.id === spec.id));
    pool.sort((a, b) => SECTIONS.indexOf(a.sec) - SECTIONS.indexOf(b.sec) || a.roll - b.roll).forEach(s => {
        const codes = stageForSection(s.sec)?.stage.codes;
        if (spec.source === 'ia') {
            boardSubjectsOf(s).forEach(sub => check(spec.columns.map(c => studentField(s, c.f, { subject: sub, codes })), `${s.name} · ${sub}`));
            return;
        }
        check(spec.columns.map(c => studentField(s, c.f, { codes })), s.name);
        if (spec.checkSubjects)
            checkCombination(levelOfSection(s.sec), boardSubjectsOf(s)).forEach(m => problems.push({ row: rows.length, who: s.name, message: m }));
        if (spec.columns.some(c => c.f === 'subjectCodes') && boardSubjectsOf(s).some(x => !codes?.[x]))
            problems.push({ row: rows.length, who: s.name, message: `No board code for ${boardSubjectsOf(s).filter(x => !codes?.[x]).join(', ')}` });
    });
    return { spec, header, rows, problems };
}
function staffField(x, f) {
    switch (f) {
        case 'name': return x.name;
        case 'desig': return x.desig;
        case 'appointment': return 'Regular';
        case 'qual': return x.qual || '';
        case 'subjects': return x.subjects.join(', ');
        case 'joinedDMY': return dmy(x.joined);
        case 'phone': return x.phone.replace(/\D/g, '').slice(-10);
        case 'police': return x.police;
        case 'pocso': return x.pocso ? 'Yes' : 'No';
        default: return '';
    }
}
/** Share of rows with no problems, as a readiness score (100 when the file has no rows to check). */
export function readiness(id) {
    try {
        const r = buildExport(id);
        if (!r.rows.length)
            return 100;
        const bad = new Set(r.problems.map(p => p.row));
        return Math.round((r.rows.length - bad.size) / r.rows.length * 100);
    }
    catch {
        return 0;
    }
}
/** Every deadline from the school's packs for this academic year (June–May), with readiness from the linked export. */
export function complianceCalendar() {
    const y = ayStart(AY);
    const today = todayISO();
    const seen = new Set();
    const out = [];
    (S.packAttach || []).filter(a => a.ay === AY || attachmentFor(a.from) === a).forEach(a => {
        const p = S.packSnap?.[a.key];
        if (!p)
            return;
        p.calendar.forEach(c => {
            if (seen.has(c.id))
                return;
            seen.add(c.id);
            const m = Number(c.due.slice(0, 2));
            const date = `${m >= 6 ? y : y + 1}-${c.due}`;
            const done = S.compliance?.[`${AY}:${c.id}`];
            const state = done ? 'done' : date < today ? 'overdue' : date <= addDays(today, 30) ? 'soon' : 'later';
            out.push({ ...c, date, board: boardById(p.board).short, done, state, ready: c.exportId ? readiness(c.exportId) : undefined });
        });
    });
    return out.sort((a, b) => a.date.localeCompare(b.date));
}
onJobs(() => {
    const today = todayISO();
    const out = [];
    complianceCalendar().filter(c => c.state === 'soon' && !S.seq[`due:${AY}:${c.id}`] && c.date <= addDays(today, 7)).forEach(c => {
        S.seq[`due:${AY}:${c.id}`] = 1;
        const to = c.owner === 'principal' ? ['stf_principal'] : roleHolders(c.owner);
        [...new Set([...to, 'usr_admin'])].forEach(id => notify(id, `Due ${dfmt(c.date)}: ${c.title}`, `${c.board}${c.ready != null ? ` · file ${c.ready}% ready` : ''}${c.note ? ` · ${c.note}` : ''}`, 'calendar', 'admin/boards'));
        out.push(`Compliance reminder: ${c.title}`);
    });
    return out;
});
// ---------- actions ----------
const levelName = (l) => S.classes.find(c => c.level === l)?.name ?? (l > 0 ? `Class ${l}` : String(l));
export const BP = {
    /** School super admin attaches a released pack version to a class range for an academic year. */
    attachPack(key, from, to, ay = AY) {
        const p = packByKey(key);
        if (!p || p.status !== 'released')
            return { error: 'That pack version is not released.' };
        from = Number(from);
        to = Number(to);
        if (!(from <= to))
            return { error: 'The first class must come before the last.' };
        if (!/^\d{4}-\d{2}$/.test(ay))
            return { error: 'Academic year must look like 2026-27.' };
        const gaps = [];
        for (let l = from; l <= to; l++)
            if (S.classes.some(c => c.level === l) && !p.stages.some(s => l >= s.from && l <= s.to))
                gaps.push(levelName(l));
        if (gaps.length)
            return { error: `${boardById(p.board).short} ${p.version} has no rules for ${gaps.join(', ')}.` };
        const clash = (S.packAttach || []).filter(a => a.ay === ay && a.from <= to && from <= a.to);
        // a range already covered this year is narrowed (or removed) to make room
        clash.forEach(a => {
            if (from <= a.from && a.to <= to)
                S.packAttach = S.packAttach.filter(x => x !== a);
            else if (a.from < from && a.to > to) {
                S.packAttach.push({ ...a, id: uid('pa'), from: to + 1 });
                a.to = from - 1;
            }
            else if (a.from < from)
                a.to = from - 1;
            else
                a.from = to + 1;
        });
        S.packAttach ||= [];
        S.packSnap ||= {};
        S.packAttach.push({ id: uid('pa'), key, from, to, ay, at: Date.now(), by: actorName() });
        S.packSnap[key] = structuredClone(p);
        const stg = p.stages.filter(s => s.to >= from && s.from <= to);
        const ev = emit('BoardPackChanged', `${boardById(p.board).short} ${p.version} attached to ${levelName(from)}–${levelName(to)} for ${ay}`, [
            `Grading: ${SCHEMES.find(s => s.id === p.scheme)?.name}`, ...stg.map(s => `${s.name}: ${s.assessment === 'marks' ? `${s.theory}/${s.internal} theory/internal, pass ${s.pass.subject}%${s.rank ? '' : ', no rank'}` : 'observation-based, holistic progress card'}`),
            `Board-exam eligibility uses ${p.attendancePct}% attendance`, `${p.exports.length} export format(s) enabled`, `${p.calendar.length} deadline(s) added to the compliance calendar`
        ]);
        commit();
        return { ev };
    },
    detachPack(id) {
        const a = S.packAttach?.find(x => x.id === id);
        if (!a)
            return { error: 'Not found.' };
        if ((S.packAttach || []).length === 1)
            return { error: 'A school needs at least one board pack.' };
        S.packAttach = S.packAttach.filter(x => x !== a);
        const ev = emit('BoardPackChanged', `${a.key} detached from ${levelName(a.from)}–${levelName(a.to)} (${a.ay})`, ['Existing marks and results stay as they are']);
        commit();
        return { ev };
    },
    /** Moves an attachment to a newer released version of the same board (from this year or a later one). */
    adoptVersion(id, key, ay = AY) {
        const a = S.packAttach?.find(x => x.id === id);
        const p = packByKey(key);
        if (!a || !p || p.status !== 'released')
            return { error: 'That pack version is not released.' };
        const cur = S.packSnap?.[a.key];
        if (cur && cur.board !== p.board)
            return { error: 'Use Attach to change to a different board.' };
        if (cur && vnum(p.version) <= vnum(cur.version))
            return { error: 'This version is not newer.' };
        if (ay === a.ay) {
            a.key = key;
            a.at = Date.now();
            a.by = actorName();
        }
        else
            S.packAttach.push({ ...a, id: uid('pa'), key, ay, at: Date.now(), by: actorName() });
        S.packSnap[key] = structuredClone(p);
        const ev = emit('BoardPackChanged', `${boardById(p.board).short} ${p.version} adopted for ${levelName(a.from)}–${levelName(a.to)} from ${ay}`, [p.notes, 'Grades, exam structure, eligibility and exports follow the new version']);
        commit();
        return { ev };
    },
    /** Adds the pack's exams (e.g. the annual exam) that the school doesn't have yet, with open marks sheets. */
    applyExamStructure() {
        const added = [];
        (S.packAttach || []).forEach(a => S.packSnap?.[a.key]?.stages.forEach(st => st.terms.forEach(t => t.exams.forEach(e => {
            if (S.exams.some(x => x.id === e.id))
                return;
            S.exams.push({ id: e.id, name: e.name, short: e.short, max: e.max, date: '' });
            added.push(e.name);
            S.marks[e.id] = {};
            SECTIONS.forEach(sec => { S.marks[e.id][sec] = Object.fromEntries(subjectsFor(sec).map(sub => [sub, { entries: {}, status: 'open', at: Date.now() }])); });
        }))));
        if (!added.length)
            return { error: 'Every exam in your packs is already set up.' };
        const ev = emit('ExamStructureApplied', `${added.join(', ')} added from the board pack`, ['Marks sheets opened for every section', 'Date sheet: set the dates under Exams']);
        commit();
        return { ev };
    },
    /** Office or coordinator records a student's board subjects; checked against the pack's subject groups. */
    setSubjects(sid, subjects) {
        const s = must(student(sid));
        const list = [...new Set((subjects || []).map(String).filter(Boolean))];
        if (s.left)
            return { error: `${s.name} has left; the alumni record is read-only.` };
        const problems = checkCombination(levelOfSection(s.sec), list);
        if (problems.length)
            return { error: problems.join(' ') };
        s.boardSubjects = list;
        const ev = emit('SubjectsChosen', `${s.name} (${s.sec}): ${list.join(', ')}`, ['Registration and candidate lists use these subjects', 'Internal-marks export lists these subjects']);
        commit();
        return { ev };
    },
    /** Teacher enters one internal-assessment component for a section and subject. */
    recordIa(sec, sub, comp, entries) {
        const r = stageForSection(sec);
        const c = r?.stage.components.find(x => x.id === comp);
        if (!r || !c)
            return { error: 'This component is not in the board pack for the class.' };
        if (c.fromExams?.length)
            return { error: `${c.name} comes from exam marks.` };
        if (iaLocked(sec, sub))
            return { error: 'Internal marks are locked for this subject.' };
        for (const [sid, v] of Object.entries(entries || {})) {
            const s = student(sid);
            if (!s || s.sec !== sec)
                return { error: 'A student is not in this section.' };
            if (v === '' || v == null) {
                if (S.iaMarks[sid]?.[sub])
                    delete S.iaMarks[sid][sub][comp];
                continue;
            }
            if (v !== 'AB' && !(typeof v === 'number' && v >= 0 && v <= c.max))
                return { error: `${s.name}: ${c.name} must be 0–${c.max} or AB.` };
            ((S.iaMarks[sid] ||= {})[sub] ||= {})[comp] = v;
        }
        const ev = emit('InternalMarksRecorded', `${sec} · ${sub} · ${c.name}`, ['Internal-assessment totals recalculated', 'Board internal-marks file updated']);
        commit();
        return { ev };
    },
    lockIa(sec, sub) {
        const miss = studentsOf(sec).filter(s => !s.left && boardSubjectsOf(s).includes(sub) && iaOf(s.id, sub).total == null);
        if (miss.length)
            return { error: `${miss.length} student(s) have components missing: ${miss.slice(0, 3).map(s => s.name).join(', ')}${miss.length > 3 ? '…' : ''}.` };
        S.iaLock[iaRef(sec, sub)] = { by: actorName(), at: Date.now() };
        const ev = emit('InternalMarksLocked', `${sec} · ${sub}`, ['Ready for the board upload window', 'Changes need the marks-unlock approval']);
        commit();
        return { ev };
    },
    /** Exam cell records one board-exam attempt's marks (from the board's result). */
    recordBoardAttempt(sid, n, marks) {
        const s = must(student(sid));
        const r = stageForSection(s.sec);
        const be = r?.stage.boardExam;
        if (!be || levelOfSection(s.sec) !== be.level)
            return { error: 'This student is not in a board-exam class.' };
        n = Number(n);
        if (!(n >= 1 && n <= be.attempts))
            return { error: `${be.name} allows ${be.attempts} attempt(s).` };
        const subs = boardSubjectsOf(s);
        const entries = Object.entries(marks || {});
        if (!entries.length)
            return { error: 'Enter at least one subject.' };
        for (const [sub, m] of entries) {
            if (!subs.includes(sub))
                return { error: `${s.name} doesn’t take ${sub}.` };
            if (m !== 'AB' && !(typeof m === 'number' && m >= 0 && m <= 100))
                return { error: `${sub}: marks must be 0–100 or AB.` };
        }
        if (n > 1 && be.improvementMax && entries.length > be.improvementMax)
            return { error: `Only ${be.improvementMax} subjects can be taken again for improvement.` };
        if (n > 1 && !(S.boardResults[sid] || []).some(a => a.n === 1))
            return { error: 'Record the first attempt first.' };
        const list = (S.boardResults[sid] ||= []).filter(a => a.n !== n);
        list.push({ n, at: Date.now(), by: actorName(), marks: Object.fromEntries(entries) });
        S.boardResults[sid] = list;
        const best = boardBest(sid);
        const improved = n > 1 ? entries.filter(([sub]) => best[sub]?.attempt === n).map(([sub]) => sub) : [];
        const ev = emit('BoardResultRecorded', `${s.name}: ${be.name} attempt ${n}`, [
            be.rule === 'best' ? `Best score per subject kept${improved.length ? ` (improved: ${improved.join(', ')})` : ''}` : 'Latest attempt counts', 'Student record and transfer certificate show the board result'
        ]);
        notify(s.parentId, `${be.name} result recorded`, `${s.name} · attempt ${n}`, 'award', 'parent/marks');
        commit();
        return { ev };
    },
    markCompliance(id, done = true) {
        const item = complianceCalendar().find(c => c.id === id);
        if (!item)
            return { error: 'Not in the compliance calendar.' };
        if (done && item.exportId && (item.ready ?? 100) < 100)
            return { error: `The ${item.exportId} file is only ${item.ready}% ready. Fix its problems first.` };
        if (done)
            S.compliance[`${AY}:${id}`] = { by: actorName(), at: Date.now() };
        else
            delete S.compliance[`${AY}:${id}`];
        const ev = emit('ComplianceUpdated', `${item.title}: ${done ? 'done' : 'reopened'}`, ['Compliance calendar and readiness score updated']);
        commit();
        return { ev };
    },
    saveFacility(f) {
        const clean = Object.fromEntries(Object.entries(f || {}).filter(([k]) => k in (S.facility || {})).map(([k, v]) => [k, String(v).trim().slice(0, 40)]));
        S.facility = { ...S.facility, ...clean };
        const ev = emit('FacilityProfileSaved', `${Object.keys(clean).length} facility item(s) updated`, ['UDISE+ facility file updated']);
        commit();
        return { ev };
    },
    /** Server-only: a newly released version reaches every school using that board. */
    packNotice(key) {
        const p = packByKey(key);
        if (!p)
            return { error: 'Unknown pack.' };
        const uses = (S.packAttach || []).some(a => S.packSnap?.[a.key]?.board === p.board && vnum(S.packSnap[a.key].version) < vnum(p.version));
        if (!uses || S.seq[`pack:${key}`])
            return { error: 'Nothing to tell this school.' };
        S.seq[`pack:${key}`] = 1;
        notify('usr_admin', `${boardById(p.board).short} pack ${p.version} released`, p.notes, 'award', 'admin/boards');
        const ev = emit('BoardPackReleased', `${boardById(p.board).short} ${p.version} is available`, ['Shown under Board packs with an Adopt button', 'Current rules stay until the school adopts it']);
        commit();
        return { ev };
    },
};
export const levelLabel = levelName;
