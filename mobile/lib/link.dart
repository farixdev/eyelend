import 'dart:async';
import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:flutter_webrtc/flutter_webrtc.dart';

import 'pc.dart';
import 'pc_socket.dart';

enum Phase { idle, connecting, starting, live, standby, paused, retrying, failed }

/// Owns the connection to one PC and the camera feeding it.
class Link extends ChangeNotifier {
  Link(this.memory, {this.phoneName = 'Phone'});
  final Memory memory;
  final String phoneName;

  Phase phase = Phase.idle;
  Pc? pc;
  LinkError? error;
  String? standbyFor;
  bool torch = false, hasTorch = false;
  double zoom = 1;
  static const maxZoom = 5.0;
  int height = 1080, fps = 30;
  RTCVideoRenderer? preview;

  PcSocket? _socket;
  RTCPeerConnection? _peer;
  RTCRtpSender? _sender;
  MediaStream? _stream;
  final _earlyIce = <RTCIceCandidate>[];

  /// Stays set through reconnects: filming only resumes when the person says so.
  bool _paused = false;
  int _gen = 0; // the same, for one attempt at starting video
  int _run = 0; // bumping this cancels whatever is in flight
  Future<void> _camQueue = Future.value();
  Completer<void>? _wake;

  bool get front => memory.front;
  bool get active => phase != Phase.idle && phase != Phase.failed;
  void _set(Phase p, [LinkError? e]) {
    phase = p;
    error = e;
    notifyListeners();
  }

  /// First-time pairing from a scanned code, then straight into streaming.
  Future<void> pair(PairCode code) async {
    final run = await _reset();
    pc = Pc(id: code.pcId, name: code.name, hosts: code.hosts, port: code.port, fingerprint: code.fingerprint, secret: '');
    _set(Phase.connecting);
    try {
      final s = await PcSocket.connect(code.hosts, code.port, code.fingerprint, discoverId: code.pcId);
      if (run != _run) return unawaited(s.close());
      final reply = s.messages.firstWhere((m) => m['t'] == 'paired' || m['t'] == 'denied').timeout(const Duration(seconds: 6));
      final loop = _serve(run, s); // subscribe before asking
      loop.ignore(); // a refusal is reported through [reply]
      s.send({'t': 'pair', 'token': code.token, 'id': memory.phoneId, 'name': phoneName});
      final m = await reply;
      if (run != _run) return;
      if (m['t'] == 'denied') throw deniedError(m['reason']);
      final known = pc = Pc(
        id: code.pcId,
        name: '${m['pcName'] ?? code.name}',
        hosts: _hostsFirst(s.host, code.hosts),
        port: s.port,
        fingerprint: code.fingerprint,
        secret: '${m['secret']}',
      );
      memory.remember(known);
      notifyListeners();
      await loop;
      if (run == _run) await _keepTrying(run, known);
    } catch (e) {
      if (run != _run) return;
      await _drop();
      if (e is LinkError && !e.retry && pc!.secret.isNotEmpty) memory.forget(code.pcId);
      _set(Phase.failed, e is LinkError ? e : const LinkError('Pairing did not finish.', 'Check that both are on the same Wi-Fi, then scan again.'));
    }
  }

  /// Connects to a known PC and stays connected until [stop].
  Future<void> connect(Pc target) async {
    final run = await _reset();
    pc = target;
    await _keepTrying(run, target);
  }

