import 'package:flutter/material.dart';

import '../models/deal.dart';

/// Demo tariffs used when the backend is unreachable — same pattern as the
/// website, which falls back to demo mode when the API is down.
/// Prices are estimated from realistic UK unit rates + standing charges.
class DemoTariffSpec {
  final String supplier;
  final String plan;
  final String colorHex;
  final double elecUnitPence;
  final double elecStandingPence;
  final double gasUnitPence;
  final double gasStandingPence;
  final int termMonths;
  final bool green;
  final double exitFee;

  const DemoTariffSpec({
    required this.supplier,
    required this.plan,
    required this.colorHex,
    required this.elecUnitPence,
    required this.elecStandingPence,
    required this.gasUnitPence,
    required this.gasStandingPence,
    required this.termMonths,
    required this.green,
    required this.exitFee,
  });
}

const List<DemoTariffSpec> demoTariffSpecs = [
  DemoTariffSpec(
    supplier: 'Octopus Energy',
    plan: 'Fixed 12M Green',
    colorHex: '#ff0080',
    elecUnitPence: 24.5,
    elecStandingPence: 54,
    gasUnitPence: 6.2,
    gasStandingPence: 28,
    termMonths: 12,
    green: true,
    exitFee: 0,
  ),
  DemoTariffSpec(
    supplier: 'E.ON Next',
    plan: 'Next Fixed 24M',
    colorHex: '#e2001a',
    elecUnitPence: 25.4,
    elecStandingPence: 56,
    gasUnitPence: 6.4,
    gasStandingPence: 30,
    termMonths: 24,
    green: true,
    exitFee: 25,
  ),
  DemoTariffSpec(
    supplier: 'OVO Energy',
    plan: 'Fixed 24M Green',
    colorHex: '#008a00',
    elecUnitPence: 25.2,
    elecStandingPence: 55,
    gasUnitPence: 6.3,
    gasStandingPence: 29,
    termMonths: 24,
    green: true,
    exitFee: 75,
  ),
  DemoTariffSpec(
    supplier: 'EDF Energy',
    plan: 'Fixed 12M',
    colorHex: '#ea5a00',
    elecUnitPence: 25.9,
    elecStandingPence: 58,
    gasUnitPence: 6.7,
    gasStandingPence: 31,
    termMonths: 12,
    green: false,
    exitFee: 0,
  ),
  DemoTariffSpec(
    supplier: 'British Gas',
    plan: 'Fixed 12M',
    colorHex: '#00539b',
    elecUnitPence: 26.1,
    elecStandingPence: 60,
    gasUnitPence: 6.8,
    gasStandingPence: 32,
    termMonths: 12,
    green: false,
    exitFee: 50,
  ),
  DemoTariffSpec(
    supplier: 'Scottish Power',
    plan: 'Fixed 12M',
    colorHex: '#008b8b',
    elecUnitPence: 26.4,
    elecStandingPence: 61,
    gasUnitPence: 6.9,
    gasStandingPence: 33,
    termMonths: 12,
    green: false,
    exitFee: 50,
  ),
];

/// Builds demo deals for the given usage. Costs are computed from the
/// spec's unit rates and standing charges; savings are measured against
/// an Ofgem price-cap-style reference (27.0p/kWh elec, 7.97p/kWh gas).
List<Deal> demoDeals({
  required String fuelType, // 'both' | 'electricity' | 'gas'
  required int elecKwh,
  required int gasKwh,
  bool isBusiness = false,
}) {
  final deals = <Deal>[];
  for (var i = 0; i < demoTariffSpecs.length; i++) {
    final s = demoTariffSpecs[i];
    var annual = 0.0;
    var fuel = 'dual';
    if (fuelType != 'gas') {
      annual += (elecKwh * s.elecUnitPence / 100) + (s.elecStandingPence / 100) * 365;
      fuel = 'electricity';
    }
    if (fuelType != 'electricity') {
      annual += (gasKwh * s.gasUnitPence / 100) + (s.gasStandingPence / 100) * 365;
      fuel = fuelType == 'both' ? 'dual' : 'gas';
    }
    // Business tariffs run a little higher in the demo set.
    if (isBusiness) annual *= 1.08;

    var capAnnual = 0.0;
    if (fuelType != 'gas') capAnnual += (elecKwh * 27.0 / 100) + (53 / 100) * 365;
    if (fuelType != 'electricity') capAnnual += (gasKwh * 7.97 / 100) + (29.68 / 100) * 365;
    if (isBusiness) capAnnual *= 1.08;

    deals.add(Deal(
      id: 'demo-$i',
      supplierName: isBusiness ? '${s.supplier} Business' : s.supplier,
      planName: s.plan,
      fuel: fuel,
      contractLength: s.termMonths,
      fixed: true,
      isGreen: s.green,
      exitFee: s.exitFee,
      costMonthly: annual / 12,
      costAnnual: annual,
      savingAnnual: (capAnnual - annual).clamp(0, double.infinity),
      elecUnitRate: s.elecUnitPence / 100,
      gasUnitRate: s.gasUnitPence / 100,
      elecStandingCharge: s.elecStandingPence / 100,
      gasStandingCharge: s.gasStandingPence / 100,
    ));
  }
  deals.sort((a, b) => a.costAnnual.compareTo(b.costAnnual));
  return deals;
}

/// Plausible demo addresses when the postcode lookup API is unreachable.
List<String> demoAddresses(String postcode) {
  final pc = postcode.trim().toUpperCase();
  return [
    '1 High Street, $pc',
    '12 High Street, $pc',
    '25 Station Road, $pc',
    '8 Church Lane, $pc',
    '41 Victoria Road, $pc',
  ];
}

/// UK supplier lists from the website journey (coloured dots + full names).
class SupplierEntry {
  final String name;
  final String colorHex;
  final String tag;

  const SupplierEntry(this.name, this.colorHex, this.tag);
}

const List<SupplierEntry> residentialSuppliers = [
  SupplierEntry('Octopus Energy', '#ff0080', 'UK #1 Rated'),
  SupplierEntry('British Gas', '#00539b', 'UK Largest'),
  SupplierEntry('E.ON Next', '#e2001a', '100% Renewable'),
  SupplierEntry('EDF Energy', '#ea5a00', 'Low Carbon'),
  SupplierEntry('OVO Energy', '#008a00', 'Green Plan'),
  SupplierEntry('Scottish Power', '#008b8b', 'Wind Energy'),
];

const List<SupplierEntry> businessSuppliers = [
  SupplierEntry('British Gas Business', '#00539b', 'UK #1 Commercial'),
  SupplierEntry('Octopus Energy for Business', '#ff0080', '100% Green Certified'),
  SupplierEntry('TotalEnergies Gas & Power', '#ed1b24', 'SME & Multi-Site'),
  SupplierEntry('E.ON Next Business', '#e2001a', 'Renewable B2B'),
  SupplierEntry('EDF Energy Business', '#ea5a00', 'Fixed Price Lock'),
  SupplierEntry('ScottishPower Business', '#008b8b', 'Commercial Rates'),
];

Color colorFromHex(String hex) {
  final cleaned = hex.replaceAll('#', '');
  return Color(int.parse('FF$cleaned', radix: 16));
}
