# Click & Keep for Android and iPhone

The native projects use Capacitor and bundle the Click & Keep interface. The Android package name and iOS bundle identifier are both com.kekeiscoding.clickandkeep. The app uses the phone camera and the system share sheet. It connects to https://click-and-keep.vercel.app/ so people can use the same accounts and photos on the website and either phone. Account and history access need an internet connection.

## Testing and building

1. From this folder, run npm ci.
2. On Android, use Android Studio with Android SDK 36. Run npm run android to build and sync the assets and open the project. Android Studio's Run button installs a debug build on a connected phone or emulator.
3. On a Mac with Xcode 26 or later, run npm run ios and select an iPhone in Xcode. Simulator builds can check the interface. Use a physical device to verify camera capture and sharing.
4. The Native mobile builds workflow compiles Android and iOS and provides the Android debug APK in its run artifacts. Debug builds are for testing.

The camera, save, retake, login, privacy, and account-deletion flows should be tested on both physical devices before submitting a signed release.

## Store releases

- For Google Play, use your Play Console developer account and upload a signed Android App Bundle from Android Studio. Use https://click-and-keep.vercel.app/privacy.html for the initial privacy-policy and account-deletion links. Review the privacy policy and add your approved support contact before submitting.
- For Apple, use your Apple Developer team to sign and archive in Xcode and upload through App Store Connect. Test in TestFlight before submitting for review. Provide review access to a demo account and a support contact.
- Store submissions need your developer accounts, signing configuration, privacy disclosures, screenshots, and permission to distribute any third-party art included with the apps. Keep signing keys out of Git.