  Future<void> _keepTrying(int run, Pc target) async {
    var wait = 1;
    while (run == _run) {
      if (phase != Phase.retrying) _set(Phase.connecting);
      try {
        final s = await PcSocket.connect(target.hosts, target.port, target.fingerprint, discoverId: target.id);
        if (run != _run) return unawaited(s.close());
        target
          ..hosts = _hostsFirst(s.host, target.hosts)
          ..port = s.port;
        memory.remember(target);
        wait = 1;
        final loop = _serve(run, s);
        s.send({'t': 'hello', 'id': memory.phoneId, 'secret': target.secret, 'name': phoneName});
        await loop;
        if (run != _run) return;
        _set(Phase.retrying, const LinkError('Lost the connection to your PC.', 'Reconnecting…'));
      } on LinkError catch (e) {
        if (run != _run) return;
        await _drop();
        if (!e.retry) {
          memory.forget(target.id);
          return _set(Phase.failed, e);
        }
        _set(Phase.retrying, e);
      } catch (_) {
        if (run != _run) return;
        _set(Phase.retrying, const LinkError('Cannot reach your PC.', 'Trying again…'));
      }
      _wake = Completer();
      await Future.any([_wake!.future, Future.delayed(Duration(seconds: wait))]);
      if (wait < 5) wait++;
    }
  }

  /// Skips the wait before the next attempt.
  void retryNow() {
    if (_wake?.isCompleted == false) _wake!.complete();
  }

  static List<String> _hostsFirst(String h, List<String> all) => [h, ...all.where((x) => x != h)].take(5).toList();

  // Handles messages until the socket closes. Throws only for a refusal.
  Future<void> _serve(int run, PcSocket s) async {
    _socket = s;
    LinkError? refused;
    await for (final m in s.messages) {
      if (run != _run) break;
      switch (m['t']) {
        case 'welcome':
          pc?.name = '${m['pcName'] ?? pc?.name}';
          notifyListeners();
        case 'denied':
          refused = deniedError(m['reason']);
        case 'go':
          _settings(m['settings']);
          unawaited(_startVideo(run));
        case 'standby':
          standbyFor = '${m['by'] ?? 'another phone'}';
          await _stopVideo();
          _set(Phase.standby);
        case 'answer':
          await _answer('${m['sdp']}');
        case 'ice':
          final c = m['c'];
          if (c is Map) await _ice(RTCIceCandidate(c['candidate'], c['sdpMid'], c['sdpMLineIndex']));
        case 'cmd':
          _command('${m['op']}', m['v']);
      }
    }
    if (run != _run) return;
    await _drop();
    if (refused != null) throw refused;
  }

  void _settings(Object? s) {
    if (s is! Map) return;
    height = s['h'] == 720 ? 720 : 1080;
    fps = s['fps'] == 60 ? 60 : 30;
  }

  void _command(String op, Object? v) {
    switch (op) {
      case 'flip':
        flip();
      case 'torch':
        setTorch(v == true);
      case 'zoom':
        if (v is num) setZoom(v.toDouble());
      case 'quality':
        _settings(v);
        _reopen();
    }
  }

  // ---- video

  // One start at a time; a newer request replaces any that is still waiting.
  Future<void> _startVideo(int run) {
    final gen = ++_gen;
    return _camQueue = _camQueue.then((_) => _start(run, gen)).catchError((_) {});
  }

