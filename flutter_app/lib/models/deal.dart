import 'dart:convert';

/// A single energy tariff deal, mirroring the fields the website renders
/// from `POST /energy/jellyfish/search` (`results.deals[]`).
class Deal {
  final String id;
  final String supplierName;
  final String planName;
  final String fuel; // 'electricity' | 'gas' | 'dual'
  final int? contractLength; // months
  final bool fixed;
  final bool isGreen;
  final double exitFee;
  final double costMonthly;
  final double costAnnual;
  final double savingAnnual;
  final double? elecUnitRate; // £/kWh
  final double? gasUnitRate; // £/kWh
  final double? elecStandingCharge; // £/day
  final double? gasStandingCharge; // £/day
  final String? searchReference;
  final Map<String, dynamic>? raw;

  const Deal({
    required this.id,
    required this.supplierName,
    required this.planName,
    this.fuel = 'dual',
    this.contractLength,
    this.fixed = true,
    this.isGreen = false,
    this.exitFee = 0,
    required this.costMonthly,
    required this.costAnnual,
    this.savingAnnual = 0,
    this.elecUnitRate,
    this.gasUnitRate,
    this.elecStandingCharge,
    this.gasStandingCharge,
    this.searchReference,
    this.raw,
  });

  factory Deal.fromJson(Map<String, dynamic> json) {
    double numOr(String key, [double fallback = 0]) {
      final v = json[key];
      if (v is num) return v.toDouble();
      if (v is String) return double.tryParse(v) ?? fallback;
      return fallback;
    }

    return Deal(
      id: (json['id'] ?? json['dealId'] ?? json['planName'] ?? 'deal').toString(),
      supplierName: (json['supplierName'] ?? json['supplier'] ?? 'Unknown supplier').toString(),
      planName: (json['planName'] ?? json['name'] ?? 'Standard tariff').toString(),
      fuel: (json['fuel'] ?? 'dual').toString(),
      contractLength: json['contractLength'] is num
          ? (json['contractLength'] as num).toInt()
          : int.tryParse('${json['contractLength'] ?? ''}'),
      fixed: json['fixed'] is bool
          ? json['fixed'] as bool
          : (json['planName'] ?? '').toString().toLowerCase().contains('fixed'),
      isGreen: json['isGreen'] == true || json['green'] == true,
      exitFee: numOr('exitFee'),
      costMonthly: numOr('costMonthly'),
      costAnnual: numOr('costAnnual'),
      savingAnnual: numOr('savingAnnual'),
      elecUnitRate: json['elecUnitRate'] is num ? (json['elecUnitRate'] as num).toDouble() : null,
      gasUnitRate: json['gasUnitRate'] is num ? (json['gasUnitRate'] as num).toDouble() : null,
      elecStandingCharge: json['elecStandingCharge'] is num ? (json['elecStandingCharge'] as num).toDouble() : null,
      gasStandingCharge: json['gasStandingCharge'] is num ? (json['gasStandingCharge'] as num).toDouble() : null,
      searchReference: json['searchReference']?.toString(),
      raw: json,
    );
  }

  Map<String, dynamic> toJson() => {
        'id': id,
        'supplierName': supplierName,
        'planName': planName,
        'fuel': fuel,
        'contractLength': contractLength,
        'fixed': fixed,
        'isGreen': isGreen,
        'exitFee': exitFee,
        'costMonthly': costMonthly,
        'costAnnual': costAnnual,
        'savingAnnual': savingAnnual,
        'elecUnitRate': elecUnitRate,
        'gasUnitRate': gasUnitRate,
        'elecStandingCharge': elecStandingCharge,
        'gasStandingCharge': gasStandingCharge,
        'searchReference': searchReference,
      };

  String toJsonString() => jsonEncode(toJson());

  static Deal? fromJsonString(String source) {
    try {
      return Deal.fromJson(jsonDecode(source) as Map<String, dynamic>);
    } catch (_) {
      return null;
    }
  }

  String get termLabel {
    if (contractLength == null) return fixed ? 'Fixed' : 'Variable';
    return '$contractLength M ${fixed ? 'Fixed' : 'Variable'}';
  }

  String get exitFeeLabel => exitFee == 0 ? '£0 No exit fee' : '£${exitFee.toStringAsFixed(0)} per fuel';
}

/// Result of a comparison search — mirrors the website's
/// `comparisonResults` shape (`results.deals`, `results.currentPlan`).
class ComparisonResult {
  final List<Deal> deals;
  final double? currentMonthly;
  final String? comparisonId;
  final String? searchId;
  final String? quoteMode;
  final String? dnoRegion;
  final Map<String, dynamic>? volumeTier;
  final bool isDemo;

  const ComparisonResult({
    required this.deals,
    this.currentMonthly,
    this.comparisonId,
    this.searchId,
    this.quoteMode,
    this.dnoRegion,
    this.volumeTier,
    this.isDemo = false,
  });

  factory ComparisonResult.fromJson(Map<String, dynamic> json, {bool isDemo = false}) {
    final results = (json['results'] as Map<String, dynamic>?) ?? {};
    final rawDeals = (results['deals'] as List?) ?? (json['deals'] as List?) ?? [];
    final currentPlan = results['currentPlan'] as Map<String, dynamic>?;
    return ComparisonResult(
      deals: rawDeals
          .whereType<Map>()
          .map((d) => Deal.fromJson(Map<String, dynamic>.from(d)))
          .toList(),
      currentMonthly: currentPlan?['costMonthly'] is num
          ? (currentPlan!['costMonthly'] as num).toDouble()
          : null,
      comparisonId: json['comparisonId']?.toString(),
      searchId: json['searchId']?.toString(),
      quoteMode: json['quoteMode']?.toString(),
      dnoRegion: json['dnoRegion']?.toString(),
      volumeTier: results['volumeTier'] as Map<String, dynamic>?,
      isDemo: isDemo,
    );
  }
}
