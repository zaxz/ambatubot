const axios = require("axios");
const config = require("../config");
const {
	downloadMediaBuffer,
	imageToWebp,
	videoToWebp,
	webpToImage,
	addExif,
	createMemeSticker,
	createBratSticker,
	createBratVideoSticker,
	extractAudioOpus,
	sendSoundSticker,
} = require("./utils/mediaHelper");
const {
	getSaudioSession,
	startSaudioCustomSession,
	setSaudioSessionVisual,
	clearSaudioSession,
	timeoutSeconds,
} = require("./utils/saudioSession");
const { getJadwalKuliah, formatDosenInfo, searchDosenSchedules } = require("./utils/jadwalHelper");
const { getPjMatkul } = require("./utils/pjHelper");
const { createIqcImage } = require("./utils/iqcHelper");
const {
	getLimitInfo,
	setUserLimit,
	listUserLimits,
	normalizeUserId,
	defaultLimit,
} = require("./utils/limitHelper");
const { listGroups, upsertGroup, deactivateGroup, getStats } = require("./utils/db");

/**
 * Format durasi waktu ke teks terbaca (hari, jam, menit, detik)
 * @param {number} ms
 */
function formatUptime(ms) {
	const seconds = Math.floor((ms / 1000) % 60);
	const minutes = Math.floor((ms / (1000 * 60)) % 60);
	const hours = Math.floor((ms / (1000 * 60 * 60)) % 24);
	const days = Math.floor(ms / (1000 * 60 * 60 * 24));

	const parts = [];
	if (days > 0) parts.push(`${days} hari`);
	if (hours > 0) parts.push(`${hours} jam`);
	if (minutes > 0) parts.push(`${minutes} menit`);
	parts.push(`${seconds} detik`);
	return parts.join(" ");
}

/**
 * Handler utama untuk semua perintah switch-case bot
 * Tambah atau ubah fitur perintah baru langsung di dalam switch (command) di bawah!
 */
