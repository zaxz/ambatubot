const config = require("../../config");

/**
 * Sesi `.saudio custom` (dua langkah, di memori saja).
 *
 * Alur: user kirim `.saudio custom` -> bot menunggu gambar/video -> user
 * kirim gambar/video (tanpa caption/command) -> bot menunggu audio -> user
 * kirim voice note/audio -> bot merakit dan mengirim sound sticker, lalu
 * sesi dihapus.
 *
 * Visualnya boleh gambar (stiker statis) atau video (stiker bergerak,
 * maks. 9 detik). Suara yang dipasang SELALU audio custom yang dikirim
 * user di langkah kedua — bukan audio yang ada di dalam video. Jadi video
 * bisu pun bisa jadi stiker bersuara kalau user mengirimkan audionya.
 *
 * Satu sesi per chat + pengirim (key `${from}|${limitUserId}`), supaya dua
 * user di grup yang sama tidak saling menimpa. Visual mentah disimpan di
 * memori sampai sesi selesai / hangus / dibatalkan; restart bot menghapus
 * semua sesi yang belum selesai.
 */

const sessions = new Map();

function timeoutMs() {
	const raw = config.sticker?.saudioCustomTimeoutMs;
	return Number.isFinite(Number(raw)) && Number(raw) > 0 ? Number(raw) : 120000;
}

function timeoutSeconds() {
	return Math.round(timeoutMs() / 1000);
}

function getSaudioSession(key) {
	const session = sessions.get(key);
	if (!session) return null;
	if (Date.now() > session.expiresAt) {
		sessions.delete(key);
		return null;
	}
	return session;
}

function startSaudioCustomSession(key) {
	const session = { stage: "awaiting-visual", visualBuffer: null, visualKind: null, createdAt: Date.now(), expiresAt: Date.now() + timeoutMs() };
	sessions.set(key, session);
	return session;
}

function setSaudioSessionVisual(key, visualBuffer, visualKind) {
	const session = getSaudioSession(key);
	if (!session) return null;
	session.visualBuffer = visualBuffer;
	session.visualKind = visualKind === "video" ? "video" : "image";
	session.stage = "awaiting-audio";
	session.expiresAt = Date.now() + timeoutMs();
	return session;
}

function clearSaudioSession(key) {
	return sessions.delete(key);
}

module.exports = {
	getSaudioSession,
	startSaudioCustomSession,
	setSaudioSessionVisual,
	clearSaudioSession,
	timeoutSeconds,
};
