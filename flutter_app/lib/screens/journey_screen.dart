import 'package:flutter/material.dart';

import '../models/deal.dart';
import '../services/api_service.dart';
import '../services/app_state.dart';
import '../services/bill_calculator.dart';
import '../services/demo_data.dart';
import '../theme.dart';
import '../widgets/widgets.dart';
import 'results_view.dart';

const List<String> stepTitles = ['Fuel', 'Supplier', 'Billing', 'Your Bill', 'Usage', 'Tariffs'];

/// The 6-step energy journey — mirrors the website
/// (`frontend/src/app/energy/journey/page.tsx`) step for step.
class JourneyScreen extends StatefulWidget {
  final String postcode;
  final AppState appState;

  /// When embedded in the bottom-nav shell, the screen renders without its
  /// own Scaffold/AppBar and the step nav buttons sit inside the scroll
  /// content instead of a bottom bar.
  final bool embedded;

  const JourneyScreen({
    super.key,
    required this.postcode,
    required this.appState,
    this.embedded = false,
  });

  @override
  State<JourneyScreen> createState() => _JourneyScreenState();
}

class _JourneyScreenState extends State<JourneyScreen> {
  final _scrollController = ScrollController();

  int _step = 1;
  bool _loading = false;

  // Step 1 — Fuel & customer type
  String _customerType = 'residential'; // residential | business
  String _fuelType = 'both'; // both | electricity | gas
  late String _postcode;
  String _selectedAddress = '';
  List<String> _addressList = [];
  bool _addressLoading = true;
  bool _manualAddressMode = false;
  final _manualAddressController = TextEditingController();
  final _postcodeEditController = TextEditingController();
  bool _editingPostcode = false;

  // Business details (step 1, business only)
  final _businessNameController = TextEditingController();
  String _businessType = 'limited';
  final _companyNumberController = TextEditingController();
  bool _isVatRegistered = false;
  final _vatNumberController = TextEditingController();
  String _businessSector = 'Retail & Shops';
  final _signatoryNameController = TextEditingController();
  final _signatoryRoleController = TextEditingController();
  String _contractRenewal = '1to3months';

  // Step 2 — Supplier
  bool _sameSupplier = true;
  String _elecSupplier = 'Octopus Energy';
  String _gasSupplier = 'British Gas';
  final _otherElecController = TextEditingController();
  final _otherGasController = TextEditingController();

  // Step 3 — Billing
  String _paymentMethod = 'monthly-direct-debit';

  // Step 4 — Your Bill
  final _monthlyElecBillController = TextEditingController();
  final _monthlyGasBillController = TextEditingController();
  String _billAccuracy = 'estimated'; // exact | estimated
  String _billError = '';
  ({int? elec, int? gas, String accuracy})? _billEstimate;

  // Step 5 — Usage
  String _usageType = 'estimate'; // estimate | exact
  SizeBucket _propertySize = SizeBucket.medium;
  final _annualElecController = TextEditingController(text: '2900');
  final _annualGasController = TextEditingController(text: '11500');
  String _selectedTerm = 'all'; // all | 6 | 12 | 24 | 36
  final _mpanController = TextEditingController();
  final _mprnController = TextEditingController();
  bool _showMeterInputs = false;
  final _emailController = TextEditingController();
  String _emailError = '';

  // Step 6 — Results
  ComparisonResult? _comparisonResults;

  bool get _isBusiness => _customerType == 'business';
  List<SupplierEntry> get _supplierList =>
      _isBusiness ? businessSuppliers : residentialSuppliers;

  @override
  void initState() {
    super.initState();
    _postcode = widget.postcode;
    _postcodeEditController.text = _postcode;
    _fetchAddresses();
    _prefillFromAccount();
  }

  void _prefillFromAccount() {
    widget.appState.api.storedUser().then((u) {
      if (u == null || !mounted) return;
      setState(() {
        if ((u['email'] as String?)?.isNotEmpty == true) {
          _emailController.text = u['email'] as String;
        }
        if ((u['businessName'] as String?)?.isNotEmpty == true) {
          _businessNameController.text = u['businessName'] as String;
        }
      });
    });
  }

  Future<void> _fetchAddresses() async {
    setState(() => _addressLoading = true);
    try {
      final data = await widget.appState.api.lookupPostcode(_postcode);
      if (!mounted) return;
      final resi = (data['addresses'] as List?)?.cast<String>() ?? [];
      final biz = (data['businessAddresses'] as List?)?.cast<String>() ?? [];
      final all = {...resi, ...biz}.toList();
      setState(() {
        _addressList = all.isEmpty ? demoAddresses(_postcode) : all;
        _selectedAddress = _addressList.first;
        _addressLoading = false;
      });
    } on ApiException {
      if (!mounted) return;
      setState(() {
        _addressList = demoAddresses(_postcode);
        _selectedAddress = _addressList.first;
        _addressLoading = false;
      });
    }
  }

