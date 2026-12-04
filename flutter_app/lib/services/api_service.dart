import 'dart:convert';

import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

import '../models/deal.dart';

/// API layer for the NexGen/uswitch backend — mirrors the website's
/// `frontend/src/lib/api.ts` (same base URL, same endpoints).
///
/// Base URL default: `http://localhost:5000/api`. On the Android emulator
/// use `http://10.0.2.2:5000/api` to reach the host machine; the Account
/// screen lets the user change it (stored in SharedPreferences).
/// Any failure throws [ApiException]; callers fall back to demo data and
/// never crash.
class ApiException implements Exception {
  final String message;
  ApiException(this.message);
  @override
  String toString() => message;
}

class ApiService {
  static const String defaultBaseUrl = 'http://localhost:5000/api';
  static const String _baseUrlKey = 'api_base_url';
  static const String _tokenKey = 'nexgen_token';
  static const String _userKey = 'nexgen_user';

  String _baseUrl = defaultBaseUrl;
  String? _token;

  String get baseUrl => _baseUrl;
  String? get token => _token;
  bool get hasToken => _token != null && _token!.isNotEmpty;

  Future<void> init() async {
    final prefs = await SharedPreferences.getInstance();
    _baseUrl = (prefs.getString(_baseUrlKey) ?? defaultBaseUrl).trim();
    if (_baseUrl.isEmpty) _baseUrl = defaultBaseUrl;
    _token = prefs.getString(_tokenKey);
  }

  Future<void> setBaseUrl(String url) async {
    _baseUrl = url.trim().replaceAll(RegExp(r'/+$'), '');
    if (_baseUrl.isEmpty) _baseUrl = defaultBaseUrl;
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_baseUrlKey, _baseUrl);
  }

  Future<void> setToken(String? token, {Map<String, dynamic>? user}) async {
    _token = token;
    final prefs = await SharedPreferences.getInstance();
    if (token == null || token.isEmpty) {
      await prefs.remove(_tokenKey);
      await prefs.remove(_userKey);
    } else {
      await prefs.setString(_tokenKey, token);
      if (user != null) await prefs.setString(_userKey, jsonEncode(user));
    }
  }

  Future<Map<String, dynamic>?> storedUser() async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString(_userKey);
    if (raw == null) return null;
    try {
      return jsonDecode(raw) as Map<String, dynamic>;
    } catch (_) {
      return null;
    }
  }

  Map<String, String> get _headers => {
        'Content-Type': 'application/json',
        if (hasToken) 'Authorization': 'Bearer $_token',
      };

  Future<Map<String, dynamic>> _getJson(String path) async {
    try {
      final res = await http
          .get(Uri.parse('$_baseUrl$path'), headers: _headers)
          .timeout(const Duration(seconds: 15));
      return _parse(res);
    } catch (e) {
      throw ApiException('Could not reach the backend ($e)');
    }
  }

  Future<Map<String, dynamic>> _postJson(String path, Map<String, dynamic> body) async {
    try {
      final res = await http
          .post(Uri.parse('$_baseUrl$path'), headers: _headers, body: jsonEncode(body))
          .timeout(const Duration(seconds: 15));
      return _parse(res);
    } catch (e) {
      throw ApiException('Could not reach the backend ($e)');
    }
  }

  Map<String, dynamic> _parse(http.Response res) {
    Map<String, dynamic> data;
    try {
      data = jsonDecode(res.body) as Map<String, dynamic>;
    } catch (_) {
      throw ApiException('Backend returned an unexpected response (${res.statusCode}).');
    }
    if (res.statusCode < 200 || res.statusCode >= 300) {
      throw ApiException(
        (data['error'] ?? data['message'] ?? 'Request failed (${res.statusCode})').toString(),
      );
    }
    return data;
  }

  /// GET /postcode/lookup/:postcode — returns addresses, businessAddresses,
  /// district, region, ward, street.
  Future<Map<String, dynamic>> lookupPostcode(String postcode) async {
    final clean = postcode.replaceAll(RegExp(r'\s+'), '').toUpperCase();
    return _getJson('/postcode/lookup/${Uri.encodeComponent(clean)}');
  }

  /// POST /energy/jellyfish/search — payload mirrors the website's
  /// `handleRunComparison` payload exactly.
  Future<ComparisonResult> searchEnergy(Map<String, dynamic> payload) async {
    final data = await _postJson('/energy/jellyfish/search', payload);
    return ComparisonResult.fromJson(data);
  }

  /// POST /energy/jellyfish/contract — payload mirrors the website's
  /// switch-submit body. Returns the backend response (contractId etc.).
  Future<Map<String, dynamic>> submitContract(Map<String, dynamic> payload) async {
    return _postJson('/energy/jellyfish/contract', payload);
  }

  /// POST /auth/login — {email, password} -> {token, user}.
  Future<Map<String, dynamic>> login(String email, String password) async {
    final data = await _postJson('/auth/login', {'email': email, 'password': password});
    final token = (data['token'] ?? data['accessToken'])?.toString();
    if (token != null && token.isNotEmpty) {
      await setToken(token, user: data['user'] as Map<String, dynamic>?);
    }
    return data;
  }

  /// POST /auth/register — {name, email, password} -> {token, user}.
  Future<Map<String, dynamic>> register(String name, String email, String password) async {
    final data = await _postJson(
      '/auth/register',
      {'name': name, 'email': email, 'password': password},
    );
    final token = (data['token'] ?? data['accessToken'])?.toString();
    if (token != null && token.isNotEmpty) {
      await setToken(token, user: data['user'] as Map<String, dynamic>?);
    }
    return data;
  }

  Future<void> logout() async => setToken(null);
}
