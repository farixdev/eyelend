import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

const ink = Color(0xFF0A0A0A), ink2 = Color(0xFF1A1A1A), ink3 = Color(0xFF2A2A2A), sun = Color(0xFFFFD400), mist = Color(0xFFB4B4B0);

ThemeData eyelendTheme() {
  const scheme = ColorScheme.dark(primary: sun, onPrimary: ink, secondary: sun, onSecondary: ink, surface: ink, onSurface: Colors.white, error: Colors.white, onError: ink);
  final base = ThemeData(colorScheme: scheme, fontFamily: 'Bricolage', scaffoldBackgroundColor: ink);
  const label = TextStyle(fontFamily: 'Bricolage', fontWeight: FontWeight.w600, fontSize: 17);
  final shape = RoundedRectangleBorder(borderRadius: BorderRadius.circular(14));
  return base.copyWith(
    textTheme: base.textTheme.copyWith(
      headlineLarge: const TextStyle(fontFamily: 'Bricolage', fontWeight: FontWeight.w800, color: Colors.white, fontSize: 38, height: 1.05, letterSpacing: -.8),
      titleLarge: const TextStyle(fontFamily: 'Bricolage', fontWeight: FontWeight.w800, color: Colors.white, fontSize: 24, height: 1.15, letterSpacing: -.3),
      titleMedium: const TextStyle(fontFamily: 'Bricolage', fontWeight: FontWeight.w600, color: Colors.white, fontSize: 17),
      bodyLarge: const TextStyle(fontFamily: 'Bricolage', color: Colors.white, fontSize: 17, height: 1.45),
      bodyMedium: const TextStyle(fontFamily: 'Bricolage', fontSize: 15, height: 1.45, color: mist),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(minimumSize: const Size(64, 56), textStyle: label, shape: shape),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        minimumSize: const Size(64, 52),
        foregroundColor: Colors.white,
        side: const BorderSide(color: Colors.white, width: 1.5),
        textStyle: label,
        shape: shape,
      ),
    ),
    textButtonTheme: TextButtonThemeData(
      style: TextButton.styleFrom(foregroundColor: sun, textStyle: label.copyWith(fontSize: 15), minimumSize: const Size(48, 48)),
    ),
    appBarTheme: const AppBarTheme(backgroundColor: ink, foregroundColor: Colors.white, elevation: 0, scrolledUnderElevation: 0),
  );
}

Future<void> openLink(BuildContext context, String url) async {
  final m = ScaffoldMessenger.of(context);
  final ok = await launchUrl(Uri.parse(url), mode: LaunchMode.externalApplication).catchError((_) => false);
  if (!ok) m.showSnackBar(SnackBar(content: Text(url.replaceFirst('https://', ''))));
}

/// The maker's credit, shown on the home and help screens.
class MadeBy extends StatelessWidget {
  const MadeBy({super.key});
  @override
  Widget build(BuildContext context) => TextButton(
    onPressed: () => openLink(context, 'https://github.com/farixdev'),
    child: const Text.rich(
      TextSpan(
        style: TextStyle(color: mist, fontWeight: FontWeight.w400),
        children: [
          TextSpan(text: 'Made by Faris, '),
          TextSpan(
            text: '@farixdev on GitHub',
            style: TextStyle(color: sun, fontWeight: FontWeight.w600),
          ),
        ],
      ),
    ),
  );
}
