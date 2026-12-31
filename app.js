// =====================================================
// LOGIK - Borang, tindakan, WhatsApp
// =====================================================

const form = { paid: 'none', cat: 'Retail', payMode: 'full', payId: null, payBefore: 0, swapId: null, restock: null };

// ---------- ORDER BARU ----------

function currentOrder() {
    const custName = $('input-customer').value;
    const customer = findCustomer(custName);
    const prodName = $('product-picker').querySelector('input:checked')?.value || '';
    const product = products().find(p => String(p[1]) === prodName);
    const qty = parseInt($('input-qty').value, 10) || 0;
    const unit = customer && product ? priceFor(customer, product) : 0;
    const total = round2(unit * qty);
    const paid = form.paid === 'full' ? total : form.paid === 'part' ? round2(num($('input-paid').value)) : 0;
    return { custName, customer, prodName, product, qty, unit, total, paid };
}

// Retail = lajur D, selain itu (Kilang) = lajur E
const priceFor = (customer, product) => num(customer[2] === 'Retail' ? product[3] : product[4]);

function updatePrice() {
    if (!window.db) return;
    const o = currentOrder();

    document.querySelectorAll('[data-price]').forEach(el => {
        const p = products().find(x => String(x[1]) === el.dataset.price);
        el.textContent = o.customer && p ? rm(priceFor(o.customer, p)) : '';
    });

    $('display-total').textContent = rm(o.total);
    $('total-sum').textContent = o.total ? `${count(o.qty)} × ${rm(o.unit)}` : 'Jumlah';

    const hint = $('stock-hint');
    if (!o.product) { hint.textContent = ''; return; }
    const after = num(o.product[5]) - o.qty;
    hint.classList.toggle('warn', after < 0);
    hint.textContent = after < 0
        ? `Stok ada ${count(o.product[5])}. Kurang ${count(-after)} unit untuk order ini.`
        : `Stok ada ${count(o.product[5])}. Tinggal ${count(after)} selepas order ini.`;
}

function setPaid(mode) {
    form.paid = mode;
    press('paid-seg', 'paid', mode);
    $('deposit-box').hidden = mode !== 'part';
}

async function submitOrder(btn) {
    const o = currentOrder();
    if (!window.db) return toast('Data belum dimuatkan.', { bad: true });
    if (!o.customer) return invalid('input-customer', 'Pilih pelanggan dahulu.');
    if (!o.product) return toast('Pilih produk dahulu.', { bad: true });
    if (o.qty < 1) return invalid('input-qty', 'Isi kuantiti sekurang-kurangnya 1.');
    if (o.total <= 0) return toast(`Harga ${o.prodName} belum diisi dalam Sheet.`, { bad: true });
    if (form.paid === 'part' && o.paid <= 0) return invalid('input-paid', 'Isi jumlah deposit.');

    const res = await send(btn, {
        action: 'addOrder', custName: o.custName, category: o.customer[2], product: o.prodName,
        qty: o.qty, grossAmount: o.total, amountPaid: o.paid
    });
    if (!res) return;

    $('done-cust').textContent = o.custName;
    $('done-id').textContent = res.orderId;
    $('done-text').textContent = `${o.prodName} × ${count(o.qty)}, ${rm(o.total)}.`
        + (num(res.newStock) < 0 ? ` Stok sekarang ${count(res.newStock)}, perlu diisi.` : '');
    const url = whatsappUrl(o.custName, buildConfirmation(res.orderId, o));
    $('done-wa').hidden = !url;
    if (url) $('done-wa').href = url;
    $('done-dialog').showModal();

    $('order-form').reset();
    setPaid('none');
    switchView('dashboard');
    fetchInitialData();
}

// ---------- PELANGGAN ----------

function openCustomer() {
    $('customer-form').reset();
    form.cat = 'Retail';
    press('nc-cat', 'cat', form.cat);
    $('customer-dialog').showModal();
}

async function submitCustomer(btn) {
    const name = $('nc-name').value.trim();
    const phone = $('nc-phone').value.trim();
    if (!name) return invalid('nc-name', 'Isi nama kedai.');
    if (!formatPhone(phone)) return invalid('nc-phone', 'Nombor telefon tidak lengkap.');

    const res = await send(btn, { action: 'addCustomer', name, category: form.cat, phone, address: '-' });
    if (!res) return;
    // Terus masuk senarai dan dipilih, tak perlu cari
    window.db.customers.push([res.custId, name, form.cat, phone, '-']);
    renderOrderForm();
    $('input-customer').value = name;
    updatePrice();
    $('customer-dialog').close();
    toast(`${name} disimpan`);
    fetchInitialData();
}

