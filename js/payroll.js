import { S, SCHOOL, uid, emit, notify, commit, todayISO, actorName, staff, me, workingDays, isWorkingDay, dateRange, dfmt, rupee, addDays, onSchoolLoad, slipHooks, leaveHooks, roleHolders, SECTIONS, countPeriods, principals } from './store.js';
import { onJobs } from './attn.js';
import { postFnF, reversePayroll } from './finance.js';
export const RATES = [{
        from: '2025-04-01', note: 'FY 2025-26 and 2026-27 rates as published. Verify each April and when the Labour Codes rules change.',
        pf: { ee: 0.12, er: 0.12, eps: 0.0833, edli: 0.005, admin: 0.005, ceiling: 15000 },
        esi: { threshold: 21000, ee: 0.0075, er: 0.0325 },
        pt: {
            Karnataka: { freq: 'monthly', slabs: [{ upTo: 24999, amt: 0 }, { upTo: Infinity, amt: 200 }] },
            Maharashtra: { freq: 'monthly', slabs: [{ upTo: 7500, amt: 0 }, { upTo: 10000, amt: 175 }, { upTo: Infinity, amt: 200 }], febExtra: 100, womenExemptUpTo: 25000 },
            Telangana: { freq: 'monthly', slabs: [{ upTo: 15000, amt: 0 }, { upTo: 20000, amt: 150 }, { upTo: Infinity, amt: 200 }] },
            'Andhra Pradesh': { freq: 'monthly', slabs: [{ upTo: 15000, amt: 0 }, { upTo: 20000, amt: 150 }, { upTo: Infinity, amt: 200 }] },
            'West Bengal': { freq: 'monthly', slabs: [{ upTo: 10000, amt: 0 }, { upTo: 15000, amt: 110 }, { upTo: 25000, amt: 130 }, { upTo: 40000, amt: 150 }, { upTo: Infinity, amt: 200 }] },
            Gujarat: { freq: 'monthly', slabs: [{ upTo: 11999, amt: 0 }, { upTo: Infinity, amt: 200 }] },
            'Tamil Nadu': { freq: 'half-yearly', months: [9, 3], slabs: [{ upTo: 21000, amt: 0 }, { upTo: 30000, amt: 180 }, { upTo: 45000, amt: 425 }, { upTo: 60000, amt: 930 }, { upTo: 75000, amt: 1025 }, { upTo: Infinity, amt: 1250 }] },
        },
        lwf: { Karnataka: { ee: 50, er: 100, months: [12] }, Maharashtra: { ee: 25, er: 75, months: [6, 12] }, 'Tamil Nadu': { ee: 20, er: 40, months: [12] } },
        tax: {
            new: { std: 75000, slabs: [[400000, 0], [800000, 0.05], [1200000, 0.10], [1600000, 0.15], [2000000, 0.20], [2400000, 0.25], [Infinity, 0.30]], rebateUpTo: 1200000, rebateMax: 60000, cess: 0.04 },
            old: { std: 50000, slabs: [[250000, 0], [500000, 0.05], [1000000, 0.20], [Infinity, 0.30]], rebateUpTo: 500000, rebateMax: 12500, cess: 0.04, limits: { '80C': 150000, '80D': 25000, '80CCD(1B)': 50000, 'Home loan interest': 200000 } },
        },
        bonus: { eligibleUpTo: 21000, minPct: 0.0833, wageFloor: 7000 },
        gratuity: { days: 15, divisor: 26, years: 5, fixedTermYears: 1, cap: 2000000 },
    }];
