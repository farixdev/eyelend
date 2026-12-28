import 'dart:io';

import 'package:eyelend/link.dart';
import 'package:eyelend/pc.dart';
import 'package:eyelend/pc_socket.dart';
import 'package:eyelend/screens/help.dart';
import 'package:eyelend/screens/home.dart';
import 'package:eyelend/screens/live.dart';
import 'package:eyelend/screens/scan.dart';
import 'package:eyelend/theme.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

final fp = 'f' * 43;
Pc mkPc(String id, String name) => Pc(id: id, name: name, hosts: ['192.168.1.5'], port: 47810, fingerprint: fp, secret: 's');

/// A link whose state the test sets by hand.
class FakeLink extends Link {
  FakeLink(super.memory);
  int stops = 0;
  void show(Phase p, [LinkError? e]) {
    phase = p;
    error = e;
    notifyListeners();
  }

  @override
  Future<void> connect(Pc target) async => pc = target;
  @override
  Future<void> stop() async => stops++;
}

void main() {
  setUpAll(() async {
    final f = FontLoader('Bricolage');
    for (final w in ['400Regular', '600SemiBold', '800ExtraBold']) {
      f.addFont(File('assets/fonts/Bricolage-$w.ttf').readAsBytes().then((b) => b.buffer.asByteData()));
    }
    await f.load();
    final icons = File('${Platform.environment['FLUTTER_ROOT'] ?? 'C:/flutter'}/bin/cache/artifacts/material_fonts/MaterialIcons-Regular.otf');
    if (icons.existsSync()) await (FontLoader('MaterialIcons')..addFont(icons.readAsBytes().then((b) => b.buffer.asByteData()))).load();
  });
  Future<Memory> memory([List<Pc> pcs = const []]) async {
    SharedPreferences.setMockInitialValues({});
    final m = await Memory.open();
    pcs.reversed.forEach(m.remember);
    return m;
  }

  final shots = Platform.environment['SHOTS'] != null;
  Future<void> show(WidgetTester t, Widget w, {Size size = const Size(390, 844), double text = 1, String? shot}) async {
    t.view.physicalSize = size;
    t.view.devicePixelRatio = 1;
    addTearDown(t.view.reset);
    await t.pumpWidget(
      MaterialApp(
        debugShowCheckedModeBanner: false,
        theme: eyelendTheme(),
        builder: (c, child) => MediaQuery(
          data: MediaQuery.of(c).copyWith(textScaler: TextScaler.linear(text)),
          child: child!,
        ),
        home: w,
      ),
    );
    await t.runAsync(() async {
      for (final e in find.byType(Image).evaluate()) {
        await precacheImage((e.widget as Image).image, e);
      }
    });
    await t.pump(const Duration(milliseconds: 400));
    if (shots && shot != null) await expectLater(find.byType(MaterialApp), matchesGoldenFile('../build/shots/$shot.png'));
  }

  test('QR parsing accepts ours and rejects everything else', () {
    final c = PairCode.parse('EYL1|192.168.1.5,10.0.0.2|47810|pc|$fp|tok|Faris%20PC')!;
    expect((c.name, c.hosts.length, c.port), ('Faris PC', 2, 47810));
    for (final bad in [
      null,
      '',
      'https://example.com',
      'EYL1|x|1|a|b|c|d',
      'EYL1|evil.com|47810|pc|$fp|tok|n',
      'EYL1|1.2.3.4|99999|pc|$fp|tok|n',
      'EYL1|1.2.3.4|47810|pc|short|tok|n',
    ]) {
      expect(PairCode.parse(bad), isNull, reason: '$bad');
    }
    expect(PairCode.parse('EYL1|1.2.3.4|47810|pc|$fp|tok|%E0%A4%A')!.name, 'My PC');
  });

  test('memory keeps PCs, newest first, and skips damaged entries', () async {
    SharedPreferences.setMockInitialValues({
      'pcs': ['{broken'],
    });
    final m = await Memory.open();
    expect(m.pcs, isEmpty);
    m
      ..remember(mkPc('a', 'A'))
      ..remember(mkPc('b', 'B'))
      ..remember(mkPc('a', 'A2'));
    final again = await Memory.open();
    expect(again.pcs.map((p) => p.name), ['A2', 'B']);
    expect(again.phoneId, m.phoneId);
  });

  testWidgets('first launch', (t) async {
    final m = await memory();
    await show(
      t,
      Home(memory: m, link: FakeLink(m)),
      shot: 'home',
    );
    expect(find.text('Scan QR code'), findsOneWidget);
    expect(find.textContaining('@farixdev', findRichText: true), findsOneWidget);
  });

  testWidgets('paired phone goes straight to its PC; leaving disconnects', (t) async {
    final m = await memory([mkPc('a', 'Faris PC'), mkPc('b', 'Office laptop with a very long name indeed')]);
    final l = FakeLink(m);
    await show(t, Home(memory: m, link: l));
    l.show(Phase.connecting);
    await t.pump(const Duration(milliseconds: 400));
    expect(find.text('Looking for Faris PC'), findsOneWidget);
    await t.tap(find.text('Back'));
    await t.pump();
    await t.pump(const Duration(seconds: 1));
    expect(l.stops, 1);
    expect(find.text('Your PCs'), findsOneWidget);
    if (shots) await expectLater(find.byType(MaterialApp), matchesGoldenFile('../build/shots/pcs.png'));
  });

  testWidgets('every state has words and a way forward', (t) async {
    final m = await memory([mkPc('a', 'Faris PC')]);
    final l = FakeLink(m)..pc = m.pcs.first;
    await show(t, Live(link: l, onScan: () async {}));
    for (final (p, e, button) in [
      (Phase.standby, null, 'Use this phone'),
      (Phase.paused, null, 'Resume'),
      (Phase.retrying, const LinkError('Cannot find your PC.', 'Open Eyelend on the PC.'), 'Try now'),
      (Phase.failed, const LinkError('Eyelend needs your camera.', 'Open settings.'), 'Try again'),
    ]) {
      l.show(p, e);
      await t.pump(const Duration(milliseconds: 100));
      expect(find.text(button), findsOneWidget, reason: '$p');
      if (e != null) expect(find.text(e.title), findsOneWidget);
    }
    m.forget('a');
    l.show(Phase.failed, deniedError('removed'));
    await t.pump(const Duration(milliseconds: 100));
    expect(find.text('Scan again'), findsOneWidget);
    if (shots) await expectLater(find.byType(MaterialApp), matchesGoldenFile('../build/shots/removed.png'));
  });

  testWidgets('live controls fit a wide screen', (t) async {
    final m = await memory([mkPc('a', 'Faris PC')]);
    final l = FakeLink(m)..pc = m.pcs.first;
    l.hasTorch = true;
    l.phase = Phase.live;
    await show(
      t,
      Live(link: l, onScan: () async {}),
      size: const Size(740, 360),
      shot: 'live',
    );
    for (final b in ['Switch', 'Light', 'Tall', 'Dim', 'Pause', 'Stop']) {
      expect(find.text(b), findsOneWidget);
    }
    await t.tap(find.text('Dim'));
    await t.pump();
    expect(find.textContaining('Still filming'), findsOneWidget);
  });

  testWidgets('nothing overflows on a small phone with large text', (t) async {
    final m = await memory(), l = FakeLink(m);
    const small = Size(320, 568);
    await show(
      t,
      Home(memory: m, link: l),
      size: small,
      text: 1.5,
    );
    await show(t, const Help(), size: small, text: 1.5);
    await show(t, ScanProblem(denied: true, onRetry: () {}), size: small, text: 1.3);
    l.phase = Phase.live;
    l.hasTorch = true;
    await show(
      t,
      Live(link: l, onScan: () async {}),
      size: const Size(568, 320),
      text: 1.3,
    );
  });

  testWidgets('help', (t) async => show(t, const Help(), shot: 'help'));
}