// ---------- PENGHANTARAN ----------
// Skrin berubah serta-merta, simpan di belakang. Kalau gagal, balik asal.

const statusQueue = {};
const pendingStatus = {}; // id -> status yang belum sah disimpan

/** Auto-sync tak boleh timpa status yang masih dalam perjalanan ke server. */
function keepPendingStatus(data) {
    data.orders.forEach(o => { if (pendingStatus[o[0]]) o[12] = pendingStatus[o[0]]; });
}

function setStatus(id, status, canUndo = true) {
    const row = window.db.orders.find(o => String(o[0]) === id);
    if (!row || row[12] === status) return;
    const before = toOrder(row).delivery;
    row[12] = status;
    pendingStatus[id] = status;
    renderTracking();
    renderOrders();
    const label = STEPS.find(s => s[0] === status)[1];
    toast(`${row[2]}: ${label}`, { undo: canUndo ? () => setStatus(id, before, false) : null });

    // Order sama: hantar ikut turutan, supaya tekan laju pun hasil akhir betul
    statusQueue[id] = (statusQueue[id] || Promise.resolve()).then(async () => {
        const res = await apiPost({ action: 'updateStatus', orderId: id, status });
        if (pendingStatus[id] === status) delete pendingStatus[id];
        if (res.result === 'success') return;
        const now = window.db.orders.find(o => String(o[0]) === id);
        if (now && now[12] === status) now[12] = before;
        renderTracking();
        renderOrders();
        toast(`Status ${row[2]} tidak disimpan. ${res.error || ''}`, { bad: true });
    });
}

// ---------- BAYARAN ----------

function openPayment(id) {
    const o = findOrder(id);
    if (!o) return;
    form.payId = id;
    form.payBefore = o.paid;
    $('pay-cust').textContent = o.cust;
    $('pay-order-id').textContent = o.id;
    $('pay-total').textContent = rm(o.net);
    $('pay-paid').textContent = rm(o.paid);
    $('pay-balance').textContent = rm(o.balance);
    $('pay-amount').value = '';
    setPayMode('full');
    $('payment-dialog').showModal();
}

function setPayMode(mode) {
    form.payMode = mode;
    press('paymode-seg', 'paymode', mode);
    $('pay-amount-box').hidden = mode !== 'part';
    if (mode === 'part') $('pay-amount').focus();
}

async function submitPayment(btn) {
    const o = findOrder(form.payId);
    const amount = form.payMode === 'full' ? o.balance : round2(num($('pay-amount').value));
    if (amount <= 0) return invalid('pay-amount', 'Isi amaun yang diterima.');

    // Server tolak kalau bayaran order ini dah berubah sejak dialog dibuka
    const res = await send(btn, {
        action: 'updatePayment', orderId: o.id, payFull: form.payMode === 'full', amount, paidBefore: form.payBefore
    });
    if (!res) return;
    $('payment-dialog').close();
    toast(res.isOverpaid ? `Lunas. Terlebih bayar ${rm(-res.newBalance)}`
        : res.newBalance > 0 ? `Bayaran disimpan. Baki ${rm(res.newBalance)}`
        : `${o.cust} dah lunas`);
    fetchInitialData();
}

// ---------- GANTI BARANG ----------

function openSwap(id) {
    const o = findOrder(id);
    if (!o) return;
    form.swapId = id;
    $('return-form').reset();
    $('rt-cust').textContent = o.cust;
    $('rt-product').textContent = `${o.product} × ${count(o.qty)}`;
    $('rt-qty').value = 1;
    $('rt-qty').max = o.qty;
    $('return-dialog').showModal();
}

async function submitReturn(btn) {
    const o = findOrder(form.swapId);
    const qty = parseInt($('rt-qty').value, 10);
    if (!(qty >= 1)) return invalid('rt-qty', 'Isi kuantiti sekurang-kurangnya 1.');
    if (qty > o.qty) return invalid('rt-qty', `Order asal cuma ${count(o.qty)} unit.`);

    const res = await send(btn, { action: 'addReturn', orderId: o.id, product: o.product, qty, reason: $('rt-reason').value });
    if (!res) return;
    $('return-dialog').close();
    toast(`${count(qty)} unit diganti. Stok tinggal ${count(res.newStock)}`);
    fetchInitialData();
}

// ---------- STOK & KOS ----------

