const db = require("./db");

// Catatan: data disimpan di SQLite (data/bot.db) sehingga kuota & riwayat user
// tetap ada setelah proses bot restart.
//
// Model limit (mulai feat/persistent-bonus-limit):
// - Kuota HARIAN: `daily_limit` / `remaining` / `used` + `reset_date`.
//   Reset otomatis 00.00 WIB: sisa harian kembali ke daily_limit, used ke 0.
//   Reset ini TIDAK menyentuh nama, msg_count, first_seen, last_seen,
//   riwayat chat, maupun bonus.
// - BONUS: `bonus_remaining` di tabel users. TIDAK ikut reset harian.
//   Hanya berkurang saat dipakai, dan dipakai SETELAH kuota harian habis
//   (konsumsi harian dulu, baru bonus — supaya kuota harian yang
//   hangus tiap malam tidak membuang bonus).
// - Total yang dilihat user = harian + bonus.
//
// Akar masalah lama: bonus dicampur ke kolom harian (`remaining`/
// `daily_limit`). Saat `reset_date` berganti hari, effectiveLimit()
// mengembalikan default 20 dan membuang seluruh sisa bonus itu.

/** Kuota default harian untuk non-owner. */
function defaultLimit() {
	return db.defaultLimit();
}

/** Tanggal WIB (UTC+7) dalam format YYYY-MM-DD, dipakai sebagai penanda reset harian. */
function wibDateKey(date = new Date()) {
	return db.wibDateKey(date);
}

/** Menormalkan nomor/JID menjadi digit saja. */
function normalizeUserId(input) {
	return db.normalizeUserId(input);
}

/**
 * Nilai efektif untuk user.
 * Harian dihitung dari `reset_date`: bila sudah beda hari, harian kembali
 * ke daily_limit dan used ke 0 — bonus TIDAK dihitung ulang, tetap apa adanya.
 */
function effectiveLimit(userId) {
	const fallback = defaultLimit();
	const row = db.getLimitRow(userId);
	const today = wibDateKey();
	if (!row) {
		return {
			userId: normalizeUserId(userId),
			dailyLimit: fallback,
			dailyRemaining: fallback,
			dailyUsed: 0,
			bonusRemaining: 0,
			remaining: fallback,
			limit: fallback,
			used: 0,
			date: today,
		};
	}
	const bonusRemaining = Math.max(0, Number(row.bonus_remaining) || 0);
	const dailyLimit =
		row.daily_limit === null || row.daily_limit === undefined
			? fallback
			: Math.max(0, Number(row.daily_limit));
	const isToday = row.reset_date === today;
	const dailyRemaining = isToday ? Math.max(0, Number(row.remaining) || 0) : dailyLimit;
	const dailyUsed = isToday ? Math.max(0, Number(row.used) || 0) : 0;
	return {
		userId: normalizeUserId(userId),
		dailyLimit,
		dailyRemaining,
		dailyUsed,
		bonusRemaining,
		remaining: dailyRemaining + bonusRemaining,
		limit: dailyLimit + bonusRemaining,
		used: dailyUsed,
		date: today,
	};
}

/**
 * Melihat sisa limit seorang user tanpa mengubah apa pun.
 * `remaining`/`limit` = total (harian + bonus), `used` = terpakai harian
 * hari ini. Detail harian/bonus ada di `dailyRemaining`/`bonusRemaining`.
 */
function getLimitInfo(userId) {
	const key = normalizeUserId(userId);
	if (!key) {
		const fallback = defaultLimit();
		return {
			userId: "",
			dailyLimit: fallback,
			dailyRemaining: fallback,
			dailyUsed: 0,
			bonusRemaining: 0,
			remaining: fallback,
			limit: fallback,
			used: 0,
			date: wibDateKey(),
		};
	}
	return effectiveLimit(key);
}

/**
 * Mengurangi satu kuota chat user (dipanggil setelah bot benar-benar membalas).
 * Urutan: habiskan kuota harian dulu, baru bonus.
 */
