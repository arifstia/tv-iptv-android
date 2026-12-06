/**
 * i18n.js — terjemahan tampilan (Indonesia bawaan, English opsional).
 *
 * Teks sumber di template tetap Bahasa Indonesia. Saat bahasa English aktif,
 * modul ini menerjemahkan text node & atribut umum secara otomatis, termasuk
 * konten yang dirender belakangan (view, toast, dialog). Nama channel, judul
 * program, dan nama playlist sengaja dilewati supaya tidak ikut berubah.
 */
const I18n = (() => {
  const EN = {
    // ---------------- shell / navigasi
    'Menyiapkan aplikasi…': 'Starting app…',
    'Menu utama': 'Main menu',
    'Home': 'Home',
    'Live TV': 'Live TV',
    'Movies': 'Movies',
    'Series': 'Series',
    'Kategori': 'Categories',
    'Favorit': 'Favorites',
    'Cari': 'Search',
    'Pengaturan': 'Settings',
    'Playlist': 'Playlists',
    'Sumber EPG': 'EPG sources',
    'Kelola Channel': 'Manage channels',
    'Kelola channel': 'Manage channels',
    'Bahasa': 'Language',
    'Tampilan': 'Display',
    'Berlaku untuk seluruh tampilan aplikasi': 'Applies to the whole app',
    'Sangat besar': 'Extra large',
    'Bahasa tampilan aplikasi': 'App display language',
    'Bahasa Indonesia': 'Indonesian',
    'Tampilan bahasa Indonesia': 'Indonesian interface',
    'English interface': 'English interface',
    'Kembali': 'Back',
    'Tutup': 'Close',
    'Simpan': 'Save',
    'Batal': 'Cancel',
    'Hapus': 'Delete',
    'Ubah': 'Change',
    'Ganti': 'Change',
    'Ya': 'Yes',
    'Tidak': 'No',
    'Semua': 'All',
    'Pilih': 'Select',
    'Mati': 'Off',
    'Aktif': 'On',
    'Nonaktif': 'Off',
    'Normal': 'Normal',
    'Kecil': 'Small',
    'Besar': 'Large',
    'Sedang': 'Medium',
    'Otomatis': 'Automatic',
    'Trek pertama': 'First track',

    // ---------------- splash / player (index.html)
    'Audio dan subtitle': 'Audio and subtitles',
    'Audio dan teks': 'Audio & text',
    'Audio/Teks': 'Audio/Text',
    'Subtitle dimatikan': 'Subtitles turned off',
    'Belum ada channel': 'No channels yet',
    'Coba lagi': 'Try again',
    'Daftar channel': 'Channel list',
    'Jadwal': 'Schedule',
    'Jadwal siaran': 'Program schedule',
    'Panah untuk memilih · OK untuk ganti · RETURN untuk kembali': 'Arrows to select · OK to switch · RETURN to go back',
    'Putar atau jeda': 'Play or pause',
    'Siaran tidak bisa diputar': 'This channel cannot be played',
    'Sebelumnya': 'Previous',
    'Berikutnya': 'Next',
    'Putar / Jeda': 'Play / Pause',
    'Bisu': 'Mute',
    'Daftar': 'List',
    'Rasio': 'Aspect',
    'Tonton sekarang': 'Watch now',
    'Tonton channel': 'Watch channel',
    'Tonton channel ini': 'Watch this channel',
    'Info': 'Info',
    'Info stream': 'Stream info',
    'Resolusi': 'Resolution',
    'Bitrate': 'Bitrate',
    'Buffer': 'Buffer',
    'Frame drop': 'Dropped',
    'Codec': 'Codec',
    'Kembali ke daftar': 'Back to list',

    // ---------------- status / umum
    'Belum dimuat': 'Not loaded',
    'Belum ada': 'None yet',
    'Belum ada playlist': 'No playlists yet',
    'Belum ada kategori': 'No categories yet',
    'Belum ada sumber EPG': 'No EPG sources yet',
    'Belum ada sumber EPG aktif': 'No active EPG source',
    'Belum ada sumber EPG. Tambahkan di Pengaturan › Sumber EPG.': 'No EPG source yet. Add one in Settings › EPG sources.',
    'Memuat siaran…': 'Loading stream…',
    'Memproses…': 'Working…',
    'Menyimpan…': 'Saving…',
    'Mengunduh dan memproses playlist…': 'Downloading and parsing playlist…',
    'Memperbarui playlist…': 'Refreshing playlist…',
    'Memperbarui semua playlist…': 'Refreshing all playlists…',
    'Memperbarui EPG…': 'Refreshing EPG…',
    'Memperbarui semua sumber EPG…': 'Refreshing all EPG sources…',
    'Menghubungi server Xtream dan memuat daftar…': 'Contacting the Xtream server and loading the list…',
    'Terhubung': 'Connected',
    'Tidak ada internet': 'No internet',
    'Tidak diketahui': 'Unknown',
    'Versi': 'Version',
    'kesalahan tidak diketahui': 'unknown error',
    'Kesalahan tidak diketahui': 'Unknown error',
    'Kesalahan stream': 'Stream error',
    'Gagal mengganti audio': 'Failed to change audio',
    'Gagal mengganti subtitle': 'Failed to change subtitles',
    'Tidak bisa memutar': 'Cannot play',
    'Channel tidak ditemukan': 'Channel not found',
    'PLAYLIST': 'PLAYLIST',
    'EPG': 'EPG',
    'LIVE': 'LIVE',
    'VOD': 'VOD',

    // ---------------- home
    'Selamat datang': 'Welcome',
    'Tambahkan playlist M3U/M3U8 milikmu untuk mulai menonton. Aplikasi ini tidak membawa channel bawaan — semua isi berasal dari playlist dan EPG yang kamu masukkan.': 'Add your own M3U/M3U8 playlist to start watching. This app ships with no channels — everything comes from the playlist and EPG you provide.',
    'Tambah Playlist': 'Add playlist',
    'Tambah playlist': 'Add playlist',
    '1. Tambah playlist': '1. Add playlist',
    '2. Tambah EPG (opsional)': '2. Add EPG (optional)',
    '3. Tonton': '3. Watch',
    'Panduan singkat': 'Quick guide',
    'Playlist — tempel URL M3U dari providermu.': 'Playlist — paste the M3U URL from your provider.',
    'EPG — tempel URL XMLTV agar jadwal program muncul.': 'EPG — paste an XMLTV URL to show program schedules.',
    'Remote — panah untuk navigasi, OK untuk pilih, RETURN untuk kembali.': 'Remote — arrows to navigate, OK to select, RETURN to go back.',
    'Remote': 'Remote',
    'Status': 'Status',
    'Channel': 'Channels',
    'Film & Series': 'Movies & Series',
    'Playlist aktif': 'Active playlists',
    'Program live yang berjalan sekarang': 'Live programs on now',
    'Kategori': 'Categories',
    'Siaran': 'Live',
    'Belum ada informasi program': 'No program info yet',
    'Belum ada info program': 'No program info yet',
    'Lanjutkan menonton': 'Continue watching',
    'Channel yang terakhir kamu buka': 'Channels you opened recently',
    'Lihat semua': 'See all',
    'Semua channel': 'All channels',
    'Kelola': 'Manage',
    'siap': 'ready',
    'gagal': 'failed',
    'belum dimuat': 'not loaded',
    'Diperbarui': 'Updated',
    'Belum pernah diperbarui': 'Never updated',

    // ---------------- browse
    'Siaran langsung dari semua playlist aktif': 'Live channels from all active playlists',
    'Channel pilihanmu': 'Your hand-picked channels',
    'Semua grup channel dari playlist': 'Every channel group from your playlists',
    'Film/VOD dari playlist (berdasarkan metadata M3U)': 'Movies/VOD from your playlist (based on M3U metadata)',
    'Serial dan drama dari playlist': 'Series and drama from your playlists',
    'Belum ada channel live.': 'No live channels yet.',
    'Belum ada channel film/VOD di playlist. Klasifikasi memakai group-title dan durasi dari M3U.': 'No movie/VOD channels in the playlist. Classification uses group-title and duration from the M3U.',
    'Belum ada channel series di playlist. Klasifikasi memakai group-title dari M3U.': 'No series in the playlist. Classification uses group-title from the M3U.',
    'Daftar favorit akan dikosongkan.': 'Your favorites list will be cleared.',
    'Hapus semua favorit?': 'Remove all favorites?',
    'Hapus semua': 'Remove all',
    'Dihapus dari favorit': 'Removed from favorites',
    'Ditambahkan ke favorit': 'Added to favorites',
    'Tambah ke favorit': 'Add to favorites',
    'Hapus dari favorit': 'Remove from favorites',
    'Filter playlist': 'Filter playlist',
    'Semua playlist': 'All playlists',
    'Kelola playlist': 'Manage playlists',
    '‹ Kembali': '‹ Back',
    'Kembali ke atas': 'Back to top',

    // ---------------- EPG guide
    'EPG Guide': 'EPG Guide',
    'Jadwal program dari sumber XMLTV': 'Program schedules from XMLTV sources',
    'Program': 'Program',
    'Tidak ada info program': 'No program info',
    'Tidak ada deskripsi program.': 'No program description.',
    'Akan datang': 'Upcoming',
    'Sudah lewat': 'Finished',
    'Sedang tayang': 'On now',
    'Pengaturan → EPG': 'Settings → EPG',
    'Belum ada channel yang terpetakan ke EPG. Buka Pengaturan → EPG → Pemetaan untuk mencocokkan manual.': 'No channels mapped to EPG yet. Open Settings → EPG → Mapping to match them manually.',
    'Hapus semua': 'Remove all',
    'Hari ini': 'Today',
    '‹ Sebelumnya': '‹ Previous',
    'Sekarang': 'Now',
    'Berikutnya ›': 'Next ›',
    'Kategori ini belum punya channel dengan EPG.': 'This category has no channels with EPG.',
    'Ingatkan': 'Remind me',
    'Batalkan pengingat': 'Cancel reminder',
    'Pengingat diset': 'Reminder set',
    'Pengingat acara': 'Program reminder',
    'Pengingat dibatalkan': 'Reminder cancelled',
    'Pengingat diset': 'Reminder set',
    'Pengingat dibatalkan': 'Reminder cancelled',
    '5 menit lagi': 'In 5 minutes',
    'Mulai sekarang': 'Starting now',
    'Nanti': 'Later',
    'Tonton sekarang': 'Watch now',
    'Ingatkan saya': 'Remind me',
    'Pengingat hanya aktif selama aplikasi terbuka.': 'Reminders only work while the app is open.',

    // ---------------- settings
    'Semua opsi di sini aktif dipakai aplikasi': 'Every option here is used by the app',
    'Pemutaran': 'Playback',
    'Sambung ulang otomatis': 'Auto reconnect',
    'Coba lagi saat stream terputus': 'Retry when the stream drops',
    'Jumlah percobaan ulang': 'Retry attempts',
    'Sebelum menampilkan error': 'Before showing an error',
    'Profil buffering': 'Buffering profile',
    'Cepat mulai atau stabil di koneksi lemah': 'Start fast or stay stable on weak connections',
    'Kualitas awal': 'Start quality',
    'Untuk stream adaptif (HLS)': 'For adaptive streams (HLS)',
    'Untuk stream adaptif (HLS/DASH)': 'For adaptive streams (HLS/DASH)',
    'Bahasa audio utama': 'Preferred audio language',
    'Dipilih otomatis bila tersedia': 'Selected automatically when available',
    'Subtitle otomatis': 'Automatic subtitles',
    'Dipakai bila stream punya subtitle': 'Used when the stream has subtitles',
    'Ukuran subtitle': 'Subtitle size',
    'Teks subtitle di layar': 'Subtitle text on screen',
    'Rasio layar': 'Aspect ratio',
    'Cara video mengisi layar': 'How the video fills the screen',
    'Fit (letterbox)': 'Fit (letterbox)',
    'Penuh (crop)': 'Fill (crop)',
    'Seluruh gambar terlihat': 'The whole picture is visible',
    'Memenuhi layar, tepi terpotong': 'Fills the screen, edges cropped',
    'Paksa rasio TV': 'Force the TV ratio',
    'Halaman awal': 'Start page',
    'Saat aplikasi dibuka': 'When the app opens',
    'Channel terakhir': 'Last channel',
    'Langsung putar channel terakhir': 'Play the last channel right away',
    'Ukuran teks': 'Text size',
    'Besar kecilnya tulisan di seluruh aplikasi': 'Text size across the whole app',
    'Lebih banyak konten di layar': 'Fit more content on screen',
    'Ukuran bawaan': 'Default size',
    'Lebih mudah dibaca dari jauh': 'Easier to read from a distance',
    'Untuk mata yang butuh teks besar': 'For when you need bigger text',
    'Tampilkan nomor channel': 'Show channel numbers',
    'Nomor dari tvg-chno bila ada': 'Use tvg-chno when available',
    'Kurangi animasi': 'Reduce motion',
    'Untuk TV yang terasa lambat': 'For TVs that feel slow',
    'Tema warna': 'Color theme',
    'Pilih palet aksen. Berlaku langsung di seluruh aplikasi.': 'Pick an accent palette. It applies instantly across the app.',
    'Perbarui semua playlist': 'Refresh all playlists',
    'Unduh ulang sekarang': 'Download again now',
    'Perbarui otomatis': 'Auto refresh',
    'Interval pembaruan': 'Refresh interval',
    'Seberapa sering playlist diambil ulang': 'How often playlists are fetched again',
    'Perbarui EPG': 'Refresh EPG',
    'Unduh ulang XMLTV': 'Download XMLTV again',
    'Tambahkan sumber dulu': 'Add a source first',
    'Jendela timeline': 'Timeline window',
    'Lebar waktu di EPG Guide': 'Time span in the EPG guide',
    'Pemetaan channel': 'Channel mapping',
    'Status channel: EPG tersedia, tanpa info program, atau belum terpetakan.': 'Channel status: EPG available, no program info, or not mapped.',
    'Keamanan (Parental Control)': 'Security (Parental control)',
    'Kunci konten': 'Content lock',
    'PIN diperlukan untuk channel terkunci': 'PIN required for locked channels',
    'Ubah PIN': 'Change PIN',
    'Buat PIN': 'Create PIN',
    'PIN disimpan sebagai hash, bukan teks': 'The PIN is stored as a hash, not plain text',
    'Kategori terkunci': 'Locked categories',
    'Channel yang grupnya dikunci akan meminta PIN saat dibuka.': 'Channels in a locked group will ask for the PIN when opened.',
    'Data': 'Data',
    'Ekspor backup': 'Export backup',
    'Simpan pengaturan & daftar channel': 'Save settings & channel lists',
    'Impor backup': 'Import backup',
    'Dari penyimpanan TV atau backup internal': 'From TV storage or an internal backup',
    'Penyimpanan': 'Storage',
    'Cache channel & EPG': 'Channel & EPG cache',
    'Bersihkan cache': 'Clear cache',
    'Channel & EPG akan diunduh ulang': 'Channels & EPG will be downloaded again',
    'Reset aplikasi': 'Reset app',
    'Hapus semua pengaturan & playlist': 'Delete all settings & playlists',
    'Tentang': 'About',
    'Pemutar': 'Player',
    'Tuning aktif': 'Active tuning',
    'Bersihkan cache?': 'Clear cache?',
    'Channel dan EPG akan diunduh ulang saat dibutuhkan. Playlist dan pengaturan tetap aman.': 'Channels and EPG will be downloaded again when needed. Playlists and settings stay safe.',
    'Cache dibersihkan': 'Cache cleared',
    'Playlist diperbarui': 'Playlist refreshed',
    'EPG diperbarui': 'EPG refreshed',
    'Belum ada playlist': 'No playlists yet',
    'Tambahkan sumber EPG dulu': 'Add an EPG source first',
    'Kunci konten dimatikan': 'Content lock turned off',
    'Kunci konten diaktifkan': 'Content lock turned on',
    'terkunci': 'locked',
    'Pilih untuk menambah/menghapus': 'Select to add/remove',
    'Pulihkan backup?': 'Restore backup?',
    'Pengaturan saat ini akan diganti. Aplikasi akan memuat ulang.': 'Current settings will be replaced. The app will reload.',
    'Pulihkan': 'Restore',
    'Backup dipulihkan': 'Backup restored',
    'Tempel JSON backup': 'Paste backup JSON',
    'Salin isi file backup ke kolom ini': 'Paste the backup file contents here',
    'Backup internal terakhir': 'Latest internal backup',
    'Disimpan aplikasi': 'Saved by the app',
    'Tempel JSON backup…': 'Paste backup JSON…',
    'Dari clipboard/teks': 'From clipboard/text',
    'Pilih sumber': 'Choose a source',
    'Tanpa kredensial': 'Without credentials',
    'Dengan kredensial': 'With credentials',
    'Aman dibagikan': 'Safe to share',
    'Termasuk URL playlist & EPG': 'Includes playlist & EPG URLs',
    'URL playlist berisi kredensial langganan': 'Playlist URLs contain subscription credentials',
    'Backup dibuat': 'Backup created',
    'Impor backup': 'Import backup',
    'Gagal memulihkan': 'Restore failed',
    'JSON tidak valid': 'Invalid JSON',
    'File backup kosong atau tidak bisa dibaca': 'Backup file is empty or unreadable',
    'Filesystem Tizen tidak tersedia': 'Tizen filesystem is unavailable',
    'Masukkan PIN untuk mematikan kunci': 'Enter the PIN to turn off the lock',
    'PIN saat ini': 'Current PIN',
    'PIN baru': 'New PIN',
    'PIN harus 4–8 angka': 'PIN must be 4–8 digits',
    'PIN tidak sama, coba lagi': 'PINs do not match, try again',

    // ---------------- playlists
    'Pilih jenis sumber': 'Choose source type',
    'Tempel alamat playlist': 'Paste playlist address',
    'Nama playlist': 'Playlist name',
    'Nama sumber': 'Source name',
    'Link program guide (EPG)': 'Program guide link (EPG)',
    'Langkah 1 dari 3': 'Step 1 of 3',
    'Langkah 2 dari 3': 'Step 2 of 3',
    'Langkah 3 dari 3 · opsional': 'Step 3 of 3 · optional',
    'Langkah 1 dari 2': 'Step 1 of 2',
    'Langkah 2 dari 2': 'Step 2 of 2',
    'Tempel URL lengkap · BAWAH masuk ke kolom · OK di Simpan': 'Paste the full URL · DOWN to focus the field · OK to save',
    'Tekan BAWAH untuk masuk ke kolom · Simpan untuk konfirmasi': 'Press DOWN to focus the field · Save to confirm',
    'Tempel URL file XMLTV. Tekan OK untuk membuka keyboard TV.': 'Paste the XMLTV file URL. Press OK to open the TV keyboard.',
    'URL M3U / M3U8 baru': 'New M3U / M3U8 URL',
    'URL XMLTV baru': 'New XMLTV URL',
    'Ganti URL playlist': 'Change playlist URL',
    'Ganti URL sumber EPG': 'Change EPG source URL',
    'Daftar channel akan dimuat ulang setelah diganti': 'The channel list will reload after the change',
    'URL lama disembunyikan demi keamanan · kosongkan untuk batal': 'The old URL is hidden for security · leave empty to cancel',
    'Alamat dasar saja (host dan port), tanpa /get.php': 'Base address only (host and port), without /get.php',
    'Server + username + password — Live, Film, dan Series': 'Server + username + password — Live, Movies, and Series',
    'Sesuai akun dari provider': 'As provided by your provider',
    'Link EPG ditambahkan, mengunduh di latar belakang…': 'EPG link added, downloading in the background…',
    'URL playlist disembunyikan': 'Playlist URL hidden',
    'URL sumber disembunyikan': 'Source URL hidden',
    'URL disembunyikan': 'URL hidden',
    'URL disamarkan setelah playlist ditambahkan supaya token langganan tidak terlihat. Data disimpan hanya di TV ini.': 'URLs are hidden after a playlist is added so subscription tokens stay private. Data is stored only on this TV.',
    'Hapus playlist?': 'Delete playlist?',
    'Hapus sumber EPG?': 'Delete EPG source?',
    'Playlist dihapus': 'Playlist deleted',
    'Playlist diaktifkan': 'Playlist enabled',
    'Playlist dinonaktifkan': 'Playlist disabled',
    'Sumber EPG dihapus': 'EPG source deleted',
    'Sumber EPG diaktifkan': 'EPG source enabled',
    'Sumber EPG dinonaktifkan': 'EPG source disabled',
    'Ubah nama sumber': 'Rename source',
    'Ubah nama': 'Rename',
    'Ganti URL': 'Change URL',
    'Refresh semua': 'Refresh all',
    'Semua playlist diperbarui': 'All playlists refreshed',
    'Semua sumber EPG diperbarui': 'All EPG sources refreshed',
    'Playlist': 'Playlist',
    'Xtream Codes': 'Xtream Codes',
    'M3U / M3U8': 'M3U / M3U8',
    'Kosongkan lalu pilih Simpan kalau tidak ada · bisa ditambah kapan saja': 'Leave it empty and save if you do not have one · you can add it later',
    'Aktif': 'On',
    'Nonaktif': 'Off',

    // ---------------- EPG sources / mapping
    'Hubungkan channel dengan jadwal XMLTV': 'Link channels to XMLTV schedules',
    'Cari channel': 'Search channels',
    'Nama atau kategori': 'Name or category',
    'Channel baru akan dipetakan otomatis saat EPG dimuat.': 'New channels are mapped automatically when EPG loads.',
    'Daftar channel XMLTV masih kosong — refresh EPG dulu': 'The XMLTV channel list is empty — refresh EPG first',
    'Hanya belum': 'Only unmapped',
    'Kosongkan untuk semua channel.': 'Leave empty for all channels.',
    'Pilih channel XMLTV': 'Choose XMLTV channel',
    'Pilih channel XMLTV…': 'Choose XMLTV channel…',
    'Semua channel sudah terpetakan': 'All channels are mapped',
    'Tambah sumber EPG': 'Add EPG source',
    'belum terpetakan': 'not mapped',
    'terpetakan': 'mapped',
    'Untuk': 'For',
    'URL sumber disembunyikan': 'Source URL hidden',

    // ---------------- search
    'Channel, kategori, dan program EPG': 'Channels, categories, and EPG programs',
    'Ketik nama channel atau program…': 'Type a channel or program name…',
    'Nama channel atau program': 'Channel or program name',
    'Coba kata yang lebih pendek, atau pastikan playlist dan EPG sudah dimuat.': 'Try a shorter word, or make sure playlists and EPG are loaded.',
    'Gunakan tombol OK untuk membuka keyboard TV.': 'Press OK to open the TV keyboard.',
    'Tidak ada program yang cocok.': 'No matching programs.',

    // ---------------- manage
    'Pilih channel untuk menonton, menjadikan favorit, menyembunyikan, atau mengatur pemetaan EPG.': 'Pick a channel to watch, favorite, hide, or map to EPG.',
    'Nama, kategori, atau nomor': 'Name, category, or number',
    'Tambahkan playlist dulu untuk mengelola channel.': 'Add a playlist first to manage channels.',
    'Channel disembunyikan': 'Channels hidden',
    'Tampilkan channel': 'Show channel',
    'Sembunyikan channel': 'Hide channel',
    'Channel ditampilkan kembali': 'Channel shown again',
    'Belum ada channel yang disembunyikan.': 'No hidden channels yet.',
    'Tanpa EPG': 'No EPG',
    'Tidak ada channel': 'No channels',
    'Kosongkan untuk menampilkan semua channel.': 'Leave empty to show all channels.',
    'Tidak ada hasil untuk': 'No results for',
    'Tidak ada hasil': 'No results',

    // ---------------- player
    'Stream ini hanya punya satu jalur audio.': 'This stream only has one audio track.',
    'Tidak ada subtitle di stream ini.': 'This stream has no subtitles.',
    'Pilihan audio/subtitle hanya tersedia di TV (AVPlay)': 'Audio/subtitle options are only available on TV (AVPlay)',
    'Stream ini tidak punya jalur audio/subtitle tambahan': 'This stream has no extra audio/subtitle tracks',
    'Mode browser: dukungan stream terbatas (HLS/TS biasanya gagal). Di TV memakai AVPlay.': 'Browser mode: limited stream support (HLS/TS usually fails). The TV uses AVPlay.',
    'Di browser, HLS/TS umumnya tidak didukung. Uji di TV.': 'HLS/TS is generally not supported in the browser. Test on the TV.',
    'Server menolak, stream mati, atau format tidak didukung.': 'The server refused, the stream is down, or the format is unsupported.',
    'Server tidak merespons (prepare timeout)': 'The server did not respond (prepare timeout)',
    'Stream tidak bisa disiapkan': 'The stream could not be prepared',
    'Video tidak bisa diputar': 'Video cannot be played',
    'Tidak ada jadwal ke depan untuk channel ini.': 'No upcoming schedule for this channel.',
    'Channel ini belum terpetakan ke data EPG.': 'This channel is not mapped to EPG data.',
    'EPG belum diatur': 'EPG not set up',
    'EPG tidak tersedia': 'EPG unavailable',
    'Tanpa info program': 'No program info',
    'Tidak ada info program': 'No program info',
    'Melanjutkan dari': 'Resuming from',
    'Tonton channel ini': 'Watch this channel',
    'ganti channel': 'change channel',
    'gulir': 'scroll',
    'perluas deskripsi': 'expand description',
    'tutup': 'close',
    'Cepat': 'Fast',
    'Mulai lebih cepat; rawan tersendat di koneksi lemah': 'Starts faster; may stutter on weak connections',
    'Bawaan TV, seimbang': 'TV default, balanced',
    'Stabil': 'Stable',
    'Buffer besar; lebih lama mulai tapi minim tersendat': 'Large buffer; slower start but fewer stalls',
    'Terendah': 'Lowest',
    'Mulai cepat lalu naik sendiri; hemat kuota': 'Starts fast then adapts; saves data',
    'Rata-rata': 'Average',
    'Tertinggi': 'Highest',
    'Kualitas terbaik; butuh koneksi kuat': 'Best quality; needs a strong connection',
    'Langsung kualitas terbaik; butuh koneksi kuat': 'Best quality right away; needs a strong connection',
    'Mundur 10 detik': 'Back 10 seconds',
    'Maju 10 detik': 'Forward 10 seconds',
    'Rasio:': 'Aspect:',
    'Kualitas': 'Quality',
    'Volume': 'Volume',

    // ---------------- tema & jam
    'Coral hangat': 'Warm coral',
    'Biru tenang': 'Calm blue',
    'Hijau segar': 'Fresh green',
    'Ungu malam': 'Night violet',
    'Oranye senja': 'Sunset orange',
    'Netral & kalem': 'Neutral & calm',
    'Jam 12/24': '12/24-hour clock',
    'Tampilkan jam': 'Show clock',
    'Tema': 'Theme',

    // ---------------- konfirmasi
    'Keluar dari TV IPTV?': 'Exit TV IPTV?',
    'Pemutaran akan berhenti dan aplikasi ditutup.': 'Playback will stop and the app will close.',
    'Tetap di sini': 'Stay here',
    'Konten ini dikunci': 'This content is locked',
    'PIN diperlukan': 'PIN required',
    'PIN parental': 'Parental PIN',
    'Buka': 'Unlock',
    'Masukkan PIN 4–8 angka.': 'Enter a 4–8 digit PIN.',
    'Kunci konten': 'Content lock',
  };

  // Pola untuk teks dinamis (angka/nama di tengah kalimat).
  const RULES = [
    [/^Menampilkan (\d+) dari (\d+) channel untuk menjaga performa\.$/, 'Showing $1 of $2 channels to keep things fast.'],
    [/^Menampilkan (\d+) dari (\d+) channel\.$/, 'Showing $1 of $2 channels.'],
    [/^(\d+) dari (\d+) terpetakan$/, '$1 of $2 mapped'],
    [/^(\d+) dari (\d+) channel$/, '$1 of $2 channels'],
    [/^(\d+) aktif · (\d+) channel$/, '$1 active · $2 channels'],
    [/^(\d+) playlist · (\d+) channel$/, '$1 playlists · $2 channels'],
    [/^(\d+) channel · (\d+) VOD$/, '$1 channels · $2 VOD'],
    [/^Semua channel \((\d+)\)$/, 'All channels ($1)'],
    [/^Berikutnya: (.+) · (.+)$/, 'Next: $1 · $2'],
    [/^(\d+) aktif$/, '$1 active'],
    [/^(\d+) channel$/, '$1 channels'],
    [/^(\d+) grup · (\d+) channel$/, '$1 groups · $2 channels'],
    [/^(\d+) kategori$/, '$1 categories'],
    [/^(\d+) sumber$/, '$1 sources'],
    [/^(\d+) jam$/, '$1 hours'],
    [/^(\d+) hari lagi$/, '$1 days left'],
    [/^(\d+) kali$/, '$1 times'],
    [/^(\d+)×$/, '$1×'],
    [/^Langkah (\d+) dari (\d+)$/, 'Step $1 of $2'],
    [/^Langkah (\d+) dari (\d+) · opsional$/, 'Step $1 of $2 · optional'],
    [/^Tidak ada hasil untuk “(.+)”$/, 'No results for “$1”'],
    [/^Tidak ada hasil untuk (.+)$/, 'No results for $1'],
    [/^(.+) gagal diperbarui$/, '$1 failed to refresh'],
    [/^(.+) playlist gagal diperbarui$/, '$1 playlists failed to refresh'],
    [/^(.+) sumber gagal diperbarui$/, '$1 sources failed to refresh'],
    [/^(.+): (\d+) channel, (\d+) program$/, '$1: $2 channels, $3 programs'],
    [/^EPG diperbarui: (\d+) program$/, 'EPG refreshed: $1 programs'],
    [/^(.+): (\d+) channel dimuat$/, '$1: $2 channels loaded'],
    [/^Channel (.+) tidak ada$/, 'Channel $1 does not exist'],
    [/^Channel “(.+)” terkunci$/, 'Channel “$1” is locked'],
    [/^Melanjutkan dari (.+)$/, 'Resuming from $1'],
    [/^Tidak bisa memutar "(.+)"\.$/, 'Cannot play "$1".'],
    [/^Mencoba ulang \((\d+)\/(\d+)\)…$/, 'Retrying ($1/$2)…'],
    [/^Selanjutnya: (.+) \((.+)\)$/, 'Next: $1 ($2)'],
    [/^Langsung: (.+)$/, 'Live: $1'],
    [/^Diperbarui (.+)$/, 'Updated $1'],
    [/^Versi ([\d.]+) · by ar_sep$/, 'Version $1 · by ar_sep'],
    [/^(\d+) channel · siap$/, '$1 channels · ready'],
    [/^(\d+) channel · gagal$/, '$1 channels · failed'],
    [/^Gagal memuat playlist: (.+)$/, 'Failed to load playlist: $1'],
    [/^Gagal memulihkan: (.+)$/, 'Restore failed: $1'],
    [/^JSON tidak valid: (.+)$/, 'Invalid JSON: $1'],
    [/^(.+) — tempel URL M3U dari providermu\.$/, '$1 — paste the M3U URL from your provider.'],
    [/^(.+) — tempel URL XMLTV agar jadwal program muncul\.$/, '$1 — paste an XMLTV URL to show program schedules.'],
    [/^(.+) — panah untuk navigasi, OK untuk pilih, RETURN untuk kembali\.$/, '$1 — arrows to navigate, OK to select, RETURN to go back.'],
    [/^di “(.+)”$/, 'in “$1”'],
    [/^Sudah ditonton (\d+)%$/, 'Watched $1%'],
    [/^(\d+) menit lagi$/, '$1 minutes left'],
    [/^(\d+) menit$/, '$1 minutes'],
    [/^berlaku s\/d (.+) \((\d+) hari lagi\)$/, 'valid until $1 ($2 days left)'],
    [/^Pengingat diset untuk (.+)$/, 'Reminder set for $1'],
    [/^5 menit lagi: (.+)$/, 'In 5 minutes: $1'],
    [/^(.+) · nonaktif$/, '$1 · off'],
    [/^(.+) · aktif$/, '$1 · on'],
  ];

  const SKIP = [
    '[data-no-i18n]', 'script', 'style', 'input', 'textarea', 'select',
    '.ch-name', '.ch-sub', '.group-name', '.logo', '.hero h1', '.hero-chno',
    '.p-title', '.zap-name', '.epg-ch-name', '.pl-title', '.mini-title',
    '.side-title h2', '.pi-text h1', '.prog-desc', '.prog-title',
    '.theme-name', '.brand-name', '.splash-box h1',
  ].join(',');

  const ATTRS = ['aria-label', 'title', 'placeholder'];
  let lang = 'id';
  let observer = null;
  let queued = false;
  const textState = new WeakMap();  // text node -> { src, out }
  const attrState = new WeakMap();  // element -> { attr: { src, out } }

  const norm = text => String(text || '').replace(/\s+/g, ' ').trim();

  function translate(text) {
    const source = String(text || '');
    const key = norm(source);
    if (!key) return source;
    let out = EN[key];
    if (!out) {
      for (const [re, rep] of RULES) {
        if (re.test(key)) { out = key.replace(re, rep); break; }
      }
    }
    if (!out || out === key) return source;
    return out;
  }

  function handleText(node) {
    const cur = node.nodeValue;
    if (!cur || !cur.trim()) return;
    let st = textState.get(node);
    if (!st) {
      st = { src: cur, out: null };
      textState.set(node, st);
    } else if (cur !== st.src && cur !== st.out) {
      // Aplikasi menulis teks baru (jam, status, dsb).
      st.src = cur;
      st.out = null;
    }
    const next = translate(st.src);
    st.out = next;
    if (node.nodeValue !== next) node.nodeValue = next;
  }

  function restoreText(node) {
    const st = textState.get(node);
    if (!st) return;
    if (node.nodeValue !== st.src) node.nodeValue = st.src;
    st.out = st.src;
  }

  function handleAttrs(el) {
    let map = attrState.get(el);
    for (const attr of ATTRS) {
      const cur = el.getAttribute(attr);
      if (!cur) continue;
      if (!map) { map = {}; attrState.set(el, map); }
      let st = map[attr];
      if (!st) { st = { src: cur, out: null }; map[attr] = st; }
      else if (cur !== st.src && cur !== st.out) { st.src = cur; st.out = null; }
      const next = translate(st.src);
      st.out = next;
      if (next !== cur) el.setAttribute(attr, next);
    }
  }

  function restoreAttrs(el) {
    const map = attrState.get(el);
    if (!map) return;
    for (const attr of Object.keys(map)) {
      const st = map[attr];
      if (el.getAttribute(attr) !== st.src) el.setAttribute(attr, st.src);
      st.out = st.src;
    }
  }

  function walk(root, fnText, fnEl) {
    if (!root || !root.nodeType) return;
    if (root.nodeType === 3) {
      const parent = root.parentElement;
      if (parent && !parent.closest(SKIP)) fnText(root);
      return;
    }
    if (root.nodeType !== 1 && root.nodeType !== 9) return;
    if (root.nodeType === 1) {
      if (root.closest(SKIP)) return;
      fnEl(root);
    }
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
      acceptNode(node) {
        if (node.nodeType === 1) return node.closest(SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
        return NodeFilter.FILTER_ACCEPT;
      },
    });
    let node = walker.nextNode();
    while (node) {
      if (node.nodeType === 1) fnEl(node);
      else fnText(node);
      node = walker.nextNode();
    }
  }

  function applyAll() {
    if (document.body) walk(document.body, handleText, handleAttrs);
  }

  function restoreAll() {
    if (document.body) walk(document.body, restoreText, restoreAttrs);
  }

  function startObserver() {
    if (observer || typeof MutationObserver === 'undefined' || !document.body) return;
    observer = new MutationObserver(records => {
      if (lang !== 'en') return;
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => {
        queued = false;
        for (const rec of records) {
          if (rec.type === 'childList') {
            rec.addedNodes.forEach(node => {
              if (node.nodeType === 1) walk(node, handleText, handleAttrs);
              else if (node.nodeType === 3) handleText(node);
            });
          } else if (rec.type === 'characterData') {
            handleText(rec.target);
          } else if (rec.type === 'attributes') {
            handleAttrs(rec.target);
          }
        }
      });
    });
    observer.observe(document.body, {
      childList: true, subtree: true, characterData: true,
      attributes: true, attributeFilter: ATTRS,
    });
  }

  function setLang(value, { persist = false } = {}) {
    lang = value === 'en' ? 'en' : 'id';
    document.documentElement.lang = lang;
    if (persist && window.Store) Store.patchSettings({ lang });
    if (lang === 'en') { startObserver(); applyAll(); }
    else restoreAll();
    document.dispatchEvent(new CustomEvent('i18n:changed', { detail: { lang } }));
    return lang;
  }

  const current = () => lang;
  const t = (id, fallback) => (lang === 'en' ? (EN[id] || fallback || id) : (fallback || id));

  return { setLang, current, t, applyAll, EN, RULES };
})();
window.I18n = I18n;
