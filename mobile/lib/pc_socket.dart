import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:crypto/crypto.dart';

const discoveryPort = 47809;

/// A failure with words a person can act on.
class LinkError implements Exception {
  const LinkError(this.title, this.help, {this.retry = true});
  final String title, help;

  /// False when trying again cannot help, for example after being removed.
  final bool retry;
  @override
  String toString() => '$title $help';
}

const _denied = {
  'expired': LinkError('That code has expired.', 'Scan the code that is on your PC screen now.', retry: false),
  'unknown': LinkError('This PC no longer knows your phone.', 'Scan its QR code again to pair.', retry: false),
  'removed': LinkError('This phone was removed on your PC.', 'Scan the QR code again if you want to use it.', retry: false),
};
LinkError deniedError(Object? reason) => _denied[reason] ?? const LinkError('The PC refused the connection.', 'Update Eyelend on both devices, then scan again.', retry: false);

/// Encrypted control channel to the PC. The PC's certificate must match the
/// fingerprint from the QR code, so nobody else on the Wi-Fi can pose as it.
class PcSocket {
  PcSocket._(this._ws, this.host, this.port);
  final WebSocket _ws;
  final String host;
  final int port;

  late final Stream<Map<String, dynamic>> messages = _ws
      .map<Map<String, dynamic>>((m) {
        try {
          final j = jsonDecode(m as String);
          return j is Map<String, dynamic> ? j : const {};
        } catch (_) {
          return const {};
        }
      })
      .where((m) => m['t'] is String)
      .asBroadcastStream();

  void send(Map<String, dynamic> m) {
    if (_ws.readyState == WebSocket.open) _ws.add(jsonEncode(m));
  }

  Future<void> close() async {
    try {
      await _ws.close().timeout(const Duration(seconds: 1));
    } catch (_) {}
  }

  static Future<PcSocket> _open(String host, int port, String fingerprint) async {
    final client = HttpClient(context: SecurityContext(withTrustedRoots: false))
      ..connectionTimeout = const Duration(seconds: 4)
      ..findProxy = ((_) => 'DIRECT')
      ..badCertificateCallback = (cert, _, _) => base64Url.encode(sha256.convert(cert.der).bytes).replaceAll('=', '') == fingerprint;
    try {
      final ws = await WebSocket.connect('wss://$host:$port/v1', customClient: client).timeout(const Duration(seconds: 5));
      ws.pingInterval = const Duration(seconds: 3);
      return PcSocket._(ws, host, port);
    } catch (_) {
      client.close(force: true);
      rethrow;
    }
  }

  /// Tries every known address at once and keeps the first that answers.
  static Future<PcSocket> connect(Iterable<String> hosts, int port, String fingerprint, {String? discoverId}) async {
    final done = Completer<PcSocket>();
    var left = 0;
    final tried = <String>{};
    void attempt(String h, int p) {
      if (done.isCompleted || !tried.add('$h:$p')) return;
      left++;
      _open(h, p, fingerprint)
          .then((s) {
            if (done.isCompleted) {
              s.close();
            } else {
              done.complete(s);
            }
          }, onError: (_) {})
          .whenComplete(() {
            if (--left == 0 && !done.isCompleted) {
              done.completeError(const LinkError('Cannot find your PC.', 'Open Eyelend on the PC and use the same Wi-Fi on both. Guest Wi-Fi often blocks this.'));
            }
          });
    }

    left++; // hold the door open while discovery runs
    for (final h in hosts) {
      attempt(h, port);
    }
    if (discoverId != null) {
      await for (final (h, p) in discover(discoverId)) {
        attempt(h, p);
      }
    }
    if (--left == 0 && !done.isCompleted) {
      done.completeError(const LinkError('Cannot find your PC.', 'Open Eyelend on the PC and use the same Wi-Fi on both. Guest Wi-Fi often blocks this.'));
    }
    return done.future;
  }

  /// Asks the local network where a PC is now, in case its address changed.
  static Stream<(String, int)> discover(String pcId, {int port = discoveryPort, List<String>? targets}) async* {
    RawDatagramSocket? s;
    try {
      s = await RawDatagramSocket.bind(InternetAddress.anyIPv4, 0);
      s.broadcastEnabled = true;
      final to = <String>{'255.255.255.255', ...?targets};
      for (final i in await NetworkInterface.list(type: InternetAddressType.IPv4)) {
        for (final a in i.addresses) {
          to.add('${a.address.substring(0, a.address.lastIndexOf('.'))}.255');
        }
      }
      final ask = utf8.encode(jsonEncode({'eyelend': 1, 'find': pcId}));
      void shout() {
        for (final t in to) {
          try {
            s!.send(ask, InternetAddress(t), port);
          } catch (_) {}
        }
      }

      shout();
      final again = Timer(const Duration(milliseconds: 500), shout);
      try {
        await for (final e in s.timeout(const Duration(milliseconds: 1500), onTimeout: (sink) => sink.close())) {
          if (e != RawSocketEvent.read) continue;
          final d = s.receive();
          if (d == null) continue;
          try {
            final j = jsonDecode(utf8.decode(d.data));
            if (j['eyelend'] == 1 && j['id'] == pcId && j['port'] is int) {
              yield (d.address.address, j['port'] as int);
              return;
            }
          } catch (_) {}
        }
      } finally {
        again.cancel();
      }
    } catch (_) {
      // Discovery is a bonus. The saved addresses are still tried.
    } finally {
      s?.close();
    }
  }
}
