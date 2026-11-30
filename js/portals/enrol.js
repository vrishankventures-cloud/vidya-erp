import { S, SCHOOL, todayISO, studentsOf, classOfSection, classTeacherOf } from '../store.js';
import { B } from '../ops.js';
import { ui, icon, esc, inr, openModal, closeModal, modalHead, toast, toastEvent, rerender } from '../ui.js';
import { studentIdCard } from './shared.js';
import { server } from '../api.js';
import { enrolEstimate } from './feeui.js';
const field = (label, input, full = false) => `<label class="field${full ? ' full' : ''}">${label}${input}</label>`;
const text = (name, opts = {}) => `<input class="input" name="${name}" type="${opts.type ?? 'text'}" ${opts.req ? 'required' : ''} ${opts.ph ? `placeholder="${esc(opts.ph)}"` : ''} value="${esc(opts.v ?? '')}" ${opts.extra ?? ''}>`;
const select = (name, options, v = '') => `<select class="input" name="${name}">${options.map(([val, label]) => `<option value="${esc(val)}" ${val === v ? 'selected' : ''}>${esc(label)}</option>`).join('')}</select>`;
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
/** Every class from Pre-Nursery up, with its sections and seats left. A class with no section,
 *  or whose sections are all full, offers "new section" — it is created when the student is enrolled. */