  @override
  void dispose() {
    _scrollController.dispose();
    _manualAddressController.dispose();
    _postcodeEditController.dispose();
    _businessNameController.dispose();
    _companyNumberController.dispose();
    _vatNumberController.dispose();
    _signatoryNameController.dispose();
    _signatoryRoleController.dispose();
    _otherElecController.dispose();
    _otherGasController.dispose();
    _monthlyElecBillController.dispose();
    _monthlyGasBillController.dispose();
    _annualElecController.dispose();
    _annualGasController.dispose();
    _mpanController.dispose();
    _mprnController.dispose();
    _emailController.dispose();
    super.dispose();
  }

  void _goToStep(int step) {
    setState(() => _step = step);
    WidgetsBinding.instance.addPostFrameCallback(
      (_) => _scrollController.jumpTo(0),
    );
  }

  void _setCustomerType(String type) {
    setState(() {
      _customerType = type;
      if (type == 'business') {
        _elecSupplier = 'British Gas Business';
        _gasSupplier = 'British Gas Business';
        _annualElecController.text = '30000';
        _annualGasController.text = '75000';
      } else {
        _elecSupplier = 'Octopus Energy';
        _gasSupplier = 'British Gas';
        _annualElecController.text = '2900';
        _annualGasController.text = '11500';
      }
    });
  }

  // ---- Step 4: Your Bill ----
  void _continueFromBill() {
    final elecBill = double.tryParse(_monthlyElecBillController.text.trim());
    final gasBill = double.tryParse(_monthlyGasBillController.text.trim());
    final needsElec = _fuelType != 'gas';
    final needsGas = _fuelType != 'electricity';
    if ((needsElec && (elecBill == null || elecBill <= 0)) ||
        (needsGas && (gasBill == null || gasBill <= 0))) {
      setState(() => _billError =
          'Please enter your average monthly bill (more than £0) for each fuel shown.');
      return;
    }
    setState(() => _billError = '');
    final rates = billRates[_customerType]!;
    final elecKwh = needsElec ? billToAnnualKwh(elecBill!, rates['elec']!) : null;
    final gasKwh = needsGas ? billToAnnualKwh(gasBill!, rates['gas']!) : null;
    // Auto-select the matching size card: the larger bucket across fuels wins.
    var bucket = SizeBucket.small;
    if (elecKwh != null) {
      bucket = kwhToSizeBucket(elecKwh, _isBusiness, 'elec');
    }
    if (gasKwh != null) {
      final gasBucket = kwhToSizeBucket(gasKwh, _isBusiness, 'gas');
      if (gasBucket.index > bucket.index) bucket = gasBucket;
    }
    setState(() {
      _billEstimate = (elec: elecKwh, gas: gasKwh, accuracy: _billAccuracy);
      _propertySize = bucket;
      _usageType = 'estimate';
      if (elecKwh != null) _annualElecController.text = elecKwh.toString();
      if (gasKwh != null) _annualGasController.text = gasKwh.toString();
    });
    _goToStep(5);
  }

  // ---- Step 5 -> 6: run comparison ----
  int _resolvedElecKwh() {
    if (_usageType == 'exact') return int.tryParse(_annualElecController.text) ?? 0;
    return estimateCardKwh(_isBusiness, 'elec')[_propertySize]!;
  }

  int _resolvedGasKwh() {
    if (_usageType == 'exact') return int.tryParse(_annualGasController.text) ?? 0;
    return estimateCardKwh(_isBusiness, 'gas')[_propertySize]!;
  }

