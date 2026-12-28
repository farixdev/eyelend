export const homeFaq: [string, string][] = [
  ["Is Eyelend really free?", "Yes. There is no paid version, no ads and no watermark. The code is open source under the MIT License."],
  ["Does my video go to a server?", "No. It travels from your phone straight to your PC over your own Wi-Fi, encrypted. Eyelend has no servers and collects nothing."],
  ["Which devices does it work with?", "Android 7 or later on the phone, and Windows 10 or 11 on the PC. iPhone and Mac are not supported yet."],
  ["Which apps can use it?", "Apps and websites that use a standard Windows webcam, such as Zoom, Google Meet, Teams, Discord and OBS Studio. The Windows 10 Camera app does not list it."],
  ["Do I scan the code every time?", "No, once per phone. After that, opening the phone app connects it by itself."],
];
export const moreFaq: [string, string][] = [
  ["Does it send sound?", "No, only video. Use your PC’s microphone or a headset for sound."],
  ["Can I lock my phone while I am on a call?", "No. Android only lets an app film while it is open. Use Dim instead: the screen goes black and the camera keeps running."],
  ["Does it need internet?", "Only to download it. After that, both devices just need to share a network, which can be a phone hotspot."],
  ["Can I use more than one phone?", "Yes. Pair as many as you like. One is live at a time and you switch between them on the PC."],
  ["What quality can I expect?", "Up to 1080p at 60 frames per second if your phone supports it. The default is 1080p at 30."],
  ["Why does Windows warn me when I install it?", "The installer is new and is not signed with a paid certificate, so Windows SmartScreen does not recognise it. You can check the file against the published SHA-256 checksum, or build it yourself from the source code."],
  ["Is it safe to install the Android file?", "Download it only from this site or the project’s GitHub page. It asks for the camera, to film and read the code, and for network access, to reach your PC."],
  ["Can someone else on my Wi-Fi watch my camera?", "The video is encrypted, and your phone only connects to a PC whose code you scanned. A new phone can join your PC only with the one-time code on its screen."],
  ["How do I remove a phone?", "On the PC, press Remove next to it. It cannot connect again until you scan a new code."],
  ["Who makes Eyelend?", "Faris Ahmad made it. It is a product of EdgeBrain Software, a software company based in Lahore, Pakistan."],
];
