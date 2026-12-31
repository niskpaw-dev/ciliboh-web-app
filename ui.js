// =====================================================
// PAPARAN
// =====================================================

const view = { name: 'dashboard', period: 'today', pay: 'all', track: 'open' };

// Nilai dalam Sheet kekal (Pending, Paid...). Yang ditukar cuma label.
const STEPS = [
    ['Pending', 'Baru'],
    ['Processing', 'Proses'],
    ['Delivery', 'Hantar'],
    ['Completed', 'Selesai']
];
const DELIVERY_TEXT = { Pending: 'Belum diproses', Processing: 'Sedang diproses', Delivery: 'Dalam penghantaran', Completed: 'Selesai dihantar' };

const $ = id => document.getElementById(id);

// ---------- HELPERS ----------

function num(val) {
    if (typeof val === 'number') return isNaN(val) ? 0 : val;
    const n = parseFloat(String(val ?? '').replace(/[^\d.-]/g, ''));
    return isNaN(n) ? 0 : n;
}
const round2 = n => Math.round((n + Number.EPSILON) * 100) / 100;

function rm(val) {
    const n = round2(num(val));
    const text = Math.abs(n).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return `${n < 0 ? '−' : ''}RM ${text}`;
}
const count = n => num(n).toLocaleString('en-MY');