  Future<void> _runComparison() async {
    if (!_isBusiness) {
      final email = _emailController.text.trim();
      final valid = RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$').hasMatch(email);
      if (!valid) {
        setState(() => _emailError =
            'Please enter a valid email address to view your personalised tariffs.');
        return;
      }
    }
    setState(() {
      _emailError = '';
      _loading = true;
    });
    _scrollController.jumpTo(0);

    final payload = <String, dynamic>{
      'postcode': _postcode,
      'address': _manualAddressMode
          ? _manualAddressController.text.trim()
          : _selectedAddress,
      'customerType': _customerType,
      'customerEmail': _emailController.text.trim().isEmpty
          ? null
          : _emailController.text.trim(),
      'isBusiness': _isBusiness,
      if (_isBusiness) 'businessName':
          _businessNameController.text.trim().isEmpty
              ? 'My Business Ltd'
              : _businessNameController.text.trim(),
      if (_isBusiness) 'businessType': _businessType,
      if (_isBusiness) 'companyNumber': _companyNumberController.text.trim(),
      if (_isBusiness && _isVatRegistered) 'vatNumber': _vatNumberController.text.trim(),
      if (_isBusiness) 'sector': _businessSector,
      if (_isBusiness) 'signatoryName': _signatoryNameController.text.trim(),
      if (_isBusiness) 'signatoryRole': _signatoryRoleController.text.trim(),
      if (_isBusiness) 'contractEndDate': _contractRenewal,
      'currentSupplier': _fuelType == 'gas' ? _gasSupplier : _elecSupplier,
      'elecSupplier': _elecSupplier,
      'gasSupplier': _gasSupplier,
      'sameSupplier': _sameSupplier,
      'paymentMethod': _paymentMethod,
      'usageType': _usageType,
      'propertySize': _propertySize.name,
      if (_usageType == 'exact') 'annualElecKwh': _resolvedElecKwh(),
      if (_usageType == 'exact') 'annualGasKwh': _resolvedGasKwh(),
      'preferredTerm': _selectedTerm,
      'mpan': _mpanController.text.replaceAll(RegExp(r'\D'), ''),
      'mprn': _mprnController.text.replaceAll(RegExp(r'\D'), ''),
      'fuelType': _fuelType,
    };

    try {
      final result = await widget.appState.api.searchEnergy(payload);
      if (!mounted) return;
      setState(() {
        _comparisonResults = result;
        _loading = false;
      });
      _goToStep(6);
    } on ApiException {
      // Backend offline — demo tariffs, same as the website's demo mode.
      if (!mounted) return;
      final demo = demoDeals(
        fuelType: _fuelType,
        elecKwh: _resolvedElecKwh(),
        gasKwh: _resolvedGasKwh(),
        isBusiness: _isBusiness,
      );
      setState(() {
        _comparisonResults = ComparisonResult(deals: demo, isDemo: true);
        _loading = false;
      });
      _goToStep(6);
    }
  }

  JourneySummary _buildSummary() => JourneySummary(
        postcode: _postcode,
        address: _manualAddressMode
            ? _manualAddressController.text.trim()
            : _selectedAddress,
        isBusiness: _isBusiness,
        fuelType: _fuelType,
        elecSupplier: _elecSupplier,
        gasSupplier: _gasSupplier,
        paymentMethod: _paymentMethod,
        elecKwh: _resolvedElecKwh(),
        gasKwh: _resolvedGasKwh(),
        email: _emailController.text.trim(),
        mpan: _mpanController.text.replaceAll(RegExp(r'\D'), ''),
        mprn: _mprnController.text.replaceAll(RegExp(r'\D'), ''),
        businessName: _businessNameController.text.trim(),
        businessType: _businessType,
        companyNumber: _companyNumberController.text.trim(),
        vatNumber: _vatNumberController.text.trim(),
        signatoryName: _signatoryNameController.text.trim(),
        signatoryRole: _signatoryRoleController.text.trim(),
        contractRenewal: _contractRenewal,
      );

  @override
  Widget build(BuildContext context) {
    if (widget.embedded) {
      return _loading ? _buildLoading() : _buildBody();
    }
    return Scaffold(
      appBar: AppBar(
        title: const Text('Compare Energy'),
        leading: IconButton(
          icon: const Icon(Icons.arrow_back),
          onPressed: () => Navigator.of(context).pop(),
        ),
      ),
      body: _loading ? _buildLoading() : _buildBody(),
      bottomNavigationBar: _loading || _step == 6 ? null : _buildBottomBar(),
    );
  }

