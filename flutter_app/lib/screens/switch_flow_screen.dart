import 'package:flutter/material.dart';

import '../models/deal.dart';
import '../services/api_service.dart';
import '../services/app_state.dart';
import '../theme.dart';
import '../widgets/widgets.dart';
import 'results_view.dart';

/// Switch Deal flow — mirrors the website's 3-step switch modal:
/// 1 Review deal, 2 Your details, 3 Sign & confirm, then success.
class SwitchFlowScreen extends StatefulWidget {
  final Deal deal;
  final JourneySummary summary;
  final ComparisonResult comparison;
  final AppState appState;

  const SwitchFlowScreen({
    super.key,
    required this.deal,
    required this.summary,
    required this.comparison,
    required this.appState,
  });

  @override
  State<SwitchFlowScreen> createState() => _SwitchFlowScreenState();
}

class _SwitchFlowScreenState extends State<SwitchFlowScreen> {
  int _step = 1;
  bool _submitting = false;
  String? _error;
  Map<String, dynamic>? _success;

  // Step 2 — Your details
  String _title = 'Mr';
  final _firstNameController = TextEditingController();
  final _lastNameController = TextEditingController();
  final _emailController = TextEditingController();
  final _phoneController = TextEditingController();
  final _addressController = TextEditingController();
  final _postcodeController = TextEditingController();
  DateTime? _dob;
  final _businessNameController = TextEditingController();
  final _companyNumberController = TextEditingController();
  final _vatNumberController = TextEditingController();
  DateTime _startDate = DateTime.now().add(const Duration(days: 7));

  // Step 2 — Bank details (Direct Debit)
  final _bankAccountNameController = TextEditingController();
  final _sortCodeController = TextEditingController();
  final _accountNumberController = TextEditingController();

  // Step 3 — Signature & consent
  final _typedSignatureController = TextEditingController();
  bool _loaAgreed = true;
  bool _termsAgreed = true;
  bool _directDebitAgreed = true;

  @override
  void initState() {
    super.initState();
    final s = widget.summary;
    _emailController.text = s.email;
    _addressController.text = s.address;
    _postcodeController.text = s.postcode;
    _businessNameController.text = s.businessName;
    _companyNumberController.text = s.companyNumber;
    _vatNumberController.text = s.vatNumber;
    final nameParts = s.signatoryName.trim().split(RegExp(r'\s+'));
    if (nameParts.isNotEmpty && nameParts.first.isNotEmpty) {
      _firstNameController.text = nameParts.first;
      _lastNameController.text = nameParts.skip(1).join(' ');
      _typedSignatureController.text = s.signatoryName;
    }
    _bankAccountNameController.text =
        s.isBusiness ? s.businessName : s.signatoryName;
    widget.appState.api.storedUser().then((u) {
      if (u == null || !mounted) return;
      setState(() {
        if ((u['email'] as String?)?.isNotEmpty == true && _emailController.text.isEmpty) {
          _emailController.text = u['email'] as String;
        }
        if ((u['phone'] as String?)?.isNotEmpty == true) {
          _phoneController.text = u['phone'] as String;
        }
      });
    });
  }

  @override
  void dispose() {
    _firstNameController.dispose();
    _lastNameController.dispose();
    _emailController.dispose();
    _phoneController.dispose();
    _addressController.dispose();
    _postcodeController.dispose();
    _businessNameController.dispose();
    _companyNumberController.dispose();
    _vatNumberController.dispose();
    _bankAccountNameController.dispose();
    _sortCodeController.dispose();
    _accountNumberController.dispose();
    _typedSignatureController.dispose();
    super.dispose();
  }

  String get _effectiveSignatory {
    final typed = _typedSignatureController.text.trim();
    if (typed.isNotEmpty) return typed;
    return '${_firstNameController.text.trim()} ${_lastNameController.text.trim()}'.trim();
  }