function esc(str) {
    return String(str ?? '').replace(/[&<>"']/g, c =>
        ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/** Baris Sheet -> objek yang mudah dibaca */
function toOrder(o) {
    const net = o[8] === '' || o[8] == null ? num(o[6]) : num(o[8]);
    const paid = num(o[9]);
    return {
        id: String(o[0]), date: o[1], cust: String(o[2]), product: String(o[4]), qty: num(o[5]),
        net, paid, balance: round2(net - paid),
        delivery: DELIVERY_TEXT[o[12]] ? o[12] : 'Pending'
    };
}
const orders = () => (window.db?.orders || []).filter(o => o && o[0]).map(toOrder);
const findOrder = id => orders().find(o => o.id === id);
const products = () => (window.db?.products || []).filter(p => p[1]);
const findCustomer = name => (window.db?.customers || []).find(c => String(c[1]) === name);

function dayKey(val) {
    const d = new Date(val);
    return isNaN(d) ? '' : d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kuala_Lumpur' });
}
function dayLabel(val) {
    const key = dayKey(val);
    if (!key) return 'Tiada tarikh';
    if (key === dayKey(Date.now())) return 'Hari ini';
    if (key === dayKey(Date.now() - 86400000)) return 'Semalam';
    const sameYear = key.slice(0, 4) === dayKey(Date.now()).slice(0, 4);
    return new Date(val).toLocaleDateString('ms-MY', {
        timeZone: 'Asia/Kuala_Lumpur', day: 'numeric', month: 'long', year: sameYear ? undefined : 'numeric'
    });
}
function timeLabel(ms) {
    const time = new Date(ms).toLocaleTimeString('en-GB', { timeZone: 'Asia/Kuala_Lumpur', hour: '2-digit', minute: '2-digit' });
    return dayKey(ms) === dayKey(Date.now()) ? `pukul ${time}` : `${dayLabel(ms).toLowerCase()}, ${time}`;
}

function press(groupId, attr, value) {
    $(groupId).querySelectorAll('button').forEach(b =>
        b.setAttribute('aria-pressed', String(b.dataset[attr] === value)));
}

// ---------- STATUS APP ----------

function setBusy(on) {
    document.body.classList.toggle('busy', on);
    $('sync-text').textContent = on ? 'Mengemas kini' : (window.dbTime ? `Data ${timeLabel(window.dbTime)}` : 'Tiada data');
}

function showNotice(text) {
    $('notice').hidden = !text;
    $('notice-text').textContent = text;
}

let toastTimer;
function toast(text, { bad = false, undo = null } = {}) {
    const el = $('toast');
    clearTimeout(toastTimer);
    $('toast-text').textContent = text;
    $('toast-undo').hidden = !undo;
    $('toast-undo').onclick = () => { hideToast(); undo(); };
    el.classList.toggle('bad', bad);
    // Dialog mengunci semua di luarnya, jadi mesej duduk di dalam supaya "Buat asal" boleh ditekan
    const dialog = document.querySelector('dialog[open]');
    hideToast();
    (dialog || document.body).append(el);
    el.classList.toggle('top', Boolean(dialog));
    // popover duduk atas dialog; kalau browser lama, hidden biasa
    if (el.showPopover) {
        el.showPopover();
    } else { el.style.display = 'flex'; }
    toastTimer = setTimeout(hideToast, bad || undo ? 6000 : 3200);
}
function hideToast() {
    const el = $('toast');
    if (!el.hidePopover) { el.style.display = 'none'; return; }
    if (el.matches(':popover-open')) el.hidePopover();
}

function switchView(name) {
    view.name = name;
    document.querySelectorAll('.view').forEach(el => { el.hidden = el.id !== `view-${name}`; });
    document.querySelectorAll('.nav button').forEach(b =>
        b.dataset.view === name ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
    $('main').scrollTop = 0;
}

// ---------- TONG CILI BOH ----------

let tubSeq = 0;
/** level 0..1. Saiz ikut berat produk, supaya 200g nampak kecil berbanding 2kg. */
function tubSvg(level, weight, maxWeight, height) {
    const h = Math.round(height * (weight && maxWeight ? Math.max(.55, Math.pow(weight / maxWeight, .22)) : 1));
    const id = `tub${++tubSeq}`;
    const y = 100 - Math.min(1, Math.max(0, level)) * 70;
    return `<svg viewBox="0 0 100 104" height="${h}" width="${(h * 100 / 104).toFixed(1)}" aria-hidden="true">
        <defs><clipPath id="${id}"><path d="M15 24h70l-6 72a8 8 0 0 1-8 7H29a8 8 0 0 1-8-7z"/></clipPath></defs>
        <path d="M15 24h70l-6 72a8 8 0 0 1-8 7H29a8 8 0 0 1-8-7z" fill="#f1f4f8"/>
        <g clip-path="url(#${id})"><g class="fill" transform="translate(0 ${y})">
            <path d="M0 4c9-5 17-5 26-1s17 4 26 0 17-4 26 0 14 3 22 0v110H0z" fill="#c4141a"/>
            <g fill="#f0b95a"><ellipse cx="33" cy="16" rx="2.1" ry="1.4"/><ellipse cx="52" cy="27" rx="2.1" ry="1.4" transform="rotate(35 52 27)"/><ellipse cx="68" cy="14" rx="2.1" ry="1.4" transform="rotate(-25 68 14)"/><ellipse cx="38" cy="42" rx="2.1" ry="1.4" transform="rotate(-40 38 42)"/><ellipse cx="66" cy="49" rx="2.1" ry="1.4"/><ellipse cx="47" cy="62" rx="2.1" ry="1.4" transform="rotate(20 47 62)"/></g>
        </g></g>
        <path d="M15 24h70l-6 72a8 8 0 0 1-8 7H29a8 8 0 0 1-8-7z" fill="none" stroke="#8a96a8" stroke-width="2"/>
        <rect x="9" y="8" width="82" height="16" rx="5" fill="#f8fafc" stroke="#8a96a8" stroke-width="2"/>
    </svg>`;
}

/** Berapa hari stok boleh tahan ikut jualan 30 hari. null = belum cukup data. */
function daysLeft(p) {
    const perDay = num(window.db.usage?.[p[1]]);
    return perDay > 0 ? Math.max(0, num(p[5])) / perDay : null;
}
function isLow(p) {
    const days = daysLeft(p);
    return num(p[5]) < 10 || (days !== null && days < 7);
}
/** Tong penuh = stok untuk 30 hari atau lebih. */
function tubLevel(p) {
    const days = daysLeft(p);
    if (num(p[5]) <= 0) return 0;
    if (days === null) return num(p[5]) < 10 ? .15 : 1;
    return Math.max(.06, Math.min(1, days / 30));
}
/** "Cili Boh 200g": saiz dapat baris sendiri pada phone, supaya semua nama sama tinggi. */
function productName(name) {
    const m = String(name).match(/^(.+?)\s+(\d[\d.,]*\s?(?:kg|g|ml|l))$/i);
    return m ? `${esc(m[1])} <span class="size">${esc(m[2])}</span>` : esc(name);
}
const maxWeight = () => Math.max(0, ...products().map(p => num(p[2])));

// =====================================================
// RENDER
// =====================================================

function renderUI() {
    if (!window.db) return;
    renderSummary();
    renderOrders();
    renderTracking();
    renderOrderForm();
    renderStock();
    renderReturns();
    renderExpenses();
    setBusy(document.body.classList.contains('busy'));
}

function renderSummary() {
    const p = window.db.periods;
    $('period-seg').hidden = !p; // backend lama: jumlah keseluruhan sahaja
    const old = window.db.stats || {};
    const s = p ? p[view.period] : { sales: old.totalSales, expenses: old.totalExpenses, profit: old.netProfit };
    press('period-seg', 'period', view.period);
    $('stat-sales').textContent = rm(s.sales);
    $('stat-cost').textContent = rm(s.expenses);
    $('stat-profit').textContent = rm(s.profit);
    $('stat-profit').classList.toggle('neg', num(s.profit) < 0);
    $('stat-count').textContent = s.orders ? `(${count(s.orders)} order)` : '';

    const unpaid = orders().filter(o => o.balance > 0);
    const owed = window.db.outstanding || { amount: unpaid.reduce((t, o) => t + o.balance, 0), count: unpaid.length };
    $('owed').hidden = !owed.count;
    $('owed-amount').textContent = rm(owed.amount);
    $('owed-count').textContent = `dari ${count(owed.count)} order`;
}

function payInfo(o) {
    if (o.balance < 0) return ['pay-paid', `Lebih ${rm(-o.balance)}`];
    if (o.balance === 0) return ['pay-paid', 'Lunas'];
    if (o.paid > 0) return ['pay-partial', `Baki ${rm(o.balance)}`];
    return ['pay-unpaid', 'Belum bayar'];
}

function waLink(custName, message, label, cls = 'btn') {
    const url = whatsappUrl(custName, message);
    return url
        ? `<a class="${cls}" href="${esc(url)}" target="_blank" rel="noopener"><svg class="icon"><use href="#i-chat"/></svg>${label}</a>`
        : '<span class="btn off">Tiada nombor</span>';
}

function renderOrders() {
    press('pay-seg', 'payfilter', view.pay);
    const all = orders();
    const list = view.pay === 'owed' ? all.filter(o => o.balance > 0) : all.slice(0, 40);
    const box = $('recent-orders-list');

    if (!list.length) {
        box.innerHTML = all.length
            ? '<p class="empty">Semua order dah lunas.</p>'
            : '<div class="empty">Belum ada order.<br><button type="button" class="btn" data-goto="order">Buat order pertama</button></div>';
        return;
    }

    let lastDay = null;
    box.innerHTML = list.map(o => {
        const day = dayLabel(o.date);
        const heading = day === lastDay ? '' : `<h3 class="day">${esc(day)}</h3>`;
        lastDay = day;
        const [cls, text] = payInfo(o);
        return `${heading}
        <article class="row">
            <div class="row-main">
                <b>${esc(o.cust)}</b><span class="amount">${rm(o.net)}</span>
                <span class="sub">${esc(o.product)} × ${count(o.qty)}<br>${DELIVERY_TEXT[o.delivery]}</span>
                <span class="pay ${cls}">${text}</span>
            </div>
            ${o.balance > 0 ? `<div class="actions">
                <button type="button" class="btn" data-act="pay" data-id="${esc(o.id)}">Rekod bayaran</button>
                ${waLink(o.cust, buildPaymentReminder(o), 'Ingatkan')}
            </div>` : ''}
        </article>`;
    }).join('');
}

function renderTracking() {
    press('track-seg', 'trackfilter', view.track);
    const done = view.track === 'done';
    const list = orders().filter(o => (o.delivery === 'Completed') === done).slice(0, done ? 40 : undefined);
    const swaps = {};
    (window.db.returns || []).forEach(r => { swaps[r[1]] = (swaps[r[1]] || 0) + num(r[3]); });

    $('tracking-list').innerHTML = list.length ? list.map(o => {
        const at = STEPS.findIndex(s => s[0] === o.delivery);
        return `
        <article class="panel job">
            <b>${esc(o.cust)}</b>
            <p class="what">${esc(o.product)} × ${count(o.qty)}</p>
            <p class="meta"><span>${esc(dayLabel(o.date))}</span><span class="mono">${esc(o.id)}</span>${swaps[o.id] ? `<span class="swapped">${count(swaps[o.id])} unit diganti</span>` : ''}</p>
            <div class="steps ${done ? 'done' : ''}" role="group" aria-label="Status penghantaran">
                ${STEPS.map(([value, label], i) => `<button type="button" class="${i < at ? 'past' : i === at ? 'now' : ''}" aria-pressed="${i === at}" data-act="status" data-id="${esc(o.id)}" data-status="${value}">${label}</button>`).join('')}
            </div>
            <div class="actions">
                ${waLink(o.cust, buildStatusUpdate(o), 'WhatsApp')}
                <button type="button" class="btn" data-act="swap" data-id="${esc(o.id)}"><svg class="icon"><use href="#i-swap"/></svg>Ganti rosak</button>
            </div>
        </article>`;
    }).join('') : `<p class="empty">${done ? 'Belum ada order yang selesai.' : 'Tiada order untuk dihantar.'}</p>`;
}

function renderOrderForm() {
    const select = $('input-customer');
    const chosen = select.value;
    const list = [...(window.db.customers || [])].filter(c => c[1])
        .sort((a, b) => String(a[1]).localeCompare(String(b[1]), 'ms'));
    select.innerHTML = `<option value="">${list.length ? 'Pilih pelanggan' : 'Belum ada pelanggan'}</option>`
        + list.map(c => `<option value="${esc(c[1])}">${esc(c[1])} (${esc(c[2])})</option>`).join('');
    if (findCustomer(chosen)) select.value = chosen;

    const picked = $('product-picker').querySelector('input:checked')?.value;
    const max = maxWeight();
    $('product-picker').innerHTML = products().map(p => `
        <label class="pick">
            <input type="radio" name="product" value="${esc(p[1])}" ${String(p[1]) === picked ? 'checked' : ''}>
            <span class="face">
                <span class="tub-art">${tubSvg(tubLevel(p), num(p[2]), max, window.innerWidth < 600 ? 68 : 88)}</span>
                <span class="name">${productName(p[1])}</span>
                <span class="price" data-price="${esc(p[1])}"></span>
            </span>
        </label>`).join('') || '<p class="empty">Tambah produk dalam Google Sheet dahulu.</p>';
    updatePrice();
}

function renderStock() {
    const max = maxWeight();
    $('stock-list').innerHTML = products().map(p => {
        const stock = num(p[5]);
        const days = daysLeft(p);
        const left = stock < 0 ? 'Terkurang, perlu isi'
            : stock === 0 ? 'Habis'
            : days === null ? 'Belum ada jualan 30 hari ini'
            : days > 60 ? 'Cukup lebih 60 hari'
            : days < 1 ? 'Kurang sehari'
            : `Cukup lebih kurang ${Math.floor(days)} hari`;
        return `
        <div class="stock">
            <div class="tub-art">${tubSvg(tubLevel(p), num(p[2]), max, window.innerWidth < 340 ? 82 : window.innerWidth < 390 ? 88 : window.innerWidth < 600 ? 98 : 124)}</div>
            <h3 class="name">${productName(p[1])}</h3>
            <p class="count ${isLow(p) ? 'low' : ''}">${count(stock)}</p>
            <p class="left">${left}</p>
            <button type="button" class="btn" data-act="restock" data-product="${esc(p[1])}">Tambah</button>
        </div>`;
    }).join('') || '<p class="empty">Tambah produk dalam Google Sheet dahulu.</p>';
}

const OTHER_COST = 'Lain-lain';

function renderExpenses() {
    // Backend 3.0 tak hantar senarai: guna pilihan asal dalam index.html
    const types = window.db.expenseTypes;
    $('exp-edit').hidden = !types;
    if (types) {
        const chosen = $('exp-cat').value;
        const all = [...types, OTHER_COST];
        $('exp-cat').innerHTML = all.map(t => `<option value="${esc(t)}">${esc(t)}</option>`).join('');
        $('exp-cat').value = all.includes(chosen) ? chosen : all[0];
        $('types-list').innerHTML = types.map(t => `
            <li><span>${esc(t)}</span><button type="button" class="close" data-act="remove-type" data-type="${esc(t)}" aria-label="Buang ${esc(t)}"><svg class="icon"><use href="#i-close"/></svg></button></li>`).join('')
            + `<li><span>${OTHER_COST}</span><small>Sentiasa ada</small></li>`;
    }
    toggleCostNote();

    const list = (window.db.expenses || []).slice(0, 5);
    $('expense-recent').hidden = !list.length;
    $('expense-list').innerHTML = list.map(x => {
        const note = x[2] && x[2] !== 'App' ? String(x[2]) : '';
        return `
        <div class="row"><div class="row-main">
            <b>${esc(note || x[1])}</b><span class="amount">${rm(x[3])}</span>
            <span class="sub">${note ? esc(x[1]) : ''}</span><span class="sub">${esc(dayLabel(x[0]))}</span>
        </div></div>`;
    }).join('');
}

function toggleCostNote() {
    $('exp-note-box').hidden = $('exp-cat').value !== OTHER_COST;
}

function renderReturns() {
    const list = window.db.returns || [];
    $('returns-list').innerHTML = list.length ? list.map(r => {
        const o = findOrder(String(r[1]));
        return `
        <div class="row"><div class="row-main">
            <b>${esc(o ? o.cust : r[1])}</b><span class="amount">${count(r[3])} unit</span>
            <span class="sub">${o ? `${esc(o.product)}<br>` : ''}${esc(r[4] || 'Tiada sebab')}</span><span class="sub">${esc(dayLabel(r[2]))}</span>
        </div></div>`;
    }).join('') : '<p class="empty">Belum ada barang diganti.</p>';
}