  Future<void> _start(int run, int gen) async {
    bool stale() => run != _run || gen != _gen;
    if (stale()) return;
    if (_paused) {
      _set(Phase.paused);
      return _report();
    }
    _set(Phase.starting);
    try {
      await _closePeer();
      final track = await _openCamera(run);
      if (track == null || stale() || _paused) return await _closeCamera();
      final p = await createPeerConnection({'iceServers': <Map<String, dynamic>>[], 'sdpSemantics': 'unified-plan', 'bundlePolicy': 'max-bundle'});
      if (stale()) {
        await p.dispose();
        return;
      }
      _peer = p;
      // The PC needs the offer first, so hold candidates until it is sent.
      List<RTCIceCandidate>? held = [];
      void sendIce(RTCIceCandidate c) => _socket?.send({'t': 'ice', 'c': c.toMap()});
      p.onIceCandidate = (c) => held == null ? sendIce(c) : held.add(c);
      p.onConnectionState = (st) {
        if (p != _peer) return;
        if (st == RTCPeerConnectionState.RTCPeerConnectionStateConnected) {
          _set(Phase.live);
          _report();
        }
      };
      final t = await p.addTransceiver(
        track: track,
        kind: RTCRtpMediaType.RTCRtpMediaTypeVideo,
        init: RTCRtpTransceiverInit(
          direction: TransceiverDirection.SendOnly,
          streams: [_stream!],
          sendEncodings: [RTCRtpEncoding(maxBitrate: _bitrate, maxFramerate: fps)],
        ),
      );
      _sender = t.sender;
      // H.264 uses the phone's video chip, so it stays sharp and runs cooler.
      try {
        final codecs = (await getRtpSenderCapabilities('video')).codecs ?? [];
        bool h264(RTCRtpCodecCapability c) => c.mimeType.toLowerCase() == 'video/h264';
        if (codecs.any(h264)) await t.setCodecPreferences([...codecs.where(h264), ...codecs.where((c) => !h264(c))]);
      } catch (_) {
        /* the default order works too */
      }
      await _tune();
      final offer = await p.createOffer({});
      await p.setLocalDescription(offer);
      if (stale() || p != _peer) return;
      _socket?.send({'t': 'offer', 'sdp': offer.sdp});
      final early = held;
      held = null;
      early.forEach(sendIce);
      _report();
    } catch (e) {
      if (stale()) return;
      await _stopVideo();
      final err = _cameraError(e);
      _socket?.send({'t': 'state', 'error': '${err.title} ${err.help}'});
      _run++; // stop the reconnect loop; the person has to act first
      await _drop();
      _set(Phase.failed, err);
    }
  }

  static LinkError _cameraError(Object e) {
    final s = '$e'.toLowerCase();
    if (s.contains('permission') || s.contains('notallowed') || s.contains('denied')) {
      return const LinkError('Eyelend needs your camera.', 'Open your phone settings, choose Eyelend, then allow Camera.');
    }
    return const LinkError('Your phone camera did not start.', 'Close other apps that use the camera, then try again.');
  }

  int get _bitrate => (height == 720 ? 8000000 : 16000000) * (fps == 60 ? 3 : 2) ~/ 2;

  Future<void> _tune() async {
    final s = _sender;
    if (s == null) return;
    try {
      final p = s.parameters;
      p.degradationPreference = RTCDegradationPreference.MAINTAIN_RESOLUTION;
      for (final e in p.encodings ?? <RTCRtpEncoding>[]) {
        e
          ..maxBitrate = _bitrate
          ..maxFramerate = fps;
      }
      await s.setParameters(p);
    } catch (_) {
      /* defaults still work */
    }
  }

  Future<MediaStreamTrack?> _openCamera(int run) async {
    await _closeCamera();
    Object? last;
    // The QR scanner or another app may need a moment to let go of the camera.
    for (var i = 0; i < 4; i++) {
      if (run != _run) return null;
      try {
        final s = await navigator.mediaDevices.getUserMedia({
          'audio': false,
          'video': {'facingMode': front ? 'user' : 'environment', 'width': height * 16 ~/ 9, 'height': height, 'frameRate': fps},
        });
        if (run != _run) {
          await _dispose(s);
          return null;
        }
        _stream = s;
        final t = s.getVideoTracks().first;
        torch = false;
        zoom = 1;
        try {
          hasTorch = !front && await t.hasTorch();
        } catch (_) {
          hasTorch = false;
        }
        final r = preview ?? RTCVideoRenderer();
        if (preview == null) await r.initialize();
        r.srcObject = s;
        preview = r;
        notifyListeners();
        return t;
      } catch (e) {
        last = e;
        if (_cameraError(e).title.contains('needs')) break;
        await Future.delayed(Duration(milliseconds: 300 * (i + 1)));
      }
    }
    throw last ?? StateError('camera');
  }

