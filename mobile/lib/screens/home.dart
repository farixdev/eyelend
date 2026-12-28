import 'package:flutter/material.dart';

import '../link.dart';
import '../pc.dart';
import '../theme.dart';
import 'help.dart';
import 'live.dart';
import 'scan.dart';

class Home extends StatefulWidget {
  const Home({super.key, required this.memory, required this.link});
  final Memory memory;
  final Link link;
  @override
  State<Home> createState() => _HomeState();
}

class _HomeState extends State<Home> {
  @override
  void initState() {
    super.initState();
    // Paired before? Go straight to the last PC.
    if (widget.memory.pcs.isNotEmpty) {
      WidgetsBinding.instance.addPostFrameCallback((_) => _open(() => widget.link.connect(widget.memory.pcs.first)));
    }
  }

  Future<void> _open(Future<void> Function() start) async {
    start();
    await Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => Live(link: widget.link, onScan: _scan),
      ),
    );
    if (mounted) setState(() {});
  }

  Future<void> _scan() async {
    final code = await Navigator.of(context).push<PairCode>(MaterialPageRoute(builder: (_) => const Scan()));
    if (code != null && mounted) await _open(() => widget.link.pair(code));
  }

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme, pcs = widget.memory.pcs;
    return Scaffold(
      body: SafeArea(
        child: LayoutBuilder(
          builder: (context, box) => SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(24, 16, 24, 8),
            child: ConstrainedBox(
              constraints: BoxConstraints(minHeight: box.maxHeight - 24),
              child: IntrinsicHeight(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Row(
                      children: [
                        Image.asset('assets/mark.png', width: 30, height: 30, excludeFromSemantics: true),
                        const SizedBox(width: 10),
                        Expanded(
                          child: Text('Eyelend', style: t.titleLarge, overflow: TextOverflow.ellipsis),
                        ),
                        TextButton(
                          onPressed: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const Help())),
                          child: const Text('How it works'),
                        ),
                      ],
                    ),
                    const SizedBox(height: 32),
                    if (pcs.isEmpty) ...[
                      const Spacer(),
                      Center(child: Image.asset('assets/mark.png', width: 148, height: 148, excludeFromSemantics: true)),
                      const Spacer(),
                      Text('Lend your PC this phone’s eye', style: t.headlineLarge),
                      const SizedBox(height: 14),
                      Text('Open Eyelend on your PC, then scan the code it shows. Both need the same Wi-Fi. You only scan once.', style: t.bodyLarge?.copyWith(color: mist)),
                    ] else ...[
                      Text('Your PCs', style: t.headlineLarge),
                      const SizedBox(height: 16),
                      for (final pc in pcs) _PcTile(pc: pc, onOpen: () => _open(() => widget.link.connect(pc)), onForget: () => setState(() => widget.memory.forget(pc.id))),
                      const Spacer(),
                    ],
                    const SizedBox(height: 24),
                    FilledButton(onPressed: _scan, child: const Text('Scan QR code')),
                    const SizedBox(height: 8),
                    const Center(child: MadeBy()),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _PcTile extends StatelessWidget {
  const _PcTile({required this.pc, required this.onOpen, required this.onForget});
  final Pc pc;
  final VoidCallback onOpen, onForget;

  Future<void> _ask(BuildContext context) async {
    final yes = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: Text('Forget ${pc.name}?'),
        content: const Text('You will need to scan its QR code to use it again.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(c), child: const Text('Keep')),
          TextButton(onPressed: () => Navigator.pop(c, true), child: const Text('Forget')),
        ],
      ),
    );
    if (yes == true) onForget();
  }

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(bottom: 10),
    child: Material(
      color: ink2,
      borderRadius: BorderRadius.circular(14),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onOpen,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(18, 10, 6, 10),
          child: Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(pc.name, style: Theme.of(context).textTheme.titleMedium, overflow: TextOverflow.ellipsis),
                    const Text('Tap to connect', style: TextStyle(color: sun, fontSize: 14)),
                  ],
                ),
              ),
              TextButton(
                onPressed: () => _ask(context),
                child: const Text('Forget', style: TextStyle(color: mist)),
              ),
            ],
          ),
        ),
      ),
    ),
  );
}
