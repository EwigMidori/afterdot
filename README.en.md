<div align="center">

<img src="public/icon-192.png" alt="Afterdot icon" width="76" height="76" />

# Afterdot

**Read the original, sentence by sentence. An open-source offline close-reading app for English and Japanese books.**

[简体中文](README.md) · **English**

[![License: MPL-2.0](https://img.shields.io/badge/License-MPL--2.0-6b6258?style=flat-square)](LICENSE)
[![Tauri 2 + Rust](https://img.shields.io/badge/Tauri%202-Rust-b84c3e?style=flat-square)](https://v2.tauri.app/)
[![Offline-First](https://img.shields.io/badge/Offline--First-100%25%20Local-5c7361?style=flat-square)](#highlights)
[![Website](https://img.shields.io/badge/Website-afterdot.r1.work-6b6258?style=flat-square)](https://afterdot.r1.work/)
[![Releases](https://img.shields.io/github/v/release/EwigMidori/afterdot?label=Releases&color=b84c3e&style=flat-square)](https://github.com/EwigMidori/afterdot/releases/latest)

</div>

<p align="center">
  <img src="docs/assets/hero.png" alt="Afterdot hero preview: offline close-reading for English and Japanese books" width="100%" />
</p>

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/assets/lookup.png" alt="Built-in offline dictionary lookup beside the page" width="100%" />
      <br />
      <sub>Tap any word for instant offline definitions with automatic base-form lookup</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/assets/furigana.png" alt="Japanese furigana toggles in context" width="100%" />
      <br />
      <sub>Japanese furigana toggles: off, difficult words only, or everything</sub>
    </td>
  </tr>
</table>

---

## Highlights

The open-source Afterdot `0.5.0` build runs locally and offline, with no user accounts, no ads, and no telemetry.

### Offline Reading & Format Support
- **DRM-free book formats**: Import EPUB, TXT, reflowable MOBI, and AZW3 with pagination or continuous scrolling, table of contents, bookmarks, internal links, and footnotes.
- **Native Open In & Share Sheet**: Import up to 10 books at once (up to 32 MiB each) with automatic duplicate skipping. On iOS, single books open straight into the library, while multi-book shares show a receipt and import automatically on return.
- **Native pronunciation & smoothness**: iOS native speech playback works even when the hardware mute switch is on, and flicker-free rendering keeps inline glosses steady while scrolling.

### Offline Dictionaries, Furigana & Classics
- **577,000+ indexed entries**: Built-in English–Chinese, Japanese–Chinese, and Japanese–English offline dictionaries with automatic base-form resolution in place.
- **Unified language selection**: Pick your interface/explanation language X (`zh-Hans`, `en`) and target reading language Y (`en`, `ja`). Currently enabled pairs: `zh-Hans → en`, `zh-Hans → ja`, and `en → ja`.
- **Japanese furigana**: Toggle between off, difficult words only, or everything.
- **Public-domain classics**: Two complete public-domain classics per language pair plus clearly marked curated samples, ready on the bookshelf right after setup.

### Context Review, Quiet Stats & Quote Cards
- **FSRS spaced repetition in context**: Save words together with the exact book sentence they came from and review on an FSRS schedule.
- **Quiet reading stats**: Gentle session timing and an optional daily reading goal designed to stay out of the way.
- **Multi-style quote share cards**: Turn book passages or saved sentences into clean, shareable images.

### Themes, Typography & Optional Reading Guides
- **Six reading themes**: Light, Paper, Sage, Mist, Dark, and Black (OLED), with three-level illustration toning in dark modes (dim, original, or adapt).
- **Per-language and per-book typography**: Customize font family, font size, margins, and line spacing independently, with a distraction-free reading canvas.
- **Optional reading guides (off by default)**: Focus layout (shorter line measure and looser line spacing), Line guide (subtle colour transition across line breaks), and gentle dimming for common English glue words.

### Local Backup & LAN Wi-Fi Transfer
- **Local ZIP backup & restore**: Full v2 ZIP backup format with automatic v1 upgrade compatibility (backfilling `zh-Hans` explanation language for legacy backups).
- **LAN Wi-Fi transfer**: Send books straight from a browser to your device over a trusted local network.

---

## Platform Matrix

| Platform | Stack | Local Storage | Notes |
| --- | --- | --- | --- |
| **Windows** | Tauri 2 (WebView2, x64) | SQLite | NSIS installer and portable `.exe` with `.epub` / `.txt` / `.mobi` / `.azw3` associations |
| **macOS** | Tauri 2 (WebKit) | SQLite | Build from source with Xcode toolchain |
| **iOS** | Tauri 2 (iPhone / iPad) | SQLite | Requires macOS and Xcode 16+; includes Open In, Share Extension, and mute-switch speech playback |
| **Android** | Tauri 2 (`aarch64` / `x86_64`) | SQLite | Requires JDK 17, Android SDK 36, and NDK 27.0.12077973 |
| **Web** | Vite dev & preview | IndexedDB | Convenient for UI iteration and browser testing |

---

## Build & Development

Clone [EwigMidori/afterdot](https://github.com/EwigMidori/afterdot) and install Node.js 22.12+ (24 recommended), npm, and Rust stable. For native builds, install the [Tauri 2 prerequisites](https://v2.tauri.app/start/prerequisites/) for your platform.

### Web Development

```sh
npm ci
npm run dev
```

Open `http://127.0.0.1:5173`. The browser dev build uses IndexedDB; native builds use SQLite.

### Desktop Build

```sh
npm run tauri -- dev
npm run tauri -- build
```

Windows requires MSVC and WebView2.

### Android Build

With JDK 17, Android SDK 36, NDK `27.0.12077973`, `ANDROID_HOME`, and `NDK_HOME` configured:

```sh
npm run tauri -- android build --debug --ci --target aarch64 x86_64 --apk
```

### iOS Build

Requires macOS and Xcode 16+. See [docs/ios.md](docs/ios.md) for step-by-step instructions. Internet access is required on the first build to download dependencies.

---

## Verification

```sh
npm run lint
npm test
npm run build
npx playwright install chromium
npm run e2e -- --workers=2
cargo test --locked --manifest-path src-tauri/Cargo.toml
```

Sharded offline dictionaries (`public/dicts/en`, `public/dicts/ja`, `public/dicts/ja-en`) are bundled in the repository for out-of-the-box builds. The Japanese–English dictionary is built via `node tools/lexicon/build-ja-en.mjs`; see [docs/language-support.md](docs/language-support.md) and [public/dicts/ja-en/LICENSE.txt](public/dicts/ja-en/LICENSE.txt) for sources and licenses. Other dictionary rebuild tools are documented in [CONTRIBUTING.md](CONTRIBUTING.md). Architecture notes live in [docs/slreader-mvp.md](docs/slreader-mvp.md).

---

## Code signing policy

Free code signing provided by SignPath.io, certificate by SignPath Foundation

- Committers & Reviewers: [EwigMidori](https://github.com/EwigMidori)
- Approvers: [EwigMidori](https://github.com/EwigMidori)

The open-source `EwigMidori/afterdot` build runs locally and offline, with no user accounts and no telemetry. See our [Privacy Policy](https://afterdot.r1.work/privacy/).

---

## License

Original source code is licensed under the [Mozilla Public License 2.0](LICENSE). Brand assets, third-party dependencies, dictionaries, fonts, and sample books retain their respective licenses as listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

Further reading: [Language support & backups](docs/language-support.md) · [Contributing](CONTRIBUTING.md) · [Local reader & storage](docs/slreader-mvp.md) · [iOS build guide](docs/ios.md)
