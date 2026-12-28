<img src="brand/eyelend-icon.svg" width="96" alt="Eyelend logo">

# Eyelend

Use your phone as a webcam for your PC, over your own Wi-Fi. Free, open source, and fully local: no account, no ads, no watermark. After you download it, it needs no internet.

**[Download for Windows](https://github.com/farixdev/eyelend/releases/download/v1.0.0/Eyelend-Setup-1.0.0.exe)** | **[Download for Android](https://github.com/farixdev/eyelend/releases/download/v1.0.0/Eyelend-1.0.0-android.apk)** | [Website](https://eyelend.edgebrainsoftware.com) | [User guide](https://eyelend.edgebrainsoftware.com/docs) | [20-second video](https://youtu.be/huDjC0xEAak)

![The Eyelend window on Windows with a live phone picture and its controls](website/public/images/app-live.png)

A product of [EdgeBrain Software](https://www.edgebrainsoftware.com/), made by Faris Ahmad, [@farixdev](https://github.com/farixdev).

## How to use it

1. Install Eyelend on your Windows PC and open it. It shows a QR code.
2. Install Eyelend on your phone, tap **Scan QR code**, and point it at the screen. Both need the same Wi-Fi.
3. In Zoom, Meet, Discord, OBS or any other app, choose **Eyelend Camera**.

Windows may say "Windows protected your PC", because the installer is not signed with a paid certificate. Click **More info**, then **Run anyway**. Android asks you to allow installs from your browser. You can compare the files with `SHA256SUMS.txt` in the release.

You scan once per phone. After that, opening the phone app connects it by itself. You can pair several phones and switch between them.

## What it does

- Up to 1080p at 60 frames per second, if your phone supports it
- Front and back camera, zoom, light, pause, and a dim mode that saves battery
- Remote control of the phone's camera from the PC
- Mirror, and fill or fit for portrait video
- Reconnects by itself after a Wi-Fi drop, a restart, or a changed address
- Works in 64-bit and 32-bit Windows apps

## Good to know

- Windows 10 and 11 (64-bit), and Android 7 or later. The Store "Camera" app does not list this type of camera.
- The phone app must stay open while filming. Android and iOS do not allow a hidden app to use the camera.
- Eyelend sends video only. Use your PC's microphone for sound.
- The iPhone code is included but has not been built or tested; that needs a Mac.

## How it works

```
phone camera -> WebRTC (encrypted, H.264) -> desktop app -> shared memory -> Eyelend Camera -> any app
```

| Folder | What it is |
| --- | --- |
| `mobile/` | Phone app (Flutter) |
| `desktop/` | Windows app (Electron): pairing, receiving, preview |
| `camera/` | The virtual camera, a DirectShow source in C++ |
| `website/` | [eyelend.edgebrainsoftware.com](https://eyelend.edgebrainsoftware.com) (Next.js) |
| `video/` | Source of the demo video |
| `brand/` | Logo |
| `docs/` | [Design and security](docs/ARCHITECTURE.md), [releasing](docs/RELEASING.md) |

See [PRIVACY.md](PRIVACY.md) for the privacy policy.

## Build it yourself

You need Node.js 22 or later, Flutter, the Android SDK, Python, and Git Bash.

```bash
python -m venv .tools/py && .tools/py/Scripts/python -m pip install ziglang   # C++ compiler
bash camera/build.sh
cd desktop && npm install && node node_modules/electron/install.js && npm start
cd ../mobile && flutter run
```

When running from source, press **Add camera** in the desktop app once to register the virtual camera for your Windows user.

## Tests

```bash
cd desktop && npm test          # pairing, security, discovery
cd desktop && npm run test:e2e  # simulated phone -> app -> camera -> Chromium
cd mobile && flutter test       # phone networking against the real server, and screens
camera/build/camtest-x86_64.exe # every camera format through DirectShow
```

## Website

```bash
cd website && npm install && npm run dev
```

On Vercel, import the repository and set **Root Directory** to `website`.

## Contributing

Bug reports and pull requests are welcome. For a bug, say which phone, Windows version and video app you use. Run the tests before you open a pull request.

## License

[MIT](LICENSE). The bundled Bricolage Grotesque font is under the SIL Open Font License.