  bool _validateDetails() {
    if (_firstNameController.text.trim().isEmpty ||
        _lastNameController.text.trim().isEmpty) {
      setState(() => _error = 'Please enter your first and last name.');
      return false;
    }
    final email = _emailController.text.trim();
    if (!RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$').hasMatch(email)) {
      setState(() => _error = 'Please enter a valid customer email address to receive your supply contract & Letter of Authority (LOA).');
      return false;
    }
    if (_phoneController.text.trim().isEmpty) {
      setState(() => _error = 'Please enter your phone number.');
      return false;
    }
    if (_addressController.text.trim().isEmpty) {
      setState(() => _error = 'Please enter your address.');
      return false;
    }
    if (_dob == null) {
      setState(() => _error = 'Please enter your date of birth.');
      return false;
    }
    if (widget.summary.paymentMethod == 'monthly-direct-debit') {
      final sort = _sortCodeController.text.replaceAll(RegExp(r'\D'), '');
      final acc = _accountNumberController.text.replaceAll(RegExp(r'\D'), '');
      if (sort.length != 6 || acc.length != 8) {
        setState(() => _error =
            'Please enter a valid 6-digit sort code and 8-digit account number for Direct Debit.');
        return false;
      }
    }
    setState(() => _error = null);
    return true;
  }

  Future<void> _submit() async {
    if (_typedSignatureController.text.trim().isEmpty) {
      setState(() => _error = 'Please type your full name to sign.');
      return;
    }
    if (!_loaAgreed || !_termsAgreed || !_directDebitAgreed) {
      setState(() => _error = 'Please agree to the Letter of Authority, terms and Direct Debit mandate to continue.');
      return;
    }
    setState(() {
      _submitting = true;
      _error = null;
    });

    final s = widget.summary;
    final deal = widget.deal;
    final sort = _sortCodeController.text.replaceAll(RegExp(r'\D'), '');
    final acc = _accountNumberController.text.replaceAll(RegExp(r'\D'), '');
    final payload = <String, dynamic>{
      'comparisonId': widget.comparison.comparisonId,
      'searchId': deal.searchReference ?? widget.comparison.searchId,
      'dealId': deal.id,
      'contractLength': deal.contractLength,
      'energy': deal.fuel == 'gas' ? 'gas' : 'electricity',
      'estimatedAnnualUsage':
          deal.fuel == 'gas' ? s.gasKwh : s.elecKwh,
      'startDate': _startDate.toIso8601String().split('T').first,
      'supplierName': deal.supplierName,
      'planName': deal.planName,
      'costMonthly': deal.costMonthly,
      'costAnnual': deal.costAnnual,
      'savingAnnual': deal.savingAnnual,
      if (sort.isNotEmpty && acc.isNotEmpty)
        'directDebit': {
          'accountName': _bankAccountNameController.text.trim(),
          'sortCode': sort,
          'accountNumber': acc,
        },
      'client': {
        'title': _title,
        'firstName': _firstNameController.text.trim(),
        'lastName': _lastNameController.text.trim(),
        'email': _emailController.text.trim(),
        'phone': _phoneController.text.trim(),
        'address': _addressController.text.trim(),
        'postcode': _postcodeController.text.trim(),
        'dateOfBirth': _dob!.toIso8601String().split('T').first,
        'isBusiness': s.isBusiness,
        if (s.isBusiness) 'businessName': _businessNameController.text.trim(),
        if (s.isBusiness) 'businessType': s.businessType,
        if (s.isBusiness) 'companyNumber': _companyNumberController.text.trim(),
        if (s.isBusiness) 'vatNumber': _vatNumberController.text.trim(),
        'signatoryName': _effectiveSignatory,
        'signatoryRole': s.isBusiness ? s.signatoryRole : 'Account Holder',
        'signatureData': _typedSignatureController.text.trim(),
        'signatureType': 'typed',
        'signedAt': DateTime.now().toIso8601String(),
        'loaAgreed': true,
        'termsAgreed': true,
      },
    };

    try {
      final res = await widget.appState.api.submitContract(payload);
      if (!mounted) return;
      setState(() {
        _success = res;
        _submitting = false;
      });
    } on ApiException {
      // Backend offline — demo confirmation so the flow can be tried
      // end-to-end. Clearly marked as a demo on the success screen.
      if (!mounted) return;
      setState(() {
        _success = {
          'contractId': 'DEMO-${DateTime.now().millisecondsSinceEpoch % 1000000}',
          'demo': true,
        };
        _submitting = false;
      });
    }
  }