  // Changes camera or quality without dropping the connection.
  Future<void> _reopen() => _camQueue = _camQueue.then((_) async {
    final run = _run;
    if (_sender == null || (phase != Phase.live && phase != Phase.starting)) return;
    try {
      final t = await _openCamera(run);
      if (t == null) return;
      await _sender?.replaceTrack(t);
      await _tune();
      _report();
      notifyListeners();
    } catch (_) {
      if (run == _run && !_paused) unawaited(_startVideo(run));
    }
  });

  Future<void> flip() {
    memory.front = !memory.front;
    return _reopen();
  }

  Future<void> setTorch(bool on) async {
    if (!hasTorch) return;
    try {
      await _stream?.getVideoTracks().first.setTorch(on);
      torch = on;
    } catch (_) {
      hasTorch = false;
    }
    _report();
    notifyListeners();
  }

  bool _zooming = false;
  Future<void> setZoom(double z) async {
    zoom = z.clamp(1, maxZoom);
    notifyListeners();
    if (_zooming) return;
    _zooming = true;
    try {
      double sent;
      do {
        sent = zoom;
        final t = _stream?.getVideoTracks().firstOrNull;
        if (t != null) await Helper.setZoom(t, sent);
      } while (sent != zoom);
    } catch (_) {
    } finally {
      _zooming = false;
    }
    _report();
  }

  Future<void> pause() async {
    if (phase != Phase.live && phase != Phase.starting) return;
    _paused = true;
    _set(Phase.paused);
    _report();
    await _stopVideo();
  }

  Future<void> resume() async {
    if (!_paused) return;
    _paused = false;
    await _startVideo(_run);
  }

  void claim() => _socket?.send({'t': 'claim'});

  void _report() => _socket?.send({
    't': 'state',
    'facing': front ? 'front' : 'back',
    'hasTorch': hasTorch,
    'torch': torch,
    'zoom': zoom,
    'maxZoom': maxZoom,
    'paused': _paused,
    'os': Platform.operatingSystem,
  });

  Future<void> _answer(String sdp) async {
    final p = _peer;
    if (p == null) return;
    try {
      await p.setRemoteDescription(RTCSessionDescription(sdp, 'answer'));
      for (final c in _earlyIce) {
        await p.addCandidate(c);
      }
      _earlyIce.clear();
      _answered = true;
    } catch (_) {
      /* a newer offer replaced this one */
    }
  }

  bool _answered = false;
  Future<void> _ice(RTCIceCandidate c) async {
    if (!_answered) return _earlyIce.add(c);
    try {
      await _peer?.addCandidate(c);
    } catch (_) {}
  }

  // ---- teardown

  static Future<void> _dispose(MediaStream s) async {
    for (final t in s.getTracks()) {
      try {
        await t.stop();
      } catch (_) {}
    }
    try {
      await s.dispose();
    } catch (_) {}
  }

  Future<void> _closeCamera() async {
    final s = _stream;
    _stream = null;
    preview?.srcObject = null;
    if (s != null) await _dispose(s);
  }

  Future<void> _closePeer() async {
    final p = _peer;
    _peer = null;
    _sender = null;
    _answered = false;
    _earlyIce.clear();
    try {
      await p?.dispose();
    } catch (_) {}
  }

  Future<void> _stopVideo() async {
    _gen++;
    await _closePeer();
    await _closeCamera();
    torch = false;
  }

  Future<void> _drop() async {
    final s = _socket;
    _socket = null;
    await _stopVideo();
    await s?.close();
  }

  Future<int> _reset() async {
    final run = ++_run;
    _paused = false;
    retryNow();
    _socket?.send({'t': 'bye'});
    await _drop();
    return run;
  }

  Future<void> stop() async {
    await _reset();
    _set(Phase.idle);
  }

  void clearError() => _set(Phase.idle);

  @override
  void dispose() {
    _run++;
    _drop();
    preview?.dispose();
    super.dispose();
  }
}
