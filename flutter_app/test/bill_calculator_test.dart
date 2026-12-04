import 'package:flutter_test/flutter_test.dart';
import 'package:uswitch_app/services/bill_calculator.dart';

void main() {
  group('billToAnnualKwh — business electricity (30p/kWh, 45p/day, 20% VAT)', () {
    const rate = BillRate(30, 45, 0.20);
    test('worked examples from the website', () {
      expect(billToAnnualKwh(50, rate), 1119);
      expect(billToAnnualKwh(85, rate), 2286);
      expect(billToAnnualKwh(100, rate), 2786);
      expect(billToAnnualKwh(150, rate), 4453);
      expect(billToAnnualKwh(200, rate), 6119);
      expect(billToAnnualKwh(500, rate), 16119);
    });
    test('bill barely covering standing charge estimates to 0', () {
      expect(billToAnnualKwh(10, rate), 0);
    });
  });

  group('billToAnnualKwh — residential electricity (25p/kWh, 55p/day, 5% VAT)', () {
    const rate = BillRate(25, 55, 0.05);
    test('£100/month', () {
      // (100*12/1.05 - 200.75) / 0.25 = 3768
      expect(billToAnnualKwh(100, rate), 3768);
    });
  });

  group('kwhToSizeBucket', () {
    test('residential elec boundaries 2350 / 3600', () {
      expect(kwhToSizeBucket(2000, false, 'elec'), SizeBucket.small);
      expect(kwhToSizeBucket(2900, false, 'elec'), SizeBucket.medium);
      expect(kwhToSizeBucket(4300, false, 'elec'), SizeBucket.large);
    });
    test('business elec boundaries 20000 / 57500', () {
      expect(kwhToSizeBucket(10000, true, 'elec'), SizeBucket.small);
      expect(kwhToSizeBucket(30000, true, 'elec'), SizeBucket.medium);
      expect(kwhToSizeBucket(85000, true, 'elec'), SizeBucket.large);
    });
    test('residential gas boundaries 9000 / 14500', () {
      expect(kwhToSizeBucket(6000, false, 'gas'), SizeBucket.small);
      expect(kwhToSizeBucket(12000, false, 'gas'), SizeBucket.medium);
    });
  });
}