function consumeLimit(userId) {
	const key = normalizeUserId(userId);
	if (!key) return null;
	const entry = effectiveLimit(key);

	if (entry.remaining <= 0) {
		return {
			remaining: 0,
			limit: entry.limit,
			used: entry.used,
			dailyRemaining: entry.dailyRemaining,
			dailyLimit: entry.dailyLimit,
			bonusRemaining: entry.bonusRemaining,
		};
	}

	let dailyRemaining = entry.dailyRemaining;
	let dailyUsed = entry.dailyUsed;
	let bonusRemaining = entry.bonusRemaining;
	if (dailyRemaining > 0) {
		dailyRemaining -= 1;
		dailyUsed += 1;
	} else {
		bonusRemaining -= 1;
	}

	const saved = db.saveLimit(key, {
		remaining: dailyRemaining,
		limit: entry.dailyLimit,
		used: dailyUsed,
		resetDate: wibDateKey(),
		bonusRemaining,
	});
	if (!saved) return null;
	return getLimitInfo(key);
}

/**
 * Mengatur kuota user (khusus owner).
 *
 * - `setUserLimit(nomor, 25)` (tanpa `+`): set kuota HARIAN permanen user
 *   itu jadi 25 (sisa hari ini juga jadi 25, terpakai direset 0).
 *   Bonus yang sudah ada TIDAK berubah.
 * - `setUserLimit(nomor, 100, { add: true })` (`.setlimit <nomor> +100`):
 *   tambah 100 ke BONUS (persisten, tidak ikut reset 00.00 WIB).
 *   Kuota harian tidak berubah.
 */
function setUserLimit(userId, amount, { add = false } = {}) {
	const key = normalizeUserId(userId);
	const value = Math.max(0, Math.floor(Number(amount) || 0));
	if (!key) return null;

	const entry = effectiveLimit(key);
	let saved;
	if (add) {
		saved = db.saveLimit(key, {
			remaining: entry.dailyRemaining,
			limit: entry.dailyLimit,
			used: entry.dailyUsed,
			resetDate: wibDateKey(),
			bonusRemaining: entry.bonusRemaining + value,
		});
	} else {
		saved = db.saveLimit(key, {
			remaining: value,
			limit: value,
			used: 0,
			resetDate: wibDateKey(),
			bonusRemaining: entry.bonusRemaining,
		});
	}
	if (!saved) return null;
	return getLimitInfo(key);
}

/** Tambah bonus persisten (alias dari setUserLimit dengan add: true). */
function addBonus(userId, amount) {
	return setUserLimit(userId, amount, { add: true });
}

/** Set bonus persisten ke jumlah tertentu (0 = hapus bonus). */
function setBonus(userId, amount) {
	const key = normalizeUserId(userId);
	const value = Math.max(0, Math.floor(Number(amount) || 0));
	if (!key) return null;
	const entry = effectiveLimit(key);
	const saved = db.saveLimit(key, {
		remaining: entry.dailyRemaining,
		limit: entry.dailyLimit,
		used: entry.dailyUsed,
		resetDate: wibDateKey(),
		bonusRemaining: value,
	});
	if (!saved) return null;
	return getLimitInfo(key);
}

/** Semua user yang pernah tercatat (bukan cuma yang chat hari ini). */
function listUserLimits() {
	return db.listLimitRows().map((row) => {
		const info = effectiveLimit(row.userId);
		return {
			userId: row.userId,
			name: row.name || null,
			remaining: info.remaining,
			limit: info.limit,
			used: info.used,
			dailyRemaining: info.dailyRemaining,
			dailyLimit: info.dailyLimit,
			bonusRemaining: info.bonusRemaining,
		};
	});
}

module.exports = {
	getLimitInfo,
	consumeLimit,
	setUserLimit,
	addBonus,
	setBonus,
	listUserLimits,
	normalizeUserId,
	defaultLimit,
	wibDateKey,
};
