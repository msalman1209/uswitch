import 'package:flutter/material.dart';

import '../services/api_service.dart';
import '../services/app_state.dart';
import '../theme.dart';

/// Account screen: sign in / register (same backend auth endpoints as the
/// website), API base URL setting, and app info.
class AccountScreen extends StatefulWidget {
  final AppState appState;
  const AccountScreen({super.key, required this.appState});

  @override
  State<AccountScreen> createState() => _AccountScreenState();
}

class _AccountScreenState extends State<AccountScreen> {
  bool _isLogin = true;
  bool _busy = false;
  String? _message;
  bool _isError = false;

  final _nameController = TextEditingController();
  final _emailController = TextEditingController();
  final _passwordController = TextEditingController();
  final _baseUrlController = TextEditingController();

  @override
  void initState() {
    super.initState();
    _baseUrlController.text = widget.appState.api.baseUrl;
  }

  @override
  void dispose() {
    _nameController.dispose();
    _emailController.dispose();
    _passwordController.dispose();
    _baseUrlController.dispose();
    super.dispose();
  }

  Future<void> _submitAuth() async {
    final email = _emailController.text.trim();
    final password = _passwordController.text;
    if (!RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$').hasMatch(email) || password.length < 4) {
      setState(() {
        _message = 'Please enter a valid email and a password of at least 4 characters.';
        _isError = true;
      });
      return;
    }
    setState(() {
      _busy = true;
      _message = null;
    });
    try {
      if (_isLogin) {
        await widget.appState.api.login(email, password);
      } else {
        final name = _nameController.text.trim();
        if (name.isEmpty) {
          setState(() {
            _message = 'Please enter your name.';
            _isError = true;
            _busy = false;
          });
          return;
        }
        await widget.appState.api.register(name, email, password);
      }
      await widget.appState.setUserEmail(email);
      if (!mounted) return;
      setState(() {
        _busy = false;
        _message = _isLogin ? 'Signed in successfully.' : 'Account created — signed in.';
        _isError = false;
      });
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _busy = false;
        _message = 'Backend offline (${e.message}). You can still use the app in demo mode.';
        _isError = true;
      });
    }
  }

  Future<void> _saveBaseUrl() async {
    await widget.appState.setBaseUrl(_baseUrlController.text.trim());
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Text('API base URL saved: ${widget.appState.api.baseUrl}')),
    );
    setState(() {});
  }

  @override
  Widget build(BuildContext context) {
    final signedIn = widget.appState.api.hasToken;
    return AnimatedBuilder(
      animation: widget.appState,
      builder: (context, _) {
        return SingleChildScrollView(
          padding: const EdgeInsets.all(20),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text(
                'Account',
                style: TextStyle(fontSize: 22, fontWeight: FontWeight.w800, color: AppColors.navy),
              ),
              const SizedBox(height: 16),
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: signedIn
                      ? Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              children: [
                                const CircleAvatar(
                                  backgroundColor: AppColors.green,
                                  child: Icon(Icons.person, color: Colors.white),
                                ),
                                const SizedBox(width: 12),
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment: CrossAxisAlignment.start,
                                    children: [
                                      const Text('Signed in', style: TextStyle(fontWeight: FontWeight.w800, color: AppColors.navy)),
                                      Text(
                                        widget.appState.userEmail ?? '',
                                        style: const TextStyle(color: AppColors.muted, fontSize: 13),
                                      ),
                                    ],
                                  ),
                                ),
                              ],
                            ),
                            const SizedBox(height: 14),
                            SizedBox(
                              width: double.infinity,
                              child: OutlinedButton(
                                onPressed: () async {
                                  await widget.appState.logout();
                                  setState(() {});
                                },
                                child: const Text('Sign out'),
                              ),
                            ),
                          ],
                        )
                      : Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            Text(
                              _isLogin ? 'Sign in' : 'Create account',
                              style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800, color: AppColors.navy),
                            ),
                            const SizedBox(height: 12),
                            if (!_isLogin)
                              TextField(
                                controller: _nameController,
                                decoration: const InputDecoration(labelText: 'Full name'),
                              ),
                            if (!_isLogin) const SizedBox(height: 10),
                            TextField(
                              controller: _emailController,
                              keyboardType: TextInputType.emailAddress,
                              decoration: const InputDecoration(labelText: 'Email address'),
                            ),
                            const SizedBox(height: 10),
                            TextField(
                              controller: _passwordController,
                              obscureText: true,
                              decoration: const InputDecoration(labelText: 'Password'),
                            ),
                            const SizedBox(height: 14),
                            ElevatedButton(
                              onPressed: _busy ? null : _submitAuth,
                              child: Text(_isLogin ? 'Sign in' : 'Register'),
                            ),
                            const SizedBox(height: 8),
                            TextButton(
                              onPressed: () => setState(() => _isLogin = !_isLogin),
                              child: Text(
                                _isLogin
                                    ? "Don't have an account? Register"
                                    : 'Already have an account? Sign in',
                              ),
                            ),
                            if (_message != null)
                              Text(
                                _message!,
                                style: TextStyle(
                                  color: _isError ? AppColors.red : AppColors.greenDark,
                                  fontSize: 13,
                                ),
                              ),
                            const Text(
                              'If the backend is offline, sign-in is unavailable — the app still works in demo mode.',
                              style: TextStyle(fontSize: 12, color: AppColors.muted),
                            ),
                          ],
                        ),
                ),
              ),
              const SizedBox(height: 20),
              const Text(
                'Backend settings',
                style: TextStyle(fontSize: 17, fontWeight: FontWeight.w800, color: AppColors.navy),
              ),
              const SizedBox(height: 10),
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      TextField(
                        controller: _baseUrlController,
                        decoration: const InputDecoration(labelText: 'API base URL'),
                      ),
                      const SizedBox(height: 8),
                      const Text(
                        'Default is http://localhost:5000/api. On the Android emulator use http://10.0.2.2:5000/api to reach the backend on your PC. On a real phone use your PC\'s LAN IP, e.g. http://192.168.1.10:5000/api.',
                        style: TextStyle(fontSize: 12, color: AppColors.muted, height: 1.5),
                      ),
                      const SizedBox(height: 12),
                      ElevatedButton(
                        onPressed: _saveBaseUrl,
                        child: const Text('Save API URL'),
                      ),
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 20),
              const Card(
                child: Padding(
                  padding: EdgeInsets.all(16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text('NexGen Power Solutions', style: TextStyle(fontWeight: FontWeight.w800, color: AppColors.navy)),
                      SizedBox(height: 4),
                      Text('uswitch Flutter app · v1.0.0', style: TextStyle(color: AppColors.muted, fontSize: 13)),
                      SizedBox(height: 4),
                      Text(
                        'Compare gas, electricity, broadband and more — 100% free to use.',
                        style: TextStyle(color: AppColors.muted, fontSize: 13),
                      ),
                    ],
                  ),
                ),
              ),
            ],
          ),
        );
      },
    );
  }
}
