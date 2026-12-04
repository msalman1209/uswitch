import 'package:flutter/material.dart';

import '../models/deal.dart';
import '../services/app_state.dart';
import '../theme.dart';
import '../widgets/deal_card.dart';
import 'switch_flow_screen.dart';

/// Tariff results list — mirrors the website's results step (step 6):
/// count line, current-plan line, filters, sort, deal cards, demo notice.
class ResultsView extends StatefulWidget {
  final ComparisonResult result;
  final JourneySummary summary;
  final AppState appState;

  const ResultsView({
    super.key,
    required this.result,
    required this.summary,
    required this.appState,
  });

  @override
  State<ResultsView> createState() => _ResultsViewState();
}

class _ResultsViewState extends State<ResultsView> {
  bool greenOnly = false;
  bool noExitFees = false;
  bool fixedOnly = false;
  String sort = 'cost'; // cost | savings | term_desc | term_asc

  List<Deal> get visibleDeals {
    var list = List<Deal>.from(widget.result.deals);
    if (greenOnly) list = list.where((d) => d.isGreen).toList();
    if (noExitFees) list = list.where((d) => d.exitFee == 0).toList();
    if (fixedOnly) {
      list = list
          .where((d) => d.fixed || d.planName.toLowerCase().contains('fixed'))
          .toList();
    }
    switch (sort) {
      case 'savings':
        list.sort((a, b) => b.savingAnnual.compareTo(a.savingAnnual));
        break;
      case 'term_desc':
        list.sort((a, b) => (b.contractLength ?? 0).compareTo(a.contractLength ?? 0));
        break;
      case 'term_asc':
        list.sort((a, b) => (a.contractLength ?? 0).compareTo(b.contractLength ?? 0));
        break;
      case 'cost':
      default:
        list.sort((a, b) => a.costAnnual.compareTo(b.costAnnual));
    }
    return list;
  }

  @override
  Widget build(BuildContext context) {
    final deals = visibleDeals;
    final isBusiness = widget.summary.isBusiness;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        if (widget.result.isDemo)
          Container(
            width: double.infinity,
            padding: const EdgeInsets.all(12),
            margin: const EdgeInsets.only(bottom: 12),
            decoration: BoxDecoration(
              color: AppColors.amberSoft,
              borderRadius: BorderRadius.circular(12),
            ),
            child: const Row(
              children: [
                Icon(Icons.info_outline, size: 18, color: AppColors.amber),
                SizedBox(width: 8),
                Expanded(
                  child: Text(
                    'Demo tariffs — backend offline. Connect the backend to see live tariffs.',
                    style: TextStyle(fontSize: 13, color: AppColors.navy, height: 1.4),
                  ),
                ),
              ],
            ),
          ),
        Text(
          isBusiness
              ? 'Showing ${deals.length} fixed commercial tariffs compared against out-of-contract deemed rollover rates.'
              : 'Showing ${deals.length} tariffs compared against the standard Ofgem energy price cap.',
          style: const TextStyle(fontSize: 14, color: AppColors.navy, height: 1.4),
        ),
        if (widget.result.currentMonthly != null) ...[
          const SizedBox(height: 6),
          Text(
            'Your current plan: ${fmtPounds(widget.result.currentMonthly!)}/mo',
            style: const TextStyle(fontSize: 13, color: AppColors.muted),
          ),
        ],
        const SizedBox(height: 12),
        // Filters
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            FilterChip(
              label: const Text('Green only'),
              selected: greenOnly,
              onSelected: (v) => setState(() => greenOnly = v),
            ),
            FilterChip(
              label: const Text('No exit fees'),
              selected: noExitFees,
              onSelected: (v) => setState(() => noExitFees = v),
            ),
            FilterChip(
              label: const Text('Fixed only'),
              selected: fixedOnly,
              onSelected: (v) => setState(() => fixedOnly = v),
            ),
            DropdownButton<String>(
              value: sort,
              underline: const SizedBox.shrink(),
              items: const [
                DropdownMenuItem(value: 'cost', child: Text('Cheapest first')),
                DropdownMenuItem(value: 'savings', child: Text('Biggest saving')),
                DropdownMenuItem(value: 'term_desc', child: Text('Longest term')),
                DropdownMenuItem(value: 'term_asc', child: Text('Shortest term')),
              ],
              onChanged: (v) {
                if (v != null) setState(() => sort = v);
              },
            ),
          ],
        ),
        const SizedBox(height: 12),
        if (deals.isEmpty)
          const Card(
            child: Padding(
              padding: EdgeInsets.all(20),
              child: Text(
                'No live tariffs returned for this postcode and usage. Try different usage values or check the backend connection.',
                style: TextStyle(color: AppColors.muted, height: 1.5),
              ),
            ),
          )
        else
          ...deals.asMap().entries.map(
                (e) => DealCard(
                  deal: e.value,
                  isBest: e.key == 0 && sort == 'cost',
                  saved: widget.appState.isSaved(e.value),
                  onToggleSaved: () => widget.appState.toggleSaved(e.value),
                  onSwitch: () {
                    Navigator.of(context).push(
                      MaterialPageRoute(
                        builder: (_) => SwitchFlowScreen(
                          deal: e.value,
                          summary: widget.summary,
                          comparison: widget.result,
                          appState: widget.appState,
                        ),
                      ),
                    );
                  },
                ),
              ),
      ],
    );
  }
}

/// Everything the switch flow needs from the journey — mirrors the fields
/// the website's switch-submit payload sends.
class JourneySummary {
  final String postcode;
  final String address;
  final bool isBusiness;
  final String fuelType; // 'both' | 'electricity' | 'gas'
  final String elecSupplier;
  final String gasSupplier;
  final String paymentMethod;
  final int elecKwh;
  final int gasKwh;
  final String email;
  final String mpan;
  final String mprn;
  final String businessName;
  final String businessType;
  final String companyNumber;
  final String vatNumber;
  final String signatoryName;
  final String signatoryRole;
  final String contractRenewal;

  const JourneySummary({
    required this.postcode,
    required this.address,
    required this.isBusiness,
    required this.fuelType,
    required this.elecSupplier,
    required this.gasSupplier,
    required this.paymentMethod,
    required this.elecKwh,
    required this.gasKwh,
    required this.email,
    this.mpan = '',
    this.mprn = '',
    this.businessName = '',
    this.businessType = 'limited',
    this.companyNumber = '',
    this.vatNumber = '',
    this.signatoryName = '',
    this.signatoryRole = '',
    this.contractRenewal = '1to3months',
  });
}
