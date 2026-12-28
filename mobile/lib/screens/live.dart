import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_webrtc/flutter_webrtc.dart';
import 'package:wakelock_plus/wakelock_plus.dart';

import '../link.dart';
import '../theme.dart';

class Live extends StatefulWidget {
  const Live({super.key, required this.link, required this.onScan});
  final Link link;
  final Future<void> Function() onScan;
  @override
  State<Live> createState() => _LiveState();
}

class _LiveState extends State<Live> with WidgetsBindingObserver {
  Link get link => widget.link;
  bool _dim = false, _away = false;
  double _zoomFrom = 1;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    link.addListener(_changed);
    WakelockPlus.enable().catchError((_) {});
    _orient();
  }

  void _changed() {
    if (!mounted) return;
    if (link.phase != Phase.live) _dim = false;
    _orient();
    setState(() {});
  }

  bool? _wasWide;
  // A webcam picture is wide, so the live view turns sideways by itself, even
  // when auto-rotate is off. Messages stay upright.
  void _orient() {
    final showing = link.phase == Phase.live || link.phase == Phase.starting || link.phase == Phase.paused;
    final wide = showing && !link.memory.portrait;
    if (wide == _wasWide) return;
    _wasWide = wide;
    SystemChrome.setPreferredOrientations(wide ? [DeviceOrientation.landscapeLeft, DeviceOrientation.landscapeRight] : [DeviceOrientation.portraitUp]);
    SystemChrome.setEnabledSystemUIMode(showing ? SystemUiMode.immersiveSticky : SystemUiMode.edgeToEdge);
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState s) {
    // Phones do not allow filming in the background, so let go cleanly and
    // pick up again on return.
    if (s == AppLifecycleState.paused && link.active) {
      _away = true;
      link.stop();
    } else if (s == AppLifecycleState.resumed && _away) {
      _away = false;
      final pc = link.pc;
      if (pc != null && pc.secret.isNotEmpty) link.connect(pc);
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    link.removeListener(_changed);
    WakelockPlus.disable().catchError((_) {});
    SystemChrome.setPreferredOrientations([DeviceOrientation.portraitUp]);
    SystemChrome.setEnabledSystemUIMode(SystemUiMode.edgeToEdge);
    link.stop();
    super.dispose();
  }

  void _leave() => Navigator.of(context).pop();

  @override
  Widget build(BuildContext context) {
    final p = link.phase;
    final video = link.preview != null && (p == Phase.live || p == Phase.starting);
    return Scaffold(
      backgroundColor: Colors.black,
      body: Stack(
        fit: StackFit.expand,
        children: [
          if (video)
            GestureDetector(
              onScaleStart: (_) => _zoomFrom = link.zoom,
              onScaleUpdate: (d) {
                if (d.pointerCount > 1) link.setZoom(_zoomFrom * d.scale);
              },
              child: RTCVideoView(link.preview!, mirror: link.front, objectFit: RTCVideoViewObjectFit.RTCVideoViewObjectFitContain),
            ),
          if (p == Phase.live || (p == Phase.starting && video)) _controls() else _message(),
          if (_dim)
            Semantics(
              button: true,
              label: 'Wake screen',
              child: GestureDetector(
                onTap: () => setState(() => _dim = false),
                child: const ColoredBox(
                  color: Colors.black,
                  child: Center(
                    child: Text('Still filming. Tap to wake the screen.', style: TextStyle(color: Color(0xFF6B6B6B))),
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }

  Widget _controls() => SafeArea(
    child: Padding(
      padding: const EdgeInsets.all(12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Flexible(
                child: Container(
                  padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 9),
                  decoration: BoxDecoration(color: ink.withValues(alpha: .8), borderRadius: BorderRadius.circular(10)),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Container(
                        width: 10,
                        height: 10,
                        decoration: BoxDecoration(color: link.phase == Phase.live ? sun : mist, shape: BoxShape.circle),
                      ),
                      const SizedBox(width: 9),
                      Flexible(
                        child: Text(
                          link.phase == Phase.live ? 'Live on ${link.pc?.name ?? 'your PC'}' : 'Starting…',
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(fontWeight: FontWeight.w600),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
              if (link.zoom > 1.04)
                Padding(
                  padding: const EdgeInsets.only(left: 10),
                  child: Text(
                    '${link.zoom.toStringAsFixed(1)}×',
                    style: const TextStyle(fontWeight: FontWeight.w600, shadows: [Shadow(blurRadius: 6)]),
                  ),
                ),
            ],
          ),
          const Spacer(),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              _Tool('Switch', Icons.cameraswitch_outlined, link.flip),
              if (link.hasTorch) _Tool('Light', link.torch ? Icons.flashlight_on : Icons.flashlight_off_outlined, () => link.setTorch(!link.torch), on: link.torch),
              _Tool(link.memory.portrait ? 'Wide' : 'Tall', Icons.screen_rotation_outlined, () {
                link.memory.portrait = !link.memory.portrait;
                _changed();
              }),
              _Tool('Dim', Icons.brightness_2_outlined, () => setState(() => _dim = true)),
              _Tool('Pause', Icons.pause, link.pause),
              _Tool('Stop', Icons.close, _leave),
            ],
          ),
        ],
      ),
    ),
  );

  Widget _message() {
    final t = Theme.of(context).textTheme, e = link.error, name = link.pc?.name ?? 'your PC';
    final (title, body) = switch (link.phase) {
      Phase.connecting => ('Looking for $name', 'Keep Eyelend open on the PC.'),
      Phase.starting || Phase.live => ('Starting the camera', 'One moment.'),
      Phase.standby => ('Another phone is live', '$name is showing ${link.standbyFor?.isNotEmpty == true ? link.standbyFor : 'another phone'}. You can take over at any time.'),
      Phase.paused => ('Paused', '$name sees a waiting picture until you resume.'),
      Phase.idle => ('Disconnected', 'The camera is off.'),
      Phase.retrying || Phase.failed => (e?.title ?? 'Something went wrong', e?.help ?? 'Try again.'),
    };
    final busy = link.phase == Phase.connecting || link.phase == Phase.starting || link.phase == Phase.retrying;
    final pc = link.pc, known = pc != null && link.memory.pcs.any((x) => x.id == pc.id);
    return ColoredBox(
      color: ink,
      child: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(28),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 420),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Align(alignment: Alignment.centerLeft, child: Image.asset('assets/mark.png', width: 60, height: 60, excludeFromSemantics: true)),
                  const SizedBox(height: 22),
                  Semantics(liveRegion: true, child: Text(title, style: t.titleLarge)),
                  const SizedBox(height: 8),
                  Text(body, style: t.bodyLarge?.copyWith(color: mist)),
                  const SizedBox(height: 22),
                  if (busy)
                    const Padding(
                      padding: EdgeInsets.only(bottom: 20),
                      child: LinearProgressIndicator(color: sun, backgroundColor: ink3, minHeight: 4),
                    ),
                  if (link.phase == Phase.standby) FilledButton(onPressed: link.claim, child: const Text('Use this phone')),
                  if (link.phase == Phase.paused) FilledButton(onPressed: link.resume, child: const Text('Resume')),
                  if (link.phase == Phase.retrying) FilledButton(onPressed: link.retryNow, child: const Text('Try now')),
                  if ((link.phase == Phase.failed || link.phase == Phase.idle) && known) FilledButton(onPressed: () => link.connect(pc), child: const Text('Try again')),
                  if (link.phase == Phase.failed && !known)
                    FilledButton(
                      onPressed: () {
                        _leave();
                        widget.onScan();
                      },
                      child: const Text('Scan again'),
                    ),
                  const SizedBox(height: 10),
                  OutlinedButton(onPressed: _leave, child: const Text('Back')),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _Tool extends StatelessWidget {
  const _Tool(this.label, this.icon, this.onTap, {this.on = false});
  final String label;
  final IconData icon;
  final VoidCallback onTap;
  final bool on;
  @override
  Widget build(BuildContext context) => Material(
    color: on ? sun : ink.withValues(alpha: .8),
    borderRadius: BorderRadius.circular(12),
    clipBehavior: Clip.antiAlias,
    child: InkWell(
      onTap: onTap,
      child: SizedBox(
        width: 66,
        height: 58,
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(icon, color: on ? ink : Colors.white, size: 23),
            const SizedBox(height: 2),
            Text(
              label,
              maxLines: 1,
              style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600, color: on ? ink : Colors.white),
            ),
          ],
        ),
      ),
    ),
  );
}
