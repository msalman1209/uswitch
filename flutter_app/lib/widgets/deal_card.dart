import 'package:flutter/material.dart';

import '../models/deal.dart';
import '../theme.dart';

/// A tariff deal card — mirrors the website's results list:
/// supplier, plan, fuel + term chips, annual/monthly cost, saving,
/// exit fee, green badge, expandable rates, Switch + Save buttons.
class DealCard extends StatelessWidget {
  final Deal deal;
  final bool isBest;
  final bool saved;
  final VoidCallback onSwitch;
  final VoidCallback onToggleSaved;

  const DealCard({
    super.key,
    required this.deal,
    this.isBest = false,
    this.saved = false,
    required this.onSwitch,
    required this.onToggleSaved,
  });

  @override
  Widget build(BuildContext context) {
    return Card(
      margin: const EdgeInsets.only(bottom: 12),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        deal.supplierName,
                        style: const TextStyle(
                          fontSize: 16,
                          fontWeight: FontWeight.w800,
                          color: AppColors.navy,
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        deal.planName,
                        style: const TextStyle(fontSize: 13, color: AppColors.muted),
                      ),
                    ],
                  ),
                ),
                IconButton(
                  onPressed: onToggleSaved,
                  icon: Icon(
                    saved ? Icons.bookmark : Icons.bookmark_border,
                    color: saved ? AppColors.green : AppColors.muted,
                  ),
                  tooltip: saved ? 'Remove from saved' : 'Save this deal',
                ),
              ],
            ),
            const SizedBox(height: 10),
            Wrap(
              spacing: 6,
              runSpacing: 6,
              children: [
                if (isBest)
                  const _Chip('Cheapest', AppColors.green, Colors.white),
                _Chip(deal.termLabel, AppColors.navy, Colors.white),
                if (deal.fuel.isNotEmpty)
                  _Chip(
                    deal.fuel[0].toUpperCase() + deal.fuel.substring(1),
                    deal.fuel == 'electricity' ? AppColors.blueSoft : AppColors.amberSoft,
                    deal.fuel == 'electricity' ? AppColors.blue : AppColors.amber,
                  ),
                if (deal.isGreen) const _Chip('100% Green', AppColors.greenSoft, AppColors.greenDark),
              ],
            ),
            const SizedBox(height: 12),
            Row(
              crossAxisAlignment: CrossAxisAlignment.end,
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        '${fmtPounds(deal.costAnnual)} / year',
                        style: const TextStyle(
                          fontSize: 20,
                          fontWeight: FontWeight.w800,
                          color: AppColors.navy,
                        ),
                      ),
                      Text(
                        '${fmtPounds(deal.costMonthly)} / month',
                        style: const TextStyle(fontSize: 13, color: AppColors.muted),
                      ),
                    ],
                  ),
                ),
                if (deal.savingAnnual > 0)
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                    decoration: BoxDecoration(
                      color: AppColors.greenSoft,
                      borderRadius: BorderRadius.circular(999),
                    ),
                    child: Text(
                      'Save ${fmtPounds(deal.savingAnnual)}/yr',
                      style: const TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w800,
                        color: AppColors.greenDark,
                      ),
                    ),
                  ),
              ],
            ),
            const SizedBox(height: 8),
            Text(
              deal.exitFeeLabel,
              style: const TextStyle(fontSize: 12, color: AppColors.muted),
            ),
            const SizedBox(height: 12),
            SizedBox(
              width: double.infinity,
              child: ElevatedButton(
                onPressed: onSwitch,
                child: const Text('Switch Deal'),
              ),
            ),
            const SizedBox(height: 8),
            _RatesExpansion(deal: deal),
          ],
        ),
      ),
    );
  }
}

class _Chip extends StatelessWidget {
  final String label;
  final Color background;
  final Color foreground;

  const _Chip(this.label, this.background, this.foreground);

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
      decoration: BoxDecoration(
        color: background,
        borderRadius: BorderRadius.circular(999),
      ),
      child: Text(
        label,
        style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: foreground),
      ),
    );
  }
}

class _RatesExpansion extends StatefulWidget {
  final Deal deal;
  const _RatesExpansion({required this.deal});

  @override
  State<_RatesExpansion> createState() => _RatesExpansionState();
}

class _RatesExpansionState extends State<_RatesExpansion> {
  bool _expanded = false;

  @override
  Widget build(BuildContext context) {
    final deal = widget.deal;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        InkWell(
          onTap: () => setState(() => _expanded = !_expanded),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(
                _expanded ? 'Hide rates' : 'View tariff rates',
                style: const TextStyle(
                  fontSize: 13,
                  fontWeight: FontWeight.w700,
                  color: AppColors.greenDark,
                ),
              ),
              Icon(
                _expanded ? Icons.keyboard_arrow_up : Icons.keyboard_arrow_down,
                size: 18,
                color: AppColors.greenDark,
              ),
            ],
          ),
        ),
        if (_expanded) ...[
          const SizedBox(height: 8),
          if (deal.elecUnitRate != null)
            _RateRow(
              'Electricity unit rate',
              '${(deal.elecUnitRate! * 100).toStringAsFixed(2)}p / kWh',
            ),
          if (deal.elecStandingCharge != null)
            _RateRow(
              'Electricity standing charge',
              '${(deal.elecStandingCharge! * 100).toStringAsFixed(1)}p / day',
            ),
          if (deal.gasUnitRate != null)
            _RateRow('Gas unit rate', '${(deal.gasUnitRate! * 100).toStringAsFixed(2)}p / kWh'),
          if (deal.gasStandingCharge != null)
            _RateRow(
              'Gas standing charge',
              '${(deal.gasStandingCharge! * 100).toStringAsFixed(1)}p / day',
            ),
          if (deal.elecUnitRate == null && deal.gasUnitRate == null)
            const Text(
              'Unit rates are shown in your contract documents.',
              style: TextStyle(fontSize: 13, color: AppColors.muted),
            ),
        ],
      ],
    );
  }
}

class _RateRow extends StatelessWidget {
  final String label;
  final String value;
  const _RateRow(this.label, this.value);

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 3),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(label, style: const TextStyle(fontSize: 13, color: AppColors.muted)),
          Text(
            value,
            style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: AppColors.navy),
          ),
        ],
      ),
    );
  }
}
