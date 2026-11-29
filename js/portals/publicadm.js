import { S, SCHOOL, todayISO } from '../store.js';
import { AD, DOC_KINDS } from '../admissions.js';
import { api, server, errMsg } from '../api.js';
import { icon, esc, fdate } from '../ui.js';
import { formToApp } from './admui.js';
const shell = (body) => `<div class="login"><div class="login-card stack" style="max-width:560px">${body}</div></div>`;
const opt = (v, l, sel = false) => `<option value="${esc(v)}" ${sel ? 'selected' : ''}>${esc(l)}</option>`;
const fdObj = (f) => Object.fromEntries(new FormData(f).entries());
/** Runs a domain action as the "Online form" user in the on-device demo. */
function asPublic(fn) {
    const prev = S.session;
    S.session = { portal: 'admin', at: Date.now(), userId: 'usr_public' };
    try {
        return fn();
    }
    finally {
        S.session = prev;
    }
}
export async function renderApply(root, school) {
    root.innerHTML = shell('<p class="muted">Loading…</p>');
    let info;
    try {
        info = server.on ? await api(`/api/public/${encodeURIComponent(school)}/admissions`)
            : school === SCHOOL.tenantId ? { school: SCHOOL.name, classes: S.classes.filter(c => c.sections.length).sort((a, b) => a.level - b.level).map(c => ({ id: c.id, name: c.name })), appFee: S.admissions?.appFee ?? 0, ageCutoff: S.admissions?.ageCutoff ?? '' }
                : Promise.reject(new Error('Admissions are not open online for this school.'));
    }
    catch (e) {
        root.innerHTML = shell(`<h1 style="margin:0">Not available</h1><p class="small muted">${esc(errMsg(e))}</p>`);
        return;
    }
    root.innerHTML = shell(`<span class="chip accent" style="width:max-content">${icon('door', 14)} Admissions ${esc(String(new Date().getFullYear()))}</span>
    <h1 style="margin:0">${esc(info.school)}</h1><p class="small muted" style="margin:0">Tell us about your child. You’ll get a link by SMS to track the application, fill in the form and upload documents.${info.ageCutoff ? ` Ages are counted on ${fdate(info.ageCutoff)}.` : ''}</p>
    <form class="stack" id="pubEnq"><div class="form-grid">
      <label class="field">Child’s name<input class="input" name="child" required></label><label class="field">Class<select class="input" name="cls">${info.classes.map(c => opt(c.id, c.name)).join('')}</select></label>
      <label class="field">Gender<select class="input" name="gender"><option value="">—</option>${opt('M', 'Boy')}${opt('F', 'Girl')}</select></label><label class="field">Date of birth<input class="input" type="date" name="dob" max="${todayISO()}"></label>
      <label class="field">Parent’s name<input class="input" name="parent" required></label><label class="field">Mobile<input class="input" name="phone" inputmode="tel" required></label>
      <label class="field full">Email (optional)<input class="input" type="email" name="email"></label>
      <input name="website" tabindex="-1" autocomplete="off" style="position:absolute;left:-9999px" aria-hidden="true"></div>
      <p class="tiny faint" style="margin:0">We use these details only for this admission. By sending, you agree to be contacted by the school about it.</p>
      <button class="btn primary">Send enquiry</button><div id="pubMsg"></div></form>`);
    root.querySelector('#pubEnq').addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const fd = fdObj(ev.target);
        const msg = root.querySelector('#pubMsg');
        try {
            let token;
            if (server.on)
                token = (await api(`/api/public/${encodeURIComponent(school)}/enquiry`, fd)).token;
            else {
                const r = asPublic(() => AD.capture({ child: fd.child, parent: fd.parent, phone: fd.phone, cls: fd.cls, source: 'Website', gender: (fd.gender || undefined), dob: fd.dob || undefined, email: fd.email || undefined }));
                if (r.error)
                    throw new Error(r.error);
                token = r.token;
            }
            if (token)
                location.hash = `#/track/${school}/${token}`;
            else
                msg.innerHTML = '<p class="small">Thank you — the school will call you.</p>';
        }
        catch (e) {
            msg.innerHTML = `<p class="small bad-t">${esc(errMsg(e))}</p>`;
        }
    });
}
function localTrack(school, token) {
    if (school !== SCHOOL.tenantId)
        throw new Error('This link is not valid.');
    const e = S.enquiries.find(x => x.token === token);
    if (!e)
        throw new Error('This link is not valid.');
    const cls = S.classes.find(k => k.id === e.cls || String(k.level) === e.cls);
    const fee = S.admissions?.appFee ?? 0;
    const next = e.status && e.status !== 'open' ? '' : e.stage === 'Enquiry' ? 'Fill in the application form' : e.stage === 'Applied' ? (fee && !e.appFee ? `Pay the application fee (₹${fee}) at the school counter` : 'Upload the birth certificate and photo; the school will schedule an interaction')
        : e.stage === 'Test' ? `Interaction on ${e.test?.date} at ${e.test?.time}` : e.stage === 'Offer' ? `Accept the offer by ${e.offer?.deadline}` : e.stage === 'Accepted' ? 'Visit the school with original documents to complete admission' : 'Admitted';
    return { school: SCHOOL.name, child: e.child, className: cls?.name ?? e.cls, stage: e.stage, status: e.status, appNo: e.appNo ?? '', appFee: fee, feePaid: !!e.appFee, test: e.test ?? null, offer: e.offer ?? null, waitRank: e.waitRank ?? null, next,
        docs: (e.docs ?? []).map(d => ({ id: d.id, kind: d.kind, name: d.name, status: d.status, note: d.note ?? '' })), form: e.app ? { ...e.app, gender: e.gender, dob: e.dob } : { gender: e.gender, dob: e.dob, guardians: [{ name: e.parent, relation: 'Father', phone: e.phone }] } };
}
const STEPS = ['Enquiry', 'Applied', 'Test', 'Offer', 'Accepted', 'Admitted'];
export async function renderTrack(root, school, token) {
    const base = `/api/public/track/${encodeURIComponent(school)}/${encodeURIComponent(token)}`;
    const id = () => S.enquiries.find(x => x.token === token)?.id ?? '';
    const call = async (path, body, local) => {
        if (server.on)
            return api(base + path, body);
        const r = asPublic(local);
        if (r.error)
            throw new Error(r.error);
        return localTrack(school, token);
    };
    let t;
    try {
        t = server.on ? await api(base) : localTrack(school, token);
    }
    catch (e) {
        root.innerHTML = shell(`<h1 style="margin:0">Link not valid</h1><p class="small muted">${esc(errMsg(e))}</p>`);
        return;
    }
    const draw = (t, flash = '') => {
        const at = STEPS.indexOf(t.stage);
        const closed = t.status && !['open', 'waitlisted'].includes(t.status);
        const f = t.form;
        const g = f.guardians ?? [];
        const editable = !closed && (t.stage === 'Enquiry' || t.stage === 'Applied');
        const gRow = (i) => `<label class="field">Parent / guardian ${i + 1}<input class="input" name="g${i}n" value="${esc(g[i]?.name ?? '')}" ${i ? '' : 'required'}></label><label class="field">Relation<select class="input" name="g${i}r">${['Father', 'Mother', 'Guardian', 'Grandparent'].map(r => opt(r, r, r === (g[i]?.relation ?? (i ? 'Mother' : 'Father')))).join('')}</select></label><label class="field full">Mobile<input class="input" name="g${i}p" inputmode="tel" value="${esc(g[i]?.phone ?? '')}"></label>`;
        root.innerHTML = shell(`<span class="chip accent" style="width:max-content">${icon('door', 14)} ${esc(t.school)}</span>
      <h1 style="margin:0">${esc(t.child)}</h1><p class="small muted" style="margin:0">${esc(t.className)}${t.appNo ? ` · ${esc(t.appNo)}` : ''}</p>
      ${flash ? `<div class="notice">${icon('check', 16)}<div class="small">${esc(flash)}</div></div>` : ''}
      <div class="row wrap" style="gap:4px">${STEPS.map((s, i) => `<span class="chip ${i < at ? 'ok' : i === at ? 'accent' : ''}">${esc(s === 'Test' ? 'Interaction' : s)}</span>`).join('')}</div>
      ${closed ? `<div class="notice">${icon('alert', 16)}<div class="small">This application is <b>${esc(t.status)}</b>. Contact the school office if you have questions.</div></div>`
            : t.status === 'waitlisted' ? `<div class="notice">${icon('clock', 16)}<div class="small">Waitlist number <b>${t.waitRank}</b>. We’ll message you when a seat opens.</div></div>`
                : t.next ? `<div class="notice">${icon('info', 16)}<div class="small"><b>Next:</b> ${esc(t.next)}</div></div>` : ''}
      ${t.stage === 'Offer' && !closed ? `<div class="stack"><p class="small" style="margin:0">A seat is offered in ${esc(t.className)}. Please accept by <b>${fdate(t.offer?.deadline ?? '')}</b>.</p><button class="btn primary" id="pubAccept">Accept the offer</button></div>` : ''}
      ${editable ? `<details ${t.stage === 'Enquiry' ? 'open' : ''}><summary class="small"><b>Application form</b></summary><form class="stack" id="pubApply" style="margin-top:10px"><div class="form-grid">
        <label class="field">Gender<select class="input" name="gender">${opt('M', 'Boy', f.gender === 'M')}${opt('F', 'Girl', f.gender === 'F')}</select></label><label class="field">Date of birth<input class="input" type="date" name="dob" value="${esc(String(f.dob ?? ''))}" max="${todayISO()}" required></label>
        <label class="field full">Address<input class="input" name="address" value="${esc(String(f.address ?? ''))}" required></label><label class="field">City<input class="input" name="city" value="${esc(String(f.city ?? ''))}" required></label><label class="field">PIN<input class="input" name="pin" inputmode="numeric" pattern="[0-9]{6}" value="${esc(String(f.pin ?? ''))}" required></label>
        <label class="field">Previous school<input class="input" name="prevSchool" value="${esc(String(f.prevSchool ?? ''))}"></label><label class="field">School bus from<input class="input" name="transport" value="${esc(String(f.transport ?? ''))}" placeholder="Stop name, or blank"></label>
        ${gRow(0)}${gRow(1)}<input type="hidden" name="nationality" value="${esc(String(f.nationality ?? 'Indian'))}"></div>
        <label class="row small"><input type="checkbox" name="hostel" ${f.hostel ? 'checked' : ''}> We need a hostel bed</label>
        <label class="row small"><input type="checkbox" name="apaarConsent" ${f.apaarConsent ? 'checked' : ''}> I consent to the school creating my child’s APAAR ID (I can withdraw this later)</label>
        <label class="row small"><input type="checkbox" name="waConsent" ${f.waConsent ? 'checked' : ''}> Send me school messages on WhatsApp</label>
        <button class="btn primary">${t.stage === 'Enquiry' ? 'Submit application' : 'Update application'}</button></form></details>` : ''}
      ${t.stage !== 'Enquiry' && t.stage !== 'Admitted' && !closed ? `<div class="stack"><b class="small">Documents</b>${t.docs.map(d => `<div class="row between small"><span>${esc(DOC_KINDS[d.kind]?.label ?? d.kind)} · ${esc(d.name)}</span><span class="chip ${d.status === 'verified' ? 'ok' : d.status === 'rejected' ? 'bad' : 'warn'}">${esc(d.status)}</span></div>${d.note ? `<div class="tiny bad-t">${esc(d.note)}</div>` : ''}`).join('') || '<span class="tiny faint">None yet — the birth certificate and a photo are needed.</span>'}
        <form class="row wrap" id="pubDoc" style="gap:6px"><select class="input" name="kind" style="max-width:220px">${Object.entries(DOC_KINDS).map(([k, d]) => opt(k, d.label)).join('')}</select><input class="input grow" type="file" name="file" accept="application/pdf,image/jpeg,image/png,image/webp" required><button class="btn sm">Upload</button></form></div>` : ''}
      <div id="pubMsg"></div>
      ${!closed && t.stage !== 'Admitted' ? `<button class="btn ghost sm" id="pubWithdraw" style="width:max-content">Withdraw application</button>` : ''}
      <p class="tiny faint" style="margin:0">Keep this link private — anyone with it can see and change this application.</p>`);
        const msg = (m) => { root.querySelector('#pubMsg').innerHTML = `<p class="small bad-t">${esc(m)}</p>`; };
        const run = async (p, ok) => { try {
            draw(await p, ok);
        }
        catch (e) {
            msg(errMsg(e));
        } };
        root.querySelector('#pubApply')?.addEventListener('submit', ev => { ev.preventDefault(); const form = formToApp(fdObj(ev.target)); run(call('/apply', { form }, () => AD.apply(id(), { ...form, quota: undefined })), 'Application saved.'); });
        root.querySelector('#pubAccept')?.addEventListener('click', () => run(call('/accept', {}, () => AD.acceptOffer(id(), token)), 'Offer accepted. The school will contact you to complete admission.'));
        root.querySelector('#pubWithdraw')?.addEventListener('click', () => { const reason = prompt('Why are you withdrawing? (shared with the school)'); if (reason?.trim())
            run(call('/withdraw', { reason }, () => AD.withdraw(id(), reason, token)), 'Application withdrawn.'); });
        root.querySelector('#pubDoc')?.addEventListener('submit', async (ev) => {
            ev.preventDefault();
            const f = ev.target;
            const file = f.querySelector('input[type=file]').files?.[0];
            const kind = f.querySelector('select').value;
            if (!file)
                return;
            if (file.size > 5 * 1024 * 1024)
                return msg('Files must be under 5 MB.');
            if (!/^(application\/pdf|image\/(jpeg|png|webp))$/.test(file.type))
                return msg('Upload a PDF, JPEG, PNG or WebP file.');
            if (server.on) {
                const data = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => rej(r.error); r.readAsDataURL(file); });
                run(api(base + '/doc', { kind, name: file.name, data }), 'Uploaded. The school will verify it.');
            }
            else
                run(call('', null, () => AD.attachDoc(`enq:${id()}`, { kind, name: file.name, size: file.size, stored: false }, token)), 'Recorded (on-device demo: the file itself is not kept).');
        });
    };
    draw(t);
}
void 0;
