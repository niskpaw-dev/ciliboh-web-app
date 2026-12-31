// =====================================================
// API - Sambungan ke Google Apps Script
// v3: cache offline, kata laluan, cegah order berganda
// =====================================================

const API_URL = 'https://script.google.com/macros/s/AKfycbyy2SflnvVyajIcveKivKKu5B7KwJxShnKPbQMr6XJhwPZKCrBCSurciesFLraruVXhmQ/exec';

const CACHE_KEY = 'ciliboh.data';
const PASS_KEY = 'ciliboh.key';
const TIMEOUT_MS = 30000;

// localStorage boleh gagal (mod private, penuh). Jangan bagi app mati sebab tu.
const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch { /* abaikan */ } },
    del(k) { try { localStorage.removeItem(k); } catch { /* abaikan */ } }
};

async function request(url, options = {}) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
    try {
        const res = await fetch(url, { ...options, signal: ctrl.signal });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return await res.json();
    } finally {
        clearTimeout(timer);
    }
}

// text/plain supaya GAS tak kena CORS preflight
function post(body) {
    return request(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(body)
    });
}

// ---------- BACA ----------

let loading = null;

/** Panggilan serentak berkongsi satu permintaan. */
function fetchInitialData() {
    if (!loading) loading = loadData().finally(() => { loading = null; });
    return loading;
}

async function loadData() {
    setBusy(true);
    try {
        const key = store.get(PASS_KEY);
        const data = key
            ? await post({ action: 'getInitialData', key })
            : await request(`${API_URL}?action=getInitialData`);

        if (data.code === 'AUTH') {
            askForKey(Boolean(key));
            return false;
        }
        if (data.result === 'error' || !Array.isArray(data.orders)) {
            throw new Error(data.error || 'Data tidak lengkap');
        }

        keepPendingStatus(data);
        window.db = data;
        window.dbTime = Date.now();
        store.set(CACHE_KEY, JSON.stringify({ time: window.dbTime, data }));
        showNotice('');
        renderUI();
        return true;
    } catch (e) {
        console.error('fetchInitialData:', e);
        showNotice(window.db
            ? `Tiada sambungan. Ini data ${timeLabel(window.dbTime)}.`
            : 'Data tidak dapat dimuatkan. Semak internet.');
        return false;
    } finally {
        setBusy(false);
    }
}

/** Papar data terakhir serta-merta sementara data baru dimuatkan. */
function loadCache() {
    try {
        const saved = JSON.parse(store.get(CACHE_KEY));
        if (!saved || !Array.isArray(saved.data.orders)) return;
        window.db = saved.data;
        window.dbTime = saved.time;
        renderUI();
    } catch { store.del(CACHE_KEY); }
}

// ---------- TULIS ----------

// Isi yang sama guna id yang sama sampai berjaya. Kalau internet putus
// selepas server simpan, cuba lagi tidak akan jadi dua rekod.
// Luput selepas 10 minit, supaya order serupa pada masa lain dikira baru.
const pendingIds = new Map();
const RETRY_MS = 10 * 60000;

async function apiPost(payload) {
    const print = JSON.stringify(payload);
    let ticket = pendingIds.get(print);
    if (!ticket || Date.now() - ticket.time > RETRY_MS) {
        ticket = { time: Date.now(), id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}` };
        pendingIds.set(print, ticket);
    }
    try {
        const res = await post({ ...payload, requestId: ticket.id, key: store.get(PASS_KEY) || undefined });
        if (res.result === 'success') pendingIds.delete(print);
        if (res.code === 'AUTH') askForKey(true);
        return res;
    } catch (e) {
        console.error('apiPost:', e);
        return { result: 'error', error: 'Tiada sambungan. Tekan simpan sekali lagi.' };
    }
}
