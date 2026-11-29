import { S, SCHOOL, AY, todayISO } from '../store.js';
import { B, checkStudents, checkStaff, CERT_LABEL } from '../ops.js';
import { ui, icon, esc, chip, card, pageHead, tabs, toast, toastEvent, rerender, downloadCSV, fdateY, monthName } from '../ui.js';
import { csvObjects } from './docs.js';
import { packExportsCards } from './packui.js';
const STUDENT_COLS = {
    name: ['student name', 'full name'], gender: ['sex'], dob: ['date of birth', 'birth date'], class: ['grade', 'standard'], section: ['div', 'division'], roll: ['roll no', 'roll number'],
    admissionNo: ['admission no', 'admission number', 'adm no'], guardianName: ['father name', 'parent name', 'guardian'], relation: [], phone: ['mobile', 'guardian mobile', 'parent mobile', 'contact'],
    motherName: ["mother's name", 'mother'], apaar: ['apaar id'], pen: ['pen no'], bloodGroup: ['blood'], category: ['caste category', 'social category'], motherTongue: ['mother tongue', 'language'],
    address: ['address line', 'house', 'street', 'residential address', 'address 1'], area: ['locality', 'address 2', 'area / locality'], city: ['town', 'village', 'district'], state: [], pin: ['pin code', 'pincode', 'postal code', 'zip'],
};
const STAFF_COLS = {
    name: ['staff name', 'full name'], designation: ['post', 'title'], department: ['dept'], type: ['staff type'], subjects: ['subjects taught'], basic: ['basic pay', 'basic salary'],
    phone: ['mobile', 'contact'], role: ['access role'], classTeacherOf: ['class teacher of', 'class teacher'],
};
const TEMPLATE = {
    students: [Object.keys(STUDENT_COLS), ['Ananya Rao', 'F', '2019-05-14', 'LKG', 'A', '', '', 'Suresh Rao', 'Father', '9876543210', 'Kavitha Rao', '', '', 'O+', 'General', 'Kannada', '#12, 4th Cross, Vinayaka Layout', 'Bidadi', 'Ramanagara', 'Karnataka', '562109']],
    staff: [Object.keys(STAFF_COLS), ['Meena Shetty', 'PRT English', 'Languages', 'Teaching', 'English', '28000', '9876500001', 'Class Teacher', 'LKG-A']],
};
/** Import screen. `only` fixes it to one kind (the School portal's Students → Bulk import shows students only). */
export function dataImport(only) {
    const t = only || ui.impTab || 'students';
    const p = ui.impPreview;
    return `${only ? '' : pageHead('Data import', 'Bring a school’s existing students and staff in from a spreadsheet. Files are checked row by row first; nothing is saved until every row is valid.', tabs('impTab', [['students', 'Students'], ['staff', 'Staff']], t))}
  ${card(`${icon('install', 16)} 1 · Prepare the file`, `<p class="small muted" style="margin:0 0 12px">Save your spreadsheet as CSV (UTF-8). Column names are matched loosely, so “Father name” or “Guardian” both work. ${t === 'students' ? 'Classes must exist in Classes & sections (LKG, Class 5, 8…); siblings are linked by the guardian’s mobile number.' : 'Roles must exist in Roles & access; class-teacher sections must exist.'}</p>
    <div class="row wrap"><button class="btn sm" data-act="impTemplate" data-k="${t}">${icon('download', 14)} Download template</button>${t === 'students' ? `<span class="tiny faint">or</span><button class="btn sm" data-act="stuEnrol">${icon('plus', 14)} Enrol one student with a form</button>` : ''}</div>`)}
  ${card(`${icon('file', 16)} 2 · Check the file`, `<div class="stack"><label class="btn" style="width:max-content">${icon('file', 16)} Choose CSV file<input type="file" accept=".csv,text/csv" data-change="impFile" data-k="${t}" hidden></label>
    ${t === 'students' ? `<label class="check-row"><input type="checkbox" class="check" id="impSections" ${ui.impSections !== false ? 'checked' : ''} data-change="impOpt" data-k="impSections"> Create missing sections (e.g. LKG-A) automatically</label>
    <label class="check-row"><input type="checkbox" class="check" id="impFees" ${ui.impFees !== false ? 'checked' : ''} data-change="impOpt" data-k="impFees"> Raise fees from the fee structure for the remaining quarters</label>` : ''}</div>`)}
  ${p && p.kind === t ? card(`${icon('checkCircle', 16)} 3 · Review and import`, `
    <div class="row wrap" style="margin-bottom:12px">${chip(`${p.count} row(s)`)}${p.errors.length ? chip(`${p.errors.length} problem(s)`, 'bad') : chip('All rows valid', 'ok')}${p.newSections.length ? chip(`New sections: ${p.newSections.join(', ')}`, 'info') : ''}${p.unknown.length ? chip(`Ignored columns: ${p.unknown.join(', ')}`, 'warn') : ''}</div>
    ${p.errors.length ? `<div class="table-wrap"><table class="table"><thead><tr><th class="num">Row</th><th>Problem</th></tr></thead><tbody>${p.errors.slice(0, 50).map(e => `<tr><td class="num">${e.row}</td><td class="small">${esc(e.message)}</td></tr>`).join('')}</tbody></table></div><p class="tiny faint">Fix these rows in the spreadsheet and choose the file again.</p>`
        : `<div class="table-wrap"><table class="table"><tbody>${p.sample.map(r => `<tr>${r.map(c => `<td class="small">${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>${p.count > p.sample.length ? `<p class="tiny faint">…and ${p.count - p.sample.length} more.</p>` : ''}
      <div class="row" style="margin-top:12px"><button class="btn primary" data-act="impRun" data-k="${t}">${icon('check', 16)} Import ${p.count} ${t}</button><button class="btn ghost" data-act="impClear">Cancel</button></div>`}`) : ''}`;
}
let pending = null;
function preview(kind, text) {
    if (kind === 'students') {
        const { rows, unknown } = csvObjects(text, STUDENT_COLS);
        const { report, newSections } = checkStudents(rows, { createSections: ui.impSections !== false });
        pending = { kind, rows };
        ui.impPreview = { kind, count: rows.length, errors: report.errors, unknown, newSections: newSections.map(n => `${S.classes.find(c => c.id === n.classId)?.name} ${n.letter}`), sample: rows.slice(0, 8).map(r => [r.name, r.gender, r.dob, `${r.class} ${r.section}`, r.guardianName, r.phone]) };
    }
    else {
        const { rows, unknown } = csvObjects(text, STAFF_COLS);
        const { report } = checkStaff(rows);
        pending = { kind, rows };
        ui.impPreview = { kind, count: rows.length, errors: report.errors, unknown, newSections: [], sample: rows.slice(0, 8).map(r => [r.name, r.designation, r.role, r.phone, r.classTeacherOf || '']) };
    }
    rerender();
}
// ---------- government exports ----------
export function exports() {
    const locked = Object.entries(S.payroll).filter(([, p]) => p.status === 'locked').map(([m]) => m).sort().reverse();
    const items = [
        ['ecr', 'EPFO ECR file (PF)', 'Electronic Challan-cum-Return text file for the EPFO unified portal, from a locked payroll.', locked.length ? `<select class="input sm" style="width:auto" id="exPayMonth">${locked.map(m => `<option value="${m}">${monthName(m)}</option>`).join('')}</select>` : '<span class="tiny faint">Lock a payroll first</span>'],
        ['esi', 'ESI contributions', 'Employees under the ESI wage ceiling with employee (0.75%) and employer (3.25%) shares.', locked.length ? '<span class="tiny faint">Uses the month chosen above</span>' : ''],
        ['certs', 'Certificates & TC register', 'Every certificate issued, with numbers and verification codes.', ''],
    ];
    return `${pageHead('Government exports', `Files for the board portals, UDISE+, EPFO and ESIC · ${esc(SCHOOL.name)} · AY ${AY}`)}
  <h3 class="section-title">Board and UDISE+ files</h3>
  <p class="small muted" style="margin:0 0 10px">Formats come from your board packs and are checked row by row before download, so the portal accepts the file first time.</p>
  <div class="grid g2">${packExportsCards()}</div>
  <h3 class="section-title">Payroll and certificates</h3>
  <div class="grid g2">${items.map(([k, t, d, extra]) => `<section class="card stack"><div><b>${t}</b><p class="small muted" style="margin:4px 0 0">${d}</p></div><div class="row wrap">${extra}<button class="btn sm primary" data-act="exRun" data-k="${k}" ${k === 'ecr' || k === 'esi' ? (locked.length ? '' : 'disabled') : ''}>${icon('download', 14)} Download</button></div></section>`).join('')}</div>
  <div class="notice">${icon('info', 16)}<div>Check each file against the portal’s current template before uploading; portals change formats from time to time. The ECR follows the EPFO text format (<code>#~#</code> separated).</div></div>`;
}
function runExport(k) {
    const stamp = todayISO();
    const month = document.getElementById('exPayMonth')?.value || '';
    const run = S.payroll[month];
    if (k === 'ecr') {
        if (!run)
            return toast('Choose a locked payroll month.', 'bad');
        // EPFO ECR 2.0 text: UAN, name, gross, EPF/EPS/EDLI wages, EE share, EPS share, EPF-EPS difference, NCP days, refunds
        const lines = Object.values(run.slips).map(x => {
            const st = S.staff.find(s => s.id === x.staffId);
            const w = x.pfWage ?? Math.min(x.earnings.Basic + x.earnings.DA, 15000);
            const ee = x.deductions['Provident fund'] ?? x.deductions['Provident fund (12%)'] ?? 0;
            const eps = x.employer?.EPS ?? Math.round(Math.min(w, 15000) * 0.0833);
            const epf = x.employer?.EPF ?? ee - eps;
            return [st?.uan ?? '', (st?.name ?? '').toUpperCase(), x.gross, w, Math.min(w, 15000), Math.min(w, 15000), ee, eps, epf, Math.round(x.lop), 0].join('#~#');
        });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/plain' }));
        a.download = `ECR-${month}.txt`;
        a.click();
        return;
    }
    if (k === 'esi') {
        if (!run)
            return toast('Choose a locked payroll month.', 'bad');
        return downloadCSV(`esi-${month}.csv`, [['Employee', 'Days paid', 'Gross wages', 'Employee share (0.75%)', 'Employer share (3.25%)'],
            ...Object.values(run.slips).filter(x => (x.deductions.ESI ?? 0) > 0).map(x => [S.staff.find(s => s.id === x.staffId)?.name ?? '', x.paid, x.gross, x.deductions.ESI, x.employer?.ESI ?? Math.ceil(x.gross * 0.0325)])]);
    }
    if (k === 'certs')
        return downloadCSV(`certificates-${stamp}.csv`, [['Number', 'Certificate', 'Student', 'Class', 'Purpose', 'Status', 'Issued on', 'Verification code'],
            ...(S.certificates || []).map(c => { const s = S.students.find(x => x.id === c.sid); return [c.no, CERT_LABEL[c.kind], s?.name ?? '', s?.sec ?? '', c.purpose, c.status, c.issuedAt ? fdateY(new Date(c.issuedAt).toISOString().slice(0, 10)) : '', c.status === 'issued' ? c.code : '']; })]);
}
export const admin2Actions = {
    impTemplate: (d) => downloadCSV(`vidya-${d.k}-template.csv`, TEMPLATE[d.k]),
    impOpt: (d, el) => { if (d.k)
        ui[d.k] = el.checked; if (pending && ui.impPreview) { /* re-check with the new option */
        ui.impPreview = undefined;
    } rerender(); },
    impFile: async (d, el) => {
        const f = el.files?.[0];
        if (!f)
            return;
        if (f.size > 5 * 1024 * 1024)
            return toast('That file is over 5 MB.', 'bad');
        preview(d.k, await f.text());
    },
    impClear: () => { pending = null; ui.impPreview = undefined; rerender(); },
    impRun: (d) => {
        if (!pending || pending.kind !== d.k)
            return toast('Choose the file again.', 'bad');
        const r = d.k === 'students' ? B.importStudents(pending.rows, { createSections: ui.impSections !== false, fees: ui.impFees !== false }) : B.importStaff(pending.rows);
        if (r.errors.length) {
            ui.impPreview = { ...ui.impPreview, errors: r.errors };
            rerender();
            return;
        }
        pending = null;
        ui.impPreview = undefined;
        toastEvent(r.ev);
        rerender();
    },
    exRun: (d) => runExport(d.k || ''),
};
