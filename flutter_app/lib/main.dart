import 'package:flutter/material.dart';

import 'screens/account_screen.dart';
import 'screens/home_screen.dart';
import 'screens/journey_screen.dart';
import 'screens/saved_screen.dart';
import 'services/app_state.dart';
import 'theme.dart';

void main() {
  runApp(const UswitchApp());
}

class UswitchApp extends StatefulWidget {
  const UswitchApp({super.key});

  @override
  State<UswitchApp> createState() => _UswitchAppState();
}

class _UswitchAppState extends State<UswitchApp> {
  final AppState _appState = AppState();
  int _tab = 0;

  @override
  void initState() {
    super.initState();
    _appState.init();
  }

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'NexGen Power Solutions',
      theme: appTheme(),
      debugShowCheckedModeBanner: false,
      home: AnimatedBuilder(
        animation: _appState,
        builder: (context, _) {
          if (!_appState.ready) {
            return const Scaffold(
              body: Center(
                child: CircularProgressIndicator(color: AppColors.green),
              ),
            );
          }
          return Scaffold(
            appBar: AppBar(
              title: Row(
                children: [
                  Container(
                    padding: const EdgeInsets.all(6),
                    decoration: BoxDecoration(
                      color: AppColors.green,
                      borderRadius: BorderRadius.circular(8),
                    ),
                    child: const Icon(Icons.bolt, color: Colors.white, size: 18),
                  ),
                  const SizedBox(width: 10),
                  const Text('NexGen'),
                  const Text(
                    ' Power Solutions',
                    style: TextStyle(fontWeight: FontWeight.w400, fontSize: 15),
                  ),
                  const SizedBox(width: 8),
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                    decoration: BoxDecoration(
                      color: Colors.white.withValues(alpha: 0.15),
                      borderRadius: BorderRadius.circular(6),
                    ),
                    child: const Text(
                      'UK',
                      style: TextStyle(fontSize: 11, fontWeight: FontWeight.w800),
                    ),
                  ),
                ],
              ),
            ),
            body: IndexedStack(
              index: _tab,
              children: [
                HomeScreen(appState: _appState),
                JourneyScreen(
                  postcode: 'SW1A 1AA',
                  appState: _appState,
                  embedded: true,
                ),
                SavedScreen(appState: _appState),
                AccountScreen(appState: _appState),
              ],
            ),
            bottomNavigationBar: BottomNavigationBar(
              currentIndex: _tab,
              onTap: (i) => setState(() => _tab = i),
              type: BottomNavigationBarType.fixed,
              selectedItemColor: AppColors.green,
              unselectedItemColor: AppColors.muted,
              items: const [
                BottomNavigationBarItem(icon: Icon(Icons.home_outlined), label: 'Home'),
                BottomNavigationBarItem(icon: Icon(Icons.compare_arrows), label: 'Compare'),
                BottomNavigationBarItem(icon: Icon(Icons.bookmark_border), label: 'Saved'),
                BottomNavigationBarItem(icon: Icon(Icons.person_outline), label: 'Account'),
              ],
            ),
          );
        },
      ),
    );
  }
}
