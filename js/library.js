import { S, uid, emit, notify, commit, todayISO, actorName, student, staff, onSchoolLoad, addDays, dfmt, rupee, classOfSection, roleHolders } from './store.js';
import { onJobs } from './attn.js';
onSchoolLoad(st => {
    st.libraryPolicy ||= { loanDays: { student: 14, staff: 30 }, maxBooks: { primary: 1, middle: 2, secondary: 3, staff: 5 }, finePerDay: 2, maxRenewals: 2, lostFlat: 500, holdDays: 3 };
    let n = st.seq.accession ?? 0;
    st.books.forEach(b => {
        if (!b.items) {
            const out = st.loans.filter(l => l.bookId === b.id && !l.returned);
            b.items = Array.from({ length: b.copies }, (_, i) => ({ acc: `ACC-${String(++n).padStart(5, '0')}`, status: i < out.length ? 'out' : 'in' }));
            out.forEach((l, i) => { l.acc ||= b.items[i].acc; });
        }
    });
    st.seq.accession = n;
});
// ---------- rules ----------
export const isbnValid = (raw) => {
    const s = raw.replace(/[-\s]/g, '').toUpperCase();
    if (/^\d{9}[\dX]$/.test(s))
        return [...s].reduce((a, ch, i) => a + (ch === 'X' ? 10 : Number(ch)) * (10 - i), 0) % 11 === 0;
    if (/^\d{13}$/.test(s))
        return [...s].reduce((a, ch, i) => a + Number(ch) * (i % 2 ? 3 : 1), 0) % 10 === 0;
    return false;
};
const isStaff = (id) => S.staff.some(x => x.id === id);
export const memberName = (id) => isStaff(id) ? staff(id).name : student(id)?.name ?? id;
/** How many books a member may hold and for how long. */
export function memberRule(id) {
    const p = S.libraryPolicy;
    if (isStaff(id))
        return { max: p.maxBooks.staff, days: p.loanDays.staff };
    const lv = classOfSection(student(id).sec)?.level ?? 0;
    return { max: lv <= 5 ? p.maxBooks.primary : lv <= 8 ? p.maxBooks.middle : p.maxBooks.secondary, days: p.loanDays.student };
}
export const loansOf = (id) => S.loans.filter(l => l.sid === id && !l.returned);
export const bookByAcc = (acc) => {
    for (const b of S.books) {
        const item = b.items?.find(i => i.acc === acc.trim().toUpperCase());
        if (item)
            return { b, item };
    }
    return undefined;
};
const overdueDays = (l, on = todayISO()) => Math.max(0, Math.round((Date.parse(on) - Date.parse(l.due)) / 86400000));
const sync = (b) => { b.copies = b.items.filter(i => i.status !== 'lost').length; b.available = b.items.filter(i => i.status === 'in').length; };
const charge = (sid, title, head, amount) => { if (!isStaff(sid) && amount > 0)
    S.demands.push({ id: uid('dm'), sid, title, head, q: 'Fine', amount, due: todayISO(), status: 'due' }); };
