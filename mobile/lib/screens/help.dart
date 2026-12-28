import 'package:flutter/material.dart';

import '../theme.dart';

class Help extends StatelessWidget {
  const Help({super.key});
  static const _steps = [
    ('Install Eyelend on your PC', 'Open it. It shows a QR code.'),
    ('Scan the code with this phone', 'Use the same Wi-Fi on both. You only do this once for each PC.'),
    ('Choose “Eyelend Camera”', 'It appears in the camera list of Zoom, Meet, Discord, OBS and other apps on your PC.'),
  ];
  static const _fixes = [
    ('It cannot find my PC', 'Open Eyelend on the PC, check the Wi-Fi name on both, and avoid guest networks. If Windows asks about the firewall, choose Allow.'),
    ('The picture stutters', 'Move closer to the router, use 5 GHz Wi-Fi, or choose 720p on the PC.'),
    ('It stops when I leave the app', 'Phones only let an app film while it is open. Use Dim to save battery instead of locking the screen.'),
    ('The phone gets warm', 'Plug it in, take it out of its case, and choose 720p or 30 frames on the PC.'),
  ];
  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    return Scaffold(
      appBar: AppBar(),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(24, 0, 24, 24),
        children: [
          Text('How it works', style: t.headlineLarge),
          const SizedBox(height: 12),
          Text(
            'Video goes straight from this phone to your PC over your own Wi-Fi, encrypted. No account, no server, no internet needed.',
            style: t.bodyLarge?.copyWith(color: mist),
          ),
          const SizedBox(height: 26),
          for (final (i, (a, b)) in _steps.indexed)
            Padding(
              padding: const EdgeInsets.only(bottom: 18),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Container(
                    width: 36,
                    height: 36,
                    alignment: Alignment.center,
                    decoration: const BoxDecoration(
                      color: sun,
                      borderRadius: BorderRadius.only(topLeft: Radius.circular(4), topRight: Radius.circular(18), bottomLeft: Radius.circular(18), bottomRight: Radius.circular(4)),
                    ),
                    child: Text(
                      '${i + 1}',
                      style: const TextStyle(color: ink, fontWeight: FontWeight.w800, fontSize: 18),
                    ),
                  ),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(a, style: t.titleMedium),
                        Text(b, style: t.bodyMedium),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          const SizedBox(height: 14),
          Text('If something is not working', style: t.titleLarge),
          const SizedBox(height: 14),
          for (final (a, b) in _fixes)
            Padding(
              padding: const EdgeInsets.only(bottom: 16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(a, style: t.titleMedium),
                  Text(b, style: t.bodyMedium),
                ],
              ),
            ),
          const SizedBox(height: 10),
          Text('Eyelend is free and open source under the MIT License. It collects nothing.', style: t.bodyMedium),
          const Align(alignment: Alignment.centerLeft, child: MadeBy()),
          Align(
            alignment: Alignment.centerLeft,
            child: TextButton(onPressed: () => openLink(context, 'https://www.edgebrainsoftware.com/'), child: const Text('A product of EdgeBrain Software')),
          ),
          Align(
            alignment: Alignment.centerLeft,
            child: TextButton(onPressed: () => openLink(context, 'https://eyelend.edgebrainsoftware.com'), child: const Text('Website and guides')),
          ),
          Align(
            alignment: Alignment.centerLeft,
            child: TextButton(
              onPressed: () => showLicensePage(context: context, applicationName: 'Eyelend'),
              child: const Text('Open source licenses'),
            ),
          ),
        ],
      ),
    );
  }
}
