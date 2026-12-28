export const VERSION = "1.0.0";
const release = `https://github.com/farixdev/eyelend/releases/download/v${VERSION}`;

export const site = {
  name: "Eyelend",
  url: "https://eyelend.edgebrainsoftware.com",
  tagline: "Use your phone as your PC’s webcam",
  description:
    "Eyelend turns your Android phone into a wireless webcam for your Windows PC over your own Wi-Fi. Free, open source, no account and no watermark.",
  repo: "https://github.com/farixdev/eyelend",
  issues: "https://github.com/farixdev/eyelend/issues",
  releases: "https://github.com/farixdev/eyelend/releases",
  maker: { name: "Faris Ahmad", url: "https://github.com/farixdev" },
  company: { name: "EdgeBrain Software", url: "https://www.edgebrainsoftware.com/", id: "https://www.edgebrainsoftware.com/#organization", email: "hello@edgebrainsoftware.com", youtube: "https://www.youtube.com/@EdgebrainSoftware" },
  updated: "2026-12-28",
  // Paste the YouTube video id here (the part after watch?v=) and the site
  // switches from the hosted file to a YouTube player.
  youtubeId: "huDjC0xEAak",
};

export const downloads = {
  windows: { href: `${release}/Eyelend-Setup-${VERSION}.exe`, size: "109 MB", needs: "Windows 10 or 11, 64-bit" },
  android: { href: `${release}/Eyelend-${VERSION}-android.apk`, size: "36 MB", needs: "Android 7 or later" },
  android32: { href: `${release}/Eyelend-${VERSION}-android-older-32bit.apk`, size: "26 MB", needs: "Older 32-bit Android phones" },
  checksums: `${release}/SHA256SUMS.txt`,
};
