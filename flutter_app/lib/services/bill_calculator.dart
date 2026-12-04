/// "Your Bill" step calculation — copied exactly from the website
/// (`frontend/src/app/energy/journey/page.tsx`: BILL_RATES,
/// billToAnnualKwh, kwhToSizeBucket).
///
/// Annual kWh = (Monthly bill × 12 ÷ (1 + VAT) − Standing charge × 365)
///              ÷ Unit rate
class BillRate {
  final double unitRatePence; // pence per kWh
  final double standingChargePencePerDay;
  final double vat; // 0.05 residential, 0.20 business

  const BillRate(this.unitRatePence, this.standingChargePencePerDay, this.vat);
}

const Map<String, Map<String, BillRate>> billRates = {
  'residential': {
    'elec': BillRate(25, 55, 0.05),
    'gas': BillRate(6.5, 30, 0.05),
  },
  'business': {
    'elec': BillRate(30, 45, 0.20),
    'gas': BillRate(8, 35, 0.20),
  },
};

/// Human-readable rates note shown on the Your Bill step (website wording).
String ratesNote(bool isBusiness) => isBusiness
    ? 'Estimated using UK average business rates — electricity 30p/kWh + 45p/day standing charge, gas 8p/kWh + 35p/day standing charge, plus 20% VAT.'
    : 'Estimated using UK average rates — electricity 25p/kWh + 55p/day standing charge, gas 6.5p/kWh + 30p/day standing charge, plus 5% VAT.';

int billToAnnualKwh(double monthlyBillPounds, BillRate rate) {
  final exVatAnnual = (monthlyBillPounds * 12) / (1 + rate.vat);
  final standingAnnual = (rate.standingChargePencePerDay / 100) * 365;
  final unitRatePounds = rate.unitRatePence / 100;
  final kwh = (exVatAnnual - standingAnnual) / unitRatePounds;
  return kwh <= 0 ? 0 : kwh.round();
}

enum SizeBucket { small, medium, large }

/// Bucket boundaries are the midpoints between the Usage step's
/// estimate-card values (residential elec 1800/2900/4300, gas 6000/12000/
/// 17000; business elec 10000/30000/85000, gas 25000/75000/200000).
SizeBucket kwhToSizeBucket(int kwh, bool isBusiness, String fuel) {
  final bounds = isBusiness
      ? (fuel == 'elec' ? (20000, 57500) : (50000, 137500))
      : (fuel == 'elec' ? (2350, 3600) : (9000, 14500));
  if (kwh < bounds.$1) return SizeBucket.small;
  if (kwh < bounds.$2) return SizeBucket.medium;
  return SizeBucket.large;
}

/// Annual kWh values behind the Usage step's estimate cards, per fuel.
Map<SizeBucket, int> estimateCardKwh(bool isBusiness, String fuel) {
  if (isBusiness) {
    return fuel == 'elec'
        ? {SizeBucket.small: 10000, SizeBucket.medium: 30000, SizeBucket.large: 85000}
        : {SizeBucket.small: 25000, SizeBucket.medium: 75000, SizeBucket.large: 200000};
  }
  return fuel == 'elec'
      ? {SizeBucket.small: 1800, SizeBucket.medium: 2900, SizeBucket.large: 4300}
      : {SizeBucket.small: 6000, SizeBucket.medium: 12000, SizeBucket.large: 17000};
}

/// Default exact-usage kWh (medium card) when no bill estimate exists.
int defaultKwh(bool isBusiness, String fuel) =>
    estimateCardKwh(isBusiness, fuel)[SizeBucket.medium]!;
