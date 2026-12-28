import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'link.dart';
import 'pc.dart';
import 'screens/home.dart';
import 'theme.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  SystemChrome.setSystemUIOverlayStyle(SystemUiOverlayStyle.light);
  await SystemChrome.setPreferredOrientations([DeviceOrientation.portraitUp]);
  final memory = await Memory.open();
  String name = 'Phone';
  try {
    name = await const MethodChannel('eyelend/device').invokeMethod<String>('name') ?? name;
  } catch (_) {}
  runApp(
    EyelendApp(
      memory: memory,
      link: Link(memory, phoneName: name),
    ),
  );
}

class EyelendApp extends StatelessWidget {
  const EyelendApp({super.key, required this.memory, required this.link});
  final Memory memory;
  final Link link;
  @override
  Widget build(BuildContext context) => MaterialApp(
    title: 'Eyelend',
    debugShowCheckedModeBanner: false,
    theme: eyelendTheme(),
    home: Home(memory: memory, link: link),
  );
}
