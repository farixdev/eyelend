// Runs the phone's networking against the real desktop server.
import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:eyelend/pc.dart';
import 'package:eyelend/pc_socket.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  late Process node;
  late StreamIterator<String> out;
  late PairCode code;
  late int udp;

  Future<Map<String, dynamic>> line() async {
    await out.moveNext().timeout(const Duration(seconds: 10));
    return jsonDecode(out.current);
  }

  setUp(() async {
    node = await Process.start('node', ['../desktop/test/serve.js']);
    unawaited(node.stderr.transform(utf8.decoder).forEach(printOnFailure));
    out = StreamIterator(node.stdout.transform(utf8.decoder).transform(const LineSplitter()));
    final j = await line();
    code = PairCode.parse(j['code'])!;
    udp = j['udp'];
  });
  tearDown(() => node.kill());

  Future<Map<String, dynamic>> say(PcSocket s, Map<String, dynamic> m, String expect) {
    final f = s.messages.firstWhere((x) => x['t'] == expect).timeout(const Duration(seconds: 4));
    s.send(m);
    return f;
  }

  test('pairs, then reconnects with the saved secret', () async {
    expect(code.name, 'Test PC');
    final a = await PcSocket.connect(code.hosts, code.port, code.fingerprint);
    final paired = await say(a, {'t': 'pair', 'token': code.token, 'id': 'me', 'name': 'Unit phone'}, 'paired');
    await a.close();
    final b = await PcSocket.connect(['10.255.255.1', ...code.hosts], code.port, code.fingerprint); // one dead address
    await say(b, {'t': 'hello', 'id': 'me', 'secret': paired['secret']}, 'go');
    node.stdin.writeln('forget');
    expect((await b.messages.firstWhere((m) => m['t'] == 'denied'))['reason'], 'removed');
    await b.close();
  });

  test('refuses a PC whose certificate does not match the code', () async {
    final fake = 'A' * 43;
    await expectLater(PcSocket.connect(code.hosts, code.port, fake), throwsA(isA<LinkError>()));
  });

  test('used code is explained in plain words', () async {
    final a = await PcSocket.connect(code.hosts, code.port, code.fingerprint);
    await say(a, {'t': 'pair', 'token': code.token, 'id': 'me'}, 'paired');
    final b = await PcSocket.connect(code.hosts, code.port, code.fingerprint);
    final e = deniedError((await say(b, {'t': 'pair', 'token': code.token, 'id': 'you'}, 'denied'))['reason']);
    expect(e.title, 'That code has expired.');
    expect(e.retry, false);
    await a.close();
    await b.close();
  });

  test('finds a PC whose address changed', () async {
    final found = await PcSocket.discover(code.pcId, port: udp, targets: ['127.0.0.1']).toList();
    expect(found.single.$2, code.port);
    expect(await PcSocket.discover('someone-else', port: udp, targets: ['127.0.0.1']).toList(), isEmpty);
  });

  test('reports a missing PC quickly', () async {
    final w = Stopwatch()..start();
    await expectLater(PcSocket.connect(['127.0.0.1'], 9, code.fingerprint), throwsA(isA<LinkError>()));
    expect(w.elapsed.inSeconds, lessThan(7));
  });
}