  Future<void> _pickDate({required bool isDob}) async {
    final now = DateTime.now();
    final picked = await showDatePicker(
      context: context,
      initialDate: isDob ? DateTime(now.year - 30, now.month, now.day) : _startDate,
      firstDate: isDob ? DateTime(1920) : now,
      lastDate: isDob ? now : DateTime(now.year + 2),
    );
    if (picked != null) {
      setState(() {
        if (isDob) {
          _dob = picked;
        } else {
          _startDate = picked;
        }
      });
    }
  }

  String _fmtDate(DateTime d) =>
      '${d.day.toString().padLeft(2, '0')}/${d.month.toString().padLeft(2, '0')}/${d.year}';

  @override
  Widget build(BuildContext context) {
    if (_success != null) return _buildSuccess();
    return Scaffold(
      appBar: AppBar(
        title: const Text('Switch Deal'),
        leading: IconButton(
          icon: const Icon(Icons.close),
          onPressed: () => Navigator.of(context).pop(),
        ),
      ),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            StepperHeader(
              step: _step,
              titles: const ['Review deal', 'Your details', 'Sign & confirm'],
            ),
            const SizedBox(height: 20),
            if (_step == 1) _buildReviewStep(),
            if (_step == 2) _buildDetailsStep(),
            if (_step == 3) _buildSignStep(),
            if (_error != null) ...[
              const SizedBox(height: 12),
              Text(_error!, style: const TextStyle(color: AppColors.red, fontSize: 13)),
            ],
            const SizedBox(height: 20),
            Row(
              children: [
                if (_step > 1)
                  Expanded(
                    child: OutlinedButton(
                      onPressed: _submitting ? null : () => setState(() => _step -= 1),
                      child: const Text('Back'),
                    ),
                  ),
                if (_step > 1) const SizedBox(width: 12),
                Expanded(
                  flex: 2,
                  child: ElevatedButton(
                    onPressed: _submitting
                        ? null
                        : () {
                            if (_step == 1) {
                              setState(() => _step = 2);
                            } else if (_step == 2) {
                              if (_validateDetails()) setState(() => _step = 3);
                            } else {
                              _submit();
                            }
                          },
                    child: _submitting
                        ? const SizedBox(
                            width: 20,
                            height: 20,
                            child: CircularProgressIndicator(color: Colors.white, strokeWidth: 2),
                          )
                        : Text(_step == 3 ? 'Sign & Switch' : 'Continue'),
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildReviewStep() {
    final deal = widget.deal;
    final s = widget.summary;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Text(
          'Review your deal',
          style: TextStyle(fontSize: 20, fontWeight: FontWeight.w800, color: AppColors.navy),
        ),
        const SizedBox(height: 12),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(deal.supplierName, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800, color: AppColors.navy)),
                Text(deal.planName, style: const TextStyle(color: AppColors.muted)),
                const SizedBox(height: 12),
                _ReviewRow('Term', deal.termLabel),
                _ReviewRow('Estimated annual cost', fmtPounds(deal.costAnnual)),
                _ReviewRow('Estimated monthly cost', '${fmtPounds(deal.costMonthly)} / month'),
                if (deal.savingAnnual > 0)
                  _ReviewRow('Estimated saving', '${fmtPounds(deal.savingAnnual)} / year'),
                _ReviewRow('Exit fee', deal.exitFeeLabel),
                _ReviewRow('Postcode', s.postcode),
                _ReviewRow(
                  'Estimated usage',
                  '${s.fuelType == 'gas' ? '' : '${fmtNum(s.elecKwh)} kWh elec'}'
                  '${s.fuelType == 'both' ? ' • ' : ''}'
                  '${s.fuelType == 'electricity' ? '' : '${fmtNum(s.gasKwh)} kWh gas'}',
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 12),
        const Text(
          'Contract start date',
          style: TextStyle(fontWeight: FontWeight.w800, color: AppColors.navy),
        ),
        const SizedBox(height: 8),
        InkWell(
          onTap: () => _pickDate(isDob: false),
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: AppColors.border),
            ),
            child: Row(
              children: [
                const Icon(Icons.calendar_today_outlined, size: 20, color: AppColors.muted),
                const SizedBox(width: 10),
                Text(_fmtDate(_startDate), style: const TextStyle(fontWeight: FontWeight.w700)),
                const Spacer(),
                const Icon(Icons.keyboard_arrow_down, color: AppColors.muted),
              ],
            ),
          ),
        ),
      ],
    );
  }