function openRestock(name) {
    const p = products().find(x => String(x[1]) === name);
    form.restock = name;
    $('rs-product').textContent = name;
    $('rs-now').textContent = `Stok sekarang ${count(p[5])}`;
    $('rs-qty').value = '';
    $('restock-dialog').showModal();
}

async function submitRestock(btn) {
    const qty = parseInt($('rs-qty').value, 10);
    if (!(qty >= 1)) return invalid('rs-qty', 'Isi berapa unit masuk.');
    const res = await send(btn, { action: 'restock', product: form.restock, qty });
    if (!res) return;
    $('restock-dialog').close();
    toast(`${form.restock}: stok sekarang ${count(res.newStock)}`);
    fetchInitialData();
}

async function submitExpense(btn) {
    const amount = round2(num($('exp-amt').value));
    const category = $('exp-cat').value;
    const note = category === OTHER_COST ? $('exp-note').value.trim() : '';
    if (category === OTHER_COST && !note) return invalid('exp-note', 'Nyatakan kos ini untuk apa.');
    if (amount <= 0) return invalid('exp-amt', 'Isi amaun kos.');
    const res = await send(btn, { action: 'addExpense', category, amount, details: note || 'App' });
    if (!res) return;
    $('exp-amt').value = '';
    $('exp-note').value = '';
    toast(`Kos ${note || category} ${rm(amount)} disimpan`);
    fetchInitialData();
}

// ---------- JENIS KOS ----------

function openTypes() {
    $('types-form').reset();
    $('types-dialog').showModal();
}

function useTypes(types) {
    window.db.expenseTypes = types;
    renderExpenses();
}

async function addType(btn) {
    const name = $('ty-name').value.trim();
    if (!name) return invalid('ty-name', 'Isi nama jenis kos.');
    const res = await send(btn, { action: 'editExpenseTypes', add: name });
    if (!res) return;
    useTypes(res.expenseTypes);
    $('exp-cat').value = res.expenseTypes[res.expenseTypes.length - 1]; // terus dipilih
    toggleCostNote();
    $('ty-name').value = '';
    toast(`${name} ditambah`);
}

async function removeType(el) {
    const name = el.dataset.type;
    el.disabled = true;
    const res = await apiPost({ action: 'editExpenseTypes', remove: name });
    el.disabled = false;
    if (res.result !== 'success') return toast(res.error || 'Tidak dapat dibuang.', { bad: true });
    useTypes(res.expenseTypes);
    toast(`${name} dibuang`, {
        undo: async () => {
            const back = await apiPost({ action: 'editExpenseTypes', add: name });
            if (back.result === 'success') useTypes(back.expenseTypes);
            else toast(back.error, { bad: true });
        }
    });
}

// =====================================================
// WHATSAPP (click to chat)
// Tukar ayat mesej di sini sahaja.
// =====================================================

function formatPhone(phone) {
    let d = String(phone ?? '').replace(/\D/g, '');
    if (d.startsWith('60')) { /* dah lengkap */ }
    else if (d.startsWith('0')) d = '6' + d;
    else d = '60' + d;
    return d.length >= 10 && d.length <= 13 ? d : null;
}

function whatsappUrl(custName, message) {
    const phone = formatPhone(findCustomer(custName)?.[3]);
    return phone ? `https://wa.me/${phone}?text=${encodeURIComponent(message)}` : null;
}

function buildConfirmation(orderId, o) {
    return `Salam ${o.custName},
Order #${orderId} dah diterima ✓

Produk: ${o.prodName} x ${o.qty}
Total: ${rm(o.total)}
Bayar: ${rm(o.paid)}
Baki: ${rm(o.total - o.paid)}

Akan kemaskini bila siap diproses 🌶️

- CiliGo`;
}

function buildStatusUpdate(o) {
    const body = {
        Pending: `Order #${o.id} dah diterima ✓\n\nAkan kemaskini bila siap diproses.`,
        Processing: `Order #${o.id} sedang diproses 🔄\n\nAkan inform bila siap untuk hantar.`,
        Delivery: `Order #${o.id} dah dihantar 🚚\n\nSila confirm bila terima ya.`,
        Completed: `Order #${o.id} dah selesai ✓\nTerima kasih atas sokongan! 🙏`
    }[o.delivery];
    return `Salam ${o.cust},\n${body}\n\n- CiliGo`;
}

function buildPaymentReminder(o) {
    return `Salam ${o.cust},
Reminder untuk Order #${o.id}

Total: ${rm(o.net)}
Bayar: ${rm(o.paid)}
Baki: ${rm(o.balance)}

Boleh transfer? Terima kasih 🙏

- CiliGo`;
}

