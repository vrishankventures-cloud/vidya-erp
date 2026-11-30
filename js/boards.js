// Indian school boards: national, international, every state's board, open schooling, Sanskrit and madrasa boards.
// Each board points to a grading scheme and carries its pass mark, internal-assessment share and attendance rule.
// These are defaults taken from each board's published pattern; a school can adjust them (Admin → Board packs)
// and should check them against the board's latest circular, because boards revise rules often.
export const STATES_UTS = [
    'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jharkhand', 'Karnataka', 'Kerala',
    'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura',
    'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
    'Andaman and Nicobar Islands', 'Chandigarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Jammu and Kashmir', 'Ladakh', 'Lakshadweep', 'Puducherry',
];
export const SCHEMES = [
    { id: 'cbse8', name: '8-point grades (A1–E)', note: 'A1 91–100 down to D 33–40; E is “needs improvement”.',
        bands: [{ min: 91, grade: 'A1', point: 10 }, { min: 81, grade: 'A2', point: 9 }, { min: 71, grade: 'B1', point: 8 }, { min: 61, grade: 'B2', point: 7 }, { min: 51, grade: 'C1', point: 6 }, { min: 41, grade: 'C2', point: 5 }, { min: 33, grade: 'D', point: 4 }, { min: 0, grade: 'E', label: 'Needs improvement' }] },
    { id: 'gpa10', name: '10-point GPA (A1–E)', note: 'Grade points 10 to 4; the GPA is the average of subject points.',
        bands: [{ min: 91, grade: 'A1', point: 10 }, { min: 81, grade: 'A2', point: 9 }, { min: 71, grade: 'B1', point: 8 }, { min: 61, grade: 'B2', point: 7 }, { min: 51, grade: 'C1', point: 6 }, { min: 41, grade: 'C2', point: 5 }, { min: 35, grade: 'D', point: 4 }, { min: 0, grade: 'E', label: 'Fail' }] },
    { id: 'six', name: '6 grades (A+–C)', note: 'A+ 90–100, A, B+, B, C+, C 35–49; below 35 is a fail.',
        bands: [{ min: 90, grade: 'A+' }, { min: 80, grade: 'A' }, { min: 70, grade: 'B+' }, { min: 60, grade: 'B' }, { min: 50, grade: 'C+' }, { min: 35, grade: 'C' }, { min: 0, grade: 'F', label: 'Fail' }] },
    { id: 'nine', name: '9 grades (A+–E)', note: 'A+ 90–100 down to E below 20; D+ (30%) is the minimum for eligibility.',
        bands: [{ min: 90, grade: 'A+' }, { min: 80, grade: 'A' }, { min: 70, grade: 'B+' }, { min: 60, grade: 'B' }, { min: 50, grade: 'C+' }, { min: 40, grade: 'C' }, { min: 30, grade: 'D+' }, { min: 20, grade: 'D' }, { min: 0, grade: 'E' }] },
    { id: 'division', name: 'Marks with division', note: 'Distinction 75%+, First 60%+, Second 45%+, then Pass at the pass mark.',
        bands: [{ min: 75, grade: 'Dist.', label: 'Distinction' }, { min: 60, grade: 'I', label: 'First division' }, { min: 45, grade: 'II', label: 'Second division' }, { min: 0, grade: 'III', label: 'Pass / third' }] },
    { id: 'wb', name: 'AA–D grades', note: 'AA 90+, A+ 80–89, A 60–79, B+ 45–59, B 35–44, C 25–34, D below.',
        bands: [{ min: 90, grade: 'AA' }, { min: 80, grade: 'A+' }, { min: 60, grade: 'A' }, { min: 45, grade: 'B+' }, { min: 35, grade: 'B' }, { min: 25, grade: 'C' }, { min: 0, grade: 'D' }] },
    { id: 'ib7', name: 'IB 1–7', note: 'Subject grades 1–7; boundaries vary by subject and session, so this mapping is indicative.',
        bands: [{ min: 80, grade: '7' }, { min: 70, grade: '6' }, { min: 60, grade: '5' }, { min: 50, grade: '4' }, { min: 40, grade: '3' }, { min: 30, grade: '2' }, { min: 0, grade: '1' }] },
    { id: 'cam', name: 'Cambridge A*–U', note: 'Boundaries are set per paper each series; this mapping is indicative.',
        bands: [{ min: 90, grade: 'A*' }, { min: 80, grade: 'A' }, { min: 70, grade: 'B' }, { min: 60, grade: 'C' }, { min: 50, grade: 'D' }, { min: 40, grade: 'E' }, { min: 0, grade: 'U', label: 'Ungraded' }] },
];
const state = (id, name, short, states, o = {}) => ({ id, name, short, category: 'state', states, classes: '1–10', exams: 'Class 10', scheme: 'division', passPct: 35, attendancePct: 75, internal: 20, ...o });
export const BOARDS = [
    // national and international
    { id: 'cbse', name: 'Central Board of Secondary Education', short: 'CBSE', category: 'national', states: [], classes: 'Pre-primary–12', exams: 'Class 10 (two board exams) and 12', scheme: 'cbse8', passPct: 33, attendancePct: 75, internal: 20, aliases: ['cbse'] },
    { id: 'cisce', name: 'Council for the Indian School Certificate Examinations (ICSE / ISC)', short: 'CISCE', category: 'national', states: [], classes: 'Pre-primary–12', exams: 'ICSE (Class 10), ISC (Class 12)', scheme: 'division', passPct: 33, attendancePct: 75, internal: 20, aliases: ['icse', 'isc', 'cisce'], note: 'ISC (Class 12) pass mark is 35%.' },
    { id: 'nios', name: 'National Institute of Open Schooling', short: 'NIOS', category: 'open', states: [], classes: 'Secondary, Sr. secondary', exams: 'On-demand and public exams', scheme: 'division', passPct: 33, attendancePct: 0, internal: 20, aliases: ['nios'], note: 'Tutor-marked assignments count as internal assessment.' },
    { id: 'ib', name: 'International Baccalaureate', short: 'IB', category: 'international', states: [], classes: 'PYP, MYP, DP', exams: 'MYP eAssessment, Diploma exams', scheme: 'ib7', passPct: 50, attendancePct: 85, internal: 25, aliases: ['ib'], note: 'Diploma needs 24 points overall, with further conditions.' },
    { id: 'caie', name: 'Cambridge Assessment International Education', short: 'Cambridge', category: 'international', states: [], classes: 'Primary–A Level', exams: 'Checkpoint, IGCSE, AS & A Level', scheme: 'cam', passPct: 40, attendancePct: 85, internal: 0, aliases: ['igcse', 'cambridge', 'caie', 'cie'] },
    // state boards
    state('bseap', 'Board of Secondary Education, Andhra Pradesh (SSC)', 'BSEAP', ['Andhra Pradesh', 'Puducherry'], { scheme: 'gpa10', exams: 'SSC (Class 10); Intermediate by BIEAP' }),
    state('asseb', 'Assam State School Education Board (formerly SEBA and AHSEC)', 'ASSEB', ['Assam'], { passPct: 30, exams: 'HSLC (Class 10), HS (Class 12)', classes: '1–12', aliases: ['seba', 'ahsec'] }),
    state('bseb', 'Bihar School Examination Board', 'BSEB', ['Bihar'], { passPct: 33, classes: '1–12', exams: 'Matric (Class 10), Intermediate (Class 12)', note: 'Also 30% in each subject.' }),
    state('cgbse', 'Chhattisgarh Board of Secondary Education', 'CGBSE', ['Chhattisgarh'], { passPct: 33, classes: '1–12', exams: 'Class 10 and 12' }),
    state('gbshse', 'Goa Board of Secondary and Higher Secondary Education', 'GBSHSE', ['Goa'], { classes: '1–12', exams: 'SSC (Class 10), HSSC (Class 12)' }),
    state('gseb', 'Gujarat Secondary and Higher Secondary Education Board', 'GSEB', ['Gujarat', 'Dadra and Nagar Haveli and Daman and Diu'], { scheme: 'cbse8', passPct: 33, classes: '1–12', exams: 'SSC (Class 10), HSC (Class 12)', internal: 20 }),
    state('bseh', 'Board of School Education Haryana', 'BSEH', ['Haryana'], { passPct: 33, classes: '1–12', exams: 'Class 10 and 12' }),
    state('hpbose', 'Himachal Pradesh Board of School Education', 'HPBOSE', ['Himachal Pradesh'], { passPct: 33, classes: '1–12', exams: 'Class 10 and 12' }),
    state('jac', 'Jharkhand Academic Council', 'JAC', ['Jharkhand'], { passPct: 33, classes: '1–12', exams: 'Matric (Class 10), Intermediate (Class 12)' }),
    state('kseab', 'Karnataka School Examination and Assessment Board', 'KSEAB', ['Karnataka'], { scheme: 'six', passPct: 35, classes: '1–12', exams: 'SSLC (Class 10), II PUC (Class 12)', aliases: ['ksseb', 'sslc karnataka'] }),
    state('kbpe', 'Kerala Board of Public Examinations (SSLC) and DHSE', 'Kerala SSLC', ['Kerala', 'Lakshadweep'], { scheme: 'nine', passPct: 30, classes: '1–12', exams: 'SSLC (Class 10), Higher Secondary (Class 12)', aliases: ['kerala'] }),
    state('mpbse', 'Board of Secondary Education, Madhya Pradesh', 'MPBSE', ['Madhya Pradesh'], { passPct: 33, classes: '1–12', exams: 'Class 10 and 12' }),
    state('msbshse', 'Maharashtra State Board of Secondary and Higher Secondary Education', 'MSBSHSE', ['Maharashtra'], { passPct: 35, classes: '1–12', exams: 'SSC (Class 10), HSC (Class 12)', aliases: ['maharashtra board', 'msbshse'] }),
    state('bosem', 'Board of Secondary Education, Manipur', 'BOSEM', ['Manipur'], { passPct: 33, exams: 'HSLC (Class 10); Class 12 by COHSEM' }),
    state('mbose', 'Meghalaya Board of School Education', 'MBOSE', ['Meghalaya'], { passPct: 30, classes: '1–12', exams: 'SSLC (Class 10), HSSLC (Class 12)' }),
    state('mbse', 'Mizoram Board of School Education', 'MBSE', ['Mizoram'], { passPct: 33, classes: '1–12', exams: 'HSLC (Class 10), HSSLC (Class 12)' }),
    state('nbse', 'Nagaland Board of School Education', 'NBSE', ['Nagaland'], { passPct: 33, classes: '1–12', exams: 'HSLC (Class 10), HSSLC (Class 12)' }),
    state('bseo', 'Board of Secondary Education, Odisha', 'BSE Odisha', ['Odisha'], { passPct: 33, exams: 'HSC (Class 10); Class 12 by CHSE Odisha' }),
    state('pseb', 'Punjab School Education Board', 'PSEB', ['Punjab', 'Chandigarh'], { passPct: 33, classes: '1–12', exams: 'Class 10 and 12' }),
    state('rbse', 'Board of Secondary Education, Rajasthan', 'RBSE', ['Rajasthan'], { passPct: 33, classes: '1–12', exams: 'Class 10 and 12' }),
    state('tnbse', 'Tamil Nadu State Board (Directorate of Government Examinations)', 'TN State Board', ['Tamil Nadu', 'Puducherry'], { passPct: 35, classes: '1–12', exams: 'SSLC (Class 10), HSC (Class 11 and 12)', aliases: ['samacheer', 'tn board'] }),
    state('bsets', 'Board of Secondary Education, Telangana (SSC)', 'BSE Telangana', ['Telangana'], { scheme: 'gpa10', exams: 'SSC (Class 10); Intermediate by TSBIE', aliases: ['tsbse'] }),
    state('tbse', 'Tripura Board of Secondary Education', 'TBSE', ['Tripura'], { passPct: 30, classes: '1–12', exams: 'Madhyamik (Class 10), HS (Class 12)' }),
    state('upmsp', 'Uttar Pradesh Madhyamik Shiksha Parishad (UP Board)', 'UP Board', ['Uttar Pradesh'], { passPct: 33, classes: '1–12', exams: 'High School (Class 10), Intermediate (Class 12)', aliases: ['up board'] }),
    state('ubse', 'Uttarakhand Board of School Education', 'UBSE', ['Uttarakhand'], { passPct: 33, classes: '1–12', exams: 'High School (Class 10), Intermediate (Class 12)' }),
    state('wbbse', 'West Bengal Board of Secondary Education (Madhyamik)', 'WBBSE', ['West Bengal'], { scheme: 'wb', passPct: 25, exams: 'Madhyamik (Class 10); Class 12 by WBCHSE', note: 'Check the current minimum per subject.' }),
    state('jkbose', 'Jammu and Kashmir Board of School Education', 'JKBOSE', ['Jammu and Kashmir', 'Ladakh'], { passPct: 33, classes: '1–12', exams: 'Class 10 and 12' }),
    state('dbse', 'Delhi Board of School Education', 'DBSE', ['Delhi'], { scheme: 'cbse8', passPct: 33, classes: 'KG–12', exams: 'Competency-based assessment', note: 'Used by selected Delhi government schools; most Delhi schools follow CBSE.' }),
    // open schooling (state)
    { id: 'sos-state', name: 'State Open School (e.g. RSOS, MPSOS, KSOU)', short: 'State Open School', category: 'open', states: [], classes: 'Secondary, Sr. secondary', exams: 'Public exams twice a year', scheme: 'division', passPct: 33, attendancePct: 0, internal: 20 },
    // Sanskrit and madrasa boards
    state('upmsss', 'Uttar Pradesh Madhyamik Sanskrit Shiksha Parishad', 'UP Sanskrit Board', ['Uttar Pradesh'], { category: 'sanskrit', passPct: 33, exams: 'Purva Madhyama (Class 10), Uttar Madhyama (Class 12)', classes: '6–12' }),
    state('bsssb', 'Bihar Sanskrit Shiksha Board', 'Bihar Sanskrit Board', ['Bihar'], { category: 'sanskrit', passPct: 33, exams: 'Madhyama (Class 10)', classes: '1–10' }),
    state('bsmeb', 'Bihar State Madrasa Education Board', 'Bihar Madrasa Board', ['Bihar'], { category: 'madrasa', passPct: 33, exams: 'Wastania, Fauquania (Class 10)', classes: '1–12' }),
    state('wbbme', 'West Bengal Board of Madrasah Education', 'WBBME', ['West Bengal'], { category: 'madrasa', scheme: 'wb', passPct: 25, exams: 'High Madrasah (Class 10), Alim, Fazil' }),
    state('upbme', 'Uttar Pradesh Board of Madrasa Education', 'UP Madrasa Board', ['Uttar Pradesh'], { category: 'madrasa', passPct: 33, exams: 'Munshi/Maulvi (secondary), Alim (sr. secondary)' }),
    state('asmb', 'Assam State Madrassa Board (merged into ASSEB)', 'Assam Madrassa', ['Assam'], { category: 'madrasa', passPct: 30, exams: 'High Madrassa (Class 10)' }),
    { id: 'other', name: 'Other / not listed', short: 'Other', category: 'other', states: [], classes: '—', exams: 'School-defined', scheme: 'division', passPct: 33, attendancePct: 75, internal: 20, aliases: ['other'] },
];
/** States that have no board of their own and mostly follow CBSE. */
export const CBSE_STATES = ['Arunachal Pradesh', 'Sikkim', 'Andaman and Nicobar Islands', 'Chandigarh', 'Delhi', 'Ladakh', 'Lakshadweep'];
export const CATEGORY_LABEL = { national: 'National boards', international: 'International curricula', state: 'State boards', open: 'Open schooling', sanskrit: 'Sanskrit boards', madrasa: 'Madrasa boards', other: 'Other' };
/** Finds a board by id, short name or alias (older schools store "CBSE", "CISCE", "KSEAB"). */
export function boardById(idOrName) {
    const k = (idOrName || '').trim().toLowerCase();
    return BOARDS.find(b => b.id === k || b.short.toLowerCase() === k || b.aliases?.includes(k) || b.name.toLowerCase() === k) ?? BOARDS[0];
}
export const schemeById = (id) => SCHEMES.find(s => s.id === id) ?? SCHEMES[0];
/** Boards offered first for a state: its own boards, then national and international ones. */
export function boardsForState(st) {
    const own = BOARDS.filter(b => b.states.includes(st));
    const groups = [];
    if (own.length)
        groups.push({ label: `Boards in ${st}`, boards: own });
    ['national', 'international', 'open', 'other'].forEach(c => groups.push({ label: CATEGORY_LABEL[c], boards: BOARDS.filter(b => b.category === c && !own.includes(b)) }));
    const rest = BOARDS.filter(b => !groups.some(g => g.boards.includes(b)));
    groups.push({ label: 'Other states’ boards', boards: rest });
    return groups.filter(g => g.boards.length);
}
/** <option>s grouped by category, with the given state's boards first. */
export function boardOptions(selected, st = '') {
    const cur = boardById(selected).id;
    const esc = (s) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    return boardsForState(st).map(g => `<optgroup label="${esc(g.label)}">${g.boards.map(b => `<option value="${b.id}" ${b.id === cur ? 'selected' : ''}>${esc(b.short)} — ${esc(b.name)}</option>`).join('')}</optgroup>`).join('');
}
/** Grade for a percentage under a scheme. */
export function gradeIn(scheme, pct) { return scheme.bands.find(b => pct >= b.min) ?? scheme.bands[scheme.bands.length - 1]; }