const librarians = () => { const l = roleHolders('librarian'); return l.length ? l : S.staff.filter(x => /librar/i.test(x.desig)).map(x => x.id); };
export const LB = {
    addBook(x) {
        const isbn = (x.isbn || '').replace(/[-\s]/g, '').toUpperCase();
        if (isbn && !isbnValid(isbn))
            return { error: 'That ISBN has a wrong check digit.' };
        if (!x.title?.trim() || !x.author?.trim())
            return { error: 'Give the title and author.' };
        if (!(x.copies >= 1 && x.copies <= 200))
            return { error: 'Copies must be 1–200.' };
        if (x.digitalUrl && !/^https:\/\//.test(x.digitalUrl))
            return { error: 'Digital links must start with https://' };
        const existing = isbn ? S.books.find(b => b.isbn.replace(/[-\s]/g, '') === isbn) : undefined;
        let n = S.seq.accession ?? 0;
        const newItems = Array.from({ length: Math.round(x.copies) }, () => ({ acc: `ACC-${String(++n).padStart(5, '0')}`, status: 'in' }));
        S.seq.accession = n;
        if (existing) {
            existing.items = [...(existing.items ?? []), ...newItems];
            sync(existing);
        }
        else {
            const b = { id: uid('bk'), title: x.title.trim(), author: x.author.trim(), cat: x.cat?.trim() || 'General', copies: 0, available: 0, isbn, reservations: [], items: newItems, price: x.price ? Math.round(x.price) : undefined, digitalUrl: x.digitalUrl || undefined };
            sync(b);
            S.books.push(b);
        }
        const ev = emit('BooksAccessioned', `${x.title.trim()}: ${newItems.length} cop${newItems.length === 1 ? 'y' : 'ies'} ${newItems[0].acc}–${newItems[newItems.length - 1].acc}`, [existing ? 'Added to the existing title' : 'New title in the catalogue', 'Print the barcode labels']);
        commit();
        return { ev };
    },
    /** Issue by scanning a copy's accession number to a student or staff member. */
    issue(acc, memberId) {
        const hit = bookByAcc(acc);
        if (!hit)
            return { error: 'No copy with that accession number.' };
        const { b, item } = hit;
        if (item.status !== 'in')
            return { error: `${item.acc} is ${item.status === 'out' ? 'already issued' : item.status}.` };
        if (!isStaff(memberId) && (!student(memberId) || student(memberId).left))
            return { error: 'Not a current member.' };
        const rule = memberRule(memberId);
        const mine = loansOf(memberId);
        if (mine.some(l => l.due < todayISO()))
            return { error: `${memberName(memberId)} has an overdue book. Return it first.` };
        if (mine.length >= rule.max)
            return { error: `${memberName(memberId)} may hold ${rule.max} book(s) at a time.` };
        const queue = b.reservations.filter(r => r !== memberId);
        const held = b.holds?.find(h => h.until >= todayISO() && h.for !== memberId);
        if (held && b.available <= (b.holds ?? []).filter(h => h.until >= todayISO()).length)
            return { error: `This copy is held for ${memberName(held.for)} until ${dfmt(held.until)}.` };
        item.status = 'out';
        sync(b);
        b.reservations = b.reservations.filter(r => r !== memberId);
        b.holds = (b.holds ?? []).filter(h => h.for !== memberId);
        const loan = { id: uid('ln'), bookId: b.id, sid: memberId, issued: todayISO(), due: addDays(todayISO(), rule.days), returned: null, acc: item.acc, renewals: 0 };
        S.loans.push(loan);
        const ev = emit('BookIssued', `${b.title} (${item.acc}) → ${memberName(memberId)}`, [`Due ${dfmt(loan.due)}`, `${mine.length + 1} of ${rule.max} book(s) held`, queue.length ? `${queue.length} still waiting for this title` : 'No wait-list']);
        commit();
        return { ev };
    },
    renew(loanId) {
        const l = S.loans.find(x => x.id === loanId && !x.returned);
        if (!l)
            return { error: 'Not on loan.' };
        const b = S.books.find(x => x.id === l.bookId);
        if (l.due < todayISO())
            return { error: 'Overdue books must be returned, not renewed.' };
        if ((l.renewals ?? 0) >= S.libraryPolicy.maxRenewals)
            return { error: `Renewed ${S.libraryPolicy.maxRenewals} times already.` };
        if (b.reservations.some(r => r !== l.sid))
            return { error: 'Someone has reserved this book.' };
        l.renewals = (l.renewals ?? 0) + 1;
        l.due = addDays(l.due, memberRule(l.sid).days);
        const ev = emit('BookRenewed', `${b.title} · ${memberName(l.sid)}`, [`New due date ${dfmt(l.due)}`]);
        commit();
        return { ev };
    },
    /** Return with the fine for late days; the next reservation gets a pickup hold. */
    returnCopy(acc) {
        const hit = bookByAcc(acc);
        if (!hit)
            return { error: 'No copy with that accession number.' };
        const l = S.loans.find(x => x.acc === hit.item.acc && !x.returned);
        if (!l)
            return { error: `${hit.item.acc} isn’t on loan.` };
        const fine = overdueDays(l) * S.libraryPolicy.finePerDay;
        const b = hit.b;
        l.returned = todayISO();
        l.fine = fine;
        charge(l.sid, `Library fine — ${b.title} (${overdueDays(l)} day(s) late)`, 'Library fine', fine);
        hit.item.status = 'in';
        sync(b);
        const next = b.reservations.find(r => r !== l.sid && !(b.holds ?? []).some(h => h.for === r));
        if (next) {
            (b.holds ||= []).push({ for: next, until: addDays(todayISO(), S.libraryPolicy.holdDays) });
            notify(next, 'Reserved book ready', `${b.title}: collect by ${dfmt(addDays(todayISO(), S.libraryPolicy.holdDays))}`, 'library', isStaff(next) ? 'teacher/day' : 'student/library');
        }
        const ev = emit('BookReturnedAtDesk', `${b.title} (${hit.item.acc}) from ${memberName(l.sid)}`, [fine ? `Fine ${rupee(fine)}${isStaff(l.sid) ? ' recorded (staff)' : ' added to fee dues'}` : 'On time', next ? `Held for ${memberName(next)}` : 'Back on the shelf']);
        commit();
        return { ev };
    },
    reserve(bookId, memberId) {
        const b = S.books.find(x => x.id === bookId);
        if (!b)
            return { error: 'Not in the catalogue.' };
        if (b.reservations.includes(memberId))
            return { error: 'Already reserved.' };
        if (loansOf(memberId).some(l => l.bookId === bookId))
            return { error: 'You already have this book.' };
        b.reservations.push(memberId);
        librarians().forEach(id => notify(id, 'Book reserved', `${memberName(memberId)}: ${b.title}`, 'library', 'school/library'));
        const ev = emit('BookReserved', `${memberName(memberId)} · “${b.title}”`, [b.available ? 'Available: collect at the counter' : `Wait-list position ${b.reservations.length}`]);
        commit();
        return { ev };
    },
    markLost(loanId) {
        const l = S.loans.find(x => x.id === loanId && !x.returned);
        if (!l)
            return { error: 'Not on loan.' };
        const b = S.books.find(x => x.id === l.bookId);
        const item = b.items?.find(i => i.acc === l.acc);
        const amt = (b.price ?? S.libraryPolicy.lostFlat) + overdueDays(l) * S.libraryPolicy.finePerDay;
        l.returned = todayISO();
        l.lost = true;
        l.fine = amt;
        if (item)
            item.status = 'lost';
        sync(b);
        charge(l.sid, `Lost book — ${b.title}`, 'Library fine', amt);
        const ev = emit('BookLost', `${b.title} (${l.acc}) · ${memberName(l.sid)}`, [`${rupee(amt)} ${isStaff(l.sid) ? 'recorded for recovery' : 'added to fee dues'}`, 'Copy written off the stock']);
        commit();
        return { ev };
    },
    /** Stock verification: copies on the shelf that weren't scanned are marked missing. */
    verifyStock(scanned) {
        const seen = new Set((scanned || []).map(s => s.trim().toUpperCase()).filter(Boolean));
        if (!seen.size)
            return { error: 'Scan at least one copy.' };
        const missing = [];
        let found = 0;
        S.books.forEach(b => { (b.items ?? []).forEach(i => { if (i.status === 'in' && !seen.has(i.acc)) {
            i.status = 'missing';
            missing.push(i.acc);
        }
        else if (i.status === 'missing' && seen.has(i.acc)) {
            i.status = 'in';
            found++;
        } }); sync(b); });
        S.libraryStock = { at: Date.now(), by: actorName(), scanned: seen.size, missing };
        const ev = emit('StockVerified', `${seen.size} copies scanned · ${missing.length} missing`, [found ? `${found} copy(ies) found again` : 'No earlier missing copies found', missing.length ? `Missing: ${missing.slice(0, 5).join(', ')}${missing.length > 5 ? '…' : ''}` : 'Shelf matches the register']);
        commit();
        return { ev };
    },
    saveLibraryRules(p) {
        const nums = [p.loanDays.student, p.loanDays.staff, p.maxBooks.primary, p.maxBooks.middle, p.maxBooks.secondary, p.maxBooks.staff, p.finePerDay, p.maxRenewals, p.lostFlat, p.holdDays];
        if (nums.some(v => !(Number.isFinite(v) && v >= 0 && v <= 10000)))
            return { error: 'Check the numbers.' };
        S.libraryPolicy = p;
        const ev = emit('LibraryRulesSaved', `Students ${p.loanDays.student} days, staff ${p.loanDays.staff} days · fine ₹${p.finePerDay}/day`, ['Applies to new issues']);
        commit();
        return { ev };
    },
};
// ---------- jobs: due reminders ----------
onJobs(() => {
    const today = todayISO();
    let n = 0;
    S.loans.filter(l => !l.returned).forEach(l => {
        const d = Math.round((Date.parse(l.due) - Date.parse(today)) / 86400000);
        const stage = d === 1 ? 'due' : d === -1 ? 'over1' : d === -7 ? 'over7' : '';
        if (!stage || S.seq[`lib:${l.id}:${stage}`])
            return;
        S.seq[`lib:${l.id}:${stage}`] = 1;
        n++;
        const b = S.books.find(x => x.id === l.bookId);
        const title = b?.title ?? 'A library book';
        const body = stage === 'due' ? `${title} is due tomorrow (${dfmt(l.due)}).` : `${title} was due ${dfmt(l.due)}. Fine ₹${S.libraryPolicy.finePerDay} a day.`;
        notify(l.sid, stage === 'due' ? 'Library book due' : 'Library book overdue', body, 'library', isStaff(l.sid) ? 'teacher/day' : 'student/library');
        if (!isStaff(l.sid) && stage !== 'due')
            notify(student(l.sid).parentId, 'Library book overdue', `${student(l.sid).name.split(' ')[0]}: ${body}`, 'library', 'parent/home');
    });
    return n ? [`${n} library reminder(s)`] : [];
});
