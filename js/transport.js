import { S, uid, emit, notify, commit, todayISO, nowHM, actorName, must, student, onSchoolLoad, roleHolders, addDays, dfmt, rupee, classTeacherOf } from './store.js';
import { onJobs } from './attn.js';
import { postPurchase } from './finance.js';
// sample map points for the seeded routes (approximate Bengaluru locations)
const PTS = {
    R1: [[12.9784, 77.6408], [12.9610, 77.6387], [12.9634, 77.6528], [12.9719, 77.6412]],
    R2: [[12.9352, 77.6245], [12.9410, 77.6260], [12.9451, 77.6312], [12.9580, 77.6440], [12.9719, 77.6412]],
    R3: [[12.9855, 77.7310], [12.9591, 77.6974], [12.9686, 77.7145], [12.9719, 77.6412]],
};
onSchoolLoad((st, ctx) => {
    st.vehicles ||= [];
    st.crew ||= [];
    st.boarding ||= {};
    st.busPos ||= {};
    st.vehicleLog ||= [];
    st.routes.forEach(r => {
        if (!r.vehicleId) {
            let v = st.vehicles.find(x => x.reg === r.vehicle);
            if (!v) {
                v = { id: uid('vh'), reg: r.vehicle, capacity: r.capacity, fitness: r.fitness, permit: r.insurance, insurance: r.insurance, puc: r.puc, gps: r.gps };
                st.vehicles.push(v);
            }
            r.vehicleId = v.id;
        }
        const crew = (name, role) => { if (!name)
            return undefined; let c = st.crew.find(x => x.name === name && x.role === role); if (!c) {
            c = { id: uid('cr'), name, role, phone: '', police: 'Verified', ...(role === 'driver' ? { licence: '', licenceExpiry: '' } : {}) };
            const sf = st.staff.find(x => x.name === name);
            if (sf) {
                c.staffId = sf.id;
                c.phone = sf.phone;
            }
            st.crew.push(c);
        } return c.id; };
        r.driverId ||= crew(r.driver, 'driver');
        r.attendantId ||= crew(r.attendant, 'attendant');
        if (ctx?.sample && !r.points && PTS[r.id])
            r.points = PTS[r.id].slice(0, r.stops.length);
    });
    st.students.forEach(s => { if (s.route && !s.stop) {
        const r = st.routes.find(x => x.id === s.route);
        s.stop = r?.stops[(s.roll % Math.max(1, r.stops.length - 1))]?.[0];
    } });
    if (!st.roles.some(r => r.id === 'transport'))
        st.roles.splice(3, 0, { id: 'transport', name: 'Transport Manager', portal: 'School', users: 1, system: true, perms: { transport: ['view', 'create', 'edit', 'approve', 'export'], attendance: ['view'], communication: ['view', 'create'] } });
    if (!st.roles.some(r => r.id === 'attendant'))
        st.roles.splice(4, 0, { id: 'attendant', name: 'Bus Attendant', portal: 'School', users: 0, system: true, perms: { transport: ['view', 'create'] } });
});
// ---------- helpers ----------
export const routeOf = (id) => S.routes.find(r => r.id === id);
export const ridersOf = (routeId) => S.students.filter(s => !s.left && s.route === routeId);
export const vehicleOf = (r) => S.vehicles?.find(v => v.id === r.vehicleId);
const tripOf = (date, routeId, trip) => (((S.boarding[date] ||= {})[routeId] ||= {})[trip] ||= { marks: {} });
export const tripLog = (date, routeId, trip) => S.boarding?.[date]?.[routeId]?.[trip];
const attendantOf = (r) => S.crew?.find(c => c.id === r.attendantId)?.staffId;
const managers = () => { const m = roleHolders('transport'); return m.length ? m : ['stf_principal']; };
/** Fare for one instalment from a stop: the route's fare for the stop, else the fee structure's transport head. */
export const fareFor = (r, stop) => r.fares?.[stop] ?? S.fees?.heads.find(h => h.appliesTo === 'transport' && h.active)?.flat ?? 0;
/** Distance in metres between two points. */
const dist = (a, b) => { const R = 6371000, t = (x) => x * Math.PI / 180; const dLa = t(b[0] - a[0]), dLo = t(b[1] - a[1]); const h = Math.sin(dLa / 2) ** 2 + Math.cos(t(a[0])) * Math.cos(t(b[0])) * Math.sin(dLo / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
/** Where a position sits along the route (0 = first stop, 1 = school), from the nearest segment of its map points. */
export function progressOn(r, lat, lng) {
    const p = r.points;
    if (!p || p.length < 2)
        return 0;
    let best = { d: Infinity, at: 0 };
    const segs = p.length - 1;
    for (let i = 0; i < segs; i++) {
        const [a, b] = [p[i], p[i + 1]];
        const ax = a[1], ay = a[0], bx = b[1], by = b[0];
        const t = Math.max(0, Math.min(1, ((lng - ax) * (bx - ax) + (lat - ay) * (by - ay)) / (((bx - ax) ** 2 + (by - ay) ** 2) || 1)));
        const d = dist([lat, lng], [ay + t * (by - ay), ax + t * (bx - ax)]);
        if (d < best.d)
            best = { d, at: (i + t) / segs };
    }
    return best.at;
}
/** Live position for the parent app when it is less than five minutes old. */
export function livePos(routeId) {
    const pos = S.busPos?.[routeId];
    const r = routeOf(routeId);
    if (!pos || !r || Date.now() - pos.at > 5 * 60000)
        return null;
    return { ...pos, p: progressOn(r, pos.lat, pos.lng) };
}
export const TR = {
    saveVehicle(v) {
        const reg = (v.reg || '').toUpperCase().replace(/\s+/g, '-').trim();
        if (!/^[A-Z]{2}-?\d{1,2}-?[A-Z]{0,3}-?\d{1,4}$/.test(reg))
            return { error: 'Registration should look like KA-01-F-4521.' };
        if (!(v.capacity >= 4 && v.capacity <= 80))
            return { error: 'Seating capacity must be 4–80.' };
        for (const k of ['fitness', 'permit', 'insurance', 'puc'])
            if (!/^\d{4}-\d{2}-\d{2}$/.test(v[k] || ''))
                return { error: `Give the ${k === 'puc' ? 'pollution certificate' : k} expiry date.` };
        if (S.vehicles.some(x => x.reg === reg && x.id !== v.id))
            return { error: 'This vehicle is already registered.' };
        const x = v.id ? S.vehicles.find(y => y.id === v.id) : undefined;
        const rec = { id: x?.id ?? uid('vh'), reg, capacity: Math.round(v.capacity), fitness: v.fitness, permit: v.permit, insurance: v.insurance, puc: v.puc, gps: v.gps?.trim() || undefined, gpsDevice: v.gpsDevice?.trim() || undefined };
        if (x)
            Object.assign(x, rec);
        else
            S.vehicles.push(rec);
        S.routes.filter(r => r.vehicleId === rec.id).forEach(r => { r.vehicle = rec.reg; r.capacity = rec.capacity; r.fitness = rec.fitness; r.insurance = rec.insurance; r.puc = rec.puc; });
        const soon = ['fitness', 'permit', 'insurance', 'puc'].filter(k => rec[k] <= addDays(todayISO(), 30));
        const ev = emit('VehicleSaved', `${rec.reg} · ${rec.capacity} seats`, [soon.length ? `Expiring within 30 days: ${soon.join(', ')}` : 'All certificates valid for 30+ days', 'Expiry reminders scheduled']);
        commit();
        return { ev };
    },
    saveCrew(c) {
        if (!c.name?.trim())
            return { error: 'Give the name.' };
        if (!/^\d{10}$/.test((c.phone || '').replace(/\D/g, '').slice(-10)))
            return { error: 'Give a 10-digit mobile number.' };
        if (c.role === 'driver' && (!c.licence?.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(c.licenceExpiry || '')))
            return { error: 'A driver needs a licence number and its expiry date.' };
        if (c.role === 'driver' && c.licenceExpiry < todayISO())
            return { error: 'The driving licence has expired.' };
        const x = c.id ? S.crew.find(y => y.id === c.id) : undefined;
        const rec = { id: x?.id ?? uid('cr'), name: c.name.trim(), role: c.role, phone: c.phone.replace(/\D/g, '').slice(-10), licence: c.licence?.trim(), licenceExpiry: c.licenceExpiry, police: c.police === 'Verified' ? 'Verified' : 'Pending', staffId: c.staffId || x?.staffId };
        if (x)
            Object.assign(x, rec);
        else
            S.crew.push(rec);
        S.routes.forEach(r => { if (r.driverId === rec.id)
            r.driver = rec.name; if (r.attendantId === rec.id)
            r.attendant = rec.name; });
        const ev = emit('CrewSaved', `${rec.name} (${rec.role})`, [rec.police === 'Pending' ? 'Police verification pending: cannot be put on a route' : 'Verified']);
        commit();
        return { ev };
    },
    saveRoute(r) {
        if (!r.name?.trim())
            return { error: 'Give the route a name.' };
        const v = S.vehicles.find(x => x.id === r.vehicleId);
        if (!v)
            return { error: 'Choose a vehicle.' };
        if (v.fitness < todayISO() || v.insurance < todayISO())
            return { error: `${v.reg} has an expired fitness or insurance certificate.` };
        const d = S.crew.find(x => x.id === r.driverId && x.role === 'driver');
        const a = S.crew.find(x => x.id === r.attendantId && x.role === 'attendant');
        if (!d || !a)
            return { error: 'Choose a driver and an attendant.' };
        if (d.police !== 'Verified' || a.police !== 'Verified')
            return { error: 'Driver and attendant need police verification first.' };
        const stops = (r.stops || []).filter(s => s.name?.trim());
        if (stops.length < 2)
            return { error: 'A route needs at least two stops.' };
        for (let i = 0; i < stops.length; i++) {
            if (!/^\d\d:\d\d$/.test(stops[i].time))
                return { error: `${stops[i].name}: give the time.` };
            if (i && stops[i].time <= stops[i - 1].time)
                return { error: `${stops[i].name}: times must go forward.` };
        }
        const other = S.routes.find(x => x.vehicleId === v.id && x.id !== r.id);
        if (other)
            return { error: `${v.reg} already runs ${other.id}.` };
        const ex = r.id ? S.routes.find(x => x.id === r.id) : undefined;
        const id = ex?.id ?? `R${S.routes.length + 1}`;
        const rec = { ...(ex ?? {}), id, name: r.name.trim(), vehicle: v.reg, vehicleId: v.id, capacity: v.capacity, driver: d.name, driverId: d.id, attendant: a.name, attendantId: a.id, stops: stops.map(s => [s.name.trim(), s.time]), fitness: v.fitness, insurance: v.insurance, puc: v.puc, gps: v.gps ?? '',
            fares: Object.fromEntries(stops.filter(s => Number(s.fare) > 0).map(s => [s.name.trim(), Math.round(Number(s.fare))])), points: stops.every(s => s.lat && s.lng) ? stops.map(s => [Number(s.lat), Number(s.lng)]) : ex?.points };
        if (ex)
            Object.assign(ex, rec);
        else
            S.routes.push(rec);
        const riders = ridersOf(id);
        const gone = riders.filter(s => s.stop && !rec.stops.some(x => x[0] === s.stop));
        gone.forEach(s => { s.stop = rec.stops[0][0]; notify(s.parentId, 'Bus stop changed', `${s.name.split(' ')[0]}: ${rec.id} now picks up at ${s.stop}. Please confirm with the transport desk.`, 'bus', 'parent/bus'); });
        const ev = emit('RouteSaved', `${id} · ${rec.name}: ${stops.length} stops · ${v.reg}`, [`${riders.length} rider(s)`, gone.length ? `${gone.length} rider(s) whose stop was removed moved to ${rec.stops[0][0]}` : 'Stops unchanged for riders', 'Parent app and the attendant’s list updated']);
        commit();
        return { ev };
    },
    /** Allocates a student to a route and stop (or removes them), rewriting future transport demands. */
    allocateBus(sid, routeId, stop) {
        const s = must(student(sid));
        if (s.left)
            return { error: 'This student has left.' };
        const r = routeId ? routeOf(routeId) : undefined;
        if (routeId && !r)
            return { error: 'Unknown route.' };
        if (r && !r.stops.some(x => x[0] === stop))
            return { error: 'Choose a stop on this route.' };
        if (r && r.id !== s.route && ridersOf(r.id).length >= r.capacity)
            return { error: `${r.id} is full (${r.capacity} seats).` };
        const today = todayISO();
        const prev = s.route;
        // future unpaid transport demands go; new ones follow the stop's fare
        const removed = S.demands.filter(d => d.sid === sid && d.status === 'due' && d.due > today && /transport/i.test(d.head));
        S.demands = S.demands.filter(d => !removed.includes(d));
        s.route = r?.id ?? null;
        s.stop = r ? stop : undefined;
        const added = [];
        if (r && S.fees) {
            const amt = fareFor(r, stop);
            S.fees.instalments.filter(i => i.due > today).forEach(i => added.push({ id: uid('dm'), sid, title: `Transport fee (${r.id} · ${stop}) · ${i.name}`, head: 'Transport fee', headId: S.fees.heads.find(h => h.appliesTo === 'transport')?.id, q: i.name, amount: amt, due: i.due, status: 'due' }));
            S.demands.push(...added);
        }
        notify(s.parentId, r ? 'Bus allocated' : 'Bus stopped', r ? `${s.name.split(' ')[0]}: ${r.id} ${r.name}, stop ${stop} at ${r.stops.find(x => x[0] === stop)[1]}` : `${s.name.split(' ')[0]} no longer uses school transport`, 'bus', 'parent/bus');
        const ct = classTeacherOf(s.sec);
        if (ct)
            notify(ct.id, 'Transport change', `${s.name}: ${r ? `${r.id} · ${stop}` : 'no bus'}`, 'bus', 'teacher/class');
        const ev = emit('TransportAllocated', `${s.name}: ${prev ?? 'none'} → ${r ? `${r.id} · ${stop}` : 'none'}`, [
            `${removed.length} future transport instalment(s) cancelled`, added.length ? `${added.length} instalment(s) of ${rupee(added[0].amount)} raised` : 'No transport fees from now', 'Route roster and the attendant’s list updated', 'Class teacher told'
        ]);
        commit();
        return { ev };
    },
    /** Attendant marks a rider on a trip, with the phone's location; the parent is told. */
    markBoarding(routeId, trip, sid, mark, loc) {
        const r = routeOf(routeId);
        if (!r)
            return { error: 'Unknown route.' };
        const s = must(student(sid));
        if (s.route !== routeId)
            return { error: `${s.name} isn’t on ${routeId}.` };
        if (!['am', 'pm'].includes(trip) || !['boarded', 'absent', 'dropped'].includes(mark))
            return { error: 'Choose the trip and the mark.' };
        const date = todayISO();
        const log = tripOf(date, routeId, trip);
        const t = nowHM();
        if (mark === 'dropped' && log.marks[sid]?.s !== 'boarded')
            return { error: 'Mark boarded before dropped.' };
        log.marks[sid] = { s: mark, at: t, lat: loc?.lat, lng: loc?.lng };
        log.start ||= t;
        log.by = actorName();
        if (loc && loc.lat && loc.lng)
            S.busPos[routeId] = { lat: loc.lat, lng: loc.lng, at: Date.now(), src: 'phone' };
        const first = s.name.split(' ')[0];
        if (mark !== 'absent')
            notify(s.parentId, mark === 'boarded' ? 'Boarded the bus' : 'Dropped', `${first} ${mark === 'boarded' ? `boarded ${r.id}` : `was dropped at ${s.stop ?? 'the stop'}`} at ${t}`, 'bus', 'parent/bus');
        // safety: boarded in the morning but marked absent in class
        const present = S.att[date]?.[s.sec];
        const inClass = present?.submitted ? present.marks[sid] : undefined;
        const alerts = [];
        if (trip === 'am' && mark === 'boarded' && inClass === 'A') {
            [...managers(), classTeacherOf(s.sec)?.id].filter(Boolean).forEach(id => notify(id, 'Boarded but absent in class', `${s.name} (${s.sec}) boarded ${r.id} at ${t} but is marked absent`, 'alert', 'school/transport'));
            alerts.push('Exception: marked absent in class');
        }
        const ev = emit('BusBoarding', `${r.id} ${trip.toUpperCase()} · ${s.name}: ${mark}`, [loc ? `GPS stamp ${loc.lat.toFixed(4)}, ${loc.lng.toFixed(4)}` : 'No location', mark === 'absent' ? 'Not on the bus' : 'Parent notified', ...alerts]);
        commit();
        return { ev };
    },
    endTrip(routeId, trip) {
        const r = routeOf(routeId);
        if (!r)
            return { error: 'Unknown route.' };
        const date = todayISO();
        const log = tripOf(date, routeId, trip);
        const riders = ridersOf(routeId);
        const missing = riders.filter(s => !log.marks[s.id]);
        const notDropped = trip === 'pm' ? riders.filter(s => log.marks[s.id]?.s === 'boarded') : [];
        if (missing.length)
            return { error: `${missing.length} rider(s) not marked yet: ${missing.slice(0, 3).map(s => s.name).join(', ')}.` };
        log.end = nowHM();
        if (notDropped.length)
            managers().forEach(id => notify(id, 'Not dropped', `${r.id} PM: ${notDropped.map(s => s.name).join(', ')} boarded but not marked dropped`, 'alert', 'school/transport'));
        const boarded = Object.values(log.marks).filter(m => m.s !== 'absent').length;
        const ev = emit('TripEnded', `${r.id} ${trip.toUpperCase()}: ${boarded}/${riders.length} on board`, [notDropped.length ? `Alert: ${notDropped.length} not dropped` : 'Every rider accounted for', 'Trip record saved with GPS stamps']);
        commit();
        return { ev };
    },
    /** Position from the attendant's phone or (server) an AIS-140 tracker. */
    updatePosition(routeId, lat, lng, src = 'phone', speed) {
        if (!routeOf(routeId))
            return { error: 'Unknown route.' };
        if (!(Math.abs(lat) <= 90 && Math.abs(lng) <= 180))
            return { error: 'Bad position.' };
        const last = S.busPos[routeId];
        if (last && last.src === src && Date.now() - last.at < 30000)
            return { error: 'Position updated less than 30 seconds ago.' };
        S.busPos[routeId] = { lat, lng, at: Date.now(), src, speed };
        return { ev: { id: uid('ev'), at: Date.now(), type: 'BusPosition', actor: actorName(), portal: 'system', summary: `${routeId} ${lat.toFixed(4)},${lng.toFixed(4)}`, effects: [] } };
    },
    logVehicle(x) {
        const v = S.vehicles.find(y => y.id === x.vehicleId);
        if (!v)
            return { error: 'Choose a vehicle.' };
        if (!['fuel', 'service', 'repair'].includes(x.kind) || !(x.amount > 0))
            return { error: 'Give the kind and the amount.' };
        if (x.kind === 'fuel' && !(Number(x.litres) > 0))
            return { error: 'Give the litres.' };
        const last = S.vehicleLog.filter(l => l.vehicleId === v.id).sort((a, b) => b.odometer - a.odometer)[0];
        if (last && x.odometer < last.odometer)
            return { error: `Odometer can’t go back (last ${last.odometer} km).` };
        const voucher = postPurchase(x.amount, `${v.reg} ${x.kind}`, `VEH-${v.reg}-${x.date}`);
        S.vehicleLog.push({ id: uid('vl'), vehicleId: v.id, kind: x.kind, date: x.date, odometer: Math.round(x.odometer), litres: x.litres ? Number(x.litres) : undefined, amount: Math.round(x.amount), note: x.note?.trim() ?? '', by: actorName(), voucher });
        const km = last ? x.odometer - last.odometer : 0;
        const fuel = x.kind === 'fuel' && last && x.litres ? Math.round(km / Number(x.litres) * 10) / 10 : null;
        const ev = emit('VehicleLogged', `${v.reg}: ${x.kind} ${rupee(x.amount)}`, [voucher ? `Posted to the ledger (${voucher})` : 'Recorded', fuel ? `${fuel} km per litre since the last entry` : `Odometer ${Math.round(x.odometer)} km`]);
        commit();
        return { ev };
    },
};
// ---------- jobs: certificate and licence expiry ----------
onJobs(() => {
    const soon = addDays(todayISO(), 30);
    const out = [];
    (S.vehicles ?? []).forEach(v => ['fitness', 'permit', 'insurance', 'puc'].forEach(k => { const key = `exp:${v.id}:${k}:${v[k]}`; if (v[k] <= soon && !S.seq[key]) {
        S.seq[key] = 1;
        managers().forEach(id => notify(id, 'Vehicle certificate expiring', `${v.reg}: ${k === 'puc' ? 'pollution certificate' : k} ${v[k] < todayISO() ? 'expired' : 'expires'} ${dfmt(v[k])}`, 'bus', 'school/transport'));
        out.push(`${v.reg} ${k}`);
    } }));
    (S.crew ?? []).filter(c => c.licenceExpiry).forEach(c => { const key = `lic:${c.id}:${c.licenceExpiry}`; if (c.licenceExpiry <= soon && !S.seq[key]) {
        S.seq[key] = 1;
        managers().forEach(id => notify(id, 'Driving licence expiring', `${c.name}: ${dfmt(c.licenceExpiry)}`, 'bus', 'school/transport'));
        out.push(`${c.name} licence`);
    } });
    return out.length ? [`Transport expiry reminders: ${out.join(', ')}`] : [];
});
/** The rider list for the attendant: stop order, with today's class attendance and leave. */
export function runList(routeId, trip) {
    const r = routeOf(routeId);
    if (!r)
        return [];
    const today = todayISO();
    const log = tripLog(today, routeId, trip);
    const order = (trip === 'am' ? r.stops : [...r.stops].reverse()).map(x => x[0]);
    return ridersOf(routeId).map(s => ({ s, stop: s.stop ?? r.stops[0][0], time: r.stops.find(x => x[0] === s.stop)?.[1] ?? '', mark: log?.marks[s.id]?.s,
        inClass: S.att[today]?.[s.sec]?.submitted ? S.att[today][s.sec].marks[s.id] : undefined,
        onLeave: S.studentLeaves.some(l => l.sid === s.id && l.status === 'approved' && l.from <= today && l.to >= today) }))
        .sort((a, b) => order.indexOf(a.stop) - order.indexOf(b.stop));
}
/** Was the rider marked on the bus this morning? Used to flag not-boarded riders in the class register. */
export const boardedToday = (sid) => { const s = student(sid); return s.route ? tripLog(todayISO(), s.route, 'am')?.marks[sid]?.s : undefined; };
export { attendantOf };
