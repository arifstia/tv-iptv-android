# TV IPTV samsung tizen — Android

Aplikasi IPTV untuk Android (HP, tablet, dan Android TV). Ini versi Android dari
[TV IPTV samsung tizen](https://github.com/arifstia/tv-iptv), memakai UI web yang
sama dengan versi Tizen dan ExoPlayer (Media3) untuk pemutaran.

[![Release](https://img.shields.io/github/v/release/arifstia/tv-iptv-android?include_prereleases&label=release)](https://github.com/arifstia/tv-iptv-android/releases)
[![License: GPL-3.0](https://img.shields.io/badge/license-GPL--3.0-blue.svg)](LICENSE)
[![Platform](https://img.shields.io/badge/platform-Android%206%2B-green.svg)](#install)

**by ar_sep** — kalau berguna, kasih ⭐ di repo ini supaya makin banyak yang nemu.

## Cara kerja

- WebView menampilkan UI yang sama dengan versi TV (HTML/CSS/JS di folder `web/`).
- Video diputar native oleh **ExoPlayer** di lapisan `TextureView` di belakang
  WebView; WebView dibuat transparan saat pemutar aktif sehingga overlay kontrol
  tetap terlihat dan bisa disentuh.
- Playlist/EPG diambil lewat WebView; permintaan lintas-origin ditangani native
  agar tidak kena CORS.
- Mendukung M3U/M3U8, Xtream Codes, dan EPG XMLTV, sama seperti versi Tizen.

## Fitur

- Live TV, Movies, Series, Kategori, Favorit, EPG, Cari.
- Pemutar ExoPlayer: HLS, MPEG-TS, DASH; pilih audio/subtitle; ganti rasio layar.
- Tema warna, ukuran teks, bahasa Indonesia/English.
- Data playlist & EPG tidak pernah ditampilkan di UI (URL/token disamarkan).

## Build

Butuh JDK 17 dan Android SDK (platform 35, build-tools 35.0.0).

```bash
./gradlew assembleDebug
# hasil: app/build/outputs/apk/debug/app-debug.apk
```

Aset web disalin otomatis dari `web/` ke dalam APK saat build
(task `syncWebAssets`), jadi cukup ubah file di `web/`.

Di host ARM64 yang aapt2 resminya hanya x86-64, jalankan lewat qemu:

```bash
./gradlew -Pandroid.aapt2FromMavenOverride=/path/ke/aapt2 \
          assembleDebug
```

`local.properties` berisi `sdk.dir` dan tidak ikut di-commit.

## Install

Unduh APK dari halaman [Releases](../../releases), lalu install (izinkan
"Install unknown apps"). Untuk Android TV, pasang lewat USB (`adb install`) atau
aplikasi pengirim file.

## Lisensi

GPL-3.0 — lihat [LICENSE](LICENSE).