  Widget _buildDetailsStep() {
    final s = widget.summary;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Text(
          'Your details',
          style: TextStyle(fontSize: 20, fontWeight: FontWeight.w800, color: AppColors.navy),
        ),
        const SizedBox(height: 12),
        DropdownButtonFormField<String>(
          initialValue: _title,
          decoration: const InputDecoration(labelText: 'Title'),
          items: const [
            DropdownMenuItem(value: 'Mr', child: Text('Mr')),
            DropdownMenuItem(value: 'Mrs', child: Text('Mrs')),
            DropdownMenuItem(value: 'Miss', child: Text('Miss')),
            DropdownMenuItem(value: 'Ms', child: Text('Ms')),
            DropdownMenuItem(value: 'Dr', child: Text('Dr')),
          ],
          onChanged: (v) {
            if (v != null) setState(() => _title = v);
          },
        ),
        const SizedBox(height: 10),
        Row(
          children: [
            Expanded(
              child: TextField(
                controller: _firstNameController,
                decoration: const InputDecoration(labelText: 'First name *'),
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: TextField(
                controller: _lastNameController,
                decoration: const InputDecoration(labelText: 'Last name *'),
              ),
            ),
          ],
        ),
        const SizedBox(height: 10),
        TextField(
          controller: _emailController,
          keyboardType: TextInputType.emailAddress,
          decoration: const InputDecoration(labelText: 'Email address *'),
        ),
        const SizedBox(height: 10),
        TextField(
          controller: _phoneController,
          keyboardType: TextInputType.phone,
          decoration: const InputDecoration(labelText: 'Phone number *'),
        ),
        const SizedBox(height: 10),
        TextField(
          controller: _addressController,
          decoration: const InputDecoration(labelText: 'Address *'),
        ),
        const SizedBox(height: 10),
        TextField(
          controller: _postcodeController,
          textCapitalization: TextCapitalization.characters,
          decoration: const InputDecoration(labelText: 'Postcode *'),
        ),
        const SizedBox(height: 10),
        InkWell(
          onTap: () => _pickDate(isDob: true),
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: AppColors.border),
            ),
            child: Row(
              children: [
                const Icon(Icons.cake_outlined, size: 20, color: AppColors.muted),
                const SizedBox(width: 10),
                Text(
                  _dob == null ? 'Date of birth *' : _fmtDate(_dob!),
                  style: TextStyle(
                    fontWeight: FontWeight.w700,
                    color: _dob == null ? AppColors.muted : AppColors.navy,
                  ),
                ),
                const Spacer(),
                const Icon(Icons.keyboard_arrow_down, color: AppColors.muted),
              ],
            ),
          ),
        ),
        if (s.isBusiness) ...[
          const SizedBox(height: 16),
          const Text('Business details', style: TextStyle(fontWeight: FontWeight.w800, color: AppColors.navy)),
          const SizedBox(height: 10),
          TextField(
            controller: _businessNameController,
            decoration: const InputDecoration(labelText: 'Business name'),
          ),
          const SizedBox(height: 10),
          TextField(
            controller: _companyNumberController,
            decoration: const InputDecoration(labelText: 'Company number'),
          ),
          const SizedBox(height: 10),
          TextField(
            controller: _vatNumberController,
            decoration: const InputDecoration(labelText: 'VAT number (if registered)'),
          ),
        ],
        const SizedBox(height: 16),
        const Text('Bank details — Direct Debit', style: TextStyle(fontWeight: FontWeight.w800, color: AppColors.navy)),
        const SizedBox(height: 10),
        TextField(
          controller: _bankAccountNameController,
          decoration: const InputDecoration(labelText: 'Account holder name'),
        ),
        const SizedBox(height: 10),
        Row(
          children: [
            Expanded(
              child: TextField(
                controller: _sortCodeController,
                keyboardType: TextInputType.number,
                decoration: const InputDecoration(labelText: 'Sort code', hintText: '12-34-56'),
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: TextField(
                controller: _accountNumberController,
                keyboardType: TextInputType.number,
                decoration: const InputDecoration(labelText: 'Account number'),
              ),
            ),
          ],
        ),
      ],
    );
  }

  Widget _buildSignStep() {
    final deal = widget.deal;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Text(
          'Sign & confirm',
          style: TextStyle(fontSize: 20, fontWeight: FontWeight.w800, color: AppColors.navy),
        ),
        const SizedBox(height: 6),
        Text(
          'You are switching to ${deal.supplierName} — ${deal.planName} at ${fmtPounds(deal.costMonthly)}/month.',
          style: const TextStyle(color: AppColors.muted, height: 1.5),
        ),
        const SizedBox(height: 16),
        const Text(
          'Type your full name to sign',
          style: TextStyle(fontWeight: FontWeight.w800, color: AppColors.navy),
        ),
        const SizedBox(height: 8),
        TextField(
          controller: _typedSignatureController,
          decoration: const InputDecoration(
            hintText: 'Type your full name here',
          ),
          style: const TextStyle(
            fontSize: 22,
            fontStyle: FontStyle.italic,
            fontWeight: FontWeight.w600,
          ),
        ),
        const SizedBox(height: 16),
        CheckboxListTile(
          value: _loaAgreed,
          onChanged: (v) => setState(() => _loaAgreed = v ?? false),
          title: const Text('I agree to the Letter of Authority (LOA)', style: TextStyle(fontSize: 14)),
          contentPadding: EdgeInsets.zero,
          controlAffinity: ListTileControlAffinity.leading,
        ),
        CheckboxListTile(
          value: _termsAgreed,
          onChanged: (v) => setState(() => _termsAgreed = v ?? false),
          title: const Text('I agree to the terms and conditions', style: TextStyle(fontSize: 14)),
          contentPadding: EdgeInsets.zero,
          controlAffinity: ListTileControlAffinity.leading,
        ),
        CheckboxListTile(
          value: _directDebitAgreed,
          onChanged: (v) => setState(() => _directDebitAgreed = v ?? false),
          title: const Text('I agree to the Direct Debit mandate', style: TextStyle(fontSize: 14)),
          contentPadding: EdgeInsets.zero,
          controlAffinity: ListTileControlAffinity.leading,
        ),
      ],
    );
  }

  Widget _buildSuccess() {
    final isDemo = _success!['demo'] == true;
    final contractId = (_success!['contractId'] ?? '—').toString();
    return Scaffold(
      appBar: AppBar(title: const Text('Switch complete')),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const SizedBox(height: 20),
            const Icon(Icons.check_circle, color: AppColors.green, size: 72),
            const SizedBox(height: 16),
            const Text(
              'Your switch is confirmed!',
              textAlign: TextAlign.center,
              style: TextStyle(fontSize: 22, fontWeight: FontWeight.w800, color: AppColors.navy),
            ),
            const SizedBox(height: 8),
            Text(
              'You are switching to ${widget.deal.supplierName} — ${widget.deal.planName}. '
              'Your contract and Letter of Authority have been sent to ${_emailController.text.trim()}.',
              textAlign: TextAlign.center,
              style: const TextStyle(color: AppColors.muted, height: 1.5),
            ),
            const SizedBox(height: 16),
            Card(
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                  children: [
                    _ReviewRow('Contract reference', contractId),
                    _ReviewRow('Supplier', widget.deal.supplierName),
                    _ReviewRow('Monthly cost', '${fmtPounds(widget.deal.costMonthly)} / month'),
                    _ReviewRow('Start date', _fmtDate(_startDate)),
                  ],
                ),
              ),
            ),
            if (isDemo) ...[
              const SizedBox(height: 12),
              const NoteBox(
                text: 'Demo confirmation — the backend was offline, so no real contract was registered. Connect the backend to submit a live switch.',
              ),
            ],
            const SizedBox(height: 20),
            ElevatedButton(
              onPressed: () => Navigator.of(context).popUntil((r) => r.isFirst),
              child: const Text('Back to home'),
            ),
          ],
        ),
      ),
    );
  }
}

class _ReviewRow extends StatelessWidget {
  final String label;
  final String value;
  const _ReviewRow(this.label, this.value);

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 5),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(label, style: const TextStyle(color: AppColors.muted, fontSize: 14)),
          const SizedBox(width: 16),
          Flexible(
            child: Text(
              value,
              textAlign: TextAlign.right,
              style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 14, color: AppColors.navy),
            ),
          ),
        ],
      ),
    );
  }
}
