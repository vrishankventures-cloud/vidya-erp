// Minimal QR code encoder (byte mode, error correction M, versions 1–6, up to 106 bytes), rendered as SVG.
// Used for the verification link on report cards and certificates. Follows ISO/IEC 18004; mask 0 is used throughout,
// which every reader accepts.
// error-correction codewords per block and number of blocks, for level M, versions 1–6 (all blocks equal size)
const M_TABLE = {
    1: { total: 26, ec: 10, blocks: 1 }, 2: { total: 44, ec: 16, blocks: 1 }, 3: { total: 70, ec: 26, blocks: 1 },
    4: { total: 100, ec: 18, blocks: 2 }, 5: { total: 134, ec: 24, blocks: 2 }, 6: { total: 172, ec: 16, blocks: 4 },
};
const ALIGN = { 1: [], 2: [6, 18], 3: [6, 22], 4: [6, 26], 5: [6, 30], 6: [6, 34] };
function gfMul(x, y) {
    let z = 0;
    for (let i = 7; i >= 0; i--) {
        z = (z << 1) ^ ((z >>> 7) * 0x11d);
        z ^= ((y >>> i) & 1) * x;
    }
    return z & 0xff;
}
function rsDivisor(degree) {
    const r = new Array(degree).fill(0);
    r[degree - 1] = 1;
    let root = 1;
    for (let i = 0; i < degree; i++) {
        for (let j = 0; j < r.length; j++) {
            r[j] = gfMul(r[j], root);
            if (j + 1 < r.length)
                r[j] ^= r[j + 1];
        }
        root = gfMul(root, 0x02);
    }
    return r;
}
function rsRemainder(data, div) {
    const r = new Array(div.length).fill(0);
    for (const b of data) {
        const f = b ^ r.shift();
        r.push(0);
        div.forEach((c, i) => { r[i] ^= gfMul(c, f); });
    }
    return r;
}
/** The QR matrix (true = dark) for a text, or throws if it is longer than 106 bytes. */
export function qrMatrix(text) {
    const bytes = Array.from(new TextEncoder().encode(text));
    const ver = [1, 2, 3, 4, 5, 6].find(v => (M_TABLE[v].total - M_TABLE[v].ec * M_TABLE[v].blocks) * 8 >= 12 + bytes.length * 8);
    if (!ver)
        throw new Error('Text too long for the QR code.');
    const t = M_TABLE[ver];
    const dataLen = t.total - t.ec * t.blocks;
    const size = ver * 4 + 17;
    // bit stream: mode 0100, 8-bit count, data, terminator, padding
    const bits = [];
    const put = (v, n) => { for (let i = n - 1; i >= 0; i--)
        bits.push((v >>> i) & 1); };
    put(4, 4);
    put(bytes.length, 8);
    bytes.forEach(b => put(b, 8));
    put(0, Math.min(4, dataLen * 8 - bits.length));
    while (bits.length % 8)
        bits.push(0);
    const cw = [];
    for (let i = 0; i < bits.length; i += 8)
        cw.push(parseInt(bits.slice(i, i + 8).join(''), 2));
    for (let p = 0xec; cw.length < dataLen; p ^= 0xec ^ 0x11)
        cw.push(p);
    // blocks, error correction and interleaving
    const per = dataLen / t.blocks;
    const div = rsDivisor(t.ec);
    const blocks = Array.from({ length: t.blocks }, (_, i) => cw.slice(i * per, (i + 1) * per));
    const ecs = blocks.map(b => rsRemainder(b, div));
    const all = [];
    for (let i = 0; i < per; i++)
        blocks.forEach(b => all.push(b[i]));
    for (let i = 0; i < t.ec; i++)
        ecs.forEach(e => all.push(e[i]));
    const mod = Array.from({ length: size }, () => new Array(size).fill(false));
    const fn = Array.from({ length: size }, () => new Array(size).fill(false));
    const set = (x, y, dark) => { mod[y][x] = dark; fn[y][x] = true; };
    for (let i = 0; i < size; i++) {
        set(6, i, i % 2 === 0);
        set(i, 6, i % 2 === 0);
    }
    const finder = (cx, cy) => {
        for (let dy = -4; dy <= 4; dy++)
            for (let dx = -4; dx <= 4; dx++) {
                const x = cx + dx, y = cy + dy;
                if (x < 0 || y < 0 || x >= size || y >= size)
                    continue;
                const d = Math.max(Math.abs(dx), Math.abs(dy));
                set(x, y, d !== 2 && d !== 4);
            }
    };
    finder(3, 3);
    finder(size - 4, 3);
    finder(3, size - 4);
    const al = ALIGN[ver];
    al.forEach((ay, i) => al.forEach((ax, j) => {
        if ((i === 0 && j === 0) || (i === 0 && j === al.length - 1) || (i === al.length - 1 && j === 0))
            return;
        for (let dy = -2; dy <= 2; dy++)
            for (let dx = -2; dx <= 2; dx++)
                set(ax + dx, ay + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }));
    const format = (mask) => {
        const data = (0 << 3) | mask; // level M = 00
        let rem = data;
        for (let i = 0; i < 10; i++)
            rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
        const b = ((data << 10) | rem) ^ 0x5412;
        const bit = (i) => ((b >>> i) & 1) !== 0;
        for (let i = 0; i <= 5; i++)
            set(8, i, bit(i));
        set(8, 7, bit(6));
        set(8, 8, bit(7));
        set(7, 8, bit(8));
        for (let i = 9; i < 15; i++)
            set(14 - i, 8, bit(i));
        for (let i = 0; i < 8; i++)
            set(size - 1 - i, 8, bit(i));
        for (let i = 8; i < 15; i++)
            set(8, size - 15 + i, bit(i));
        set(8, size - 8, true);
    };
    format(0); // reserve the format areas
    // data placement in the zigzag order
    let i = 0;
    for (let right = size - 1; right >= 1; right -= 2) {
        if (right === 6)
            right = 5;
        for (let v = 0; v < size; v++)
            for (let j = 0; j < 2; j++) {
                const x = right - j;
                const up = ((right + 1) & 2) === 0;
                const y = up ? size - 1 - v : v;
                if (!fn[y][x] && i < all.length * 8) {
                    mod[y][x] = ((all[i >>> 3] >>> (7 - (i & 7))) & 1) !== 0;
                    i++;
                }
            }
    }
    for (let y = 0; y < size; y++)
        for (let x = 0; x < size; x++)
            if (!fn[y][x] && (x + y) % 2 === 0)
                mod[y][x] = !mod[y][x];
    format(0);
    return mod;
}
/** An SVG QR code with the standard four-module quiet zone. */
export function qrSvg(text, px = 112) {
    const m = qrMatrix(text);
    const n = m.length + 8;
    let d = '';
    m.forEach((row, y) => row.forEach((on, x) => { if (on)
        d += `M${x + 4} ${y + 4}h1v1h-1z`; }));
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" width="${px}" height="${px}" shape-rendering="crispEdges" role="img" aria-label="QR code: ${text.replace(/[&<>"]/g, '')}"><rect width="${n}" height="${n}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}
