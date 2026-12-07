import 'package:flutter/rendering.dart';
import 'package:material_ui/material_ui.dart';

import 'page/home_page.dart';
import 'page/register_page.dart';
import 'page/splash_page.dart';

void main() {
  debugPaintBaselinesEnabled = false;
  debugPaintSizeEnabled = false;
  runApp(const MyApp());
}

class MyApp extends StatelessWidget {
  const MyApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'weOrNot',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        scaffoldBackgroundColor: const Color(0xFFF7F5F2),
      ),
      initialRoute: 'splash',
      routes: {
        'splash': (context) => const SplashPage(),
        'home': (context) => const HomePage(),
        'register': (context) => const RegisterPage(),
      },
    );
  }
}
