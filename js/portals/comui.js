import { S, me, staff, student, childrenOf, todayISO, addDays, audienceLabel, SECTIONS, classTeacherOf, subjectsFor, teacherFor, can, studentsOf } from '../store.js';
import { C, GRIEVANCE_CATS, DEFAULT_ROUTES, ptmSlots, ptmTeachers, chatOpen } from '../comms.js';
import { server, api, errMsg } from '../api.js';
import { ui, icon, esc, fdate, fwd, ago, ftime, chip, card, pageHead, tabs, empty, toast, toastEvent, rerender, openModal, closeModal, modalHead, ask, avatar, toggle } from '../ui.js';
const done = (r, ok) => { if (r.error)
    toast(esc(r.error), 'bad', 6000);
else {
    ok?.();
    if (r.ev)
        toastEvent(r.ev);
} };
const CH = [['push', 'Phone notification'], ['sms', 'SMS'], ['whatsapp', 'WhatsApp'], ['email', 'Email']];
const who = (id) => S.staff.find(x => x.id === id)?.name ?? S.students.find(s => s.parentId === id)?.guardian.name ?? S.students.find(s => s.id === id)?.name ?? '—';
// ---------- emergency banner (every portal) ----------
export function emergencyBanner() {
    const b = (S.broadcasts ?? []).find(x => x.active && !x.acks.includes(me()) && Date.now() - x.at < 3 * 86400_000);
    return b ? `<div class="notice" style="background:var(--bad);color:#fff;border-color:var(--ink);margin:12px 16px 0">${icon('alert', 20)}<div class="grow"><b>Emergency: ${esc(b.title)}</b><div class="small">${esc(b.body)}</div><div class="tiny" style="opacity:.8">${esc(b.by)} · ${ago(b.at)}</div></div><button class="btn sm" data-act="emAck" data-id="${b.id}">Got it</button></div>` : '';
}
// ---------- School → Communication ----------
export function schoolComms() {
    const t = ui.cmTab || 'circulars';
    const g = (S.grievances ?? []).filter(x => x.status === 'open' || x.status === 'in-progress').length;
    const head = pageHead('Communication', 'Circulars, emergencies, parent–teacher meetings, the grievance desk, surveys and parent chat.', tabs('cmTab', [['circulars', 'Circulars'], ['emergency', 'Emergency'], ['ptm', 'PTMs'], ['grievances', `Grievances${g ? ` (${g})` : ''}`], ['surveys', 'Surveys'], ['chats', 'Chats'], ...(staffRole() === 'principal' || S.session?.portal === 'admin' ? [['log', 'Access log']] : [])], t));
    if (t === 'emergency')
        return head + emergencyTab();
    if (t === 'ptm')
        return head + ptmTab();
    if (t === 'grievances')
        return head + grievanceTab();
    if (t === 'surveys')
        return head + surveyTab();
    if (t === 'chats')
        return head + chatsModeration();
    if (t === 'log')
        return head + card(`${icon('lock', 16)} Who opened which document`, (S.accessLog ?? []).length ? `<div class="table-wrap"><table class="table"><thead><tr><th>When</th><th>Who</th><th>Document</th></tr></thead><tbody>${S.accessLog.slice(0, 100).map(a => `<tr><td class="small">${ago(a.at)}</td><td class="small">${esc(a.by)}</td><td class="small">${esc(a.what)}</td></tr>`).join('')}</tbody></table></div>` : empty('No documents opened yet', 'lock'));
    return head + circularsTab();
}
const staffRole = () => S.staff.find(x => x.id === me())?.role;
function circularsTab() {
    const needsOk = S.comms?.circularApproval && staffRole() !== 'principal' && S.session?.portal !== 'admin';
    return `<div class="grid g-main">
    ${card(`${icon('send', 16)} Compose circular`, `<form class="stack" data-form="circular"><label class="field">Title<input class="input" name="title" required maxlength="120" placeholder="e.g. Half-day on Friday for staff training"></label>
      <label class="field">Message<textarea class="input" name="body" required maxlength="2000"></textarea></label>
      <label class="field">Audience<select class="input" name="audience"><option value="all">Everyone</option><option value="parents">All parents</option><option value="students">All students</option><option value="teachers">All staff</option>${SECTIONS.map(s => `<option value="${s}">Class ${s}</option>`).join('')}</select></label>
      <div class="field">Also send by<div class="row wrap">${CH.map(([k, l]) => `<label class="check-row"><input type="checkbox" class="check" name="channels" value="${k}" ${k === 'push' ? 'checked' : ''}> ${l}</label>`).join('')}</div><span class="tiny faint">Everyone sees it in the app. WhatsApp goes only to parents who agreed to it. SMS uses the school’s DLT template.</span></div>
      ${needsOk ? `<p class="tiny warn-t" style="margin:0">The principal approves circulars before they go out.</p>` : ''}
      <button class="btn primary" type="submit">${icon('send', 16)} ${needsOk ? 'Send for approval' : 'Publish'}</button></form>`)}
    ${card(`${icon('megaphone', 16)} Circulars`, S.circulars.length ? `<div class="list">${S.circulars.slice(0, 30).map(c => circularRow(c)).join('')}</div>` : empty('None yet', 'megaphone'))}
  </div>`;
}
function circularRow(c) {
    const st = c.status === 'pending' ? chip('Waiting for approval', 'warn') : c.status === 'rejected' ? chip('Not approved', 'bad') : '';
    return `<div class="item" style="align-items:flex-start"><span class="item-ic">${icon('megaphone', 16)}</span><div class="grow"><div class="t small">${esc(c.title)} ${st}</div>
    <div class="s">${esc(audienceLabel(c.audience))} · ${fdate(c.date)} · ${esc(c.by)}${c.channels?.length ? ` · ${c.channels.join(', ')}` : ''}</div>
    ${c.status !== 'pending' && c.status !== 'rejected' ? `<div class="s">${c.acks.length} acknowledged${c.recipients ? ` of ${c.recipients}` : ''}</div>` : ''}</div>
    ${server.on && c.status === 'published' ? `<button class="btn sm ghost" data-act="cmDelivery" data-id="${c.id}">Delivery</button>` : ''}</div>`;
}
function emergencyTab() {
    const list = S.broadcasts ?? [];
    const canSend = can('communication', 'approve');
    const reach = new Set(S.students.filter(s => !s.left).map(s => s.parentId)).size + S.staff.filter(s => s.role).length;
    return `<div class="grid g-main">
    ${canSend ? card(`${icon('alert', 16)} Send an emergency message`, `<form class="stack" data-form="emSend"><div class="notice" style="background:var(--bad-bg)">${icon('alert', 16)}<div class="small">Goes at once to everyone chosen by app, phone notification, SMS and WhatsApp, and stays at the top of every screen until they tap “Got it”. Use it for safety and closures only.</div></div>
      <label class="field">Title<input class="input" name="title" required maxlength="80" placeholder="e.g. School closed today — heavy rain"></label>
      <label class="field">Message<textarea class="input" name="body" required maxlength="600" placeholder="What happened, what to do, and when the next update comes"></textarea></label>
      <label class="field">To<select class="input" name="audience"><option value="all">All parents and staff (${reach})</option><option value="parents">All parents</option><option value="staff">All staff</option></select></label>
      <button class="btn danger" style="width:max-content">${icon('alert', 16)} Send now</button></form>`) : card('', empty('Only the principal (communication → approve) sends emergency messages.', 'lock'))}
    ${card(`${icon('clock', 16)} Sent`, list.length ? `<div class="list">${list.map(b => `<div class="item"><div class="grow"><div class="t small">${esc(b.title)} ${b.active ? chip('Active', 'bad') : chip('Ended')}</div><div class="s">${esc(b.by)} · ${ago(b.at)} · ${b.acks.length} acknowledged</div></div>${b.active && canSend ? `<button class="btn sm ghost" data-act="emEnd" data-id="${b.id}">End</button>` : ''}${server.on ? `<button class="btn sm ghost" data-act="cmDelivery" data-id="${b.id}">Delivery</button>` : ''}</div>`).join('')}</div>` : empty('No emergency messages', 'check'))}
  </div>`;
}
function ptmTab() {
    const list = S.ptms ?? [];
    return `<div class="grid g-main">
    ${can('ptm', 'create') ? card(`${icon('calendar', 16)} Schedule a parent–teacher meeting`, `<form class="stack" data-form="ptmCreate">
      <label class="field">Title<input class="input" name="title" required value="Term 2 parent–teacher meeting"></label>
      <div class="form-grid"><label class="field">Date<input class="input" type="date" name="date" min="${todayISO()}" value="${addDays(todayISO(), 14)}" required></label><label class="field">Slot (minutes)<input class="input" type="number" name="slot" min="5" max="60" value="10" required></label>
      <label class="field">From<input class="input" type="time" name="from" value="09:00" required></label><label class="field">To<input class="input" type="time" name="to" value="12:00" required></label></div>
      <label class="field">Who meets parents<select class="input" name="mode"><option value="classTeachers">Class teachers</option><option value="allTeachers">Every teacher of the child's class</option></select></label>
      <label class="field">Classes<select class="input" name="secs" multiple size="4">${SECTIONS.map(s => `<option>${s}</option>`).join('')}</select><span class="tiny faint">None selected means every class.</span></label>
      <button class="btn primary" style="width:max-content">Schedule and invite parents</button></form>`) : ''}
    ${card(`${icon('users', 16)} Meetings`, list.length ? `<div class="list">${list.map(p => { const n = Object.keys(p.bookings).length; return `<div class="item"><div class="grow"><div class="t small">${esc(p.title)} ${p.status === 'open' ? chip('Booking open', 'ok') : chip('Closed')}</div><div class="s">${fwd(p.date)} · ${p.from}–${p.to} · ${p.slotMin}-min slots · ${p.mode === 'allTeachers' ? 'all teachers' : 'class teachers'}${p.secs.length ? ` · ${p.secs.join(', ')}` : ''}</div><div class="s">${n} booking(s)</div></div>${p.status === 'open' && can('ptm', 'edit') ? `<button class="btn sm ghost" data-act="ptmClose" data-id="${p.id}">Close booking</button>` : ''}</div>`; }).join('')}</div>` : empty('No meetings scheduled', 'calendar'))}
  </div>`;
}
function grievanceTab() {
    const list = S.grievances ?? [];
    const open = ui.grOpen;
    const g = open ? list.find(x => x.id === open) : undefined;
    return `<div class="grid g-main">
    ${card(`${icon('inbox', 16)} Tickets`, list.length ? `<div class="list">${list.map(x => `<a class="item" href="#" data-act="ui" data-k="grOpen" data-v="${x.id}" style="text-decoration:none"><div class="grow"><div class="t small">${esc(x.no)} · ${esc(x.subject)}</div><div class="s">${esc(GRIEVANCE_CATS[x.cat])} · ${esc(x.byName)}${x.sid ? ` (${esc(student(x.sid).name)})` : ''} · ${ago(x.at)}</div></div>
      ${x.status === 'closed' ? chip(x.rating ? `Closed · ${x.rating}/5` : 'Closed') : x.status === 'resolved' ? chip('Resolved', 'ok') : x.dueAt < Date.now() ? chip('Overdue', 'bad') : chip(x.status === 'open' ? 'New' : 'In progress', 'warn')}</a>`).join('')}</div>` : empty('No tickets', 'check'))}
    ${g ? card(`${icon('send', 16)} ${esc(g.no)} · ${esc(g.subject)}`, `${thread(g.thread.map(t => ({ mine: t.staff, name: t.byName, text: t.text, at: t.at })))}
      ${g.status !== 'closed' ? `<form class="stack" data-form="grReply" style="margin-top:12px"><input type="hidden" name="id" value="${g.id}"><textarea class="input" name="text" required maxlength="2000" placeholder="Reply to the parent"></textarea>
        <div class="row"><button class="btn sm primary" name="st" value="progress">Reply</button><button class="btn sm" name="st" value="resolved">Reply and mark resolved</button></div></form>` : ''}`) : card('', empty('Open a ticket to read and reply', 'inbox'))}
  </div>`;
}
function thread(items) {
    return items.length ? `<div class="stack" style="gap:8px">${items.map(m => `<div style="align-self:${m.mine ? 'flex-end' : 'flex-start'};max-width:85%;padding:8px 12px;border:2px solid var(--ink);background:${m.mine ? 'var(--pop)' : 'var(--surface)'};color:${m.mine ? 'var(--pop-ink)' : 'var(--text)'}"><div class="tiny" style="opacity:.75">${esc(m.name)} · ${ftime(m.at)}${m.flagged ? ` · reported: ${esc(m.flagged)}` : ''}</div><div class="small" style="white-space:pre-wrap">${esc(m.text)}</div></div>`).join('')}</div>` : empty('No messages yet', 'send');
}
function surveyTab() {
    const list = S.surveys ?? [];
    return `<div class="grid g-main">
    ${can('communication', 'create') ? card(`${icon('chart', 16)} New survey or poll`, `<form class="stack" data-form="svCreate"><label class="field">Question<input class="input" name="question" required maxlength="200" placeholder="e.g. Which Saturday suits the annual day?"></label>
      <label class="field">Options (one per line)<textarea class="input" name="options" rows="4" required>Option A\nOption B</textarea></label>
      <div class="form-grid"><label class="field">Ask<select class="input" name="audience"><option value="parents">All parents</option><option value="staff">All staff</option>${SECTIONS.map(s => `<option value="${s}">Parents of ${s}</option>`).join('')}</select></label><label class="field">Closes<input class="input" type="date" name="closes" min="${todayISO()}" value="${addDays(todayISO(), 7)}" required></label></div>
      <label class="check-row"><input type="checkbox" class="check" name="anon" value="1" checked> Anonymous (the school sees counts, not who voted)</label>
      <button class="btn primary" style="width:max-content">Send</button></form>`) : ''}
    ${card(`${icon('chart', 16)} Results`, list.length ? `<div class="stack">${list.map(sv => results(sv)).join('')}</div>` : empty('No surveys yet', 'chart'))}
  </div>`;
}
function results(sv, mine) {
    const counts = sv.options.map((_, i) => Object.values(sv.votes).filter(v => v === i).length);
    const total = counts.reduce((a, b) => a + b, 0);
    const my = sv.votes[me()];
    const open = sv.closes >= todayISO();
    return `<div><div class="small" style="font-weight:800">${esc(sv.question)}</div><div class="tiny faint">${open ? `Closes ${fdate(sv.closes)}` : 'Closed'} · ${total} answer(s)${sv.anonymous ? ' · anonymous' : ''}</div>
    <div class="stack" style="gap:4px;margin-top:6px">${sv.options.map((o, i) => mine && open && my === undefined ? `<button class="btn sm" data-act="svVote" data-id="${sv.id}" data-i="${i}" style="justify-content:flex-start">${esc(o)}</button>`
        : `<div class="row" style="gap:8px"><div class="grow small">${esc(o)}${my === i ? ' ✓' : ''}</div><div style="width:120px;height:10px;border:1.5px solid var(--ink)"><div style="height:100%;width:${total ? Math.round(counts[i] / total * 100) : 0}%;background:var(--pop)"></div></div><span class="tiny num" style="width:36px">${total ? Math.round(counts[i] / total * 100) : 0}%</span></div>`).join('')}</div></div>`;
}
function chatsModeration() {
    const list = (S.chats ?? []).slice().sort((a, b) => b.lastAt - a.lastAt);
    const open = ui.chOpen;
    const t = open ? list.find(x => x.id === open) : undefined;
    const flagged = list.filter(c => c.messages.some(m => m.flagged)).length;
    return `<p class="small muted">Teacher–parent conversations. The principal and coordinator can read every thread; messages can be sent only ${esc(S.comms?.chat.from ?? '')}–${esc(S.comms?.chat.to ?? '')} on school days, and threads close after ${S.comms?.chat.idleDays ?? 7} quiet days. There is no student chat.${flagged ? ` <b class="bad-t">${flagged} thread(s) have reported messages.</b>` : ''}</p>
  <div class="grid g-main">${card(`${icon('send', 16)} Conversations (${list.length})`, list.length ? `<div class="list">${list.map(c => `<a class="item" href="#" data-act="ui" data-k="chOpen" data-v="${c.id}" style="text-decoration:none"><div class="grow"><div class="t small">${esc(staff(c.teacherId).name)} ↔ ${esc(student(c.sid).guardian.name)} (${esc(student(c.sid).name)})</div><div class="s">${c.messages.length} message(s) · ${ago(c.lastAt)}</div></div>${c.messages.some(m => m.flagged) ? chip('Reported', 'bad') : c.status === 'closed' ? chip('Closed') : chip('Open', 'ok')}</a>`).join('')}</div>` : empty('No conversations', 'send'))}
  ${t ? card(`${icon('send', 16)} ${esc(staff(t.teacherId).name)} ↔ ${esc(student(t.sid).guardian.name)}`, `${thread(t.messages.map(m => ({ mine: m.staff, name: who(m.by), text: m.text, at: m.at, flagged: m.flagged })))}${t.status === 'open' ? `<button class="btn sm ghost" data-act="chClose" data-id="${t.id}" style="margin-top:12px">Close conversation</button>` : ''}`) : card('', empty('Open a conversation to read it', 'send'))}</div>`;
}
// ---------- Parent → Messages ----------
export function parentConnect(sid) {
    const s = student(sid);
    const t = ui.pcTab || 'chat';
    const head = pageHead('Messages', `${esc(s.name)} · talk to teachers, raise a concern, answer surveys`, tabs('pcTab', [['chat', 'Teachers'], ['help', 'Help desk'], ['surveys', 'Surveys'], ['settings', 'Settings']], t));
    if (t === 'help') {
        const mine = (S.grievances ?? []).filter(g => g.by === me());
        const open = ui.pgOpen;
        const g = open ? mine.find(x => x.id === open) : undefined;
        return `${head}<div class="grid g-main">${card(`${icon('plus', 16)} Raise a concern`, `<form class="stack" data-form="grRaise"><input type="hidden" name="sid" value="${sid}"><label class="field">About<select class="input" name="cat">${Object.entries(GRIEVANCE_CATS).map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></label>
      <label class="field">Subject<input class="input" name="subject" required maxlength="100"></label><label class="field">What happened<textarea class="input" name="text" required maxlength="2000"></textarea></label>
      <button class="btn primary" style="width:max-content">Send</button><p class="tiny faint" style="margin:0">The right team replies within ${S.comms?.grievance.slaHours ?? 48} hours; if not, the principal is told.</p></form>`)}
      ${g ? card(`${esc(g.no)} · ${esc(g.subject)}`, `${thread(g.thread.map(x => ({ mine: !x.staff, name: x.staff ? 'School' : 'You', text: x.text, at: x.at })))}${g.status !== 'closed' ? `<form class="stack" data-form="grReply" style="margin-top:12px"><input type="hidden" name="id" value="${g.id}"><textarea class="input" name="text" required maxlength="2000" placeholder="Add a message"></textarea><button class="btn sm primary" style="width:max-content">Send</button></form>` : ''}
        ${g.status === 'resolved' ? `<div class="row wrap" style="margin-top:12px"><span class="small">Resolved? Rate and close:</span>${[1, 2, 3, 4, 5].map(n => `<button class="btn sm" data-act="grClose" data-id="${g.id}" data-r="${n}">${n}★</button>`).join('')}</div>` : ''}`)
            : card(`${icon('inbox', 16)} Your tickets`, mine.length ? `<div class="list">${mine.map(x => `<a class="item" href="#" data-act="ui" data-k="pgOpen" data-v="${x.id}" style="text-decoration:none"><div class="grow"><div class="t small">${esc(x.no)} · ${esc(x.subject)}</div><div class="s">${ago(x.at)}</div></div>${chip(x.status === 'in-progress' ? 'In progress' : x.status, x.status === 'resolved' || x.status === 'closed' ? 'ok' : 'warn')}</a>`).join('')}</div>` : empty('No tickets', 'check'))}</div>`;
    }
    if (t === 'surveys') {
        const list = (S.surveys ?? []).filter(v => v.audience === 'parents' || v.audience === s.sec);
        return head + card(`${icon('chart', 16)} Surveys`, list.length ? `<div class="stack">${list.map(v => results(v, true)).join('')}</div>` : empty('No surveys', 'chart'));
    }
    if (t === 'settings') {
        const wa = S.comms?.waOptIn[me()];
        return head + card(`${icon('send', 16)} How the school reaches you`, `<div class="list"><label class="item"><div class="grow"><div class="t small">WhatsApp messages</div><div class="s">Attendance alerts, fee reminders, receipts and circulars on WhatsApp. ${wa ? `Last changed ${ago(wa.at)} by ${esc(wa.by)}.` : 'Not chosen yet.'} Emergencies may come on WhatsApp regardless.</div></div>${toggle(!!wa?.on, 'data-change="waToggle"')}</label>
      <div class="item"><div class="grow"><div class="t small">Phone notifications</div><div class="s">${server.on ? 'Turn on in your account (top right) on each phone you use.' : 'Available when the school runs on the server.'}</div></div></div></div>`)
            + card(`${icon('users', 16)} School directory`, directory(sid));
    }
    // teachers
    const teachers = [...new Set([classTeacherOf(s.sec)?.id, ...subjectsFor(s.sec).map(sub => teacherFor(s.sec, sub))].filter((x) => !!x))];
    const open = ui.pcChat;
    const th = open ? (S.chats ?? []).find(c => c.id === open) : undefined;
    return `${head}${chatOpen() ? '' : `<div class="notice">${icon('clock', 16)}<div class="small">Messages can be sent ${esc(S.comms?.chat.from ?? '')}–${esc(S.comms?.chat.to ?? '')} on school days. You can read conversations any time.</div></div>`}
  <div class="grid g-main">${card(`${icon('users', 16)} ${esc(s.name.split(' ')[0])}'s teachers`, `<div class="list">${teachers.map(id => {
        const c = (S.chats ?? []).find(x => x.sid === sid && x.teacherId === id && x.status === 'open');
        const subj = subjectsFor(s.sec).filter(sub => teacherFor(s.sec, sub) === id);
        return `<div class="item">${avatar(staff(id).name, 32)}<div class="grow"><div class="t small">${esc(staff(id).name)}</div><div class="s">${classTeacherOf(s.sec)?.id === id ? 'Class teacher' : ''}${subj.length ? `${classTeacherOf(s.sec)?.id === id ? ' · ' : ''}${esc(subj.join(', '))}` : ''}</div></div><button class="btn sm ${c ? 'primary' : ''}" data-act="chOpenP" data-sid="${sid}" data-t="${id}">${c ? `Open (${c.messages.length})` : 'Message'}</button></div>`;
    }).join('')}</div>`)}
  ${th ? chatCard(th.id) : card('', empty('Choose a teacher to message', 'send'))}</div>`;
}
function directory(sid) {
    const s = student(sid);
    const office = S.staff.filter(x => ['principal', 'office', 'accountant'].includes(x.role ?? ''));
    return `<div class="list">${[classTeacherOf(s.sec), ...office].filter(Boolean).map(x => `<div class="item">${avatar(x.name, 30)}<div class="grow"><div class="t small">${esc(x.name)}</div><div class="s">${esc(x.desig)}</div></div></div>`).join('')}</div><p class="tiny faint" style="margin:8px 0 0">Staff phone numbers aren’t shown; use Messages or the office.</p>`;
}
function chatCard(id) {
    const t = (S.chats ?? []).find(c => c.id === id);
    const other = me() === t.teacherId ? student(t.sid).guardian.name : staff(t.teacherId).name;
    return card(`${icon('send', 16)} ${esc(other)} · about ${esc(student(t.sid).name)}`, `${thread(t.messages.map(m => ({ mine: m.by === me(), name: m.by === me() ? 'You' : other, text: m.text, at: m.at, flagged: m.flagged })))}
    ${t.status === 'open' ? `<form class="row" data-form="chSend" style="margin-top:12px;gap:6px"><input type="hidden" name="id" value="${t.id}"><input class="input grow" name="text" required maxlength="1000" placeholder="${chatOpen() ? 'Write a message' : 'Outside chat hours'}" ${chatOpen() ? '' : 'disabled'}><button class="btn primary sm" ${chatOpen() ? '' : 'disabled'}>Send</button></form>
      <div class="row" style="margin-top:8px;gap:6px">${t.messages.some(m => m.by !== me()) ? `<button class="btn sm ghost" data-act="chFlag" data-id="${t.id}">Report a message</button>` : ''}<button class="btn sm ghost" data-act="chClose" data-id="${t.id}">Close</button></div>` : `<p class="tiny faint" style="margin:8px 0 0">Closed${t.closedBy ? ` · ${esc(t.closedBy)}` : ''}.</p>`}`);
}
// ---------- Teacher → Parent messages ----------
export function teacherParents() {
    const mine = (S.chats ?? []).filter(c => c.teacherId === me()).sort((a, b) => b.lastAt - a.lastAt);
    const open = ui.tcChat;
    const secs = SECTIONS.filter(sec => classTeacherOf(sec)?.id === me() || subjectsFor(sec).some(sub => teacherFor(sec, sub) === me()));
    return `${pageHead('Parent messages', `One-to-one with parents of your students, ${esc(S.comms?.chat.from ?? '')}–${esc(S.comms?.chat.to ?? '')} on school days. The principal and coordinator can read conversations.`)}
  <div class="grid g-main"><div class="stack-lg">${card(`${icon('send', 16)} Conversations`, mine.length ? `<div class="list">${mine.map(c => `<a class="item" href="#" data-act="ui" data-k="tcChat" data-v="${c.id}" style="text-decoration:none"><div class="grow"><div class="t small">${esc(student(c.sid).guardian.name)} · ${esc(student(c.sid).name)} (${esc(student(c.sid).sec)})</div><div class="s">${c.messages.length ? esc(c.messages.at(-1).text.slice(0, 60)) : 'No messages'} · ${ago(c.lastAt)}</div></div>${c.status === 'closed' ? chip('Closed') : ''}</a>`).join('')}</div>` : empty('No conversations yet', 'send'))}
    ${card(`${icon('plus', 16)} Message a parent`, `<form class="row wrap" data-form="tcStart"><select class="input grow" name="sid" required><option value="">Choose a student…</option>${secs.map(sec => `<optgroup label="${sec}">${studentsOf(sec).map(s => `<option value="${s.id}">${esc(s.name)}</option>`).join('')}</optgroup>`).join('')}</select><button class="btn sm primary">Open</button></form>`)}</div>
  ${open && mine.find(c => c.id === open) ? chatCard(open) : card('', empty('Choose a conversation', 'send'))}</div>`;
}
// ---------- PTM booking ----------
export function ptmBookingCard(sid) {
    const list = (S.ptms ?? []).filter(p => p.status === 'open' && p.date >= todayISO() && ptmTeachers(p, sid).length);
    if (!list.length)
        return card(`${icon('users', 16)} Parent–teacher meetings`, empty('No meeting open for booking', 'calendar'));
    return list.map(p => card(`${icon('users', 16)} ${esc(p.title)} · ${fwd(p.date)}`, ptmTeachers(p, sid).map(t => {
        const mine = Object.entries(p.bookings).find(([k, v]) => v === sid && k.startsWith(t + '|'))?.[0].split('|')[1];
        return `<div style="margin-bottom:12px"><div class="small"><b>${esc(staff(t).name)}</b>${mine ? ` · your slot <b>${mine}</b>` : ''}</div><div class="slots" style="margin-top:6px">${ptmSlots(p).map(tm => { const who2 = p.bookings[`${t}|${tm}`]; return `<button class="slot ${who2 === sid ? 'mine' : who2 ? 'taken' : ''}" data-act="ptmBook" data-p="${p.id}" data-sid="${sid}" data-t="${t}" data-tm="${tm}" ${who2 && who2 !== sid ? 'disabled' : ''}>${tm}</button>`; }).join('')}</div></div>`;
    }).join(''))).join('');
}
/** Teacher's own PTM schedule. */
export function teacherPtmCard() {
    const items = (S.ptms ?? []).filter(p => p.date >= todayISO()).flatMap(p => Object.entries(p.bookings).filter(([k]) => k.startsWith(me() + '|')).map(([k, sid]) => ({ p, time: k.split('|')[1], sid }))).sort((a, b) => (a.p.date + a.time).localeCompare(b.p.date + b.time));
    return card(`${icon('users', 16)} PTM bookings`, items.length ? `<div class="list">${items.map(x => `<div class="item"><span class="mono small">${fdate(x.p.date)} ${x.time}</span><div class="grow small">${esc(student(x.sid).name)} · ${esc(student(x.sid).guardian.name)}</div></div>`).join('')}</div>` : empty('No bookings yet', 'calendar'));
}
// ---------- Admin → Channels & templates ----------
export function channelsAdmin() {
    const c = S.comms;
    const keys = [...new Set([...Object.keys(DEFAULT_ROUTES), ...Object.keys(c.routes)])];
    const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    return `${pageHead('Channels & templates', 'Which alerts also go by phone notification, SMS, WhatsApp or email. In-app is always on. SMS in India needs the school’s DLT-registered sender ID and a template per alert; WhatsApp needs approved templates.')}
  <form class="stack-lg" data-form="chSave">
  ${card(`${icon('send', 16)} Routing`, `<div class="table-wrap"><table class="table"><thead><tr><th>Alert</th>${CH.map(([, l]) => `<th class="num">${l}</th>`).join('')}<th>DLT template ID</th><th>WhatsApp template</th></tr></thead><tbody>
    ${keys.map((k, i) => `<tr><td class="small"><input type="hidden" name="k${i}" value="${esc(k)}">${esc(k)}</td>${CH.map(([ch]) => `<td class="num"><input type="checkbox" class="check" name="r${i}" value="${ch}" ${(c.routes[k] ?? []).includes(ch) ? 'checked' : ''}></td>`).join('')}
      <td><input class="input sm mono" name="d${i}" value="${esc(c.templates[k]?.dlt ?? '')}" placeholder="1007…" style="width:150px"></td><td><input class="input sm" name="w${i}" value="${esc(c.templates[k]?.wa ?? '')}" placeholder="template_name" style="width:150px"></td></tr>`).join('')}
  </tbody></table></div><input type="hidden" name="n" value="${keys.length}">
  <div class="form-grid" style="margin-top:12px"><label class="field">SMS sender ID (DLT header)<input class="input mono" name="sender" value="${esc(c.senderId ?? '')}" maxlength="6" placeholder="e.g. GRNWOD"></label>
    <label class="field">Circulars from staff<select class="input" name="cirOk"><option value="0" ${c.circularApproval ? '' : 'selected'}>Go out directly</option><option value="1" ${c.circularApproval ? 'selected' : ''}>Need the principal’s approval</option></select></label></div>`)}
  ${card(`${icon('clock', 16)} Teacher–parent chat and grievances`, `<div class="form-grid"><label class="field">Chat from<input class="input" type="time" name="cfrom" value="${c.chat.from}"></label><label class="field">Chat until<input class="input" type="time" name="cto" value="${c.chat.to}"></label>
      <label class="field">Close idle threads after (days)<input class="input" type="number" name="idle" min="1" max="60" value="${c.chat.idleDays}"></label><label class="field">Grievance reply within (hours)<input class="input" type="number" name="sla" min="4" max="240" value="${c.grievance.slaHours}"></label></div>
    <div class="row wrap" style="margin-top:8px">${days.map((d, i) => `<label class="check-row"><input type="checkbox" class="check" name="days" value="${i}" ${c.chat.days.includes(i) ? 'checked' : ''}> ${d}</label>`).join('')}</div>
    <div class="form-grid" style="margin-top:12px">${Object.entries(GRIEVANCE_CATS).map(([k, l]) => `<label class="field">${l}<select class="input" name="o_${k}">${S.roles.filter(r => r.portal === 'School').map(r => `<option value="${r.id}" ${c.grievance.owners[k] === r.id ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</select></label>`).join('')}</div>`)}
  <button class="btn primary" style="width:max-content">${icon('check', 16)} Save</button></form>`;
}
/** Turns on phone notifications for this phone (server mode). */
export async function enablePush() {
    if (!('serviceWorker' in navigator) || !('PushManager' in window))
        return toast('This browser can’t receive notifications. On iPhone, add the app to the Home Screen first.', 'bad', 7000);
    const perm = await Notification.requestPermission();
    if (perm !== 'granted')
        return toast('Notifications were not allowed.', 'bad');
    try {
        const { key } = await api('/api/push/key');
        const reg = await navigator.serviceWorker.ready;
        const b64 = (s) => { const p = '='.repeat((4 - s.length % 4) % 4); const raw = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(raw, c => c.charCodeAt(0)); };
        const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(key) });
        await api('/api/push/subscribe', sub.toJSON());
        toast('Phone notifications are on for this phone.');
    }
    catch (e) {
        toast(esc(errMsg(e)), 'bad');
    }
}
export const comActions = {
    emAck: (d) => { C.ackEmergency(d.id || ''); rerender(); },
    emSend: async (fd, f) => { if (await ask('Send this emergency message now?', `${esc(fd.title)} — it goes to everyone chosen by every channel.`, { ok: 'Send now', danger: true }))
        done(C.sendEmergency({ title: fd.title, body: fd.body, audience: fd.audience }), () => f.reset()); },
    emEnd: (d) => done(C.endEmergency(d.id || '')),
    cmDelivery: async (d) => {
        try {
            const r = await api(`/api/school/delivery/${encodeURIComponent(d.id || '')}`);
            const by = {};
            r.rows.forEach(x => { (by[x.channel] ||= {})[x.status] = x.n; });
            openModal(`${modalHead('Delivery', 'Per channel. “Simulated” means no provider keys are set yet.')}${Object.keys(by).length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Channel</th><th class="num">Sent</th><th class="num">Simulated</th><th class="num">Failed</th></tr></thead><tbody>${Object.entries(by).map(([ch, v]) => `<tr><td>${esc(ch)}</td><td class="num">${v.sent ?? 0}</td><td class="num">${v.simulated ?? 0}</td><td class="num">${v.failed ?? 0}</td></tr>`).join('')}</tbody></table></div>` : empty('Only in-app so far (no other channel chosen, or no one reachable)', 'send')}
        ${r.failed.length ? `<h4 class="small muted" style="margin:12px 0 4px">FAILED</h4><div class="list">${r.failed.map(x => `<div class="item small">${esc(x.channel)} · ${esc(x.recipient)} — ${esc(x.error ?? '')}</div>`).join('')}</div>` : ''}`);
        }
        catch (e) {
            toast(esc(errMsg(e)), 'bad');
        }
    },
    ptmCreate: (fd) => done(C.createPtm({ title: String(fd.title), date: String(fd.date), from: String(fd.from), to: String(fd.to), slotMin: Number(fd.slot), mode: String(fd.mode), secs: [].concat(fd.secs || []) })),
    ptmClose: (d) => done(C.closePtm(d.id || '')),
    ptmBook: (d) => done(C.bookSlot(d.p || '', d.sid || '', d.t || '', d.tm || '')),
    grRaise: (fd, f) => done(C.raiseGrievance({ sid: fd.sid, cat: fd.cat, subject: fd.subject, text: fd.text }), () => f.reset()),
    grReply: (fd, f, e) => { const st = e?.submitter?.value; done(C.replyGrievance(fd.id, fd.text, st === 'resolved' ? 'resolved' : undefined), () => f.reset()); },
    grClose: (d) => done(C.closeGrievance(d.id || '', Number(d.r))),
    svCreate: (fd, f) => done(C.createSurvey({ question: fd.question, options: (fd.options || '').split('\n'), audience: fd.audience, closes: fd.closes, anonymous: fd.anon === '1' }), () => f.reset()),
    svVote: (d) => done(C.vote(d.id || '', Number(d.i)), rerender),
    waToggle: (_d, el) => done(C.setWhatsApp(me(), el.checked)),
    chOpenP: (d) => { const r = C.openChat(d.sid || '', d.t || ''); if (r.error)
        return toast(esc(r.error), 'bad'); ui.pcChat = r.id; rerender(); },
    tcStart: (fd) => { const r = C.openChat(fd.sid, me()); if (r.error)
        return toast(esc(r.error), 'bad'); ui.tcChat = r.id; rerender(); },
    chSend: (fd, f) => done(C.sendMessage(fd.id, fd.text), () => { f.reset(); rerender(); }),
    chFlag: async (d) => { const t = (S.chats ?? []).find(c => c.id === d.id); const m = [...(t?.messages ?? [])].reverse().find(x => x.by !== me()); if (!m)
        return; const r = await ask('Report the last message?', esc(m.text.slice(0, 200)), { ok: 'Report', danger: true, input: 'What’s wrong with it', required: true }); if (typeof r === 'string')
        done(C.flagMessage(d.id || '', m.id, r)); },
    chClose: (d) => done(C.closeChat(d.id || ''), rerender),
    chSave: (fd) => {
        const n = Number(fd.n);
        const routes = {};
        const templates = {};
        for (let i = 0; i < n; i++) {
            const k = String(fd['k' + i]);
            routes[k] = [].concat(fd['r' + i] || []);
            const dlt = String(fd['d' + i] || '').trim(), wa = String(fd['w' + i] || '').trim();
            if (dlt || wa)
                templates[k] = { dlt: dlt || undefined, wa: wa || undefined };
        }
        const owners = Object.fromEntries(Object.keys(GRIEVANCE_CATS).map(k => [k, String(fd['o_' + k])]));
        done(C.saveChannels({ routes, templates, senderId: String(fd.sender || '').trim().toUpperCase(), circularApproval: fd.cirOk === '1', chat: { from: String(fd.cfrom), to: String(fd.cto), days: [].concat(fd.days || []).map(Number), idleDays: Number(fd.idle) || 7 }, slaHours: Number(fd.sla), owners }));
    },
    pushOn: () => { void enablePush(); },
};
export { closeModal, childrenOf };
