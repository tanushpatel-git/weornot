import 'package:flutter_test/flutter_test.dart';

import 'package:frontend/main.dart';

void main() {
  testWidgets('App starts on splash then shows home', (WidgetTester tester) async {
    await tester.pumpWidget(const MyApp());

    // Splash is the initial route and shows the brand.
    expect(find.text('weOrNot'), findsOneWidget);

    // Let the splash animation + transition complete.
    await tester.pump(const Duration(milliseconds: 2600));
    await tester.pumpAndSettle();

    // Home screen content is visible after transition.
    expect(find.text('Continue'), findsOneWidget);
  });
}
