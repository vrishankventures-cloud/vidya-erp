import { S, me, staff, student, studentsOf, classOfSection, subjectsFor, teacherFor, enrolledSections, todayISO, addDays, can, slotsFor, PERIODS } from '../store.js';
import { LP, syllabusOf, coverage, diaryOf, templateFor, studentCoverage, loadOn, planCompliance, planReviewers } from '../lessons.js';
import { stageForSection } from '../packs.js';
import { ui, icon, esc, chip, card, pageHead, tabs, empty, toast, toastEvent, rerender, openModal, closeModal, modalHead, ask, fdate, ago, progress } from '../ui.js';
const done = (r, after) => { if (r.error && !r.ev) {
    toast(esc(r.error), 'bad', 6000);
    return;
} if (r.ev)
    toastEvent(r.ev); after?.(); rerender(); };
const myPairs = () => enrolledSections().flatMap(sec => subjectsFor(sec).filter(sub => teacherFor(sec, sub) === me()).map(sub => ({ sec, sub })));
const monday = (d = todayISO()) => { const x = new Date(d + 'T00:00:00'); const k = (x.getDay() + 6) % 7; return addDays(d, -k); };
const covBar = (pct, expected) => `<div style="min-width:120px">${progress(pct, pct + 15 < expected ? 'bad' : pct < expected ? 'warn' : 'ok')}<div class="tiny faint">${pct}% done · plan ${expected}%</div></div>`;
// ---------- Teacher → Lessons ----------
export function teacherLessons() {
    const t = ui.lsTab || 'diary';
    const pairs = myPairs();
    const pick = pairs.find(p => `${p.sec}|${p.sub}` === ui.lsPair) ?? pairs[0];
    const reviewQ = (S.lessonPlans ?? []).filter(p => p.status === 'submitted' && planReviewers(p.teacher).includes(me()));
    const head = pageHead('Lessons', 'Syllabus coverage, the teaching diary, weekly lesson plans and resources for your classes.', tabs('lsTab', [['diary', 'Syllabus & diary'], ['plans', 'Lesson plans'], ['review', `Review${reviewQ.length ? ` (${reviewQ.length})` : ''}`], ['resources', 'Resources']], t));
    if (t === 'review')
        return head + reviewTab(reviewQ);
    if (!pick)
        return head + card('', empty('You have no classes assigned in the timetable.', 'book'));
    const sel = `<select class="input sm" style="width:auto" data-change="lsPick" aria-label="Class and subject">${pairs.map(p => `<option value="${p.sec}|${esc(p.sub)}" ${p === pick ? 'selected' : ''}>${p.sec} · ${esc(p.sub)}</option>`).join('')}</select>`;
    return head + (t === 'plans' ? plansTab(pick.sec, pick.sub, sel) : t === 'resources' ? resourcesTab(pick.sec, pick.sub, sel) : diaryTab(pick.sec, pick.sub, sel));
}
function diaryTab(sec, sub, sel) {
    const units = syllabusOf(sec, sub);
    const c = coverage(sec, sub);
    const todays = slotsFor(me(), todayISO()).filter(x => x.sec === sec && x.sub === sub);
    return `<div class="grid g-main">
    ${card(`${icon('book', 16)} ${sec} · ${esc(sub)} syllabus`, units.length ? `<div class="row wrap" style="margin-bottom:10px">${covBar(c.pct, c.expected)}${c.lag > (S.academicPolicy?.lagPct ?? 15) ? chip(`${c.lag}% behind plan`, 'bad') : chip('On track', 'ok')}</div>
      <div class="list">${units.map(u => `<div class="item stack" style="align-items:stretch"><b class="small">${esc(u.name)}</b>${u.topics.map(tp => `<div class="row between"><span class="small">${c.covered.has(tp.id) ? icon('checkCircle', 14) : icon('clock', 14)} ${esc(tp.name)} <span class="tiny faint">· ${tp.periods} periods · ${fdate(tp.month + '-01')}</span></span>${tp.outcomes.length ? `<span class="tiny faint">${esc(tp.outcomes[0])}</span>` : ''}</div>`).join('')}</div>`).join('')}</div>` : empty('No syllabus yet. The coordinator adds it under Syllabus & homework.', 'book'), sel)}
    ${card(`${icon('pen', 16)} Teaching diary`, `<form class="stack" data-form="lsDiary"><input type="hidden" name="sec" value="${sec}"><input type="hidden" name="sub" value="${esc(sub)}">
      <div class="form-grid"><label class="field">Date<input class="input" type="date" name="date" value="${todayISO()}" max="${todayISO()}" min="${addDays(todayISO(), -7)}" required></label>
      <label class="field">Period<select class="input" name="period">${PERIODS.map((p, i) => `<option value="${i}" ${todays.some(x => x.pi === i) ? 'selected' : ''}>P${i + 1} · ${p.s}</option>`).join('')}</select></label></div>
      <div class="stack" style="max-height:220px;overflow:auto">${units.flatMap(u => u.topics).map(tp => `<label class="check-row small"><input type="checkbox" class="check" name="topics" value="${tp.id}" ${c.covered.has(tp.id) ? '' : ''}> ${esc(tp.name)}${c.covered.has(tp.id) ? ' <span class="tiny faint">(covered before)</span>' : ''}</label>`).join('')}</div>
      <label class="field">Note<input class="input" name="note" placeholder="Optional: what went well, what to revisit"></label>
      <button class="btn primary" style="width:max-content">${icon('check', 14)} Add to diary</button></form>
      ${diaryOf(sec, sub).length ? `<div class="list" style="margin-top:12px">${diaryOf(sec, sub).slice(-6).reverse().map(d => `<div class="item"><div class="grow"><div class="t small">${fdate(d.date)} · P${d.period + 1}</div><div class="s">${esc(d.topicIds.map(id => units.flatMap(u => u.topics).find(t => t.id === id)?.name ?? '').filter(Boolean).join(', ') || d.note)}</div></div></div>`).join('')}</div>` : ''}`)}
  </div>`;
}
function plansTab(sec, sub, sel) {
    const mine = (S.lessonPlans ?? []).filter(p => p.teacher === me() && p.sec === sec && p.subject === sub);
    const edit = mine.find(p => p.id === ui.lsEdit && (p.status === 'draft' || p.status === 'returned'));
    const tpl = templateFor(sec);
    const topics = syllabusOf(sec, sub).flatMap(u => u.topics);
    const board = stageForSection(sec)?.pack.board.toUpperCase() ?? '';
    return `<div class="grid g-main">
    ${card(`${icon('file', 16)} My plans · ${sec} ${esc(sub)}`, mine.length ? `<div class="list">${mine.map(p => `<div class="item"><div class="grow"><div class="t small">Week of ${fdate(p.week)}</div><div class="s">${esc(p.topicIds.map(id => topics.find(t => t.id === id)?.name ?? '').join(', '))}${p.note ? ` · <i>${esc(p.note)}</i>` : ''}</div></div>${chip(p.status, p.status === 'approved' ? 'ok' : p.status === 'returned' ? 'bad' : p.status === 'submitted' ? 'info' : 'warn')}${p.status === 'draft' || p.status === 'returned' ? `<button class="btn sm" data-act="ui" data-k="lsEdit" data-v="${p.id}">${icon('pen', 12)}</button><button class="btn sm primary" data-act="lsSubmit" data-id="${p.id}">Submit</button>` : ''}</div>`).join('')}</div>` : empty('No plans yet', 'file'), sel)}
    ${card(`${icon('plus', 16)} ${edit ? 'Edit plan' : 'New weekly plan'} <span class="tiny faint">${esc(board)} template</span>`, topics.length ? `<form class="stack" data-form="lsPlan"><input type="hidden" name="id" value="${edit?.id ?? ''}"><input type="hidden" name="sec" value="${sec}"><input type="hidden" name="sub" value="${esc(sub)}">
      <label class="field">Week starting<input class="input" type="date" name="week" value="${edit?.week ?? monday(addDays(todayISO(), 7))}" required></label>
      <div class="stack" style="max-height:160px;overflow:auto">${topics.map(tp => `<label class="check-row small"><input type="checkbox" class="check" name="topics" value="${tp.id}" ${edit?.topicIds.includes(tp.id) ? 'checked' : ''}> ${esc(tp.name)}</label>`).join('')}</div>
      ${tpl.map((f, i) => `<label class="field">${esc(f)}${i < 5 ? '' : ' <span class="tiny faint">(optional)</span>'}<textarea class="input" name="f:${esc(f)}" rows="2">${esc(edit?.fields[f] ?? '')}</textarea></label>`).join('')}
      <button class="btn primary" style="width:max-content">Save draft</button></form>` : empty('Add the syllabus first.', 'book'))}
  </div>`;
}
function reviewTab(list) {
    return card(`${icon('check', 16)} Lesson plans to approve`, list.length ? `<div class="list">${list.map(p => {
        const topics = syllabusOf(p.sec, p.subject).flatMap(u => u.topics);
        return `<div class="item stack" style="align-items:stretch"><div class="row between"><b class="small">${esc(staff(p.teacher).name)} · ${p.sec} ${esc(p.subject)} · week of ${fdate(p.week)}</b><span class="tiny faint">${ago(p.at)}</span></div>
      <div class="tiny">${esc(p.topicIds.map(id => topics.find(t => t.id === id)?.name ?? '').join(', '))}</div>
      <dl class="kv">${Object.entries(p.fields).filter(([, v]) => v).map(([k, v]) => `<dt>${esc(k)}</dt><dd class="small">${esc(v)}</dd>`).join('')}</dl>
      <div class="row"><button class="btn sm primary" data-act="lsDecide" data-id="${p.id}" data-v="1">Approve</button><button class="btn sm ghost" data-act="lsDecide" data-id="${p.id}" data-v="0">Return</button></div></div>`;
    }).join('')}</div>` : empty('Nothing to review', 'checkCircle'));
}
function resourcesTab(sec, sub, sel) {
    const cls = classOfSection(sec)?.id ?? '';
    const list = (S.resources ?? []).filter(r => r.classId === cls && r.subject === sub);
    const topics = syllabusOf(sec, sub).flatMap(u => u.topics);
    return `<div class="grid g-main">${card(`${icon('library', 16)} Resources · ${esc(classOfSection(sec)?.name ?? '')} ${esc(sub)}`, list.length ? `<div class="list">${list.map(r => `<div class="item"><span class="item-ic">${icon(r.kind === 'video' ? 'play' : 'link', 16)}</span><div class="grow"><a class="t small" href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">${esc(r.title)}</a><div class="s">${r.kind === 'diksha' ? 'DIKSHA · ' : ''}${esc(topics.find(t => t.id === r.topicId)?.name ?? 'Whole subject')}</div></div>${r.by === me() ? `<button class="btn sm ghost" data-act="lsResDel" data-id="${r.id}" aria-label="Remove">${icon('x', 12)}</button>` : ''}</div>`).join('')}</div>` : empty('No resources yet', 'library'), sel)}
    ${card(`${icon('plus', 16)} Add a link`, `<form class="stack" data-form="lsRes"><input type="hidden" name="classId" value="${cls}"><input type="hidden" name="sub" value="${esc(sub)}"><label class="field">Title<input class="input" name="title" required></label><label class="field">Link<input class="input" type="url" name="url" placeholder="https://diksha.gov.in/…" required></label><label class="field">Topic<select class="input" name="topicId"><option value="">Whole subject</option>${topics.map(t => `<option value="${t.id}">${esc(t.name)}</option>`).join('')}</select></label><button class="btn primary" style="width:max-content">Add</button></form>`)}</div>`;
}
// ---------- Teacher → Homework (assign form and return modal) ----------
export function assignCard() {
    const pairs = myPairs().filter(p => studentsOf(p.sec).length);
    const cap = S.policy.homeworkCap;
    const p0 = pairs.find(p => `${p.sec}|${p.sub}` === ui.hwPair) ?? pairs[0];
    return card(`${icon('plus', 18)} Assign homework`, pairs.length ? `<form class="stack" data-form="lsAssign">
    <label class="field">Class and subject<select class="input" name="pair" data-change="hwPairPick">${pairs.map(c => `<option value="${c.sec}|${esc(c.sub)}" ${c === p0 ? 'selected' : ''}>${c.sec} · ${esc(c.sub)}</option>`).join('')}</select></label>
    <label class="field">Title<input class="input" name="title" required placeholder="e.g. Exercise 2.4 — Q1 to Q8"></label>
    <label class="field">Instructions<textarea class="input" name="desc" placeholder="What students should do"></textarea></label>
    <div class="form-grid"><label class="field">Due date<input class="input" type="date" name="due" min="${todayISO()}" value="${addDays(todayISO(), 2)}" required></label><label class="field">Max marks<input class="input" type="number" name="max" value="10" min="1" max="100"></label>
    <label class="field">Estimated minutes<input class="input" type="number" name="minutes" value="30" min="5" max="240"></label><label class="field">Attachments<input class="input" type="file" name="files" multiple></label></div>
    <details><summary class="small">Only some students</summary><div class="row wrap" style="margin-top:6px">${p0 ? studentsOf(p0.sec).filter(s => !s.left).map(s => `<label class="check-row tiny"><input type="checkbox" class="check" name="to" value="${s.id}"> ${esc(s.name)}</label>`).join('') : ''}</div></details>
    <label class="field">Rubric <span class="tiny faint">(optional, one per line: criterion, marks; must add to the maximum)</span><textarea class="input" name="rubric" rows="2" placeholder="Accuracy, 6&#10;Presentation, 4"></textarea></label>
    <p class="tiny faint" style="margin:0">${cap ? `Daily cap: ${cap} minutes per student. You'll be warned before going over.` : 'No daily cap is set.'}</p>
    <button class="btn primary" type="submit">Assign</button></form>` : empty('No classes', 'book'));
}
function returnModal(h, sid) {
    const x = h.subs[sid];
    if (!x)
        return;
    openModal(`${modalHead(`${esc(student(sid).name)} · ${esc(h.title)}`, `Submitted ${ago(x.at)}${x.late ? ' · late' : ''}`)}<form class="stack" data-form="lsReturn"><input type="hidden" name="hw" value="${h.id}"><input type="hidden" name="sid" value="${sid}">
    ${x.text ? `<p class="small" style="white-space:pre-wrap;margin:0">${esc(x.text)}</p>` : ''}${x.file ? `<p class="tiny faint" style="margin:0">File: ${esc(x.file)}</p>` : ''}
    ${h.rubric?.length ? `<div class="form-grid">${h.rubric.map(r => `<label class="field">${esc(r.criterion)} /${r.max}<input class="input" type="number" min="0" max="${r.max}" step="0.5" name="r:${esc(r.criterion)}" value="${x.scores?.[r.criterion] ?? ''}" required></label>`).join('')}</div>` : `<label class="field">Marks /${h.max}<input class="input" type="number" min="0" max="${h.max}" step="0.5" name="grade" value="${typeof x.grade === 'number' ? x.grade : ''}" required></label>`}
    <label class="field">Feedback<textarea class="input" name="feedback" rows="3" required>${esc(x.feedback ?? '')}</textarea></label>
    <label class="check-row"><input type="checkbox" class="check" name="resubmit"> Ask the student to redo and resubmit</label>
    <div class="modal-foot"><button type="button" class="btn ghost" data-act="close">Cancel</button><button class="btn primary">Return</button></div></form>`);
}
/** Student homework card extras: extension, feedback, rubric scores and the redo button. */
export function studentHwExtra(h, sid) {
    const x = h.subs[sid];
    const ext = h.ext?.[sid];
    return `${ext ? `<div class="tiny" style="color:var(--info)">Extended to ${fdate(ext)} (leave)</div>` : ''}${x?.feedback ? `<div class="notice" style="margin:0">${icon('sparkle', 14)}<div class="small"><b>${typeof x.grade === 'number' ? `${x.grade}/${h.max}` : ''}</b> ${esc(x.feedback)}${x.scores ? `<div class="tiny faint">${Object.entries(x.scores).map(([k, v]) => `${esc(k)} ${v}`).join(' · ')}</div>` : ''}</div></div>` : ''}${x?.resubmit ? `<button class="btn sm primary" data-act="lsRedo" data-id="${h.id}">Redo and resubmit</button>` : ''}${h.rubric?.length && !x ? `<div class="tiny faint">Marked on: ${h.rubric.map(r => `${esc(r.criterion)} (${r.max})`).join(', ')}</div>` : ''}${h.files?.length ? `<div class="tiny faint">Attachments: ${esc(h.files.join(', '))}</div>` : ''}`;
}
// ---------- Student → Learning; Parent card ----------
export function syllabusCard(sid) {
    const rows = studentCoverage(sid);
    return card(`${icon('book', 16)} Syllabus progress`, rows.length ? `<div class="table-wrap"><table class="table"><tbody>${rows.map(r => `<tr><td class="small">${esc(r.sub)}</td><td>${covBar(r.pct, r.expected)}</td></tr>`).join('')}</tbody></table></div>` : empty('No syllabus yet', 'book'));
}
export function studentLearning(sid) {
    const s = student(sid);
    const cls = classOfSection(s.sec)?.id ?? '';
    const res = (S.resources ?? []).filter(r => r.classId === cls);
    return `${pageHead('Learning', 'Where each subject has reached, and study material from your teachers.')}<div class="grid g-main">${syllabusCard(sid)}
    ${card(`${icon('library', 16)} Study material`, res.length ? `<div class="list">${res.map(r => `<div class="item"><span class="item-ic">${icon(r.kind === 'video' ? 'play' : 'link', 16)}</span><div class="grow"><a class="t small" href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">${esc(r.title)}</a><div class="s">${esc(r.subject)}${r.kind === 'diksha' ? ' · DIKSHA' : ''}</div></div></div>`).join('')}</div>` : empty('Nothing shared yet', 'library'))}</div>`;
}
// ---------- School → Syllabus & homework (coordinator / principal) ----------
export function academicMonitor() {
    const t = ui.amTab || 'coverage';
    const secs = enrolledSections().filter(s => (classOfSection(s)?.level ?? 0) >= 1);
    const head = pageHead('Syllabus & homework', 'Coverage against plan, lesson-plan compliance and homework load across the school.', tabs('amTab', [['coverage', 'Coverage'], ['plans', 'Lesson plans'], ['homework', 'Homework load'], ['syllabus', 'Syllabus'], ['settings', 'Settings']], t));
    if (t === 'plans') {
        const rows = planCompliance();
        return head + card(`${icon('file', 16)} Lesson-plan compliance`, `<div class="table-wrap"><table class="table"><thead><tr><th>Teacher</th><th class="num">Classes</th><th class="num">Approved plans</th><th class="num">Waiting</th></tr></thead><tbody>${rows.map(r => `<tr><td class="small">${esc(r.name)}</td><td class="num">${r.classes}</td><td class="num">${r.approved}</td><td class="num">${r.pending ? chip(String(r.pending), 'warn') : '0'}</td></tr>`).join('')}</tbody></table></div>`);
    }
    if (t === 'homework') {
        const days = Array.from({ length: 7 }, (_, i) => addDays(todayISO(), i));
        const cap = S.policy.homeworkCap;
        return head + card(`${icon('book', 16)} Minutes of homework per student, next 7 days`, `<div class="table-wrap"><table class="table"><thead><tr><th>Section</th>${days.map(d => `<th class="num">${fdate(d)}</th>`).join('')}</tr></thead><tbody>${secs.map(sec => `<tr><td><b>${sec}</b></td>${days.map(d => { const m = loadOn(sec, d); return `<td class="num ${cap && m > cap ? 'bad' : ''}">${m || '—'}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div><p class="tiny faint" style="margin:8px 0 0">${cap ? `Cap ${cap} minutes; cells over the cap are red.` : 'No cap set.'}</p>`);
    }
    if (t === 'settings')
        return head + card(`${icon('settings', 16)} Limits`, `<form class="stack" data-form="amSettings"><div class="form-grid"><label class="field">Homework cap (minutes a day per student)<input class="input" type="number" min="0" max="600" name="cap" value="${S.policy.homeworkCap}"></label><label class="field">Lag alert (% behind plan)<input class="input" type="number" min="1" max="100" name="lag" value="${S.academicPolicy?.lagPct ?? 15}"></label></div>${can('academics', 'approve') ? '<button class="btn primary" style="width:max-content">Save</button>' : ''}</form>`);
    if (t === 'syllabus') {
        const cls = S.classes.filter(c => c.sections.length && c.level >= 1);
        const c0 = cls.find(c => c.id === ui.amCls) ?? cls[0];
        const subs = c0 ? (c0.subjects?.length ? c0.subjects : subjectsFor(c0.sections[0].id)) : [];
        const sub = subs.includes(ui.amSub) ? ui.amSub : subs[0];
        const units = c0 ? S.syllabus?.[c0.id]?.[sub] ?? [] : [];
        const text = units.map(u => `# ${u.name}\n${u.topics.map(tp => `${tp.name} | ${tp.periods} | ${tp.month} | ${tp.outcomes.join('; ')}`).join('\n')}`).join('\n');
        return head + card(`${icon('book', 16)} Syllabus`, `<div class="row wrap" style="margin-bottom:10px"><select class="input sm" style="width:auto" data-change="amPick" data-k="amCls">${cls.map(c => `<option value="${c.id}" ${c === c0 ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select><select class="input sm" style="width:auto" data-change="amPick" data-k="amSub">${subs.map(s => `<option ${s === sub ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></div>
      <form class="stack" data-form="amSyllabus"><input type="hidden" name="cls" value="${c0?.id ?? ''}"><input type="hidden" name="sub" value="${esc(sub ?? '')}"><textarea class="input mono" name="text" rows="14" style="font-size:12px" ${can('academics', 'edit') ? '' : 'disabled'}>${esc(text)}</textarea>
      <p class="tiny faint" style="margin:0">One unit per <code>#</code> line; each topic on its own line as: topic | planned periods | month (YYYY-MM) | learning outcomes separated by ;</p>${can('academics', 'edit') ? '<button class="btn primary" style="width:max-content">Save syllabus</button>' : ''}</form>`);
    }
    const subsAll = [...new Set(secs.flatMap(subjectsFor))];
    return head + card(`${icon('chart', 16)} Coverage by section and subject`, `<div class="table-wrap"><table class="table"><thead><tr><th>Section</th>${subsAll.map(s => `<th class="num">${esc(s.slice(0, 5))}</th>`).join('')}</tr></thead><tbody>${secs.map(sec => `<tr><td><b>${sec}</b></td>${subsAll.map(sub => { if (!subjectsFor(sec).includes(sub))
        return '<td></td>'; const c = coverage(sec, sub); return `<td class="num small ${c.lag > (S.academicPolicy?.lagPct ?? 15) ? 'bad' : ''}" title="plan ${c.expected}%">${c.topics ? `${c.pct}%` : '—'}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div><p class="tiny faint" style="margin:8px 0 0">Red: more than ${S.academicPolicy?.lagPct ?? 15}% behind plan. Teachers and the coordinator are alerted weekly.</p>`);
}
export const lessonActions = {
    lsPick: (_d, el) => { ui.lsPair = el.value; rerender(); },
    hwPairPick: (_d, el) => { ui.hwPair = el.value; rerender(); },
    amPick: (d, el) => { if (d.k)
        ui[d.k] = el.value; rerender(); },
    lsDiary: (fd) => { const t = Array.isArray(fd.topics) ? fd.topics : fd.topics ? [fd.topics] : []; done(LP.logDiary(String(fd.sec), String(fd.sub), String(fd.date), Number(fd.period), t, String(fd.note ?? ''))); },
    lsPlan: (fd) => {
        const t = Array.isArray(fd.topics) ? fd.topics : fd.topics ? [fd.topics] : [];
        const fields = {};
        Object.entries(fd).filter(([k]) => k.startsWith('f:')).forEach(([k, v]) => { fields[k.slice(2)] = String(v); });
        const r = LP.savePlan({ id: String(fd.id || '') || undefined, sec: String(fd.sec), subject: String(fd.sub), week: String(fd.week), topicIds: t, fields });
        done(r, () => { ui.lsEdit = undefined; });
    },
    lsSubmit: (d) => done(LP.submitPlan(d.id || '')),
    lsDecide: async (d) => { if (d.v === '1')
        return done(LP.decidePlan(d.id || '', true)); const r = await ask('Return the plan?', 'Say what to change.', { ok: 'Return', input: 'What to change', required: true }); if (typeof r === 'string')
        done(LP.decidePlan(d.id || '', false, r)); },
    lsRes: (fd, f) => done(LP.addResource({ classId: fd.classId, subject: fd.sub, topicId: fd.topicId, title: fd.title, url: fd.url }), () => f.reset()),
    lsResDel: (d) => done(LP.removeResource(d.id || '')),
    lsAssign: async (fd, f) => {
        const [sec, subject] = String(fd.pair || '').split('|');
        const to = Array.isArray(fd.to) ? fd.to : fd.to ? [fd.to] : [];
        const files = [...(f.querySelector('input[name=files]')?.files ?? [])].map(x => x.name);
        const rubric = String(fd.rubric || '').split('\n').map(l => { const i = l.lastIndexOf(','); return { criterion: l.slice(0, i).trim(), max: Number(l.slice(i + 1)) }; }).filter(r => r.criterion && r.max > 0);
        const args = { sec, subject, title: String(fd.title), desc: String(fd.desc ?? ''), due: String(fd.due), max: Number(fd.max), minutes: Number(fd.minutes), to, rubric, files };
        let r = LP.assign(args);
        if (r.over && await ask('Over the daily homework cap', `${esc(r.error ?? '')} Assign anyway?`, { ok: 'Assign anyway' }))
            r = LP.assign({ ...args, force: true });
        else if (r.over)
            return;
        done(r, () => f.reset());
    },
    lsOpenReturn: (d) => { const h = S.homework.find(x => x.id === d.id); if (h) {
        closeModal();
        returnModal(h, d.k || '');
    } },
    lsReturn: (fd) => {
        const scores = {};
        Object.entries(fd).filter(([k]) => k.startsWith('r:')).forEach(([k, v]) => { scores[k.slice(2)] = Number(v); });
        done(LP.returnWork(fd.hw, fd.sid, { scores: Object.keys(scores).length ? scores : undefined, grade: Number(fd.grade), feedback: fd.feedback, resubmit: !!fd.resubmit }), closeModal);
    },
    lsRedo: (d) => {
        const h = S.homework.find(x => x.id === d.id);
        if (!h)
            return;
        openModal(`${modalHead(`Redo · ${esc(h.title)}`, esc(h.subs[me()]?.feedback ?? ''))}<form class="stack" data-form="lsRedoSave"><input type="hidden" name="id" value="${h.id}"><label class="field">Your answer<textarea class="input" name="text" rows="5"></textarea></label><label class="field">File<input class="input" type="file" name="file"></label><div class="modal-foot"><button type="button" class="btn ghost" data-act="close">Cancel</button><button class="btn primary">Resubmit</button></div></form>`);
    },
    lsRedoSave: (fd, f) => { const file = f.querySelector('input[name=file]')?.files?.[0]; done(LP.resubmit(fd.id, me(), fd.text ?? '', file?.name ?? ''), closeModal); },
    lsToIa: (d) => { const [sec, sub] = (d.k || '').split('|'); const comp = document.getElementById('lsIaComp')?.value || ''; done(LP.homeworkToIa(sec, sub, comp)); },
    amSettings: async (fd) => { const a = LP.setHomeworkCap(Number(fd.cap)); if (a.error)
        return done(a); done(LP.setLagThreshold(Number(fd.lag))); },
    amSyllabus: (fd) => {
        const units = [];
        String(fd.text || '').split('\n').map(l => l.trim()).filter(Boolean).forEach(l => {
            if (l.startsWith('#')) {
                units.push({ name: l.replace(/^#+/, '').trim(), topics: [] });
                return;
            }
            const [name, periods, month, outcomes] = l.split('|').map(x => (x ?? '').trim());
            if (!units.length)
                units.push({ name: 'Unit 1', topics: [] });
            units[units.length - 1].topics.push({ name, periods: Number(periods), month, outcomes: (outcomes ?? '').split(';').map(x => x.trim()).filter(Boolean) });
        });
        done(LP.saveSyllabus(fd.cls, fd.sub, units));
    },
};
/** Button row under a teacher's homework list: fill an internal-assessment component from graded homework. */
export function homeworkToIaCard() {
    const pairs = myPairs();
    const p = pairs.find(x => stageForSection(x.sec)?.stage.components.some(c => !c.fromExams));
    if (!p)
        return '';
    const comps = stageForSection(p.sec).stage.components.filter(c => !c.fromExams);
    return card(`${icon('award', 16)} Homework into internal marks`, `<div class="row wrap"><select class="input sm" style="width:auto" id="lsIaComp">${comps.map(c => `<option value="${c.id}">${esc(c.name)} (/${c.max})</option>`).join('')}</select>${pairs.filter(x => stageForSection(x.sec)?.stage.internal).map(x => `<button class="btn sm" data-act="lsToIa" data-k="${x.sec}|${esc(x.sub)}">${x.sec} ${esc(x.sub)}</button>`).join('')}</div><p class="tiny faint" style="margin:8px 0 0">Averages graded homework into the chosen component; missing homework counts as zero. You can adjust before locking.</p>`);
}
