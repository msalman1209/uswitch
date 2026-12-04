import 'package:flutter/material.dart';

import '../services/app_state.dart';
import '../theme.dart';
import 'journey_screen.dart';

/// Home screen — mirrors the website homepage hero:
/// "Switch household bills. Save hundreds." + postcode compare box.
class HomeScreen extends StatefulWidget {
  final AppState appState;
  const HomeScreen({super.key, required this.appState});

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  final _postcodeController = TextEditingController();
  String _activeTab = 'Energy';

  @override
  void dispose() {
    _postcodeController.dispose();
    super.dispose();
  }

  void _startCompare() {
    final postcode = _postcodeController.text.trim().toUpperCase();
    if (postcode.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Please enter your postcode to compare.')),
      );
      return;
    }
    Navigator.of(context).push(
      MaterialPageRoute(builder: (_) => JourneyScreen(postcode: postcode, appState: widget.appState)),
    );
  }

  void _openPlaceholder(String name) {
    showDialog<void>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text('$name comparison'),
        content: Text(
          '$name comparison is coming soon in the app. For now, energy comparison is fully available — tap "Compare Energy" to start.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(context).pop(),
            child: const Text('OK'),
          ),
          TextButton(
            onPressed: () {
              Navigator.of(context).pop();
              Navigator.of(context).push(
                MaterialPageRoute(
                  builder: (_) => JourneyScreen(
                    postcode: _postcodeController.text.trim().isEmpty
                        ? 'SW1A 1AA'
                        : _postcodeController.text.trim().toUpperCase(),
                    appState: widget.appState,
                  ),
                ),
              );
            },
            child: const Text('Compare Energy'),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: SingleChildScrollView(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            // Hero
            Container(
              decoration: const BoxDecoration(
                gradient: LinearGradient(
                  colors: [AppColors.navy, AppColors.navyLight],
                  begin: Alignment.topLeft,
                  end: Alignment.bottomRight,
                ),
              ),
              padding: const EdgeInsets.fromLTRB(20, 28, 20, 28),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                        decoration: BoxDecoration(
                          color: AppColors.green,
                          borderRadius: BorderRadius.circular(999),
                        ),
                        child: const Text(
                          '100% FREE TO USE',
                          style: TextStyle(
                            color: Colors.white,
                            fontSize: 11,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 16),
                  const Text(
                    'Switch household bills.',
                    style: TextStyle(
                      color: Colors.white,
                      fontSize: 30,
                      fontWeight: FontWeight.w800,
                      height: 1.15,
                    ),
                  ),
                  const Text(
                    'Save hundreds.',
                    style: TextStyle(
                      color: AppColors.green,
                      fontSize: 30,
                      fontWeight: FontWeight.w800,
                      height: 1.15,
                    ),
                  ),
                  const SizedBox(height: 12),
                  const Text(
                    'Join thousands of UK businesses and homes who have saved money on Gas, Electricity, Broadband & Card Machines with NexGen Power Solutions.',
                    style: TextStyle(color: Color(0xFFCBD5E1), fontSize: 14, height: 1.5),
                  ),
                  const SizedBox(height: 20),
                  // Compare box
                  Container(
                    padding: const EdgeInsets.all(16),
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(16),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        // Tabs
                        SingleChildScrollView(
                          scrollDirection: Axis.horizontal,
                          child: Row(
                            children: ['Energy', 'Broadband', 'Mobile', 'Banking', 'Insurance']
                                .map(
                                  (t) => Padding(
                                    padding: const EdgeInsets.only(right: 6),
                                    child: ChoiceChip(
                                      label: Text(t),
                                      selected: _activeTab == t,
                                      onSelected: (_) => setState(() => _activeTab = t),
                                      selectedColor: AppColors.green,
                                      labelStyle: TextStyle(
                                        color: _activeTab == t ? Colors.white : AppColors.navy,
                                        fontWeight: FontWeight.w700,
                                      ),
                                    ),
                                  ),
                                )
                                .toList(),
                          ),
                        ),
                        const SizedBox(height: 14),
                        TextField(
                          controller: _postcodeController,
                          textCapitalization: TextCapitalization.characters,
                          decoration: const InputDecoration(
                            hintText: 'Enter your postcode (e.g. SW1A 1AA)',
                            prefixIcon: Icon(Icons.location_on_outlined),
                          ),
                          onSubmitted: (_) => _startCompare(),
                        ),
                        const SizedBox(height: 12),
                        ElevatedButton(
                          onPressed: _startCompare,
                          child: Row(
                            mainAxisAlignment: MainAxisAlignment.center,
                            children: [
                              Text('Compare $_activeTab Deals'),
                              const SizedBox(width: 8),
                              const Icon(Icons.arrow_forward, size: 18),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
            // Trust row
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 16),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.spaceAround,
                children: const [
                  _TrustItem(Icons.check_circle, '100% Free'),
                  _TrustItem(Icons.shield_outlined, 'Energy Switch\nGuarantee'),
                  _TrustItem(Icons.bolt, 'Live tariff\nsearch'),
                ],
              ),
            ),
            // Compare services
            const Padding(
              padding: EdgeInsets.fromLTRB(20, 4, 20, 8),
              child: Text(
                'Compare services',
                style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800, color: AppColors.navy),
              ),
            ),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 20),
              child: GridView.count(
                shrinkWrap: true,
                physics: const NeverScrollableScrollPhysics(),
                crossAxisCount: 2,
                mainAxisSpacing: 12,
                crossAxisSpacing: 12,
                childAspectRatio: 1.35,
                children: [
                  _ServiceCard(
                    icon: Icons.bolt,
                    title: 'Energy',
                    desc: 'Gas & electricity tariffs',
                    badge: 'Save up to £450/yr',
                    onTap: () => Navigator.of(context).push(
                      MaterialPageRoute(
                        builder: (_) => JourneyScreen(
                          postcode: _postcodeController.text.trim().isEmpty
                              ? 'SW1A 1AA'
                              : _postcodeController.text.trim().toUpperCase(),
                          appState: widget.appState,
                        ),
                      ),
                    ),
                  ),
                  _ServiceCard(
                    icon: Icons.wifi,
                    title: 'Broadband',
                    desc: 'Fibre & TV bundles',
                    badge: 'Save up to £480/yr',
                    onTap: () => _openPlaceholder('Broadband'),
                  ),
                  _ServiceCard(
                    icon: Icons.smartphone,
                    title: 'Mobile Phones',
                    desc: 'SIM-only & contracts',
                    badge: 'Save up to £300/yr',
                    onTap: () => _openPlaceholder('Mobile Phones'),
                  ),
                  _ServiceCard(
                    icon: Icons.account_balance,
                    title: 'Banking',
                    desc: 'Accounts & cards',
                    badge: 'Compare rates',
                    onTap: () => _openPlaceholder('Banking'),
                  ),
                  _ServiceCard(
                    icon: Icons.health_and_safety_outlined,
                    title: 'Insurance',
                    desc: 'Home, life & more',
                    badge: 'Compare quotes',
                    onTap: () => _openPlaceholder('Insurance'),
                  ),
                  _ServiceCard(
                    icon: Icons.point_of_sale,
                    title: 'Card Machines',
                    desc: 'For your business',
                    badge: 'Next-day payout',
                    onTap: () => _openPlaceholder('Card Machines'),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 28),
          ],
        ),
      ),
    );
  }
}

class _TrustItem extends StatelessWidget {
  final IconData icon;
  final String label;
  const _TrustItem(this.icon, this.label);

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        Icon(icon, color: AppColors.green, size: 26),
        const SizedBox(height: 6),
        Text(
          label,
          textAlign: TextAlign.center,
          style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: AppColors.navy),
        ),
      ],
    );
  }
}

class _ServiceCard extends StatelessWidget {
  final IconData icon;
  final String title;
  final String desc;
  final String badge;
  final VoidCallback onTap;

  const _ServiceCard({
    required this.icon,
    required this.title,
    required this.desc,
    required this.badge,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(16),
      child: Card(
        margin: EdgeInsets.zero,
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Icon(icon, color: AppColors.green, size: 28),
              const SizedBox(height: 8),
              Text(
                title,
                style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w800, color: AppColors.navy),
              ),
              Text(desc, style: const TextStyle(fontSize: 12, color: AppColors.muted)),
              const Spacer(),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                decoration: BoxDecoration(
                  color: AppColors.greenSoft,
                  borderRadius: BorderRadius.circular(999),
                ),
                child: Text(
                  badge,
                  style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: AppColors.greenDark),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
