// =====================================================
// API LAYER - Komunikasi dengan Google Apps Script
// v2.4: PIN akses (disemak oleh backend, tidak disimpan dalam repo)
// =====================================================

const API_URL = 'https://script.google.com/macros/s/AKfycbyy2SflnvVyajIcveKivKKu5B7KwJxShnKPbQMr6XJhwPZKCrBCSurciesFLraruVXhmQ/exec';
const PIN_KEY = 'cb_pin';

// ---------- PIN ----------

function getPin() {
    let pin = localStorage.getItem(PIN_KEY);
    if (!pin) {
        pin = (prompt("Masukkan PIN Cili Boh:") || '').trim();
        if (pin) localStorage.setItem(PIN_KEY, pin);
    }
    return pin || '';
}

function clearPin() {
    localStorage.removeItem(PIN_KEY);
}

function isUnauthorized(data) {
    return data && data.result === 'error' && data.error === 'unauthorized';
}

// Panggil dari console jika mahu tukar PIN pada peranti ini.
function resetPin() {
    clearPin();
    location.reload();
}

// ---------- REQUESTS ----------

async function fetchInitialData(retried) {
    try {
        showLoading(true);
        const res = await fetch(`${API_URL}?action=getInitialData&pin=${encodeURIComponent(getPin())}`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();

        if (isUnauthorized(data)) {
            clearPin();
            if (retried !== true) {
                showLoading(false);
                showError("PIN salah. Sila cuba lagi.");
                return fetchInitialData(true);
            }
            throw new Error('PIN salah');
        }

        window.db = data;
        renderUI();
    } catch (e) {
        console.error('fetchInitialData error:', e);
        showError("Gagal memuatkan data. Sila refresh halaman.");
    } finally {
        showLoading(false);
    }
}

async function apiPost(payload) {
    try {
        const res = await fetch(API_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({ ...payload, pin: getPin() })
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (isUnauthorized(data)) {
            clearPin();
            return { result: 'error', error: 'PIN salah. Refresh dan masukkan PIN semula.' };
        }
        return data;
    } catch (e) {
        console.error('apiPost error:', e);
        return { result: 'error', error: e.message || 'Network error' };
    }
}

// ---------- UI Helpers ----------

function showLoading(show) {
    const el = document.getElementById('loading-overlay');
    if (el) el.classList.toggle('hidden', !show);
}

function showError(msg) {
    alert("⚠️  " + msg);
}

function showSuccess(msg) {
    alert("✓  " + msg);
}

document.addEventListener('DOMContentLoaded', () => fetchInitialData());