export const ratesOn = (date) => RATES.filter(r => r.from <= date).sort((a, b) => b.from.localeCompare(a.from))[0] ?? RATES[0];
export const LEAVE_RULES = {
    CL: { name: 'Casual leave', paid: true, perYear: 12, accrual: 'yearly', carryMax: 0, encash: false, halfDay: true, sandwich: false, for: 'all' },
    SL: { name: 'Sick leave', paid: true, perYear: 10, accrual: 'yearly', carryMax: 30, encash: false, halfDay: true, sandwich: false, for: 'all' },
    EL: { name: 'Earned leave', paid: true, perYear: 15, accrual: 'monthly', carryMax: 45, encash: true, halfDay: false, sandwich: true, for: 'all' },
    VL: { name: 'Vacation leave', paid: true, perYear: 0, accrual: 'none', carryMax: 0, encash: false, halfDay: false, sandwich: false, for: 'vacation' },
    ML: { name: 'Maternity leave', paid: true, perYear: 182, accrual: 'yearly', carryMax: 0, encash: false, halfDay: false, sandwich: false, for: 'female' },
    PL: { name: 'Paternity leave', paid: true, perYear: 7, accrual: 'yearly', carryMax: 0, encash: false, halfDay: false, sandwich: false, for: 'all' },
    CO: { name: 'Compensatory off', paid: true, perYear: 0, accrual: 'earned', carryMax: 0, encash: false, halfDay: true, sandwich: false, for: 'all' },
    OD: { name: 'On duty', paid: true, perYear: 0, accrual: 'none', carryMax: 0, encash: false, halfDay: true, sandwich: false, for: 'all' },
    LOP: { name: 'Loss of pay', paid: false, perYear: 0, accrual: 'none', carryMax: 0, encash: false, halfDay: true, sandwich: false, for: 'all' },
};
/** Teaching staff get school vacations (vacation leave) and keep any earned leave they hold; only non-teaching staff accrue EL monthly. */
export const isVacationStaff = (st) => st.type === 'Teaching';
export const leaveTypesFor = (st) => Object.keys(LEAVE_RULES).filter(t => {
    const f = LEAVE_RULES[t].for;
    return f === 'all' || (f === 'female' && st.gender !== 'M') || (f === 'vacation' && isVacationStaff(st)) || (f === 'nonvacation' && !isVacationStaff(st));
});
/** Days a leave counts: working days, or every calendar day between two working days under the sandwich rule. */
export function leaveDays(type, from, to, half = false) {
    if (half)
        return from === to && LEAVE_RULES[type].halfDay ? 0.5 : NaN;
    const range = dateRange(from, to);
    const work = range.filter(d => isWorkingDay(d, 'staff'));
    if (!work.length)
        return 0;
    if (LEAVE_RULES[type].sandwich && S.hrPolicy?.sandwich !== false)
        return dateRange(work[0], work[work.length - 1]).length;
    return work.length;
}
onSchoolLoad(st => {
    st.hrPolicy ||= { noticeDays: 30, substitutionRate: 150, examDutyRate: 300, varianceAlertPct: 10, bankFormat: 'generic', periodNorm: 30, sandwich: true, proofDeadline: '01-15', metro: false };
    st.payInputs ||= {};
    st.staffLoans ||= [];
    st.claims ||= [];
    st.taxDecl ||= {};
    st.esiCover ||= {};
    st.compOff ||= [];
    if (!st.roles.some(r => r.id === 'payroll'))
        st.roles.splice(3, 0, { id: 'payroll', name: 'Payroll Officer', portal: 'School', users: 0, system: true, perms: { hrms: ['view', 'create', 'edit', 'export'], attendance: ['view', 'export'] } });
    const acc = st.roles.find(r => r.id === 'accountant');
    if (acc && !acc.perms.hrms?.includes('approve'))
        acc.perms.hrms = [...new Set([...(acc.perms.hrms ?? []), 'view', 'approve'])];
    st.staff.forEach(x => {
        Object.keys(LEAVE_RULES).forEach(t => { if (!x.leave[t] && LEAVE_RULES[t].accrual !== 'none' && LEAVE_RULES[t].perYear)
            x.leave[t] = { bal: t === 'EL' ? Math.min(x.leave.EL?.bal ?? 0, 15) : LEAVE_RULES[t].perYear, total: LEAVE_RULES[t].perYear }; });
        if (!x.leave.CO)
            x.leave.CO = { bal: 0, total: 0 };
    });
});
// ---------- slip ----------
const fyOfMonth = (m) => { const y = Number(m.slice(0, 4)); return Number(m.slice(5, 7)) >= 4 ? `${y}-${String((y + 1) % 100).padStart(2, '0')}` : `${y - 1}-${String(y % 100).padStart(2, '0')}`; };
const fyMonths = (fy) => { const y = Number(fy.slice(0, 4)); return Array.from({ length: 12 }, (_, i) => { const mm = ((i + 3) % 12) + 1; return `${mm >= 4 ? y : y + 1}-${String(mm).padStart(2, '0')}`; }); };
const pt = (state, gross, month, st, r) => {
    const rule = r.pt[state];
    if (!rule)
        return 0;
    const mm = Number(month.slice(5, 7));
    if (rule.womenExemptUpTo && st.gender === 'F' && gross <= rule.womenExemptUpTo)
        return 0;
    if (rule.freq === 'half-yearly') {
        if (!rule.months?.includes(mm))
            return 0;
        return rule.slabs.find(s => gross * 6 <= s.upTo * 6)?.amt ?? 0;
    }
    const amt = rule.slabs.find(s => gross <= s.upTo)?.amt ?? 0;
    return amt && mm === 2 && rule.febExtra ? amt + rule.febExtra : amt;
};
function slabTax(taxable, reg) {
    let tax = 0, prev = 0;
    for (const [lim, rate] of reg.slabs) {
        if (taxable > prev)
            tax += (Math.min(taxable, lim) - prev) * rate;
        prev = lim;
    }
    if (taxable <= reg.rebateUpTo)
        tax = Math.max(0, tax - reg.rebateMax);
    else if (reg === ratesOn(todayISO()).tax.new)
        tax = Math.min(tax, taxable - reg.rebateUpTo); // marginal relief just above the rebate limit
    return Math.round(tax * (1 + reg.cess));
}
/** Annual taxable income and tax under the staff member's regime, from pay so far plus the current month projected. */
export function taxProjection(st, month, grossNow, basicNow, hraNow) {
    const fy = fyOfMonth(month);
    const months = fyMonths(fy);
    const idx = months.indexOf(month);
    const r = ratesOn(`${month}-01`);
    const locked = months.slice(0, idx).map(m => S.payroll[m]?.status === 'locked' ? S.payroll[m].slips[st.id] : undefined).filter((x) => !!x);
    const monthsLeft = 12 - idx;
    // earlier months with no locked run (before the school started payroll here) count at the current pay, from joining
    const before = months.slice(0, idx).reduce((a, m) => { const x = S.payroll[m]?.status === 'locked' ? S.payroll[m].slips[st.id] : undefined; return a + (x ? x.gross : (st.joined && `${m}-31` < st.joined) ? 0 : grossNow); }, 0);
    const annualGross = before + grossNow * monthsLeft;
    const decl = S.taxDecl?.[st.id]?.[fy];
    const regime = decl?.regime ?? (st.regime === 'Old' ? 'old' : 'new');
    const deductions = {};
    if (regime === 'old') {
        const afterDeadline = todayISO() >= `${Number(fy.slice(0, 4)) + 1}-${S.hrPolicy?.proofDeadline ?? '01-15'}`;
        const amt = (k) => { const v = decl?.items[k] ?? 0; const p = decl?.proofs?.[k]; return afterDeadline ? (p?.status === 'verified' ? v : 0) : v; };
        deductions['Standard deduction'] = r.tax.old.std;
        Object.entries(r.tax.old.limits).forEach(([k, lim]) => { const v = Math.min(lim, amt(k)); if (v)
            deductions[k] = v; });
        const rent = amt('Rent paid (yearly)');
        if (rent) {
            const b = basicNow * 12;
            const h = hraNow * 12;
            const ex = Math.max(0, Math.min(h, rent - 0.1 * b, (S.hrPolicy?.metro ? 0.5 : 0.4) * b));
            if (ex)
                deductions['HRA exemption'] = Math.round(ex);
        }
    }
    else
        deductions['Standard deduction'] = r.tax.new.std;
    const taxable = Math.max(0, Math.round(annualGross - Object.values(deductions).reduce((a, b) => a + b, 0)));
    const tax = slabTax(taxable, regime === 'old' ? r.tax.old : r.tax.new);
    const paid = locked.reduce((a, x) => a + (x.deductions['TDS'] ?? 0), 0);
    return { regime, annualGross: Math.round(annualGross), deductions, taxable, tax, paid, monthsLeft, tds: Math.max(0, Math.round((tax - paid) / monthsLeft)) };
}
const esiPeriod = (month) => { const y = Number(month.slice(0, 4)), mm = Number(month.slice(5, 7)); return mm >= 4 && mm <= 9 ? `${y}-A` : `${mm >= 10 ? y : y - 1}-B`; };
const dutyCount = (id, month) => S.exams.reduce((a, e) => a + (e.duty ?? []).filter(d => d.staffId === id && d.date.startsWith(month)).length, 0);
/** The payslip for one month under the dated statutory rates. */
export function slipFor(st, month) {
    const r = ratesOn(`${month}-01`);
    const pol = S.hrPolicy;
    const wd = workingDays(month);
    const days = Object.entries(S.staffAtt).filter(([d]) => d.startsWith(month)).map(([, v]) => v[st.id]?.status);
    const late = days.filter(x => x === 'Late').length;
    const perHalf = S.policy.attendance.latesPerHalfDay ?? 0;
    let lop = days.filter(x => x === 'A').length + days.filter(x => x === 'Half').length * 0.5 + (perHalf ? Math.floor(late / perHalf) * 0.5 : 0)
        + S.leaves.filter(l => l.staffId === st.id && l.status === 'approved' && l.from.startsWith(month)).reduce((a, l) => a + (l.lop || 0), 0);
    // joiners and leavers: only the working days they were on the rolls
    const monthDays = dateRange(`${month}-01`, `${month}-${String(new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0).getDate()).padStart(2, '0')}`).filter(d => isWorkingDay(d, 'staff'));
    const off = monthDays.filter(d => (st.joined && d < st.joined) || (st.left && d > st.left)).length;
    lop = Math.min(wd, lop + off);
    const subs = S.subs.filter(x => x.to === st.id && x.date.startsWith(month) && x.status !== 'proposed').length;
    const duty = dutyCount(st.id, month);
    const f = wd ? (wd - lop) / wd : 0;
    const inp = S.payInputs?.[month]?.[st.id] ?? {};
    const e = { Basic: st.basic * f, DA: st.da * f, HRA: st.hra * f, 'Special allowance': st.special * f };
    if (subs)
        e['Substitution allowance'] = subs * pol.substitutionRate;
    if (duty)
        e['Exam duty allowance'] = duty * pol.examDutyRate;
    if (inp.arrears)
        e.Arrears = inp.arrears;
    if (inp.encashDays)
        e[`Leave encashment (${inp.encashDays} d)`] = (st.basic + st.da) / 26 * inp.encashDays;
    const claims = (S.claims ?? []).filter(c => c.staffId === st.id && c.status === 'approved' && !c.paidIn);
    if (claims.length)
        e.Reimbursements = claims.reduce((a, c) => a + c.amount, 0);
    Object.keys(e).forEach(k => { e[k] = Math.round(e[k]); });
    const gross = Object.values(e).reduce((a, b) => a + b, 0);
    const fixedTotal = st.basic + st.da + st.hra + st.special;
    const wageRatio = Math.round((st.basic + st.da) / fixedTotal * 100);
    // Labour Codes: wages are at least half of total pay; any shortfall is added back for PF and gratuity
    const deemed = Math.max(st.basic + st.da, fixedTotal * 0.5) * f;
    const pfWage = Math.min(deemed, r.pf.ceiling);
    const pf = Math.round(pfWage * r.pf.ee);
    const eps = Math.round(Math.min(deemed, r.pf.ceiling) * r.pf.eps);
    const erEpf = Math.round(pfWage * r.pf.er) - eps;
    const per = esiPeriod(month);
    const fixedGross = fixedTotal;
    if (S.esiCover && !S.esiCover[`${st.id}|${per}`])
        S.esiCover[`${st.id}|${per}`] = fixedGross <= r.esi.threshold ? 'covered' : 'no';
    const esiOn = S.esiCover?.[`${st.id}|${per}`] === 'covered';
    const esi = esiOn ? Math.ceil(gross * r.esi.ee) : 0;
    const esiEr = esiOn ? Math.ceil(gross * r.esi.er) : 0;
    const ptAmt = pt(SCHOOL.state || 'Karnataka', gross, month, st, r);
    const lwfR = r.lwf[SCHOOL.state || 'Karnataka'];
    const lwf = lwfR?.months.includes(Number(month.slice(5, 7))) ? lwfR.ee : 0;
    const tax = taxProjection(st, month, gross, e.Basic, e.HRA);
    const d = { 'Provident fund': pf };
    if (esi)
        d.ESI = esi;
    if (ptAmt)
        d['Professional tax'] = ptAmt;
    if (lwf)
        d['Labour welfare fund'] = lwf;
    if (tax.tds)
        d.TDS = tax.tds;
    (S.staffLoans ?? []).filter(l => l.staffId === st.id && l.status === 'active' && l.start <= month && l.balance > 0).forEach(l => { d[`Loan EMI (${l.kind})`] = Math.min(l.emi, l.balance); });
    if (inp.otherDed)
        d['Other recovery'] = inp.otherDed;
    if (inp.noticeRecovery)
        d['Notice-period recovery'] = inp.noticeRecovery;
    const ded = Object.values(d).reduce((a, b) => a + b, 0);
    return { staffId: st.id, month, wd, paid: wd - lop, lop, late, subs, earnings: e, deductions: d, gross, ded, net: gross - ded, wageRatio, employerPf: erEpf + eps,
        employer: { EPS: eps, EPF: erEpf, EDLI: Math.round(pfWage * r.pf.edli), 'PF admin': Math.round(pfWage * r.pf.admin), ...(esiEr ? { ESI: esiEr } : {}), ...(lwf && lwfR ? { LWF: lwfR.er } : {}) },
        pfWage: Math.round(pfWage), deemedWages: Math.round(deemed), tax: { regime: tax.regime, taxable: tax.taxable, annual: tax.tax }, duty };
}
slipHooks.compute = slipFor;
// ---------- reports ----------
/** Net pay changes against last month's locked run that exceed the alert threshold. */
export function variance(month) {
    const [y, m] = month.split('-').map(Number);
    const prevM = `${m === 1 ? y - 1 : y}-${String(m === 1 ? 12 : m - 1).padStart(2, '0')}`;
    const run = S.payroll[month];
    const prev = S.payroll[prevM];
    if (!run || !prev)
        return [];
    const lim = S.hrPolicy?.varianceAlertPct ?? 10;
    return Object.values(run.slips).flatMap(x => { const p = prev.slips[x.staffId]; if (!p || !p.net)
        return []; const pct = Math.round((x.net - p.net) / p.net * 1000) / 10; return Math.abs(pct) >= lim ? [{ staffId: x.staffId, prev: p.net, now: x.net, pct }] : []; });
}
const IFSC = /^[A-Z]{4}0[A-Z0-9]{6}$/;
const PAN = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
export const BANK_FORMATS = {
    generic: { name: 'NEFT bulk upload (CSV)', header: ['Beneficiary Name', 'Account Number', 'IFSC', 'Amount', 'Narration'], row: (st, net, m) => [st.name, st.bank?.account ?? '', st.bank?.ifsc ?? '', net.toFixed(2), `Salary ${m}`] },
    sbi: { name: 'SBI CMP bulk payment', header: ['Txn Type', 'Beneficiary Account No', 'IFSC', 'Beneficiary Name', 'Amount', 'Payment Date', 'Remarks'], row: (st, net, m) => [st.bank?.ifsc?.startsWith('SBIN') ? 'DCR' : 'NEFT', st.bank?.account ?? '', st.bank?.ifsc ?? '', st.name.toUpperCase().slice(0, 35), net.toFixed(2), todayISO().split('-').reverse().join('/'), `SAL${m.replace('-', '')}`] },
    hdfc: { name: 'HDFC ENet bulk upload', header: ['Transaction Type', 'Beneficiary Code', 'Beneficiary Account Number', 'Instrument Amount', 'Beneficiary Name', 'IFSC Code', 'Customer Reference'], row: (st, net, m) => [st.bank?.ifsc?.startsWith('HDFC') ? 'I' : 'N', st.id.slice(0, 13), st.bank?.account ?? '', net.toFixed(2), st.name.slice(0, 40), st.bank?.ifsc ?? '', `SAL${m.replace('-', '')}${st.id.slice(-4)}`] },
};
/** Bank transfer file in the chosen bank's layout; refuses rows with a missing or malformed account or IFSC. */
export function bankFile(month, format = S.hrPolicy?.bankFormat ?? 'generic') {
    const run = S.payroll[month];
    const f = BANK_FORMATS[format] ?? BANK_FORMATS.generic;
    const problems = [];
    if (!run || run.status !== 'locked')
        return { rows: [], problems: ['Lock the payroll first.'] };
    const rows = Object.values(run.slips).filter(x => x.net > 0).map(x => {
        const st = staff(x.staffId);
        if (!st.bank?.account || !/^\d{9,18}$/.test(st.bank.account))
            problems.push(`${st.name}: bank account missing or not 9–18 digits`);
        if (!st.bank?.ifsc || !IFSC.test(st.bank.ifsc))
            problems.push(`${st.name}: IFSC missing or not in the 11-character format`);
        return f.row(st, x.net, month);
    });
    return { rows: [f.header, ...rows], problems };
}
export function ptReturn(month) {
    const run = S.payroll[month];
    if (!run)
        return [];
    return [['Employee', 'Gross wages', 'Professional tax'], ...Object.values(run.slips).filter(x => x.deductions['Professional tax']).map(x => [staff(x.staffId).name, x.gross, x.deductions['Professional tax']])];
}
/** Form 24Q deductee rows for a quarter of a financial year (Q1 Apr–Jun …). */
export function form24Q(fy, q) {
    const months = fyMonths(fy).slice((q - 1) * 3, q * 3);
    const problems = [];
    const rows = S.staff.flatMap(st => months.flatMap(m => {
        const x = S.payroll[m]?.status === 'locked' ? S.payroll[m].slips[st.id] : undefined;
        if (!x)
            return [];
        if ((x.deductions.TDS ?? 0) > 0 && !PAN.test(st.pan ?? ''))
            problems.push(`${st.name}: PAN missing (TDS at 20% applies without PAN)`);
        return [[st.pan ?? '', st.name, m, x.gross, x.deductions.TDS ?? 0, x.tax?.regime === 'old' ? 'Old' : 'New']];
    }));
    return { rows: [['PAN', 'Deductee', 'Month', 'Amount paid', 'TDS', 'Regime'], ...rows], problems };
}
/** Form 16 Part B figures for one staff member for a financial year. */
export function form16(staffId, fy) {
    const st = staff(staffId);
    const slips = fyMonths(fy).map(m => S.payroll[m]?.status === 'locked' ? S.payroll[m].slips[staffId] : undefined).filter((x) => !!x);
    const gross = slips.reduce((a, x) => a + x.gross, 0);
    const last = slips[slips.length - 1];
    const p = last ? taxProjection(st, last.month, 0, 0, 0) : null;
    return { gross, deductions: p?.deductions ?? {}, taxable: p?.taxable ?? 0, tax: p?.tax ?? 0, tds: slips.reduce((a, x) => a + (x.deductions.TDS ?? 0), 0), regime: p?.regime ?? 'new', months: slips.length };
}
export function gratuityDue(st, on = todayISO()) {
    const r = ratesOn(on).gratuity;
    const years = Math.floor((Date.parse(on) - Date.parse(st.joined)) / (365.25 * 86400000) * 10) / 10;
    const need = st.fixedTerm ? r.fixedTermYears : r.years;
    const wages = Math.max(st.basic + st.da, (st.basic + st.da + st.hra + st.special) * 0.5);
    const yrs = Math.floor(years + (years % 1 >= 0.5 ? 1 : 0)); // more than six months counts as a year
    return { years, eligible: years >= need, amount: years >= need ? Math.min(r.cap, Math.round(wages * r.days / r.divisor * yrs)) : 0 };
}
export function bonusEstimate(st) { const r = ratesOn(todayISO()).bonus; const w = st.basic + st.da; return w <= r.eligibleUpTo ? Math.round(Math.max(w, r.wageFloor) * r.minPct * 12) : 0; }
// ---------- teacher workload and qualification compliance ----------
export function workload(staffId, month = todayISO().slice(0, 7)) {
    let periods = 0;
    SECTIONS.forEach(sec => Object.entries(S.allocations?.[sec] ?? {}).forEach(([sub, t]) => { if (t === staffId)
        periods += countPeriods(sec, sub); }));
    const sheets = S.exams.reduce((a, e) => a + Object.values(S.marks[e.id] ?? {}).reduce((b, subs) => b + Object.values(subs).filter(m => m.by === staffId).length, 0), 0);
    return { periods, norm: S.hrPolicy?.periodNorm ?? 30, subs: S.subs.filter(x => x.to === staffId && x.date.startsWith(month)).length, duty: dutyCount(staffId, month), sheets };
}
export function qualificationReport() {
    const teachers = S.staff.filter(x => x.type === 'Teaching' && !x.left);
    const studs = S.students.filter(s => !s.left).length;
    const trained = teachers.filter(x => /B\.?\s?Ed|D\.?\s?El\.?\s?Ed|M\.?\s?Ed/i.test(x.qual ?? '')).length;
    const mismatches = [];
    SECTIONS.forEach(sec => Object.entries(S.allocations?.[sec] ?? {}).forEach(([sub, t]) => { const st = S.staff.find(x => x.id === t); if (st && st.subjects.length && !st.subjects.includes(sub))
        mismatches.push({ staff: st.name, subject: sub, sec }); }));
    return { ptr: teachers.length ? Math.round(studs / teachers.length * 10) / 10 : 0, ptrNorm: 30, trainedPct: teachers.length ? Math.round(trained / teachers.length * 100) : 0, mismatches };
}
// ---------- jobs: monthly EL accrual ----------
onJobs(() => {
    const m = todayISO().slice(0, 7);
    if (S.seq[`accrual:${m}`])
        return [];
    S.seq[`accrual:${m}`] = 1;
    let n = 0;
    S.staff.filter(x => !x.left && !isVacationStaff(x) && x.leave.EL).forEach(x => { x.leave.EL.bal = Math.min(LEAVE_RULES.EL.carryMax + LEAVE_RULES.EL.perYear, Math.round((x.leave.EL.bal + LEAVE_RULES.EL.perYear / 12) * 100) / 100); n++; });
    return n ? [`Earned leave accrued for ${n} staff (${(LEAVE_RULES.EL.perYear / 12).toFixed(2)} day each)`] : [];
});
// ---------- actions ----------
const run = (m) => S.payroll[m];
export const PY = {
    /** HR (or payroll officer) checks the run. */
    reviewPayroll(month) {
        const p = run(month);
        if (!p || p.status !== 'draft')
            return { error: 'Run the payroll first.' };
        const missing = S.staff.filter(x => !x.left && !p.slips[x.id]);
        if (missing.length)
            return { error: `${missing.length} staff have no slip; run the payroll again.` };
        p.status = 'reviewed';
        p.reviewedBy = actorName();
        p.reviewedById = me();
        roleHolders('accountant').forEach(id => notify(id, 'Payroll to verify', `${month}: reviewed by ${actorName()}`, 'briefcase', 'school/hrms'));
        const v = variance(month);
        const ev = emit('PayrollReviewed', `${month} · ${Object.keys(p.slips).length} slips`, [`${v.length} change(s) over ${S.hrPolicy.varianceAlertPct}% against last month`, 'Sent to accounts to verify']);
        commit();
        return { ev };
    },
    verifyPayroll(month) {
        const p = run(month);
        if (!p || p.status !== 'reviewed')
            return { error: 'HR has not reviewed this run yet.' };
        if (p.reviewedById === me())
            return { error: 'The person who reviewed the run can’t also verify it.' };
        p.status = 'verified';
        p.verifiedBy = actorName();
        p.verifiedById = me();
        principals().forEach(id => notify(id, 'Payroll to approve', `${month}: net ${rupee(Object.values(p.slips).reduce((a, x) => a + x.net, 0))}`, 'briefcase', 'school/hrms'));
        const ev = emit('PayrollVerified', `${month} verified by accounts`, ['Sent to the principal to approve and lock']);
        commit();
        return { ev };
    },
    sendBack(month, reason) {
        const p = run(month);
        if (!p || !['reviewed', 'verified'].includes(p.status))
            return { error: 'Nothing to send back.' };
        if (!reason?.trim())
            return { error: 'Say what needs fixing.' };
        p.status = 'draft';
        p.note = reason.trim();
        roleHolders('hr').forEach(id => notify(id, 'Payroll sent back', `${month}: ${reason.trim()}`, 'briefcase', 'school/hrms'));
        const ev = emit('PayrollReturned', `${month} — ${reason.trim()}`, ['Back with HR to correct and re-run']);
        commit();
        return { ev };
    },
    requestReopen(month, reason) {
        const p = run(month);
        if (!p || p.status !== 'locked')
            return { error: 'Only a locked payroll can be reopened.' };
        if (!reason?.trim())
            return { error: 'Give a reason.' };
        p.reopenReq = { by: actorName(), reason: reason.trim(), at: Date.now() };
        notify('usr_admin', 'Payroll reopen request', `${month}: ${reason.trim()}`, 'lock', 'admin/home');
        const ev = emit('PayrollReopenRequested', `${month} — ${reason.trim()}`, ['Needs the school super admin']);
        commit();
        return { ev };
    },
    /** Super admin reopens a locked run: the old slips are kept as a revision and the journal is reversed. */
    decideReopen(month, ok) {
        const p = run(month);
        if (!p?.reopenReq)
            return { error: 'No reopen request.' };
        if (!ok) {
            const r = p.reopenReq;
            p.reopenReq = undefined;
            const ev = emit('PayrollReopenRejected', `${month} — ${r.reason}`, ['Payroll stays locked']);
            commit();
            return { ev };
        }
        (p.revisions ||= []).push({ rev: p.rev ?? 1, slips: structuredClone(p.slips), lockedAt: p.lockedAt ?? 0, reason: p.reopenReq.reason });
        const rv = reversePayroll(month, p.reopenReq.reason);
        p.rev = (p.rev ?? 1) + 1;
        p.status = 'draft';
        p.reopenReq = undefined;
        p.lockedAt = undefined;
        p.reviewedBy = p.verifiedBy = undefined;
        p.reviewedById = p.verifiedById = undefined;
        const ev = emit('PayrollReopened', `${month} reopened as revision ${p.rev}`, ['Previous slips kept as a revision', rv ? `Journal ${rv} reversed` : 'No journal to reverse', 'Re-run, review, verify and approve again']);
        commit();
        return { ev };
    },
    saveHrPolicy(p) {
        const nums = [p.noticeDays, p.substitutionRate, p.examDutyRate, p.varianceAlertPct, p.periodNorm];
        if (nums.some(v => !(Number.isFinite(v) && v >= 0 && v <= 100000)))
            return { error: 'Check the numbers.' };
        if (!BANK_FORMATS[p.bankFormat])
            return { error: 'Choose a bank file format.' };
        S.hrPolicy = { ...S.hrPolicy, ...p, noticeDays: Math.round(p.noticeDays), sandwich: !!p.sandwich, metro: !!p.metro };
        const ev = emit('HrPolicySaved', `Notice ${S.hrPolicy.noticeDays} days · cover ₹${p.substitutionRate}/period · exam duty ₹${p.examDutyRate}/paper`, ['Used from the next payroll run']);
        commit();
        return { ev };
    },
    setInput(month, staffId, x) {
        if (run(month)?.status && run(month).status !== 'draft')
            return { error: 'This month is past review. Send it back first.' };
        for (const v of Object.values(x))
            if (v != null && !(Number(v) >= 0))
                return { error: 'Amounts must be zero or more.' };
        ((S.payInputs[month] ||= {})[staffId] ||= {});
        Object.assign(S.payInputs[month][staffId], Object.fromEntries(Object.entries(x).filter(([, v]) => v != null).map(([k, v]) => [k, Number(v)])));
        const ev = emit('PayInputSaved', `${staff(staffId).name} · ${month}`, ['Included when the payroll is run']);
        commit();
        return { ev };
    },
    grantLoan(staffId, kind, amount, emi, start) {
        if (!(amount > 0 && emi > 0 && emi <= amount))
            return { error: 'Check the amount and EMI.' };
        if (!/^\d{4}-\d{2}$/.test(start))
            return { error: 'Choose the first month.' };
        const st = staff(staffId);
        if (emi > (st.basic + st.da) * 0.5)
            return { error: 'The EMI can’t be more than half of basic and DA.' };
        S.staffLoans.push({ id: uid('ln'), staffId, kind, amount, emi, start, balance: amount, status: 'active', by: actorName(), at: Date.now() });
        const ev = emit('StaffLoanGranted', `${st.name}: ${kind} ${rupee(amount)} · EMI ${rupee(emi)} from ${start}`, ['Recovered through payroll']);
        commit();
        return { ev };
    },
    claimReimbursement(kind, amount, note, docName) {
        if (!kind?.trim() || !(amount > 0))
            return { error: 'Choose what it is for and the amount.' };
        if (!docName?.trim())
            return { error: 'Attach the bill.' };
        S.claims.unshift({ id: uid('cl'), staffId: me(), kind: kind.trim(), amount: Math.round(amount), note: note?.trim() ?? '', doc: docName.trim(), status: 'pending', at: Date.now() });
        roleHolders('hr').forEach(id => notify(id, 'Reimbursement claim', `${staff(me()).name}: ${kind} ${rupee(amount)}`, 'rupee', 'school/hrms'));
        const ev = emit('ReimbursementClaimed', `${staff(me()).name}: ${kind} ${rupee(amount)}`, ['Sent to HR']);
        commit();
        return { ev };
    },
    decideClaim(id, ok, note = '') {
        const c = S.claims.find(x => x.id === id && x.status === 'pending');
        if (!c)
            return { error: 'Nothing to decide.' };
        if (c.staffId === me())
            return { error: 'You can’t approve your own claim.' };
        c.status = ok ? 'approved' : 'rejected';
        c.decidedBy = actorName();
        c.decisionNote = note;
        notify(c.staffId, ok ? 'Claim approved' : 'Claim rejected', `${c.kind} ${rupee(c.amount)}${ok ? ' · paid with the next salary' : note ? ` · ${note}` : ''}`, 'rupee', 'teacher/hr');
        const ev = emit(ok ? 'ReimbursementApproved' : 'ReimbursementRejected', `${staff(c.staffId).name}: ${c.kind} ${rupee(c.amount)}`, [ok ? 'Added to the next payroll run' : 'Staff told']);
        commit();
        return { ev };
    },
    /** Staff choose a tax regime and declare investments; HR verifies the proofs. */
    saveDeclaration(fy, regime, items) {
        if (!/^\d{4}-\d{2}$/.test(fy))
            return { error: 'Choose the financial year.' };
        const d = ((S.taxDecl[me()] ||= {})[fy] ||= { regime, items: {}, proofs: {} });
        if (d.locked)
            return { error: 'Declarations for this year are closed.' };
        d.regime = regime;
        d.items = Object.fromEntries(Object.entries(items || {}).filter(([, v]) => Number(v) > 0).map(([k, v]) => [k, Math.round(Number(v))]));
        d.at = Date.now();
        const ev = emit('TaxDeclarationSaved', `${staff(me()).name}: ${regime} regime · ${Object.keys(d.items).length} item(s)`, ['Monthly TDS is re-projected on the next payroll run', regime === 'old' ? 'Upload proofs before the deadline or the item stops counting' : 'No proofs needed under the new regime']);
        commit();
        return { ev };
    },
    submitProof(fy, item, docName) {
        const d = S.taxDecl?.[me()]?.[fy];
        if (!d?.items[item])
            return { error: 'Declare the item first.' };
        if (!docName?.trim())
            return { error: 'Attach the proof.' };
        d.proofs[item] = { doc: docName.trim(), status: 'submitted', at: Date.now() };
        const ev = emit('TaxProofSubmitted', `${staff(me()).name}: ${item}`, ['Sent to HR to verify']);
        commit();
        return { ev };
    },
    verifyProof(staffId, fy, item, ok) {
        const p = S.taxDecl?.[staffId]?.[fy]?.proofs[item];
        if (!p || p.status !== 'submitted')
            return { error: 'No proof waiting.' };
        if (staffId === me())
            return { error: 'You can’t verify your own proof.' };
        p.status = ok ? 'verified' : 'rejected';
        p.by = actorName();
        notify(staffId, ok ? 'Tax proof accepted' : 'Tax proof rejected', item, 'file', 'teacher/hr');
        const ev = emit('TaxProofDecided', `${staff(staffId).name}: ${item} ${ok ? 'verified' : 'rejected'}`, ['TDS projection updated']);
        commit();
        return { ev };
    },
    saveBank(staffId, b) {
        const ifsc = (b.ifsc || '').toUpperCase().trim();
        const pan = (b.pan || '').toUpperCase().trim();
        if (!/^\d{9,18}$/.test(b.account || ''))
            return { error: 'Account number must be 9–18 digits.' };
        if (!IFSC.test(ifsc))
            return { error: 'IFSC must be 11 characters, like SBIN0001234.' };
        if (pan && !PAN.test(pan))
            return { error: 'PAN must look like ABCDE1234F.' };
        const st = staff(staffId);
        st.bank = { account: b.account, ifsc, name: (b.bank || '').trim() };
        if (pan)
            st.pan = pan;
        if (b.uan)
            st.uan = b.uan.trim();
        const ev = emit('StaffBankSaved', `${st.name}: ${ifsc} ····${b.account.slice(-4)}`, ['Used for the salary bank file']);
        commit();
        return { ev };
    },
    // ---------- leave ----------
    creditCompOff(staffId, date, reason) {
        if (isWorkingDay(date, 'staff'))
            return { error: `${dfmt(date)} is a working day.` };
        if (!reason?.trim())
            return { error: 'Say what the work was.' };
        if (S.compOff.some(c => c.staffId === staffId && c.date === date))
            return { error: 'Already credited.' };
        const st = staff(staffId);
        st.leave.CO ||= { bal: 0, total: 0 };
        st.leave.CO.bal += 1;
        st.leave.CO.total += 1;
        S.compOff.push({ staffId, date, reason: reason.trim(), by: actorName(), expires: addDays(date, 90) });
        notify(staffId, 'Compensatory off credited', `For ${dfmt(date)} · use by ${dfmt(addDays(date, 90))}`, 'calendar', 'teacher/hr');
        const ev = emit('CompOffCredited', `${st.name}: ${dfmt(date)} — ${reason.trim()}`, ['One CO day added (valid 90 days)']);
        commit();
        return { ev };
    },
    /** Back early: the unused days return to the balance, attendance and cover after that day are removed. */
    returnEarly(leaveId, backOn) {
        const lv = S.leaves.find(l => l.id === leaveId && l.status === 'approved');
        if (!lv)
            return { error: 'Not an approved leave.' };
        if (!(backOn > lv.from && backOn <= lv.to))
            return { error: 'The return date must fall inside the leave.' };
        const st = staff(lv.staffId);
        const unused = dateRange(backOn, lv.to).filter(d => isWorkingDay(d, 'staff'));
        unused.forEach(d => { if (S.staffAtt[d]?.[st.id]?.status === 'L')
            delete S.staffAtt[d][st.id]; });
        const lopBack = Math.min(lv.lop ?? 0, unused.length);
        const balBack = unused.length - lopBack;
        const lb = st.leave[lv.type];
        if (lb)
            lb.bal += balBack;
        lv.lop = (lv.lop ?? 0) - lopBack;
        const cancelled = S.subs.filter(x => x.from === st.id && x.date >= backOn && x.date <= lv.to);
        S.subs = S.subs.filter(x => !cancelled.includes(x));
        cancelled.forEach(x => notify(x.to, 'Cover cancelled', `${x.sec} ${x.subject} P${x.period + 1} · ${dfmt(x.date)}: ${st.name} is back`, 'calendar', 'teacher/day'));
        lv.to = addDays(backOn, -1);
        lv.days = Math.max(0, lv.days - unused.length);
        const ev = emit('StaffLeaveShortened', `${st.name}: back on ${dfmt(backOn)}`, [`${balBack} day(s) back to ${lv.type}`, lopBack ? `${lopBack} loss-of-pay day(s) removed` : 'No loss of pay change', `${cancelled.length} cover period(s) cancelled`]);
        commit();
        return { ev };
    },
    encashLeave(staffId, days, month) {
        const st = staff(staffId);
        const bal = st.leave.EL?.bal ?? 0;
        if (!(days > 0 && days <= bal))
            return { error: `Up to ${bal} day(s) of earned leave can be encashed.` };
        if (run(month)?.status && run(month).status !== 'draft')
            return { error: 'Choose a month that is still open.' };
        st.leave.EL.bal -= days;
        ((S.payInputs[month] ||= {})[staffId] ||= {}).encashDays = (S.payInputs[month][staffId].encashDays ?? 0) + days;
        const ev = emit('LeaveEncashed', `${st.name}: ${days} EL day(s) in ${month}`, [`About ${rupee((st.basic + st.da) / 26 * days)} added to the ${month} payroll`]);
        commit();
        return { ev };
    },
    /** Leave year end: CL lapses, SL and EL carry forward up to their caps, yearly entitlements are restored. */
    leaveYearEnd() {
        let n = 0;
        S.staff.filter(x => !x.left).forEach(x => Object.keys(x.leave).forEach(t => {
            const r = LEAVE_RULES[t];
            if (!r || r.accrual === 'earned' || r.accrual === 'none')
                return;
            const carry = Math.min(r.carryMax, x.leave[t]?.bal ?? 0);
            x.leave[t] = { bal: r.accrual === 'monthly' ? carry : Math.min(carry + r.perYear, r.carryMax + r.perYear), total: r.perYear };
            n++;
        }));
        const ev = emit('LeaveYearClosed', `${n} balance(s) rolled over`, ['Casual leave lapsed', `Sick leave carried up to ${LEAVE_RULES.SL.carryMax} days`, `Earned leave carried up to ${LEAVE_RULES.EL.carryMax} days`]);
        commit();
        return { ev };
    },
    // ---------- exit ----------
    resign(staffId, lastDay, reason) {
        const st = staff(staffId);
        if (st.left || st.exit)
            return { error: 'An exit is already in progress.' };
        if (!/^\d{4}-\d{2}-\d{2}$/.test(lastDay) || lastDay < todayISO())
            return { error: 'Choose the last working day.' };
        if (!reason?.trim())
            return { error: 'Give a reason.' };
        const notice = S.hrPolicy.noticeDays;
        const served = dateRange(todayISO(), lastDay).length - 1;
        const short = Math.max(0, notice - served);
        st.exit = { at: Date.now(), lastDay, reason: reason.trim(), status: 'serving', shortfall: short, clear: {} };
        [...new Set([...roleHolders('hr'), ...principals()])].forEach(id => notify(id, 'Resignation', `${st.name}: last day ${dfmt(lastDay)}${short ? ` (${short} day(s) short of notice)` : ''}`, 'briefcase', 'school/hrms'));
        const gaps = SECTIONS.flatMap(sec => Object.entries(S.allocations?.[sec] ?? {}).filter(([, t]) => t === staffId).map(([sub]) => `${sec} ${sub}`));
        const ev = emit('StaffResigned', `${st.name}: last day ${dfmt(lastDay)}`, [short ? `${short} day(s) short of the ${notice}-day notice; recovery added to the settlement` : `Notice of ${notice} days served`, gaps.length ? `Timetable gaps to fill: ${gaps.join(', ')}` : 'No timetable periods', 'Clearance opened with library, stores, IT and accounts']);
        commit();
        return { ev };
    },
    clearExit(staffId, dept) {
        const st = staff(staffId);
        if (!st.exit || st.exit.status !== 'serving')
            return { error: 'No exit in progress.' };
        const row = exitChecks(st).find(x => x.dept === dept);
        if (!row)
            return { error: 'Unknown department.' };
        if (!row.ok)
            return { error: `${dept}: ${row.detail}.` };
        st.exit.clear[dept] = { by: actorName(), at: Date.now() };
        const ev = emit('StaffExitCleared', `${st.name}: ${dept} cleared`, [exitChecks(st).every(x => st.exit.clear[x.dept]) ? 'All cleared: HR can settle' : 'Waiting for other departments']);
        commit();
        return { ev };
    },
    /** Full and final settlement: last month's pay, leave encashment, gratuity, less notice recovery and loans. */
    settleExit(staffId) {
        const st = staff(staffId);
        const x = st.exit;
        if (!x || x.status !== 'serving')
            return { error: 'No exit in progress.' };
        const wait = exitChecks(st).filter(c => !x.clear[c.dept]);
        if (wait.length)
            return { error: `Waiting for ${wait.map(c => c.dept).join(', ')}.` };
        const f = fnf(st);
        st.left = x.lastDay;
        x.status = 'settled';
        x.fnf = { ...f, at: Date.now(), by: actorName() };
        S.staffLoans.filter(l => l.staffId === staffId && l.status === 'active').forEach(l => { l.balance = 0; l.status = 'closed'; });
        const voucher = postFnF(st.name, f.net, f.gratuity);
        // staff-ward concessions end with the job
        const wards = S.students.filter(s => !s.left && s.guardian.phone.replace(/\D/g, '').slice(-10) === st.phone.replace(/\D/g, '').slice(-10)).map(s => s.id);
        let revoked = 0;
        (S.fees?.concessions ?? []).forEach(c => { if (wards.includes(c.sid) && c.ruleId === 'cr_staff' && c.status === 'approved') {
            c.status = 'revoked';
            c.reason = 'Parent left the school staff';
            revoked++;
        } });
        // timetable gaps
        const gaps = [];
        SECTIONS.forEach(sec => Object.entries(S.allocations?.[sec] ?? {}).forEach(([sub, t]) => { if (t === staffId) {
            gaps.push(`${sec} ${sub}`);
            delete S.allocations[sec][sub];
        } }));
        if (st.classTeacher) {
            gaps.push(`class teacher of ${st.classTeacher}`);
            st.classTeacher = undefined;
        }
        st.hodOf = undefined;
        if (gaps.length)
            roleHolders('coordinator').forEach(id => notify(id, 'Timetable gaps', `${st.name} has left: ${gaps.join(', ')}`, 'calendar', 'school/academics'));
        notify(st.id, 'Full and final settlement', `${rupee(f.net)} · relieving letter ready`, 'briefcase', 'teacher/hr');
        const ev = emit('StaffExitSettled', `${st.name}: full and final ${rupee(f.net)}`, [
            `Salary ${rupee(f.salary)}, leave encashment ${rupee(f.encash)}, gratuity ${rupee(f.gratuity)}, less notice ${rupee(f.notice)} and loans ${rupee(f.loans)}`,
            voucher ? `Journal ${voucher} posted` : 'Recorded', 'Staff login closed', gaps.length ? `Timetable gaps flagged: ${gaps.join(', ')}` : 'No timetable gaps',
            revoked ? `${revoked} staff-ward concession(s) withdrawn` : 'No staff-ward concession', 'Relieving and experience letters ready'
        ]);
        commit();
        return { ev };
    },
};
export function exitChecks(st) {
    const books = S.loans.filter(l => l.sid === st.id && !l.returned).length;
    const loan = (S.staffLoans ?? []).filter(l => l.staffId === st.id && l.status === 'active').reduce((a, l) => a + l.balance, 0);
    const assets = (st.assets ?? []).filter(a => !a.returned);
    return [
        { dept: 'Library', ok: !books, detail: books ? `${books} book(s) not returned` : 'Nothing out', perm: ['library', 'edit'] },
        { dept: 'Stores', ok: !assets.length, detail: assets.length ? `${assets.map(a => a.item).join(', ')} not returned` : 'Nothing issued', perm: ['inventory', 'edit'] },
        { dept: 'IT', ok: true, detail: 'Devices and accounts', perm: ['hrms', 'edit'] },
        { dept: 'Accounts', ok: true, detail: loan ? `${rupee(loan)} loan balance recovered in the settlement` : 'No dues', perm: ['hrms', 'approve'] },
    ];
}
export function fnf(st) {
    const x = st.exit;
    const m = x.lastDay.slice(0, 7);
    const daily = (st.basic + st.da + st.hra + st.special) / 30;
    const day = Number(x.lastDay.slice(8, 10));
    const salary = Math.round(daily * day);
    const encash = Math.round((st.basic + st.da) / 26 * (st.leave.EL?.bal ?? 0));
    const gratuity = gratuityDue(st, x.lastDay).amount;
    const notice = Math.round((st.basic + st.da) / 30 * (x.shortfall ?? 0));
    const loans = (S.staffLoans ?? []).filter(l => l.staffId === st.id && l.status === 'active').reduce((a, l) => a + l.balance, 0);
    void m;
    return { salary, encash, gratuity, notice, loans, net: salary + encash + gratuity - notice - loans };
}
// payroll lock: loans recovered, claims paid; run creation keeps the revision number
slipHooks.afterLock = (month) => {
    const p = S.payroll[month];
    Object.values(p.slips).forEach(x => Object.entries(x.deductions).forEach(([k, v]) => { if (!k.startsWith('Loan EMI'))
        return; const l = (S.staffLoans ?? []).find(y => y.staffId === x.staffId && y.status === 'active' && k.includes(y.kind)); if (l) {
        l.balance = Math.max(0, l.balance - v);
        if (!l.balance)
            l.status = 'closed';
    } }));
    (S.claims ?? []).filter(c => c.status === 'approved' && !c.paidIn && p.slips[c.staffId]?.earnings.Reimbursements).forEach(c => { c.paidIn = month; });
    return [`Bank file ready (${BANK_FORMATS[S.hrPolicy?.bankFormat ?? 'generic'].name})`, 'ECR, ESI, PT and 24Q data ready'];
};
slipHooks.canLock = (month) => {
    const p = S.payroll[month];
    if (!p)
        return 'Run the payroll first.';
    if (p.status !== 'verified')
        return p.status === 'draft' ? 'HR has to review the run first.' : p.status === 'reviewed' ? 'Accounts have to verify the run first.' : 'Already locked.';
    if (p.verifiedById === me() || p.reviewedById === me())
        return 'The approver must be someone who didn’t review or verify the run.';
    return null;
};
leaveHooks.days = leaveDays;
leaveHooks.noBalance = (t) => t === 'OD' || t === 'VL';
leaveHooks.allowed = (st, t) => leaveTypesFor(st).includes(t) ? null : `${LEAVE_RULES[t]?.name ?? t} isn’t available to ${st.name}.`;
