# Design and security

## Path of a frame

1. The phone captures with its camera and encodes H.264 on its video chip (WebRTC, `mobile/lib/link.dart`). It rotates pixels itself, so apps never see a sideways picture.
2. The desktop app receives over WebRTC with no STUN or TURN servers, so only local addresses are used (`desktop/src/preload.js`).
3. Each decoded frame is copied into one of three shared-memory slots (`desktop/src/framebus.js`, layout in `camera/eyelend_shared.h`). A counter per slot lets readers detect and retry a torn read.
4. The virtual camera is loaded by each app that opens it. It scales, letterboxes or crops, mirrors, converts to the format the app asked for, and repeats the last frame if the phone stalls.

If the desktop app is closed, the camera shows a built-in card, so apps never see an error.

## Pairing

The QR code is `EYL1|addresses|port|pcId|certificate fingerprint|one-time token|PC name`.

- The control channel is TLS. The phone accepts only the certificate whose SHA-256 fingerprint was in the QR code, so another device on the Wi-Fi cannot pose as the PC.
- Tokens are 128-bit, single use, and expire. On pairing, the phone gets its own 256-bit key; the PC stores only its hash.
- WebRTC's encryption keys are exchanged over that verified channel.
- The server drops connections from non-private addresses, unauthenticated sockets after 8 seconds, and oversized messages.

## Finding the PC again

The phone tries its saved addresses and, at the same time, broadcasts a question on UDP 47809. Only the paired PC answers, and it must still pass the certificate check. Control uses TCP 47810 (or the next free port); video uses a UDP port chosen by WebRTC.

## Why these parts

- **DirectShow** works on Windows 10 and 11 and in classic apps and browsers. Microsoft's newer virtual camera API is Windows 11 only.
- **Electron** brings Chromium's WebRTC stack and video decoder.
