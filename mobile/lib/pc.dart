import 'dart:convert';
import 'dart:math';

import 'package:shared_preferences/shared_preferences.dart';

String randomId([int bytes = 12]) {
  final r = Random.secure();
  return base64Url.encode(List.generate(bytes, (_) => r.nextInt(256))).replaceAll('=', '');
}

/// What the QR code on the PC says.
class PairCode {
  const PairCode(this.hosts, this.port, this.pcId, this.fingerprint, this.token, this.name);
  final List<String> hosts;
  final int port;
  final String pcId, fingerprint, token, name;

  static final _ip = RegExp(r'^\d{1,3}(\.\d{1,3}){3}$');

  /// Returns null when the code is not an Eyelend code.
  static PairCode? parse(String? raw) {
    final p = (raw ?? '').trim().split('|');
    if (p.length != 7 || p[0] != 'EYL1') return null;
    final hosts = p[1].split(',').where(_ip.hasMatch).toList();
    final port = int.tryParse(p[2]) ?? 0;
    if (hosts.isEmpty || port < 1 || port > 65535 || p[3].isEmpty || p[4].length != 43 || p[5].isEmpty) return null;
    String name;
    try {
      name = Uri.decodeComponent(p[6]);
    } catch (_) {
      name = 'My PC';
    }
    return PairCode(hosts, port, p[3], p[4], p[5], name.isEmpty ? 'My PC' : name);
  }
}

/// A computer this phone has been paired with.
class Pc {
  Pc({required this.id, required this.name, required this.hosts, required this.port, required this.fingerprint, required this.secret});
  final String id, fingerprint, secret;
  String name;
  List<String> hosts;
  int port;

  Map<String, dynamic> toJson() => {'id': id, 'name': name, 'hosts': hosts, 'port': port, 'fp': fingerprint, 'secret': secret};
  static Pc fromJson(Map<String, dynamic> j) => Pc(id: j['id'], name: j['name'], hosts: List<String>.from(j['hosts']), port: j['port'], fingerprint: j['fp'], secret: j['secret']);
}

/// Everything the app remembers. It stays on the phone.
class Memory {
  Memory(this._p) {
    for (final s in _p.getStringList('pcs') ?? const <String>[]) {
      try {
        pcs.add(Pc.fromJson(jsonDecode(s)));
      } catch (_) {
        /* skip a damaged entry */
      }
    }
    var id = _p.getString('phoneId');
    if (id == null) _p.setString('phoneId', id = randomId());
    phoneId = id;
  }
  static Future<Memory> open() async => Memory(await SharedPreferences.getInstance());
  final SharedPreferences _p;

  /// Most recently used first.
  final List<Pc> pcs = [];
  late final String phoneId;

  bool get front => _p.getBool('front') ?? false;
  set front(bool v) => _p.setBool('front', v);
  bool get portrait => _p.getBool('portrait') ?? false;
  set portrait(bool v) => _p.setBool('portrait', v);

  void remember(Pc pc) {
    pcs
      ..removeWhere((x) => x.id == pc.id)
      ..insert(0, pc);
    _save();
  }

  void forget(String id) {
    pcs.removeWhere((x) => x.id == id);
    _save();
  }

  void _save() => _p.setStringList('pcs', [for (final p in pcs) jsonEncode(p)]);
}