function sectionOptions(selected = '') {
    return S.classes.slice().sort((a, b) => a.level - b.level).map(c => {
        const secs = c.sections.map(sec => {
            const left = sec.capacity - studentsOf(sec.id).length;
            const ct = classTeacherOf(sec.id);
            return { html: `<option value="${sec.id}" ${sec.id === selected ? 'selected' : ''} ${left <= 0 ? 'disabled' : ''}>${esc(c.name)} – ${esc(sec.name)} · ${left > 0 ? `${left} seat(s) left` : 'full'}${ct ? ` · ${esc(ct.name)}` : ''}</option>`, left };
        });
        const letter = LETTERS.split('').find(l => !c.sections.some(x => x.name === l));
        const offerNew = letter && secs.every(x => x.left <= 0);
        const nv = `new:${c.id}:${letter}`;
        const add = offerNew ? `<option value="${nv}" ${nv === selected ? 'selected' : ''}>${esc(c.name)} – ${letter} · new section (${c.sections.length ? 'others are full' : 'first section'})</option>` : '';
        return `<optgroup label="${esc(c.name)} · tuition ${inr(c.tuition)} a quarter">${secs.map(x => x.html).join('')}${add}</optgroup>`;
    }).join('');
}
export function enrolModal(prefill = {}) {
    if (!S.classes.length) {
        toast('Add classes first in Admin → Classes & sections.', 'bad', 6000);
        return;
    }
    const v = (k) => prefill[k] ?? '';
    openModal(`${modalHead('Enrol a student', `${esc(SCHOOL.name)} · the admission number is given automatically if left blank`)}
  <form class="stack" data-form="stuEnrolSave" autocomplete="off">
    <h4 class="small muted" style="margin:0">STUDENT</h4>
    <div class="form-grid">
      ${field('Full name', text('name', { req: true, ph: 'e.g. Ananya Rao', v: v('name'), extra: 'autofocus maxlength="80"' }), true)}
      ${field('Gender', select('gender', [['F', 'Female'], ['M', 'Male']], v('gender') || 'F'))}
      ${field('Date of birth', text('dob', { req: true, type: 'date', v: v('dob'), extra: `max="${todayISO()}"` }))}
      ${field('Class and section', `<select class="input" name="sec" required data-change="enrolEst"><option value="">Choose…</option>${sectionOptions(v('sec'))}</select>`, true)}
      ${field('Admission number (optional)', text('admissionNo', { ph: `${SCHOOL.code}/${todayISO().slice(0, 4)}/…`, v: v('admissionNo') }))}
      ${field('Roll number (optional)', text('roll', { type: 'number', ph: 'Next in section', v: v('roll'), extra: 'min="1" max="200"' }))}
    </div>
    <h4 class="small muted" style="margin:8px 0 0">PARENT / GUARDIAN</h4>
    <div class="form-grid">
      ${field('Guardian name', text('guardianName', { req: true, ph: 'e.g. Suresh Rao', v: v('guardianName') }))}
      ${field('Relation', select('relation', [['Father', 'Father'], ['Mother', 'Mother'], ['Guardian', 'Guardian']], v('relation') || 'Father'))}
      ${field('Guardian mobile', text('phone', { req: true, type: 'tel', ph: '10-digit mobile', v: v('phone'), extra: 'inputmode="numeric" maxlength="14"' }))}
      ${field('Mother’s name', text('motherName', { v: v('motherName') }))}
    </div>
    <p class="tiny faint" style="margin:0">A brother or sister already in the school is linked automatically by the guardian mobile, so the parent sees both children.</p>
    <h4 class="small muted" style="margin:8px 0 0">ADDRESS</h4>
    <div class="form-grid">
      ${field('House / flat no. and street', text('address', { req: true, ph: 'e.g. #12, 4th Cross, Vinayaka Layout', v: v('address'), extra: 'maxlength="160"' }), true)}
      ${field('Area / locality', text('area', { ph: 'e.g. Near bus stand', v: v('area'), extra: 'maxlength="80"' }))}
      ${field('City / town', text('city', { req: true, ph: 'e.g. Bidadi', v: v('city') || SCHOOL.city, extra: 'maxlength="60"' }))}
      ${field('State', text('state', { v: v('state') || SCHOOL.state || '', extra: 'maxlength="40"' }))}
      ${field('PIN code', text('pin', { req: true, ph: '6 digits', v: v('pin'), extra: 'inputmode="numeric" pattern="[1-9][0-9]{5}" maxlength="6" title="6-digit PIN code"' }))}
    </div>
    <details><summary class="small" style="cursor:pointer">More details (optional)</summary><div class="form-grid" style="margin-top:12px">
      ${field('Blood group', select('bloodGroup', ['', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map(x => [x, x || '—']), v('bloodGroup')))}
      ${field('Category', select('category', ['General', 'OBC', 'SC', 'ST', 'EWS'].map(x => [x, x]), v('category') || 'General'))}
      ${field('Mother tongue', text('motherTongue', { ph: 'e.g. Kannada', v: v('motherTongue') }))}
      ${field('APAAR ID', text('apaar', { ph: '12 digits', v: v('apaar'), extra: 'inputmode="numeric"' }))}
      ${field('PEN', text('pen', { v: v('pen') }))}
    </div></details>
    <label class="check-row"><input type="checkbox" class="check" name="fees" value="1" checked> Raise fees as set in the fee structure (admission and one-time fees, and the instalments still to come)</label>
    <p class="tiny faint" id="enrolEst" style="margin:-8px 0 0 28px">${enrolEstimate(v('sec'))}</p>
    <div class="modal-foot"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn" name="again" value="1">Save and add another</button><button class="btn primary">${icon('check', 16)} Enrol student</button></div>
  </form>`, 'wide');
}
function rowFrom(fd) {
    let cls, letter;
    if (fd.sec?.startsWith('new:')) {
        const [, id, l] = fd.sec.split(':');
        const c = S.classes.find(x => x.id === id);
        if (!c)
            return null;
        cls = c.name;
        letter = l;
    }
    else {
        const c = classOfSection(fd.sec);
        const sec = c?.sections.find(x => x.id === fd.sec);
        if (!c || !sec)
            return null;
        cls = c.name;
        letter = sec.name;
    }
    return {
        name: fd.name, gender: fd.gender, dob: fd.dob, class: cls, section: letter, roll: fd.roll, admissionNo: fd.admissionNo,
        guardianName: fd.guardianName, relation: fd.relation, phone: fd.phone, motherName: fd.motherName, apaar: fd.apaar, pen: fd.pen,
        bloodGroup: fd.bloodGroup, category: fd.category, motherTongue: fd.motherTongue,
        address: fd.address, area: fd.area, city: fd.city, state: fd.state, pin: fd.pin,
    };
}
export const enrolActions = {
    stuEnrol: () => enrolModal(),
    enrolEst: (_d, el) => { const p = document.getElementById('enrolEst'); if (p)
        p.innerHTML = enrolEstimate(el.value); },
    stuEnrolSave: (fd, _f, e) => {
        const row = rowFrom(fd);
        if (!row)
            return toast('Choose a class and section.', 'bad');
        const again = e?.submitter?.name === 'again';
        const r = B.enrolStudent(row, { fees: fd.fees === '1' });
        if (r.error)
            return toast(esc(r.error), 'bad', 6000);
        closeModal();
        toastEvent(r.ev);
        const sec = S.students.find(x => x.id === r.sid)?.sec ?? fd.sec;
        if (again)
            enrolModal({ sec, relation: fd.relation, city: fd.city, state: fd.state }); // same class, ready for the next child
        else {
            ui.stuTab = 'list';
            ui.stuSec = sec;
            rerender();
            const ns = S.students.find(x => x.id === r.sid);
            if (ns)
                studentIdCard(ns);
        }
        if (server.on)
            setTimeout(() => toast(`<strong>Next:</strong> create the parent’s login in Admin → Users & logins.`, 'info', 6000), 1500);
    },
};