async function handleCase(context) {
	const {
		sock,
		m,
		command,
		args,
		text,
		prefix,
		from,
		isGroup,
		sender,
		pushName,
		isOwner,
		msg,
		messageType,
		contextInfo,
		quotedMsg,
		quotedType,
		reply,
		startTime,
		limitUserId,
	} = context;

	// Helper untuk memberi reaksi emoji ke pesan masuk (best-effort)
	const react = async (emoji) => {
		try {
			await sock.sendMessage(from, {
				react: {
					text: emoji,
					key: m.key,
				},
			});
		} catch (e) {
			// Abaikan gagal reaksi agar proses utama tetap berjalan
		}
	};

	switch (command) {
		// =========================================================================
		// MENU / BANTUAN
		// =========================================================================
		case "menu":
		case "help": {
			const uptime = formatUptime(Date.now() - startTime);
			const ownerSection = isOwner
				? `┣━━━❰ 📢 *OWNER* ❱━━━┫\n` +
				  `┃ • *${prefix}listgrup* - Daftar grup bot (Owner)\n` +
				  `┃ • *${prefix}join* <link> - Gabung ke grup (Owner)\n` +
				  `┃ • *${prefix}leave* [no/id] - Keluar grup (Owner)\n` +
				  `┃ • *${prefix}setlimit* <nomor> <limit> - Set/tambah limit user\n` +
				  `┃ • *${prefix}listuser* - Sisa limit semua user\n`
				: "";
			const menuText = `╭━━━❰ *${config.botName}* ❱━━━╮
┃
┃ 🤖 *Status Bot:* Online
┃ ⏱️ *Uptime:* ${uptime}
┃ 🏷️ *Prefix:* [ ${prefix} ]
┃
┣━━━❰ 🎨 *FITUR STIKER* ❱━━━┫
┃ • *${prefix}s* / *${prefix}sticker*
┃   _Ubah gambar/video/gif jadi stiker._
┃ • *${prefix}smeme* <atas> | <bawah>
┃   _Bikin stiker meme dengan teks._
┃ • *${prefix}brat* <teks>
┃   _Bikin stiker teks brat putih (teks besar, emoji berwarna, blur)._
┃ • *${prefix}bratvid* <teks>
┃   _Bikin stiker teks brat bergerak kata demi kata._
┃ • *${prefix}saudio*
┃   _Bikin stiker bersuara: video bersuara, atau gambar + audio._
┃ • *${prefix}saudio custom*
┃   _Kirim gambar/video dulu, lalu kirim audio/voice note — bot gabungin jadi stiker bersuara._
┃ • *${prefix}toimg*
┃   _Ubah stiker jadi gambar kembali._
┃ • *${prefix}iqc* <teks> / balas gambar
┃   _Bikin iPhone Quoted Chat (teks, gambar, atau gambar + caption)._
┣━━━❰ 📚 *AKADEMIK & JADWAL* ❱━━━┫
┃ • *${prefix}jadwal* <kelas> [hari]
┃   _Cek jadwal (hari ini, besok, lusa, semua)._
┃ • *${prefix}pj* <kelas> <matkul>
┃   _Cek PJ matkul & nomor WA dosen._
┃ • *${prefix}dosen* <nama>
┃   _Cari kelas & jadwal mengajar dosen (semua kelas)._
┃
┣━━━❰ ⚡ *INFO & SISTEM* ❱━━━┫
┃ • *${prefix}ping* - Cek respon & latensi
┃ • *${prefix}runtime* - Status server & RAM
┃ • *${prefix}limit* - Sisa limit chat harianmu
${ownerSection}┃
╰━━━━━━━━━━━━━━━━━╯
_Kirim gambar dengan caption *${prefix}s* atau *${prefix}smeme Teks*!_`;

			await reply(menuText);
			break;
		}

		// =========================================================================
		// CEK KONEKSI & RUNTIME
		// =========================================================================
		case "ping": {
			const startPing = Date.now();
			await reply("🏓 Pong!");
			const latency = Date.now() - startPing;
			await sock.sendMessage(from, { text: `⚡ Respon bot: *${latency} ms*` }, { quoted: m });
			break;
		}

		case "runtime":
		case "status": {
			const uptime = formatUptime(Date.now() - startTime);
			const mem = process.memoryUsage();
			const memUsed = Math.round(mem.rss / 1024 / 1024);
			const statusText = `📊 *STATUS SISTEM BOT:*\n• *Uptime:* ${uptime}\n• *Node.js:* ${process.version}\n• *RAM Usage:* ${memUsed} MB\n• *Platform:* ${process.platform} (${process.arch})`;
			await reply(statusText);
			break;
		}

		// =========================================================================
		// CEK LIMIT CHAT HARIAN (.limit)
		// =========================================================================
		case "limit":
		case "limitku":
		case "ceklimit": {
			if (isOwner) {
				return await reply(
					`👑 *Owner bebas limit chat.*\n\n` +
						`• Kuota harian user lain: *${defaultLimit()} chat/hari*\n` +
						`• Reset otomatis: *00.00 WIB* (hanya kuota harian, bonus tidak ikut reset)\n\n` +
						`Kelola limit:\n` +
						`• *${prefix}setlimit <nomor> <jumlah>* — set kuota harian user itu\n` +
						`• *${prefix}setlimit <nomor> +<jumlah>* — tambah BONUS (persisten, tidak reset)\n` +
						`• *${prefix}listuser*`
				);
			}

			const info = getLimitInfo(limitUserId);
			await reply(
				`🎟️ *LIMIT CHAT*\n━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
					`• 👤 *Nomor:* ${info.userId || "-"}\n` +
					`• ✅ *Sisa total:* ${info.remaining}/${info.limit}\n` +
					`• 📅 *Harian:* ${info.dailyRemaining}/${info.dailyLimit} (terpakai hari ini: ${info.used})\n` +
					`• 🎁 *Bonus:* ${info.bonusRemaining} (tidak ikut reset)\n\n` +
					`⏰ _Kuota harian reset otomatis setiap pukul 00.00 WIB. Bonus tetap ada sampai habis dipakai._\n` +
					`➕ _Limit habis? Chat owner untuk minta tambahan._`
			);
			break;
		}

		// =========================================================================
		// JADWAL KULIAH (.jadwal <kelas> [hari ini/besok/lusa/hari/semua])
		// =========================================================================
		case "jadwal":
		case "jadwalkuliah":
		case "kuliah": {
			const result = getJadwalKuliah(text, prefix);
			await reply(result);
			break;
		}

		// =========================================================================
		// PENANGGUNG JAWAB MATKUL (.pj <kelas> <matkul>)
		// =========================================================================
		case "pj":
		case "pjmatkul": {
			const rawQuery = (text || "").trim();
			// Tanpa kode kelas di awal → anggap pencarian dosen lintas kelas
			const startsWithClassCode = /^[1-8]\s?[a-z]\s?\d{2}/i.test(rawQuery);
			if (rawQuery && !startsWithClassCode && searchDosenSchedules(rawQuery).length > 0) {
				await reply(formatDosenInfo(rawQuery, prefix));
				break;
			}
			const result = getPjMatkul(text, prefix);
			await reply(result);
			break;
		}

		// =========================================================================
		// CARI DOSEN: KELAS & JADWAL MENGAJAR DI SEMUA KELAS (.dosen <nama>)
		// =========================================================================
		case "dosen":
		case "caridosen":
		case "dosenmana": {
			const keyword = (text || "").trim();
			if (!keyword) {
				return await reply(
					`👨‍🏫 *CARI DOSEN (SEMUA KELAS)*\n\nContoh penggunaan:\n` +
					`• *${prefix}dosen moses*\n` +
					`• *${prefix}dosen widiyono*\n` +
					`• *${prefix}dosen eko budi*\n\n` +
					`Atau tanya bebas ke bot: _"pak moses lagi ngajar di kelas mana?"_`
				);
			}
			// Kompatibilitas lama: ".dosen <kelas> <matkul>" tetap menampilkan data PJ
			if (/^[1-8]\s?[a-z]\s?\d{2}/i.test(keyword)) {
				await reply(getPjMatkul(keyword, prefix));
				break;
			}
			await reply(formatDosenInfo(keyword, prefix));
			break;
		}

		// =========================================================================
		// PEMBUATAN STIKER WHATSAPP (.s / .sticker)
		// =========================================================================
		case "s":
		case "sticker":
		case "stiker": {
			const packname = config.sticker.packName;
			const author = config.sticker.packAuthor;

			const isDirectImage = messageType === "imageMessage";
			const isDirectVideo = messageType === "videoMessage";
			const isQuotedImage = quotedType === "imageMessage";
			const isQuotedVideo = quotedType === "videoMessage";

			if (!isDirectImage && !isDirectVideo && !isQuotedImage && !isQuotedVideo) {
				return await reply(
					`⚠️ *Format Tidak Sesuai!*\n\nSilakan:\n1. Kirim gambar/video dengan caption *${prefix}s*\n2. Atau balas (reply) gambar/video yang sudah ada dengan pesan *${prefix}s*`
				);
			}

			if (isDirectVideo || isQuotedVideo) {
				const targetVideo = isDirectVideo ? msg.videoMessage : quotedMsg.videoMessage;
				const seconds = targetVideo.seconds || 0;
				if (seconds > config.sticker.maxVideoDurationSeconds) {
					return await reply(
						`⚠️ Durasi video terlalu panjang! Maksimal adalah *${config.sticker.maxVideoDurationSeconds} detik*.`
					);
				}
			}

			await react("⏳");

			try {
				let stickerBuffer;

				if (isDirectImage || isQuotedImage) {
					const targetMedia = isDirectImage ? msg.imageMessage : quotedMsg.imageMessage;
					const rawBuffer = await downloadMediaBuffer(targetMedia, "image");
					const webpBuffer = await imageToWebp(rawBuffer);
					stickerBuffer = await addExif(webpBuffer, packname, author);
				} else if (isDirectVideo || isQuotedVideo) {
					const targetMedia = isDirectVideo ? msg.videoMessage : quotedMsg.videoMessage;
					const rawBuffer = await downloadMediaBuffer(targetMedia, "video");
					const webpBuffer = await videoToWebp(rawBuffer, config.sticker.maxVideoDurationSeconds);
					stickerBuffer = await addExif(webpBuffer, packname, author);
				}

				await sock.sendMessage(from, { sticker: stickerBuffer }, { quoted: m });
				await react("✅");
			} catch (err) {
				console.error("Error saat membuat stiker:", err);
				await react("❌");
				await reply(`❌ Gagal membuat stiker: ${err.message}`);
			}
			break;
		}

		// =========================================================================
		// STIKER AUDIO / SOUND STICKER (.saudio) — NATIVE via upstream Baileys v7.2.4
		// Cara pakai:
		//  1. Kirim video bersuara dengan caption .saudio (audio asli video dipakai)
		//  2. Reply video bersuara dengan .saudio
		//  3. Kirim gambar dengan caption .saudio sambil membalas voice note/audio
		//     (gambar jadi stiker, audio jadi suaranya — maks. 30 detik)
		//  4. .saudio custom — kirim gambar/video dulu, lalu kirim audio/voice note
		//     terpisah; bot menunggu di sesi memori (2 menit) lalu menggabungkannya.
		//     Suara yang dipasang SELALU audio custom kiriman user — bukan audio
		//     yang ada di dalam video. Jadi video bisu pun bisa jadi stiker
		//     bersuara kalau user mengirimkan audionya.
		//     .saudio cancel membatalkan sesi custom yang masih berjalan.
		// Batas mengikuti sound sticker upstream Baileys v7.2.4: sound harus
		// Ogg Opus atau MP4/M4A, maks. 1 MB dan 30 detik. Audio dikonversi ke
		// Ogg Opus (mono, 48 kHz, 64 kbps) lewat FFmpeg di extractAudioOpus,
		// lalu dikirim sebagai satu pesan { sticker, sound } — tanpa quote,
		// karena sound sticker asli tidak pernah berupa balasan. Kalau native
		// gagal, sendSoundSticker fallback ke stiker + klip audio dua pesan.
		// Catatan: WhatsApp masih me-rollout fitur ini bertahap, jadi di HP
		// yang belum kebagian rollout, suaranya bisa belum bisa diputar.
		// =========================================================================
		case "saudio":
		case "stickeraudio":
		case "audiosticker":
		case "stikeraudio": {
			const packname = config.sticker.packName;
			const author = config.sticker.packAuthor;
			const maxStaticAudio = config.sticker.maxAudioDurationSeconds || 30;
			const maxVideoAudio = config.sticker.maxVideoAudioSeconds || 9;
			const subcommand = (text || "").trim().toLowerCase();
			const sessionKey = `${from}|${limitUserId || sender}`;

			// --- .saudio cancel: batalkan sesi custom yang masih berjalan ---
			if (subcommand === "cancel" || subcommand === "batal") {
				if (clearSaudioSession(sessionKey)) {
					return await reply(`✅ Sesi *.saudio custom* dibatalkan. Kirim *${prefix}saudio custom* lagi kalau mau mulai dari awal.`);
				}
				return await reply(`⚠️ Tidak ada sesi *.saudio custom* yang sedang berjalan.`);
			}

			// --- .saudio custom: mulai sesi dua langkah (gambar/video dulu, lalu audio) ---
			if (subcommand === "custom") {
				const isDirectImage = messageType === "imageMessage";
				const isQuotedImage = quotedType === "imageMessage";
				const isDirectVideo = messageType === "videoMessage";
				const isQuotedVideo = quotedType === "videoMessage";
				const hasVisual = isDirectImage || isQuotedImage || isDirectVideo || isQuotedVideo;
				startSaudioCustomSession(sessionKey);
				if (hasVisual) {
					const visualKind = isDirectImage || isQuotedImage ? "image" : "video";
					const visualMsg = isDirectImage
						? msg.imageMessage
						: isQuotedImage
							? quotedMsg.imageMessage
							: isDirectVideo
								? msg.videoMessage
								: quotedMsg.videoMessage;
					if (visualKind === "video" && (visualMsg?.seconds || 0) > config.sticker.maxVideoDurationSeconds) {
						clearSaudioSession(sessionKey);
						return await reply(
							`⚠️ Durasi video terlalu panjang! Maksimal adalah *${config.sticker.maxVideoDurationSeconds} detik*.`
						);
					}
					try {
						const rawVisual = await downloadMediaBuffer(visualMsg, visualKind);
						setSaudioSessionVisual(sessionKey, rawVisual, visualKind);
						await react("✅");
						return await reply(
							`${visualKind === "video" ? "🎬 *Video diterima!*" : "🖼️ *Gambar diterima!*"}\n\nSekarang kirim *audio / voice note* (maks. ${maxStaticAudio} detik) — tanpa caption/command, langsung kirim saja.\n\nBot akan memasang audio custom itu ke stikernya (bukan audio yang ada di video).\n\nBatalkan dengan *${prefix}saudio cancel*. Sesi ini hangus dalam ${timeoutSeconds()} detik kalau audionya tidak dikirim.`
						);
					} catch (err) {
						clearSaudioSession(sessionKey);
						await react("❌");
						return await reply(`❌ Gagal mengunduh ${visualKind === "video" ? "video" : "gambar"}: ${err.message}`);
					}
				}
				await react("✅");
				return await reply(
					`🔊 *STIKER AUDIO CUSTOM*\n\nKirim *gambar atau video* dulu (tanpa caption/command), lalu kirim *audio / voice note* (maks. ${maxStaticAudio} detik).\n\nBot akan memasang audio custom itu ke stikernya — bukan audio yang ada di video.\n\nBatalkan dengan *${prefix}saudio cancel*. Sesi ini hangus dalam ${timeoutSeconds()} detik.`
				);
			}

			if (subcommand) {
				return await reply(
					`⚠️ *Format Tidak Sesuai!*\n\nCara pakai *${prefix}saudio*:\n` +
						`1. Kirim *video bersuara* dengan caption *${prefix}saudio*\n` +
						`2. Atau balas (reply) video bersuara dengan *${prefix}saudio*\n` +
						`3. Atau kirim *gambar* dengan caption *${prefix}saudio* sambil membalas voice note/audio\n` +
						`4. Atau *${prefix}saudio custom* — kirim gambar/video dulu, lalu kirim audio terpisah\n\n` +
						`Batalkan sesi custom dengan *${prefix}saudio cancel*.`
				);
			}

			const isDirectImage = messageType === "imageMessage";
			const isDirectVideo = messageType === "videoMessage";
			const isQuotedImage = quotedType === "imageMessage";
			const isQuotedVideo = quotedType === "videoMessage";
			const isDirectAudio = messageType === "audioMessage";
			const isQuotedAudio = quotedType === "audioMessage";
			const isDirectAudioDoc =
				messageType === "documentMessage" && String(msg.documentMessage?.mimetype || "").startsWith("audio/");
			const isQuotedAudioDoc =
				quotedType === "documentMessage" && String(quotedMsg?.documentMessage?.mimetype || "").startsWith("audio/");

			const hasVisual = isDirectImage || isDirectVideo || isQuotedImage || isQuotedVideo;
			if (!hasVisual) {
				return await reply(
					`⚠️ *Format Tidak Sesuai!*\n\nCara pakai *${prefix}saudio*:\n` +
						`1. Kirim *video bersuara* dengan caption *${prefix}saudio*\n` +
						`2. Atau balas (reply) video bersuara dengan *${prefix}saudio*\n` +
						`3. Atau kirim *gambar* dengan caption *${prefix}saudio* sambil membalas voice note/audio\n` +
						`4. Atau *${prefix}saudio custom* — kirim gambar/video dulu, lalu kirim audio terpisah\n\n` +
						`Batas audio: *${maxVideoAudio} detik* untuk video, *${maxStaticAudio} detik* untuk gambar + audio (maks. 1 MB).`
				);
			}

			// Sumber visual: utamakan media langsung, lalu yang di-reply
			const visualKind = isDirectImage || isQuotedImage ? "image" : "video";
			const visualMsg = isDirectImage
				? msg.imageMessage
				: isQuotedImage
					? quotedMsg.imageMessage
					: isDirectVideo
						? msg.videoMessage
						: quotedMsg.videoMessage;
			const visualSeconds = visualMsg?.seconds || 0;

			if (visualKind === "video" && visualSeconds > config.sticker.maxVideoDurationSeconds) {
				return await reply(
					`⚠️ Durasi video terlalu panjang! Maksimal adalah *${config.sticker.maxVideoDurationSeconds} detik*.`
				);
			}

			// Sumber audio: dari video yang sama, dari audio/voice note, atau dari video yang di-reply
			let audioKind = null; // 'video' | 'audio' | 'quoted-video'
			let audioMsg = null;
			let audioSeconds = 0;
			let audioLimit = maxStaticAudio;
			if (visualKind === "video") {
				audioKind = "video";
				audioMsg = visualMsg;
				audioSeconds = visualSeconds;
				audioLimit = maxVideoAudio;
			} else if (isDirectAudio || isQuotedAudio || isDirectAudioDoc || isQuotedAudioDoc) {
				audioKind = "audio";
				audioMsg = isDirectAudio
					? msg.audioMessage
					: isQuotedAudio
						? quotedMsg.audioMessage
						: isDirectAudioDoc
							? msg.documentMessage
							: quotedMsg.documentMessage;
				audioSeconds = audioMsg?.seconds || 0;
				audioLimit = maxStaticAudio;
			} else if (isQuotedVideo) {
				audioKind = "quoted-video";
				audioMsg = quotedMsg.videoMessage;
				audioSeconds = audioMsg?.seconds || 0;
				audioLimit = maxStaticAudio;
			}

			if (!audioKind) {
				return await reply(
					`⚠️ *Tidak ada audio!*\n\nUntuk gambar, bot butuh sumber suara:\n` +
						`• Kirim gambar dengan caption *${prefix}saudio* sambil membalas voice note/audio, atau\n` +
						`• Pakai video yang sudah bersuara (caption/reply *${prefix}saudio*), atau\n` +
						`• Pakai *${prefix}saudio custom* — kirim gambar/video dulu, lalu kirim audio terpisah (suara yang dipasang adalah audio custom kamu, bukan audio di video).`
				);
			}

			const extFromMime = (mime = "") => {
				const m = String(mime).split(";")[0].trim().toLowerCase();
				if (m === "audio/mpeg") return "mp3";
				if (m === "audio/ogg" || m === "audio/opus") return "ogg";
				if (m === "audio/mp4" || m === "audio/m4a" || m === "audio/x-m4a") return "m4a";
				if (m === "audio/wav" || m === "audio/x-wav") return "wav";
				if (m === "video/quicktime") return "mov";
				if (m === "video/webm") return "webm";
				return "mp4";
			};

			await react("⏳");

			try {
				// Unduh visual sekali; kalau sumber audio = video yang sama, buffer dipakai ulang
				const rawVisualBuffer = await downloadMediaBuffer(visualMsg, visualKind);
				const webpBuffer =
					visualKind === "image"
						? await imageToWebp(rawVisualBuffer)
						: await videoToWebp(rawVisualBuffer, config.sticker.maxVideoDurationSeconds);
				const stickerBuffer = await addExif(webpBuffer, packname, author);

				let audioBuffer;
				try {
					if (audioKind === "video") {
						audioBuffer = await extractAudioOpus(rawVisualBuffer, audioLimit, extFromMime(visualMsg?.mimetype));
					} else if (audioKind === "quoted-video") {
						const rawAudioVideo = await downloadMediaBuffer(audioMsg, "video");
						audioBuffer = await extractAudioOpus(rawAudioVideo, audioLimit, extFromMime(audioMsg?.mimetype));
					} else {
						const rawAudio = await downloadMediaBuffer(audioMsg, "audio");
						audioBuffer = await extractAudioOpus(rawAudio, audioLimit, extFromMime(audioMsg?.mimetype));
					}
				} catch (audioErr) {
					await react("❌");
					return await reply(
						`❌ Gagal mengambil audio: ${audioErr.message}\n\n` +
							`Pastikan video/audio yang dipakai benar-benar punya trek suara (bukan video bisu).`
					);
				}

				const sent = await sendSoundSticker(sock, from, m, {
					stickerBuffer,
					audioBuffer,
					audioSeconds: Math.min(audioSeconds || audioLimit, audioLimit),
					isAnimated: visualKind === "video",
				});
				await react("✅");
				// Sengaja tanpa balasan teks "stiker audio terkirim": yang
				// dikirim ke chat cukup stikernya saja. Mode native/fallback
				// hanya dicatat di log panel.
				console.log(`[saudio] terkirim (${sent.mode}) — ${visualKind}, audio ${sent.audioSeconds ?? "?"} detik`);
			} catch (err) {
				console.error("Error saat membuat stiker audio:", err);
				await react("❌");
				await reply(`❌ Gagal membuat stiker audio: ${err.message}`);
			}
			break;
		}

		// =========================================================================
		// MEMBUAT STIKER MEME (.smeme / .stickermeme)
		// =========================================================================
		case "smeme":
		case "stickermeme":
		case "stikermeme": {
			if (!text) {
				return await reply(
					`⚠️ *Format Perintah Salah!*\n\nContoh penggunaan:\n` +
					`• *${prefix}smeme Teks Bawah*\n` +
					`• *${prefix}smeme Teks Atas | Teks Bawah*\n\n` +
					`Kirim dengan gambar, atau balas (reply) foto/stiker yang sudah ada.`
				);
			}

			let topText = "";
			let bottomText = "";
			if (text.includes("|")) {
				const parts = text.split("|");
				topText = parts[0]?.trim() || "";
				bottomText = parts.slice(1).join("|")?.trim() || "";
			} else {
				bottomText = text.trim();
			}

			const isDirectImage = messageType === "imageMessage";
			const isQuotedImage = quotedType === "imageMessage";
			const isQuotedSticker = quotedType === "stickerMessage";

			if (!isDirectImage && !isQuotedImage && !isQuotedSticker) {
				return await reply(
					`⚠️ *Gambar Tidak Ditemukan!*\n\nSilakan:\n` +
					`1. Kirim gambar dengan caption *${prefix}smeme ${text}*\n` +
					`2. Atau balas (reply) foto/stiker dengan *${prefix}smeme ${text}*`
				);
			}

			await react("⏳");

			try {
				let rawImageBuffer;
				if (isDirectImage) {
					rawImageBuffer = await downloadMediaBuffer(msg.imageMessage, "image");
				} else if (isQuotedImage) {
					rawImageBuffer = await downloadMediaBuffer(quotedMsg.imageMessage, "image");
				} else if (isQuotedSticker) {
					const stickerBuffer = await downloadMediaBuffer(quotedMsg.stickerMessage, "sticker");
					rawImageBuffer = await webpToImage(stickerBuffer);
				}

				const memeWebp = await createMemeSticker(rawImageBuffer, topText, bottomText);
				const finalSticker = await addExif(memeWebp, config.sticker.packName, config.sticker.packAuthor);

				await sock.sendMessage(from, { sticker: finalSticker }, { quoted: m });
				await react("✅");
			} catch (err) {
				console.error("Error saat membuat smeme:", err);
				await react("❌");
				await reply(`❌ Gagal membuat stiker meme: ${err.message}`);
			}
			break;
		}

		// =========================================================================
		// STIKER TEKS BRAT (.brat <teks>)
		// =========================================================================
		case "brat":
		case "bratstiker":
		case "bratsticker": {
			const bratText =
				text ||
				(quotedMsg ? (quotedMsg.conversation || quotedMsg.extendedTextMessage?.text) : "");

			if (!bratText || !bratText.trim()) {
				return await reply(
					`⚠️ *Teks Tidak Ditemukan!*\n\nContoh penggunaan:\n` +
					`• *${prefix}brat sok iye loe jadi orang*\n` +
					`• *${prefix}brat kamu nanya*\n\n` +
					`Atau balas (reply) pesan teks apa pun dengan *${prefix}brat*`
				);
			}

			await react("⏳");

			try {
				const rawBratWebp = await createBratSticker(bratText.trim());
				const finalSticker = await addExif(rawBratWebp, config.sticker.packName, config.sticker.packAuthor);

				await sock.sendMessage(from, { sticker: finalSticker }, { quoted: m });
				await react("✅");
			} catch (err) {
				console.error("Error saat membuat stiker brat:", err);
				await react("❌");
				await reply(`❌ Gagal membuat stiker brat: ${err.message}`);
			}
			break;
		}

		// =========================================================================
		// STIKER TEKS BRAT BERGERAK (.bratvid <teks>)
		// =========================================================================
		case "bratvid":
		case "bratvideo":
		case "bratgif": {
			const bratText =
				text ||
				(quotedMsg
					? quotedMsg.conversation ||
					  quotedMsg.extendedTextMessage?.text ||
					  quotedMsg.imageMessage?.caption ||
					  quotedMsg.videoMessage?.caption
					: "");

			if (!bratText || !bratText.trim()) {
				return await reply(
					`⚠️ *Teks Tidak Ditemukan!*\n\nContoh penggunaan:\n` +
					`• *${prefix}bratvid sok iye loe jadi orang*\n` +
					`• *${prefix}bratvid kamu nanya*\n\n` +
					`Atau balas (reply) pesan teks apa pun dengan *${prefix}bratvid*`
				);
			}

			await react("⏳");

			try {
				const rawBratVid = await createBratVideoSticker(
					bratText.trim(),
					config.sticker.maxVideoDurationSeconds
				);
				const finalSticker = await addExif(rawBratVid, config.sticker.packName, config.sticker.packAuthor);

				await sock.sendMessage(from, { sticker: finalSticker }, { quoted: m });
				await react("✅");
			} catch (err) {
				console.error("Error saat membuat stiker bratvid:", err);
				await react("❌");
				await reply(`❌ Gagal membuat stiker bratvid: ${err.message}`);
			}
			break;
		}

		// =========================================================================
		// UBAH STIKER MENJADI GAMBAR (.toimg)
		// =========================================================================
		case "toimg": {
			const isQuotedSticker = quotedType === "stickerMessage";
			if (!isQuotedSticker) {
				return await reply(
					`⚠️ Balas (reply) stiker yang ingin Anda ubah menjadi gambar dengan mengetik *${prefix}toimg*`
				);
			}

			await react("⏳");

			try {
				const rawSticker = await downloadMediaBuffer(quotedMsg.stickerMessage, "sticker");
				const pngBuffer = await webpToImage(rawSticker);

				await sock.sendMessage(from, { image: pngBuffer }, { quoted: m });
				await react("✅");
			} catch (err) {
				console.error("Error saat toimg:", err);
				await react("❌");
				await reply(`❌ Gagal mengonversi stiker ke gambar: ${err.message}`);
			}
			break;
		}

		// =========================================================================
		// IPHONE QUOTED CHAT (.iqc <teks> | .iqc <nama> | <teks> | reply pesan)
		// =========================================================================
		case "iqc":
		case "iphonequote":
		case "iphonechat": {
			const quotedText = quotedMsg
				? (
					quotedMsg.conversation ||
					quotedMsg.extendedTextMessage?.text ||
					quotedMsg.imageMessage?.caption ||
					quotedMsg.videoMessage?.caption ||
					""
				).trim()
				: "";

			const rawInput = text.trim();
			// Ekstrak gambar (lampiran perintah atau balasan ke gambar/stiker)
			let iqcImageBuffer = null;
			let iqcImageMime = null;
			try {
				if (messageType === "imageMessage" && msg?.imageMessage?.mediaKey) {
					const buf = await downloadMediaBuffer(msg.imageMessage, "image");
					if (buf.length > 0) {
						iqcImageBuffer = buf;
						iqcImageMime = msg.imageMessage.mimetype;
					}
				} else if (quotedType === "imageMessage" && quotedMsg?.imageMessage?.mediaKey) {
					const buf = await downloadMediaBuffer(quotedMsg.imageMessage, "image");
					if (buf.length > 0) {
						iqcImageBuffer = buf;
						iqcImageMime = quotedMsg.imageMessage.mimetype;
					}
				} else if (quotedType === "stickerMessage" && quotedMsg?.stickerMessage?.mediaKey) {
					const webpBuf = await downloadMediaBuffer(quotedMsg.stickerMessage, "sticker");
					const pngBuf = await webpToImage(webpBuf);
					if (pngBuf.length > 0) {
						iqcImageBuffer = pngBuf;
						iqcImageMime = "image/png";
					}
				} else if (quotedType === "documentMessage" && quotedMsg?.documentMessage?.mimetype?.startsWith("image/")) {
					const buf = await downloadMediaBuffer(quotedMsg.documentMessage, "document");
					if (buf.length > 0) {
						iqcImageBuffer = buf;
						iqcImageMime = quotedMsg.documentMessage.mimetype;
					}
				}
			} catch (e) {
				console.warn("[IQC] Gagal memuat gambar:", e.message);
			}
			if (!rawInput && !quotedText && !iqcImageBuffer) {
				return await reply(
					`⚠️ *Teks Tidak Ditemukan!*\n\nContoh penggunaan:\n` +
					`• *${prefix}iqc Terkadang aku merasa pantas diabaikan...*\n` +
					`• *${prefix}iqc aku | biar semesta aja yg atur 🙏*\n\n` +
					`Atau balas (reply) pesan / gambar seseorang lalu ketik *${prefix}iqc*`
				);
			}

			await react("⏳");

			try {
				let quoteText = rawInput;
				let side = "other";
				let avatarTarget = isGroup ? from : sender;

				if (rawInput.includes("|")) {
					const pipeIdx = rawInput.indexOf("|");
					const customSide = rawInput.slice(0, pipeIdx).trim().toLowerCase();
					const customText = rawInput.slice(pipeIdx + 1).trim();
					quoteText = customText || quotedText;

					if (!quoteText && !iqcImageBuffer) {
						await react("❌");
						return await reply(`⚠️ Teks setelah tanda \`|\` masih kosong.`);
					}

					const selfAliases = ["aku", "me", "gw", "gue", "saya", "kanan", "you"];
					side = selfAliases.includes(customSide) ? "you" : "other";
					avatarTarget = side === "you" ? sender : (contextInfo?.participant || avatarTarget);
				} else if (quotedMsg) {
					// Balasan ke pesan seseorang / bot (bisa teks, gambar tanpa caption, atau gambar dengan caption)
					quoteText = rawInput || quotedText;
					const quotedParticipant = contextInfo?.participant || null;
					const cleanParticipant = quotedParticipant ? quotedParticipant.replace(/[^0-9]/g, "") : "";
					const cleanBotJid = context.botJid ? context.botJid.replace(/[^0-9]/g, "") : "";
					const cleanBotLid = context.botLid ? context.botLid.replace(/[^0-9]/g, "") : "";

					const isQuotedBot =
						contextInfo?.quotedMessage?.fromMe === true ||
						(cleanParticipant && (cleanParticipant === cleanBotJid || cleanParticipant === cleanBotLid));

					side = isQuotedBot ? "you" : "other";
					avatarTarget = isGroup ? from : (quotedParticipant || sender);
				} else {
					quoteText = rawInput;
					side = "other";
					avatarTarget = isGroup ? from : sender;
				}

				let avatarBuffer = null;
				if (avatarTarget && typeof sock.profilePictureUrl === "function") {
					try {
						const ppUrl = await sock.profilePictureUrl(avatarTarget, "image");
						if (ppUrl) {
							const res = await axios.get(ppUrl, { responseType: "arraybuffer", timeout: 4000 });
							avatarBuffer = Buffer.from(res.data);
						}
					} catch (e) {
						// Foto profil tidak tersedia/privat → pakai siluet header default
					}
				}

				const iqcPng = await createIqcImage({
					text: quoteText,
					side,
					avatarBuffer,
					imageBuffer: iqcImageBuffer,
					imageMime: iqcImageMime,
				});

				await sock.sendMessage(from, { image: iqcPng }, { quoted: m });
				await react("✅");
			} catch (err) {
				console.error("Error saat membuat gambar iqc:", err);
				await react("❌");
				await reply(`❌ Gagal membuat gambar iqc: ${err.message}`);
			}
			break;
		}

		// =========================================================================
		// KELOLA LIMIT USER (.setlimit / .listuser - KHUSUS OWNER)
		// =========================================================================
		case "setlimit":
		case "tambahlimit": {
			if (!isOwner) {
				return await reply("⛔ Perintah ini hanya dapat digunakan oleh Pemilik (Owner) Bot!");
			}

			const parts = (text || "").trim().split(/\s+/).filter(Boolean);
			if (parts.length < 2) {
				return await reply(
					`⚠️ *Format salah!*\n\n` +
						`• *${prefix}setlimit <nomor> <jumlah>* — set kuota HARIAN user itu (mis. 25)\n` +
						`• *${prefix}setlimit <nomor> +<jumlah>* — tambah BONUS, persisten & tidak ikut reset 00.00 WIB\n\n` +
						`Contoh:\n• *${prefix}setlimit 6281234567890 25*\n• *${prefix}setlimit 6281234567890 +100*`
				);
			}

			let target = normalizeUserId(parts[0]);
			if (target.startsWith("0")) target = `62${target.slice(1)}`;
			const rawAmount = parts[1];
			const isAdd = rawAmount.startsWith("+");
			const amount = Number(rawAmount.replace("+", ""));

			if (target.length < 10) {
				return await reply(`⚠️ Nomor *${parts[0]}* tidak valid. Gunakan format kode negara tanpa +, misal *6281234567890*.`);
			}
			if (!Number.isFinite(amount) || amount < 0) {
				return await reply(`⚠️ Jumlah limit *${rawAmount}* tidak valid. Contoh: *${prefix}setlimit ${target} 25*`);
			}

			const result = setUserLimit(target, amount, { add: isAdd });
			if (!result) {
				return await reply("❌ Gagal menyimpan limit. Coba lagi.");
			}

			const modeLabel = isAdd
				? `➕ *Bonus ditambah:* ${amount} (persisten, tidak ikut reset)`
				: `✏️ *Kuota harian diset ke:* ${amount}`;
			await reply(
				`✅ *Limit diperbarui*\n━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
					`• 👤 *Nomor:* ${result.userId}\n` +
					`• 🎟️ *Sisa total:* ${result.remaining}/${result.limit}\n` +
					`• 📅 *Harian:* ${result.dailyRemaining}/${result.dailyLimit} (terpakai hari ini: ${result.used})\n` +
					`• 🎁 *Bonus:* ${result.bonusRemaining}\n` +
					`• ${modeLabel}`
			);

			// Beri tahu user yang bersangkutan (best-effort)
			try {
				await sock.sendMessage(`${target}@s.whatsapp.net`, {
					text:
						`🎉 *Limit chat kamu ditambah owner!*\n\n` +
						`• 🎟️ *Sisa total:* ${result.remaining}/${result.limit}\n` +
						`• 📅 *Harian:* ${result.dailyRemaining}/${result.dailyLimit}\n` +
						`• 🎁 *Bonus:* ${result.bonusRemaining} (tidak ikut reset 00.00 WIB)\n\n` +
						`Cek kapan saja dengan *${prefix}limit*.`,
				});
				await reply(`📨 Notifikasi limit terkirim ke *+${target}*.`);
			} catch (err) {
				await reply(`⚠️ Limit tersimpan, tapi notifikasi ke *+${target}* gagal dikirim (nomor mungkin belum pernah chat bot).`);
			}
			break;
		}

		case "listuser":
		case "listlimit": {
			if (!isOwner) {
				return await reply("⛔ Perintah ini hanya dapat digunakan oleh Pemilik (Owner) Bot!");
			}

			const users = listUserLimits();
			if (users.length === 0) {
				return await reply(
					`ℹ️ Belum ada user yang tercatat.\n\n` +
						`Kuota default: *${defaultLimit()} chat/hari* (reset 00.00 WIB, bonus tidak ikut reset).\n` +
						`Tambah bonus: *${prefix}setlimit <nomor> +<jumlah>*`
				);
			}

			const shown = users.slice(0, 40);
			const lines = shown.map((u, idx) => {
				const status = u.remaining <= 0 ? "⛔ habis" : `✅ ${u.remaining}/${u.limit}`;
				const name = u.name ? ` ${u.name}` : "";
				const bonus = u.bonusRemaining > 0 ? ` 🎁${u.bonusRemaining}` : "";
				return `${idx + 1}. *${u.userId}*${name} — ${status} (harian ${u.dailyRemaining}/${u.dailyLimit}${bonus}, terpakai ${u.used})`;
			});

			let body =
				`👥 *DAFTAR LIMIT USER*\n━━━━━━━━━━━━━━━━━━━━━━━\n` +
				`📅 Harian reset 00.00 WIB, bonus (🎁) tidak ikut reset\n\n` +
				`${lines.join("\n")}`;

			if (users.length > shown.length) {
				body += `\n\n_…dan ${users.length - shown.length} user lainnya._`;
			}

			const habis = users.filter((u) => u.remaining <= 0).length;
			body += `\n\n━━━━━━━━━━━━━━━━━━━━━━━\n`;
			body += `📊 *Total:* ${users.length} user | ⛔ habis: ${habis}\n`;
			body += `➕ Bonus: *${prefix}setlimit <nomor> +<jumlah>*`;

			await reply(body);
			break;
		}

		// =========================================================================
		// DAFTAR GRUP YANG DIIKUTI BOT (.listgrup - KHUSUS OWNER)
		// =========================================================================
		case "listgrup":
		case "listgroup": {
			if (!isOwner) {
				return await reply("⛔ Perintah ini hanya dapat digunakan oleh Pemilik (Owner) Bot!");
			}

			await react("⏳");

			try {
				const groupsMap = await sock.groupFetchAllParticipating();
				const groups = Object.values(groupsMap || {}).sort((a, b) =>
					(a.subject || "").localeCompare(b.subject || "", "id")
				);

				// Sinkronkan metadata grup ke SQLite agar tetap ada setelah restart
				for (const g of groups) {
					if (g?.id) upsertGroup(g.id, g.subject || null, g.size ?? g.participants?.length ?? null);
				}

				if (groups.length === 0) {
					const stored = listGroups();
					if (stored.length === 0) {
						await reply("ℹ️ Bot saat ini belum tergabung di grup mana pun.");
						await react("✅");
						break;
					}
					const lines = stored.map(
						(g, idx) => `${idx + 1}. *${g.subject || "Tanpa Nama"}*\n   👥 ${g.members ?? 0} anggota _(terakhir aktif)_`
					);
					await reply(`📋 *DAFTAR GRUP TERSIMPAN (${stored.length})*\n\n${lines.join("\n\n")}`);
					await react("✅");
					break;
				}

				const lines = groups.map((g, idx) => {
					const name = g.subject || "Tanpa Nama";
					const members = g.size ?? g.participants?.length ?? 0;
					const tag = g.isCommunity ? " _(Komunitas)_" : "";
					return `${idx + 1}. *${name}*${tag}\n   👥 ${members} anggota`;
				});

				await reply(`📋 *DAFTAR GRUP (${groups.length})*\n\n${lines.join("\n\n")}`);
				await react("✅");
			} catch (err) {
				console.error("Error saat mengambil daftar grup:", err);
				// Fallback ke data yang tersimpan di SQLite
				const stored = listGroups();
				if (stored.length > 0) {
					const lines = stored.map(
						(g, idx) => `${idx + 1}. *${g.subject || "Tanpa Nama"}*\n   👥 ${g.members ?? 0} anggota _(terakhir aktif)_`
					);
					await reply(
						`⚠️ Gagal menghubungi WhatsApp, menampilkan data tersimpan:\n\n📋 *DAFTAR GRUP (${stored.length})*\n\n${lines.join("\n\n")}`
					);
					await react("✅");
					break;
				}
				await react("❌");
				await reply(`❌ Gagal mengambil daftar grup: ${err.message}`);
			}
			break;
		}

		// =========================================================================
		// GABUNG GRUP VIA LINK UNDANGAN (.join - KHUSUS OWNER)
		// =========================================================================
		case "join": {
			if (!isOwner) {
				return await reply("⛔ Perintah ini hanya dapat digunakan oleh Pemilik (Owner) Bot!");
			}

			const linkMatch = text.match(/chat\.whatsapp\.com\/([0-9A-Za-z]{20,})/i);
			const inviteCode = linkMatch ? linkMatch[1] : (/^[0-9A-Za-z]{20,}$/.test(text.trim()) ? text.trim() : "");

			if (!inviteCode) {
				return await reply(
					`⚠️ *Link Undangan Tidak Valid!*\n\nContoh:\n• *${prefix}join https://chat.whatsapp.com/AbCdEfGhIjKlMnOpQrStUv*`
				);
			}

			await react("⏳");

			try {
				const groupJid = await sock.groupAcceptInvite(inviteCode);
				let groupName = "grup";
				if (groupJid) {
					try {
						const meta = await sock.groupMetadata(groupJid);
						if (meta?.subject) {
							groupName = `*${meta.subject}*`;
							upsertGroup(groupJid, meta.subject, meta.participants?.length ?? meta.size ?? null);
						}
					} catch (e) {
						// Abaikan jika gagal mengambil nama grup
					}
					if (groupName === "grup") upsertGroup(groupJid);
				}
				await reply(`✅ Berhasil bergabung ke ${groupName}!`);
				await react("✅");
			} catch (err) {
				console.error("Error saat join grup:", err);
				await react("❌");
				await reply(`❌ Gagal masuk ke grup: ${err.message}`);
			}
			break;
		}

		// =========================================================================
		// KELUARKAN BOT DARI GRUP (.leave - KHUSUS OWNER)
		// =========================================================================
		case "leave":
		case "keluar": {
			if (!isOwner) {
				return await reply("⛔ Perintah ini hanya dapat digunakan oleh Pemilik (Owner) Bot!");
			}

			const arg = text.trim();

			if (!arg) {
				if (!isGroup) {
					return await reply(
						`⚠️ Gunakan perintah ini di dalam grup, atau masukkan nomor urut dari *${prefix}listgrup*.\nContoh: *${prefix}leave 1*`
					);
				}
				await reply("👋 Bot keluar dari grup ini.");
				await react("✅");
				try {
					await sock.groupLeave(from);
					deactivateGroup(from);
				} catch (err) {
					console.error("Error saat leave grup:", err);
					await react("❌");
					await reply(`❌ Gagal keluar dari grup: ${err.message}`);
				}
				break;
			}

			await react("⏳");

			try {
				let targetJid = null;
				let targetName = arg;

				if (/^\d+$/.test(arg)) {
					const groupsMap = await sock.groupFetchAllParticipating();
					const groups = Object.values(groupsMap || {}).sort((a, b) =>
						(a.subject || "").localeCompare(b.subject || "", "id")
					);
					const chosen = groups[Number(arg) - 1];
					if (!chosen) {
						await react("❌");
						return await reply(
							`⚠️ Nomor grup *${arg}* tidak ditemukan. Cek urutan lewat *${prefix}listgrup*.`
						);
					}
					targetJid = chosen.id;
					targetName = chosen.subject || chosen.id;
				} else if (arg.endsWith("@g.us")) {
					targetJid = arg;
					try {
						const meta = await sock.groupMetadata(targetJid);
						if (meta?.subject) targetName = meta.subject;
					} catch (e) {
						// Pakai JID sebagai fallback nama
					}
				} else {
					await react("❌");
					return await reply(
						`⚠️ Format tidak valid! Masukkan nomor urut dari *${prefix}listgrup* atau ID grup (\`@g.us\`).`
					);
				}

				if (targetJid === from) {
					await reply("👋 Bot keluar dari grup ini.");
					await react("✅");
					await sock.groupLeave(targetJid);
					deactivateGroup(targetJid);
				} else {
					await sock.groupLeave(targetJid);
					await reply(`✅ Berhasil keluar dari grup *${targetName}*.`);
					await react("✅");
					deactivateGroup(targetJid);
				}
			} catch (err) {
				console.error("Error saat leave grup:", err);
				await react("❌");
				await reply(`❌ Gagal keluar dari grup: ${err.message}`);
			}
			break;
		}

		default:
			// Perintah tidak dikenal
			break;
	}
}

module.exports = handleCase;
