import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:mobile_scanner/mobile_scanner.dart';

import '../pc.dart';
import '../theme.dart';

class Scan extends StatefulWidget {
  const Scan({super.key});
  @override
  State<Scan> createState() => _ScanState();
}

class _ScanState extends State<Scan> {
  final _camera = MobileScannerController(formats: const [BarcodeFormat.qrCode], detectionSpeed: DetectionSpeed.normal);
  bool _done = false, _wrong = false;

  Future<void> _found(BarcodeCapture c) async {
    if (_done) return;
    final code = c.barcodes.map((b) => PairCode.parse(b.rawValue)).nonNulls.firstOrNull;
    if (code == null) {
      if (!_wrong && c.barcodes.isNotEmpty) setState(() => _wrong = true);
      return;
    }
    _done = true;
    HapticFeedback.mediumImpact();
    // Release the camera before the live screen asks for it.
    await _camera.stop().catchError((_) {});
    if (mounted) Navigator.of(context).pop(code);
  }

  @override
  void dispose() {
    _camera.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: ink,
    body: Stack(
      fit: StackFit.expand,
      children: [
        MobileScanner(
          controller: _camera,
          onDetect: _found,
          placeholderBuilder: (_) => const ColoredBox(color: ink),
          errorBuilder: (_, e) => ScanProblem(denied: e.errorCode == MobileScannerErrorCode.permissionDenied, onRetry: () => _camera.start()),
        ),
        IgnorePointer(
          child: Center(
            child: Container(
              width: 250,
              height: 250,
              decoration: BoxDecoration(
                border: Border.all(color: sun, width: 5),
                borderRadius: const BorderRadius.only(
                  topLeft: Radius.circular(18),
                  topRight: Radius.circular(90),
                  bottomLeft: Radius.circular(90),
                  bottomRight: Radius.circular(18),
                ),
              ),
            ),
          ),
        ),
        SafeArea(
          child: Column(
            children: [
              Align(
                alignment: Alignment.centerLeft,
                child: IconButton(
                  onPressed: () => Navigator.of(context).pop(),
                  tooltip: 'Back',
                  icon: const Icon(Icons.arrow_back),
                  style: IconButton.styleFrom(backgroundColor: ink, minimumSize: const Size(48, 48)),
                ),
              ),
              const Spacer(),
              Container(
                width: double.infinity,
                margin: const EdgeInsets.all(20),
                padding: const EdgeInsets.all(18),
                decoration: BoxDecoration(color: _wrong ? sun : ink, borderRadius: BorderRadius.circular(14)),
                child: Text(
                  _wrong ? 'That is not an Eyelend code. Point at the code in the Eyelend window on your PC.' : 'Point at the code in the Eyelend window on your PC.',
                  textAlign: TextAlign.center,
                  style: TextStyle(fontSize: 16, height: 1.4, color: _wrong ? ink : Colors.white),
                ),
              ),
            ],
          ),
        ),
      ],
    ),
  );
}

class ScanProblem extends StatelessWidget {
  const ScanProblem({super.key, required this.denied, required this.onRetry});
  final bool denied;
  final VoidCallback onRetry;
  @override
  Widget build(BuildContext context) => ColoredBox(
    color: ink,
    child: SingleChildScrollView(
      padding: const EdgeInsets.fromLTRB(28, 100, 28, 28),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(denied ? 'Eyelend needs your camera' : 'The camera did not start', style: Theme.of(context).textTheme.titleLarge),
          const SizedBox(height: 8),
          Text(
            denied
                ? 'It reads the code and becomes your webcam. If no question appears, open your phone settings, choose Eyelend, then allow Camera.'
                : 'Close other apps that use the camera, then try again.',
            style: Theme.of(context).textTheme.bodyMedium,
          ),
          const SizedBox(height: 20),
          FilledButton(onPressed: onRetry, child: Text(denied ? 'Allow camera' : 'Try again')),
        ],
      ),
    ),
  );
}
