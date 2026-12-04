import 'package:flutter/material.dart';

import '../models/deal.dart';
import '../services/app_state.dart';
import '../theme.dart';
import '../widgets/deal_card.dart';
import 'results_view.dart';
import 'switch_flow_screen.dart';

/// Saved deals — stored locally (SharedPreferences). Tapping Switch opens
/// the switch flow with a default journey summary for the saved deal.
class SavedScreen extends StatelessWidget {
  final AppState appState;
  const SavedScreen({super.key, required this.appState});

  @override
  Widget build(BuildContext context) {
    return AnimatedBuilder(
      animation: appState,
      builder: (context, _) {
        final saved = appState.savedDeals;
        if (saved.isEmpty) {
          return const Center(
            child: Padding(
              padding: EdgeInsets.all(32),
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Icon(Icons.bookmark_border, size: 56, color: AppColors.muted),
                  SizedBox(height: 12),
                  Text(
                    'No saved deals yet',
                    style: TextStyle(fontSize: 17, fontWeight: FontWeight.w800, color: AppColors.navy),
                  ),
                  SizedBox(height: 6),
                  Text(
                    'Tap the bookmark icon on any tariff in your results to save it here.',
                    textAlign: TextAlign.center,
                    style: TextStyle(color: AppColors.muted, height: 1.5),
                  ),
                ],
              ),
            ),
          );
        }
        return ListView.builder(
          padding: const EdgeInsets.all(20),
          itemCount: saved.length,
          itemBuilder: (context, i) {
            final deal = saved[i];
            return DealCard(
              deal: deal,
              saved: true,
              onToggleSaved: () => appState.toggleSaved(deal),
              onSwitch: () => _switchSaved(context, deal),
            );
          },
        );
      },
    );
  }

  void _switchSaved(BuildContext context, Deal deal) {
    Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => SwitchFlowScreen(
          deal: deal,
          summary: const JourneySummary(
            postcode: 'SW1A 1AA',
            address: '',
            isBusiness: false,
            fuelType: 'both',
            elecSupplier: '',
            gasSupplier: '',
            paymentMethod: 'monthly-direct-debit',
            elecKwh: 2900,
            gasKwh: 11500,
            email: '',
          ),
          comparison: ComparisonResult(deals: [deal], isDemo: true),
          appState: appState,
        ),
      ),
    );
  }
}