// =====================================================
// PENGURUSAN BORANG & KLIK
// =====================================================

/** Hantar ke server dengan butang dikunci. Pulang null kalau gagal; isi borang kekal. */
async function send(btn, payload) {
    const label = btn.textContent;
    btn.disabled = true;
    btn.textContent = 'Menyimpan';
    const res = await apiPost(payload);
    btn.disabled = false;
    btn.textContent = label;
    if (res.result === 'success') return res;
    toast(res.error || 'Tidak dapat disimpan.', { bad: true });
    return null;
}

function invalid(id, message) {
    const el = $(id);
    el.setAttribute('aria-invalid', 'true');
    el.addEventListener('input', () => el.removeAttribute('aria-invalid'), { once: true });
    el.focus();
    toast(message, { bad: true });
}

function askForKey(wasWrong) {
    store.del(PASS_KEY);
    store.del(CACHE_KEY);
    $('key-text').textContent = wasWrong ? 'Kata laluan tidak sah. Cuba lagi.' : 'Sekali sahaja untuk peranti ini.';
    $('key-input').value = '';
    if (!$('key-dialog').open) $('key-dialog').showModal();
}

async function submitKey(btn) {
    const key = $('key-input').value.trim();
    if (!key) return;
    btn.disabled = true;
    store.set(PASS_KEY, key);
    const ok = await fetchInitialData();
    btn.disabled = false;
    if (ok) $('key-dialog').close();
}

const FORMS = {
    'order-form': submitOrder, 'customer-form': submitCustomer, 'payment-form': submitPayment,
    'return-form': submitReturn, 'restock-form': submitRestock, 'expense-form': submitExpense, 'types-form': addType, 'key-form': submitKey
};
const ACTIONS = {
    refresh: () => fetchInitialData(),
    close: el => el.closest('dialog').close(),
    'show-owed': () => { view.pay = 'owed'; renderOrders(); $('pay-seg').scrollIntoView({ block: 'start', behavior: 'smooth' }); },
    'new-customer': openCustomer,
    pay: el => openPayment(el.dataset.id),
    swap: el => openSwap(el.dataset.id),
    status: el => setStatus(el.dataset.id, el.dataset.status),
    restock: el => openRestock(el.dataset.product),
    'edit-types': openTypes,
    'remove-type': removeType
};

document.addEventListener('submit', e => {
    const handler = FORMS[e.target.id];
    if (!handler) return;
    e.preventDefault();
    const btn = e.target.querySelector('[type=submit]');
    if (!btn.disabled) handler(btn);
});

document.addEventListener('click', e => {
    const el = e.target.closest('button');
    if (!el) {
        // Tekan luar dialog untuk tutup, kecuali kata laluan
        if (e.target.matches('dialog') && e.target.id !== 'key-dialog') {
            const r = e.target.getBoundingClientRect();
            if (e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right) e.target.close();
        }
        return;
    }
    const d = el.dataset;
    if (d.view || d.goto) switchView(d.view || d.goto);
    else if (d.act) ACTIONS[d.act]?.(el);
    else if (d.period) { view.period = d.period; renderSummary(); }
    else if (d.payfilter) { view.pay = d.payfilter; renderOrders(); }
    else if (d.trackfilter) { view.track = d.trackfilter; renderTracking(); }
    else if (d.paid) { setPaid(d.paid); updatePrice(); if (d.paid === 'part') $('input-paid').focus(); }
    else if (d.paymode) setPayMode(d.paymode);
    else if (d.cat) { form.cat = d.cat; press('nc-cat', 'cat', d.cat); }
    else if (d.qty) { $('input-qty').value = d.qty; updatePrice(); }
    else if (d.step) { $('input-qty').value = Math.max(1, (parseInt($('input-qty').value, 10) || 0) + Number(d.step)); updatePrice(); }
});

$('order-form').addEventListener('input', updatePrice);
$('exp-cat').addEventListener('change', () => { toggleCostNote(); if (!$('exp-note-box').hidden) $('exp-note').focus(); });
$('key-dialog').addEventListener('cancel', e => e.preventDefault());

// Auto-sync bila app dibuka semula atau internet kembali
document.addEventListener('visibilitychange', () => {
    if (!document.hidden && Date.now() - (window.dbTime || 0) > 60000) fetchInitialData();
});
window.addEventListener('online', () => fetchInitialData());

setPaid('none');
loadCache();
fetchInitialData();

if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch(e => console.warn('sw:', e));
}