  Widget _buildLoading() {
    return Center(
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          const CircularProgressIndicator(color: AppColors.green),
          const SizedBox(height: 20),
          const Text(
            'Finding your cheapest tariffs…',
            style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700, color: AppColors.navy),
          ),
          const SizedBox(height: 8),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 40),
            child: Text(
              'Searching live tariffs for $_postcode…',
              textAlign: TextAlign.center,
              style: const TextStyle(color: AppColors.muted),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildBody() {
    return SingleChildScrollView(
      controller: _scrollController,
      padding: const EdgeInsets.all(20),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          StepperHeader(step: _step, titles: stepTitles),
          const SizedBox(height: 20),
          if (_step == 1) _buildFuelStep(),
          if (_step == 2) _buildSupplierStep(),
          if (_step == 3) _buildBillingStep(),
          if (_step == 4) _buildBillStep(),
          if (_step == 5) _buildUsageStep(),
          if (_step == 6 && _comparisonResults != null)
            ResultsView(
              result: _comparisonResults!,
              summary: _buildSummary(),
              appState: widget.appState,
            ),
          if (_step == 6) ...[
            const SizedBox(height: 16),
            SizedBox(
              width: double.infinity,
              child: OutlinedButton(
                onPressed: () => _goToStep(1),
                child: const Text('Start a new comparison'),
              ),
            ),
          ],
          if (widget.embedded && _step != 6) ...[
            const SizedBox(height: 8),
            _navButtons(),
          ],
          const SizedBox(height: 24),
        ],
      ),
    );
  }

  Widget _buildBottomBar() {
    return SafeArea(
      child: Container(
        padding: const EdgeInsets.fromLTRB(20, 12, 20, 12),
        decoration: const BoxDecoration(
          color: Colors.white,
          border: Border(top: BorderSide(color: AppColors.border)),
        ),
        child: _navButtons(),
      ),
    );
  }

  Widget _navButtons() {
    final isLast = _step == 5;
    return Row(
      children: [
        if (_step > 1)
          Expanded(
            child: OutlinedButton(
              onPressed: () => _goToStep(_step - 1),
              child: const Text('Back'),
            ),
          ),
        if (_step > 1) const SizedBox(width: 12),
        Expanded(
          flex: 2,
          child: ElevatedButton(
            onPressed: () {
              if (_step == 4) {
                _continueFromBill();
              } else if (isLast) {
                _runComparison();
              } else {
                _goToStep(_step + 1);
              }
            },
            child: Text(isLast ? 'Run Comparison' : 'Continue'),
          ),
        ),
      ],
    );
  }

  // ============ STEP 1 — Fuel ============
  Widget _buildFuelStep() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            const Icon(Icons.location_on, size: 16, color: AppColors.green),
            const SizedBox(width: 6),
            Expanded(
              child: Text(
                _manualAddressMode && _manualAddressController.text.isNotEmpty
                    ? _manualAddressController.text
                    : (_selectedAddress.isEmpty ? _postcode : _selectedAddress),
                style: const TextStyle(fontWeight: FontWeight.w700, color: AppColors.navy),
              ),
            ),
            TextButton(
              onPressed: () => setState(() => _editingPostcode = !_editingPostcode),
              child: const Text('Change'),
            ),
          ],
        ),
        if (_editingPostcode) ...[
          const SizedBox(height: 8),
          Row(
            children: [
              Expanded(
                child: TextField(
                  controller: _postcodeEditController,
                  textCapitalization: TextCapitalization.characters,
                  decoration: const InputDecoration(hintText: 'Postcode'),
                ),
              ),
              const SizedBox(width: 8),
              ElevatedButton(
                onPressed: () {
                  final pc = _postcodeEditController.text.trim().toUpperCase();
                  if (pc.isNotEmpty) {
                    setState(() {
                      _postcode = pc;
                      _editingPostcode = false;
                      _selectedAddress = '';
                    });
                    _fetchAddresses();
                  }
                },
                child: const Text('Save'),
              ),
            ],
          ),
        ],
        const SizedBox(height: 8),
        _addressLoading
            ? const Padding(
                padding: EdgeInsets.symmetric(vertical: 12),
                child: LinearProgressIndicator(color: AppColors.green),
              )
            : DropdownButtonFormField<String>(
                initialValue: _selectedAddress.isEmpty ? null : _selectedAddress,
                decoration: const InputDecoration(labelText: 'Your address'),
                items: _addressList
                    .map((a) => DropdownMenuItem(value: a, child: Text(a, overflow: TextOverflow.ellipsis)))
                    .toList(),
                onChanged: (v) {
                  if (v != null) setState(() => _selectedAddress = v);
                },
              ),
        const SizedBox(height: 8),
        TextButton.icon(
          onPressed: () => setState(() => _manualAddressMode = !_manualAddressMode),
          icon: Icon(_manualAddressMode ? Icons.remove : Icons.add, size: 18),
          label: const Text('+ Enter address manually'),
        ),
        if (_manualAddressMode) ...[
          TextField(
            controller: _manualAddressController,
            decoration: const InputDecoration(hintText: 'Flat / house number and street'),
          ),
          const SizedBox(height: 8),
        ],
        const SizedBox(height: 16),
        const Text(
          'Is this for your home or business?',
          style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800, color: AppColors.navy),
        ),
        const SizedBox(height: 10),
        PillToggle<String>(
          options: const [('residential', 'Residential'), ('business', 'Business')],
          value: _customerType,
          onChanged: _setCustomerType,
        ),
        const SizedBox(height: 20),
        const Text(
          'Which fuel do you want to compare?',
          style: TextStyle(fontSize: 20, fontWeight: FontWeight.w800, color: AppColors.navy),
        ),
        const SizedBox(height: 6),
        Text(
          _isBusiness
              ? 'UK businesses save the most money by switching both gas and electricity together with a single supplier.'
              : 'UK households save the most money by switching both gas and electricity together with a single supplier.',
          style: const TextStyle(color: AppColors.muted, height: 1.5),
        ),
        const SizedBox(height: 14),
        _FuelOption(
          icon: Icons.bolt,
          title: 'Electricity & Gas',
          desc: 'Compare both fuels together',
          selected: _fuelType == 'both',
          onTap: () => setState(() => _fuelType = 'both'),
        ),
        const SizedBox(height: 10),
        _FuelOption(
          icon: Icons.bolt_outlined,
          title: 'Electricity only',
          desc: 'Just your electricity tariff',
          selected: _fuelType == 'electricity',
          onTap: () => setState(() => _fuelType = 'electricity'),
        ),
        const SizedBox(height: 10),
        _FuelOption(
          icon: Icons.local_fire_department_outlined,
          title: 'Gas only',
          desc: 'Just your gas tariff',
          selected: _fuelType == 'gas',
          onTap: () => setState(() => _fuelType = 'gas'),
        ),
        if (_isBusiness) ...[
          const SizedBox(height: 20),
          const Text(
            'Business details',
            style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800, color: AppColors.navy),
          ),
          const SizedBox(height: 10),
          TextField(
            controller: _businessNameController,
            decoration: const InputDecoration(labelText: 'Business name'),
          ),
          const SizedBox(height: 10),
          DropdownButtonFormField<String>(
            initialValue: _businessType,
            decoration: const InputDecoration(labelText: 'Business type'),
            items: const [
              DropdownMenuItem(value: 'limited', child: Text('Limited company')),
              DropdownMenuItem(value: 'sole_trader', child: Text('Sole trader')),
              DropdownMenuItem(value: 'partnership', child: Text('Partnership')),
              DropdownMenuItem(value: 'charity', child: Text('Charity')),
            ],
            onChanged: (v) {
              if (v != null) setState(() => _businessType = v);
            },
          ),
          const SizedBox(height: 10),
          TextField(
            controller: _companyNumberController,
            decoration: const InputDecoration(labelText: 'Company number (optional)'),
          ),
          const SizedBox(height: 10),
          DropdownButtonFormField<String>(
            initialValue: _businessSector,
            decoration: const InputDecoration(labelText: 'Business sector'),
            items: const [
              DropdownMenuItem(value: 'Retail & Shops', child: Text('Retail & Shops')),
              DropdownMenuItem(value: 'Hospitality', child: Text('Hospitality')),
              DropdownMenuItem(value: 'Offices', child: Text('Offices')),
              DropdownMenuItem(value: 'Manufacturing', child: Text('Manufacturing')),
              DropdownMenuItem(value: 'Healthcare', child: Text('Healthcare')),
              DropdownMenuItem(value: 'Other', child: Text('Other')),
            ],
            onChanged: (v) {
              if (v != null) setState(() => _businessSector = v);
            },
          ),
          const SizedBox(height: 10),
          TextField(
            controller: _signatoryNameController,
            decoration: const InputDecoration(labelText: 'Signatory name'),
          ),
          const SizedBox(height: 10),
          TextField(
            controller: _signatoryRoleController,
            decoration: const InputDecoration(labelText: 'Signatory role (e.g. Director)'),
          ),
          const SizedBox(height: 10),
          DropdownButtonFormField<String>(
            initialValue: _contractRenewal,
            decoration: const InputDecoration(labelText: 'Current contract ends'),
            items: const [
              DropdownMenuItem(value: '1to3months', child: Text('In 1–3 months')),
              DropdownMenuItem(value: '3to6months', child: Text('In 3–6 months')),
              DropdownMenuItem(value: '6plusmonths', child: Text('In 6+ months')),
              DropdownMenuItem(value: 'outofcontract', child: Text('Out of contract')),
            ],
            onChanged: (v) {
              if (v != null) setState(() => _contractRenewal = v);
            },
          ),
          const SizedBox(height: 10),
          Row(
            children: [
              Checkbox(
                value: _isVatRegistered,
                onChanged: (v) => setState(() => _isVatRegistered = v ?? false),
                activeColor: AppColors.green,
              ),
              const Expanded(
                child: Text('VAT registered', style: TextStyle(fontWeight: FontWeight.w600)),
              ),
            ],
          ),
          if (_isVatRegistered)
            TextField(
              controller: _vatNumberController,
              decoration: const InputDecoration(labelText: 'VAT number'),
            ),
        ],
      ],
    );
  }

  // ============ STEP 2 — Supplier ============
  Widget _buildSupplierStep() {
    final showElec = _fuelType != 'gas';
    final showGas = _fuelType != 'electricity';
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Text(
          'Who currently supplies your energy?',
          style: TextStyle(fontSize: 20, fontWeight: FontWeight.w800, color: AppColors.navy),
        ),
        const SizedBox(height: 6),
        const Text(
          'Choose your current energy provider so we can compare prices against your existing tariff.',
          style: TextStyle(color: AppColors.muted, height: 1.5),
        ),
        const SizedBox(height: 16),
        if (_fuelType == 'both') ...[
          Row(
            children: [
              const Expanded(
                child: Text(
                  'Same supplier for gas & electricity?',
                  style: TextStyle(fontWeight: FontWeight.w700, color: AppColors.navy),
                ),
              ),
              Switch(
                value: _sameSupplier,
                activeThumbColor: AppColors.green,
                onChanged: (v) => setState(() {
                  _sameSupplier = v;
                  if (v) _gasSupplier = _elecSupplier;
                }),
              ),
            ],
          ),
          const SizedBox(height: 8),
        ],
        if (showElec) ...[
          Text(
            _sameSupplier && _fuelType == 'both' ? 'Your supplier' : 'Electricity supplier',
            style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w800, color: AppColors.navy),
          ),
          const SizedBox(height: 10),
          SupplierGrid(
            suppliers: _supplierList,
            selected: _elecSupplier,
            onSelected: (name) => setState(() {
              _elecSupplier = name;
              if (_sameSupplier) _gasSupplier = name;
              _otherElecController.clear();
            }),
          ),
          const SizedBox(height: 8),
          TextField(
            controller: _otherElecController,
            decoration: const InputDecoration(
              hintText: 'Other supplier — type the name here',
            ),
            onChanged: (v) {
              if (v.trim().isNotEmpty) {
                setState(() {
                  _elecSupplier = v.trim();
                  if (_sameSupplier) _gasSupplier = v.trim();
                });
              }
            },
          ),
        ],
        if (showGas && !(_sameSupplier && _fuelType == 'both')) ...[
          const SizedBox(height: 20),
          const Text(
            'Gas supplier',
            style: TextStyle(fontSize: 15, fontWeight: FontWeight.w800, color: AppColors.navy),
          ),
          const SizedBox(height: 10),
          SupplierGrid(
            suppliers: _supplierList,
            selected: _gasSupplier,
            onSelected: (name) => setState(() {
              _gasSupplier = name;
              _otherGasController.clear();
            }),
          ),
          const SizedBox(height: 8),
          TextField(
            controller: _otherGasController,
            decoration: const InputDecoration(
              hintText: 'Other supplier — type the name here',
            ),
            onChanged: (v) {
              if (v.trim().isNotEmpty) setState(() => _gasSupplier = v.trim());
            },
          ),
        ],
      ],
    );
  }

  // ============ STEP 3 — Billing ============
  Widget _buildBillingStep() {
    final options = [
      (
        'monthly-direct-debit',
        'Monthly Direct Debit',
        'Pay monthly by Direct Debit — unlocks the cheapest fixed tariffs.',
        Icons.account_balance,
      ),
      (
        'quarterly-bill',
        'Quarterly Bill',
        'Pay every 3 months when your bill arrives.',
        Icons.receipt_long_outlined,
      ),
      (
        'prepayment',
        'Prepayment Meter',
        'Top up your meter as you go.',
        Icons.electric_meter_outlined,
      ),
    ];
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Text(
          'How do you pay for your energy?',
          style: TextStyle(fontSize: 20, fontWeight: FontWeight.w800, color: AppColors.navy),
        ),
        const SizedBox(height: 6),
        const Text(
          'Paying by Direct Debit unlocks the cheapest fixed energy tariffs on the UK market.',
          style: TextStyle(color: AppColors.muted, height: 1.5),
        ),
        const SizedBox(height: 16),
        for (final (value, title, desc, icon) in options) ...[
          OptionCard(
            selected: _paymentMethod == value,
            onTap: () => setState(() => _paymentMethod = value),
            child: Row(
              children: [
                Icon(icon, color: AppColors.green, size: 28),
                const SizedBox(width: 14),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(title, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15, color: AppColors.navy)),
                      const SizedBox(height: 2),
                      Text(desc, style: const TextStyle(fontSize: 13, color: AppColors.muted, height: 1.4)),
                    ],
                  ),
                ),
                if (_paymentMethod == value)
                  const Icon(Icons.check_circle, color: AppColors.green),
              ],
            ),
          ),
          const SizedBox(height: 10),
        ],
      ],
    );
  }

  // ============ STEP 4 — Your Bill ============
  Widget _buildBillStep() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Text(
          'What is your average monthly bill?',
          style: TextStyle(fontSize: 20, fontWeight: FontWeight.w800, color: AppColors.navy),
        ),
        const SizedBox(height: 6),
        const Text(
          'We use your bill to estimate your annual usage, so the tariffs we show match how much energy you actually use.',
          style: TextStyle(color: AppColors.muted, height: 1.5),
        ),
        const SizedBox(height: 16),
        PillToggle<String>(
          options: const [('exact', 'Exact bill'), ('estimated', 'Estimated bill')],
          value: _billAccuracy,
          onChanged: (v) => setState(() => _billAccuracy = v),
        ),
        const SizedBox(height: 16),
        if (_fuelType != 'gas') ...[
          TextField(
            controller: _monthlyElecBillController,
            keyboardType: const TextInputType.numberWithOptions(decimal: true),
            decoration: const InputDecoration(
              labelText: 'Electricity — average monthly bill (£)',
              prefixText: '£ ',
            ),
          ),
          const SizedBox(height: 12),
        ],
        if (_fuelType != 'electricity') ...[
          TextField(
            controller: _monthlyGasBillController,
            keyboardType: const TextInputType.numberWithOptions(decimal: true),
            decoration: const InputDecoration(
              labelText: 'Gas — average monthly bill (£)',
              prefixText: '£ ',
            ),
          ),
          const SizedBox(height: 12),
        ],
        NoteBox(text: ratesNote(_isBusiness)),
        if (_billError.isNotEmpty) ...[
          const SizedBox(height: 12),
          Text(_billError, style: const TextStyle(color: AppColors.red, fontSize: 13)),
        ],
        const SizedBox(height: 16),
        Center(
          child: TextButton(
            onPressed: () => _goToStep(5),
            child: const Text("I don't know my bill — skip this step"),
          ),
        ),
      ],
    );
  }

  // ============ STEP 5 — Usage ============
  Widget _buildUsageStep() {
    final elecCards = estimateCardKwh(_isBusiness, 'elec');
    final gasCards = estimateCardKwh(_isBusiness, 'gas');
    String cardLabel(SizeBucket b) {
      final elec = elecCards[b]!;
      final gas = gasCards[b]!;
      if (_fuelType == 'electricity') return '~${fmtNum(elec)} kWh Elec';
      if (_fuelType == 'gas') return '~${fmtNum(gas)} kWh Gas';
      return '~${fmtNum(elec)} kWh Elec • ${fmtNum(gas)} kWh Gas';
    }

    const sizeNames = {
      SizeBucket.small: 'Small',
      SizeBucket.medium: 'Medium',
      SizeBucket.large: 'Large',
    };

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          _isBusiness ? 'Select your business size…' : 'Select your home size…',
          style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800, color: AppColors.navy),
        ),
        const SizedBox(height: 6),
        Text(
          _isBusiness
              ? 'Select your business size or enter exact kWh from a recent energy bill.'
              : 'Select your home size or enter exact kWh from a recent energy bill.',
          style: const TextStyle(color: AppColors.muted, height: 1.5),
        ),
        if (_billEstimate != null) ...[
          const SizedBox(height: 12),
          NoteBox(
            icon: Icons.calculate_outlined,
            text:
                '${_billEstimate!.accuracy == 'exact' ? 'Calculated from your exact bill:' : 'Estimated from your bill:'}'
                '${_billEstimate!.elec != null ? ' ~${fmtNum(_billEstimate!.elec!)} kWh electricity a year' : ''}'
                '${_billEstimate!.elec != null && _billEstimate!.gas != null ? ' / ' : ''}'
                '${_billEstimate!.gas != null ? '~${fmtNum(_billEstimate!.gas!)} kWh gas a year' : ''}',
          ),
        ],
        const SizedBox(height: 16),
        PillToggle<String>(
          options: [
            ('estimate', _isBusiness ? 'Estimate by Business Size' : 'Estimate by Home Size'),
            ('exact', 'Exact Usage (kWh / Bill)'),
          ],
          value: _usageType,
          onChanged: (v) => setState(() => _usageType = v),
        ),
        const SizedBox(height: 16),
        if (_usageType == 'estimate')
          for (final bucket in SizeBucket.values) ...[
            OptionCard(
              selected: _propertySize == bucket,
              onTap: () => setState(() {
                _propertySize = bucket;
                _annualElecController.text = elecCards[bucket]!.toString();
                _annualGasController.text = gasCards[bucket]!.toString();
              }),
              child: Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          sizeNames[bucket]!,
                          style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15, color: AppColors.navy),
                        ),
                        Text(cardLabel(bucket), style: const TextStyle(fontSize: 13, color: AppColors.muted)),
                      ],
                    ),
                  ),
                  if (_propertySize == bucket)
                    const Icon(Icons.check_circle, color: AppColors.green),
                ],
              ),
            ),
            const SizedBox(height: 10),
          ]
        else ...[
          if (_fuelType != 'gas') ...[
            TextField(
              controller: _annualElecController,
              keyboardType: TextInputType.number,
              decoration: const InputDecoration(labelText: 'Electricity Usage (kWh / year)'),
            ),
            const SizedBox(height: 6),
            Text(
              _isBusiness ? 'Medium business default: 30,000 kWh' : 'Medium home default: 2,900 kWh',
              style: const TextStyle(fontSize: 12, color: AppColors.muted),
            ),
            const SizedBox(height: 12),
          ],
          if (_fuelType != 'electricity') ...[
            TextField(
              controller: _annualGasController,
              keyboardType: TextInputType.number,
              decoration: const InputDecoration(labelText: 'Gas Usage (kWh / year)'),
            ),
            const SizedBox(height: 6),
            Text(
              _isBusiness ? 'Medium business default: 75,000 kWh' : 'Medium home default: 11,500 kWh',
              style: const TextStyle(fontSize: 12, color: AppColors.muted),
            ),
            const SizedBox(height: 12),
          ],
        ],
        const SizedBox(height: 8),
        const Text(
          'Contract length',
          style: TextStyle(fontSize: 15, fontWeight: FontWeight.w800, color: AppColors.navy),
        ),
        const SizedBox(height: 8),
        Wrap(
          spacing: 8,
          children: [
            for (final term in ['all', '6', '12', '24', '36'])
              ChoiceChip(
                label: Text(term == 'all' ? 'All terms' : '$term months'),
                selected: _selectedTerm == term,
                onSelected: (_) => setState(() => _selectedTerm = term),
                selectedColor: AppColors.green,
                labelStyle: TextStyle(
                  color: _selectedTerm == term ? Colors.white : AppColors.navy,
                  fontWeight: FontWeight.w700,
                ),
              ),
          ],
        ),
        const SizedBox(height: 16),
        TextButton.icon(
          onPressed: () => setState(() => _showMeterInputs = !_showMeterInputs),
          icon: Icon(_showMeterInputs ? Icons.remove : Icons.add, size: 18),
          label: const Text('Add meter numbers (optional)'),
        ),
        if (_showMeterInputs) ...[
          Text(
            'No meter numbers needed — we’ll find tariffs for $_postcode.',
            style: const TextStyle(fontSize: 13, color: AppColors.muted),
          ),
          const SizedBox(height: 10),
          if (_fuelType != 'gas')
            TextField(
              controller: _mpanController,
              keyboardType: TextInputType.number,
              decoration: const InputDecoration(labelText: 'MPAN (electricity, 13 digits)'),
            ),
          if (_fuelType != 'gas') const SizedBox(height: 10),
          if (_fuelType != 'electricity')
            TextField(
              controller: _mprnController,
              keyboardType: TextInputType.number,
              decoration: const InputDecoration(labelText: 'MPRN (gas, 6–12 digits)'),
            ),
          const SizedBox(height: 8),
        ],
        const SizedBox(height: 16),
        TextField(
          controller: _emailController,
          keyboardType: TextInputType.emailAddress,
          decoration: InputDecoration(
            labelText: 'Email address *',
            hintText: 'Where should we send your personalised tariff quote?',
            errorText: _emailError.isEmpty ? null : _emailError,
          ),
        ),
        const SizedBox(height: 12),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'Your comparison',
                  style: TextStyle(fontWeight: FontWeight.w800, color: AppColors.navy),
                ),
                const SizedBox(height: 6),
                Text('Postcode: $_postcode', style: const TextStyle(color: AppColors.muted)),
                Text(
                  '${_fuelType == 'gas' ? '' : '${fmtNum(_resolvedElecKwh())} kWh Elec'}'
                  '${_fuelType == 'both' ? ' • ' : ''}'
                  '${_fuelType == 'electricity' ? '' : '${fmtNum(_resolvedGasKwh())} kWh Gas'}',
                  style: const TextStyle(color: AppColors.muted),
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }
}

class _FuelOption extends StatelessWidget {
  final IconData icon;
  final String title;
  final String desc;
  final bool selected;
  final VoidCallback onTap;

  const _FuelOption({
    required this.icon,
    required this.title,
    required this.desc,
    required this.selected,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return OptionCard(
      selected: selected,
      onTap: onTap,
      child: Row(
        children: [
          Icon(icon, color: AppColors.green, size: 28),
          const SizedBox(width: 14),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(title, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15, color: AppColors.navy)),
                Text(desc, style: const TextStyle(fontSize: 13, color: AppColors.muted)),
              ],
            ),
          ),
          if (selected) const Icon(Icons.check_circle, color: AppColors.green),
        ],
      ),
    );
  }
}
