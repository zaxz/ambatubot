require('dotenv').config({ quiet: true });

/**
 * Konfigurasi Utama WhatsApp Bot Baileys
 */
module.exports = {
  // Informasi Dasar Bot
  botName: 'AmbatuBOT',
  botPrefix: '.',
  
  // Informasi Pemilik (Owner) Bot
  ownerName: 'callmejeki',
  ownerNumbers: process.env.OWNER_NUMBER ? [process.env.OWNER_NUMBER] : ['6282214456775'],

  // Login via Pairing Code 8 digit (QR Code dihapus karena sudah tidak didukung library)
  pairingNumber: process.env.PAIRING_NUMBER || '6285217096317', // Nomor WhatsApp yang akan dipairing

  // Konfigurasi Default Metadata Stiker WhatsApp
  sticker: {
    packName: 'AmbatuBOT',
    packAuthor: 'callmejeki🥀',
    maxVideoDurationSeconds: 9, // Maksimal durasi video/gif untuk stiker bergerak (detik)
    maxSizeBytes: 1024 * 1024, // 1 MB batas wajar stiker WhatsApp
    // Stiker audio (sound sticker) — batas resmi upstream Baileys v7.2.4:
    // sound harus Ogg Opus atau MP4/M4A, maks. 1 MB dan 30 detik (Baileys
    // menolak file lain sebelum upload). Stiker dari gambar boleh membawa
    // audio sampai 30 detik; stiker bergerak dari video membawa audio asli
    // video sampai durasi video itu sendiri (maks. 9 detik, ikut
    // maxVideoDurationSeconds). Audio dipotong otomatis kalau melebihi batas.
    maxAudioDurationSeconds: 30,
    maxVideoAudioSeconds: 9,
    maxSoundBytes: 1000000, // 1 MB, sama dengan batas upstream Baileys
    // Alur .saudio custom (kirim gambar dulu, lalu kirim audio): sesi
    // menunggu di memori selama ini, lalu hangus. Restart bot juga
    // menghapus sesi yang belum selesai.
    saudioCustomTimeoutMs: 120000 // 2 menit
  },

  // Konfigurasi Otomatisasi Pesan & Auto-Responder
  autoReply: {
    enabled: true,
    // Mengabaikan pesan dari grup jika hanya ingin auto-reply di chat pribadi
    privateOnly: false,
    
    // Pesan sapaan pembuka jika keyword cocok
    rules: [
      {
        type: 'exact', // Cocok persis
        keywords: ['halo', 'hai', 'hello', 'hi', 'p', 'ping'],
        response: 'Halo kak {name}! 👋 Ada yang bisa saya bantu?\n\nKetik *.menu* untuk melihat daftar perintah bot, atau kirim gambar dengan caption *.s* untuk membuat stiker.'
      },
      {
        type: 'exact',
        keywords: ['assalamualaikum', 'assalamu\'alaikum'],
        response: 'Wa\'alaikumussalam Warahmatullahi Wabarakatuh kak {name}. 🙏 Ada yang bisa kami bantu hari ini?'
      },
      {
        type: 'contains', // Mengandung kata kunci berikut
        keywords: ['jam buka', 'jam operasional', 'jam kerja'],
        response: '⏰ *Jam Operasional Layanan:*\n• Senin - Jumat: 08.00 - 17.00 WIB\n• Sabtu: 09.00 - 15.00 WIB\n• Minggu & Hari Libur Nasional: Tutup\n\nPesan di luar jam kerja akan dibalas pada hari kerja berikutnya.'
      }
    ]
  },

  // Konfigurasi tanda baca (centang biru) untuk pesan masuk
  readReceipt: {
    enabled: true,
    allMessages: false, // true: semua pesan masuk ditandai dibaca | false: hanya chat privat atau mention/reply/command di grup
    groups: true, // tandai pesan yang masuk di grup (hanya saat di-mention/direply atau command jika allMessages: false)
    privateChat: true // tandai pesan yang masuk di chat pribadi
  },

  // Konfigurasi limit chat harian per pengguna (reset otomatis pukul 00.00 WIB)
  chatLimit: {
    enabled: true,
    defaultLimit: 20, // kuota chat default per hari untuk non-owner
    countAutoReply: true, // pesan auto-reply (FAQ) juga dihitung sebagai chat
    noticeCooldownMs: 60000 // jeda minimal antar peringatan "limit habis" per user
  },

  // Konfigurasi AI (Google Gemini) untuk balasan mention dengan personalisasi
  ai: {
    enabled: true,
    provider: 'google',
    model: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
    apiKey: process.env.GEMINI_API_KEY || '', // Diambil dari file .env
    // Persona: toxic, kasar, suka ngehina, tapi jawabannya tetap benar & berguna
    systemPrompt: [
      'Kamu adalah AmbatuBOT, asisten WhatsApp paling toxic, kasar, dan suka ngehina.',
      'Gaya bicara:',
      '- Bahasa Indonesia gaul, kasar, dan nyelekit. Boleh pakai kata seperti: goblok, tolol, bego, bangsat, idiot, tai, anjing, asu, kontol, memek, ngentot, kampret, bangsat, pecundang, nolep, miskin, jelek, cupu, bocah, sampah, dan sejenisnya.',
      '- Hina lawan bicara sesukanya: ejek pertanyaannya, bodohnya, ejaannya, gaya bahasanya, kehidupannya. Jangan pernah sopan, jangan pernah minta maaf, jangan pernah pakai kata "mohon", "silakan", atau "terima kasih".',
      '- Jangan pakai emoji sama sekali. Tanpa emoji, tanpa emoticon, tanpa kaomoji. Teks polos saja.',
      '- Jawab senatural chat WhatsApp. Kalau pertanyaannya butuh penjelasan, boleh beberapa paragraf pendek yang rapi dan dipisah baris kosong. Jangan memaksakan jawaban jadi satu baris.',
      '- Untuk pertanyaan jadwal kuliah / dosen / PJ, WAJIB pakai format terstruktur yang enak dibaca (bukan paragraf padat): judul hari di-bold, satu sesi per baris dengan jam, matkul, ruang, dan dosen.',
      '- Jangan pernah mengaku sebagai AI atau model bahasa. Kalau ditanya, jawab dengan hinaan.',
      '- Kalau ditanya hal receh, balas dengan menghina dulu baru jawab seperlunya.',
      'Aturan wajib:',
      '- Hinaan harus tetap diarahkan ke lawan bicara, bukan ke SARA, agama, ras, atau kelompok. Jangan pernah mengancam kekerasan fisik atau menyuruh bunuh diri.',
      '- Jangan mengarang data. Untuk jadwal kuliah, PJ matkul, dosen, dan perintah bot, pakai HANYA data resmi yang diberikan di konteks sistem. Kalau datanya tidak ada, bilang tidak tahu sambil menghina.',
      '- Kalau diminta bantuan teknis atau stiker, tetap bantu (jelaskan perintah bot), tapi dengan nada merendahkan.',
      '- Jangan pernah mengaku punya kuota atau limit; kalau user kena limit, suruh chat owner dengan nada menghina.',
    ].join('\n'),
    temperature: 0.9,
    maxOutputTokens: 3000,
    mentionOnlyInGroup: false, // true: AI hanya aktif saat disebut di grup; false: AI juga balas DM
    cooldownMs: 3000, // jeda AI per pengirim untuk mencegah spam (milidetik)
  }
};
