import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../models/deal.dart';
import 'api_service.dart';

/// App-wide state: saved deals + API settings, persisted locally.
/// Auth is handled through [ApiService] (token in SharedPreferences);
/// this class only exposes the signed-in email for display.
class AppState extends ChangeNotifier {
  final ApiService api = ApiService();

  List<Deal> savedDeals = [];
  String? userEmail;
  bool _ready = false;

  bool get ready => _ready;

  static const String _savedKey = 'saved_deals';

  Future<void> init() async {
    await api.init();
    final prefs = await SharedPreferences.getInstance();
    final rawList = prefs.getStringList(_savedKey) ?? [];
    savedDeals = rawList
        .map(Deal.fromJsonString)
        .whereType<Deal>()
        .toList();
    final user = await api.storedUser();
    userEmail = (user?['email'] as String?) ??
        (user?['name'] as String?) ??
        (api.hasToken ? 'Signed in' : null);
    _ready = true;
    notifyListeners();
  }

  Future<void> _persistSaved() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setStringList(
      _savedKey,
      savedDeals.map((d) => d.toJsonString()).toList(),
    );
  }

  bool isSaved(Deal deal) => savedDeals.any((d) => d.id == deal.id);

  Future<void> toggleSaved(Deal deal) async {
    if (isSaved(deal)) {
      savedDeals.removeWhere((d) => d.id == deal.id);
    } else {
      savedDeals.add(deal);
    }
    await _persistSaved();
    notifyListeners();
  }

  Future<void> removeSaved(Deal deal) async {
    savedDeals.removeWhere((d) => d.id == deal.id);
    await _persistSaved();
    notifyListeners();
  }

  Future<void> setUserEmail(String? email) async {
    userEmail = email;
    notifyListeners();
  }

  Future<void> setBaseUrl(String url) async {
    await api.setBaseUrl(url);
    notifyListeners();
  }

  Future<void> logout() async {
    await api.logout();
    userEmail = null;
    notifyListeners();
  }
}
