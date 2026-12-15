package org.christchurchhowick.churchhub;

import android.annotation.TargetApi;
import android.app.Activity;
import android.app.KeyguardManager;
import android.content.Context;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.os.Build;
import android.os.CancellationSignal;

/**
 * The lock behind "Keep it private on this phone" in the Android app (js/biolock.js asks through window.ChurchHubApp.unlock;
 * docs/help/private-on-this-phone.md; POPIA "Fingerprint and face unlock").
 *
 * Android's own window checks the owner's fingerprint, face or screen lock. The app never receives a fingerprint or a face –
 * only "ok", "cancel", "none" (nothing is set up on this phone) or "error". Nothing is kept here: no key, no record
 * (the page keeps its own small note on the phone, as it does in a browser).
 *
 * Android 10 and newer. This is in its own class so that older phones never load the newer Android parts: they are told
 * "not available" (MainActivity checks the version first) and the page then doesn't offer the lock.
 */
@TargetApi(Build.VERSION_CODES.Q)
final class AppLock {
    private AppLock() {}

    /** Called once with the answer, on the main thread. */
    interface Answer { void done(String result); }

    /** Can this phone check the owner – a fingerprint, a face or the screen lock – and is one of them set up? */
    static boolean available(Context c) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                BiometricManager bm = c.getSystemService(BiometricManager.class);
                return bm != null && bm.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_WEAK
                        | BiometricManager.Authenticators.DEVICE_CREDENTIAL) == BiometricManager.BIOMETRIC_SUCCESS;
            }
            KeyguardManager km = c.getSystemService(KeyguardManager.class);   // Android 10: any screen lock (PIN, pattern, password) – the window offers a fingerprint or face first
            return km != null && km.isDeviceSecure();
        } catch (Exception e) {
            return false;
        }
    }

    /**
     * Shows Android's window (a fingerprint or face, or the screen lock). The answer goes to `answer`: "ok" (the owner was
     * verified), "cancel" (closed it, or too many tries), "none" (no fingerprint, face or screen lock is set up) or "error".
     * Returns what cancels the window, or null when none was shown.
     */
    static CancellationSignal ask(Activity a, String title, String subtitle, Answer answer) {
        try {
            if (!available(a)) { answer.done("none"); return null; }
            BiometricPrompt.Builder b = new BiometricPrompt.Builder(a)
                    .setTitle(title == null || title.trim().isEmpty() ? "Church & Trellis" : title.trim());
            if (subtitle != null && !subtitle.trim().isEmpty()) b.setSubtitle(subtitle.trim());
            b.setConfirmationRequired(false);   // opening an app: a face that is recognised doesn't need a second tap
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                b.setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_WEAK
                        | BiometricManager.Authenticators.DEVICE_CREDENTIAL);
            } else {
                b.setDeviceCredentialAllowed(true);   // Android 10 (the line above replaces it from Android 11)
            }
            CancellationSignal signal = new CancellationSignal();
            b.build().authenticate(signal, a.getMainExecutor(), new BiometricPrompt.AuthenticationCallback() {
                @Override
                public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result) {
                    answer.done("ok");
                }

                @Override
                public void onAuthenticationError(int code, CharSequence message) {
                    answer.done(meaning(code));
                }
                // A finger or face it didn't know (onAuthenticationFailed) is left to Android's window: it says so and lets them try again.
            });
            return signal;
        } catch (Exception e) {
            answer.done("error");
            return null;
        }
    }

    /** What Android's error number means for the page. The numbers are Android's own BiometricPrompt.BIOMETRIC_ERROR_* values. */
    static String meaning(int code) {
        switch (code) {
            case 5:    // canceled (the app went to the background, or another window took over)
            case 10:   // the person closed the window
            case 13:   // the negative button (not shown here)
                return "cancel";
            case 11:   // no fingerprint or face enrolled
            case 12:   // no fingerprint or face sensor
            case 14:   // no screen lock set up
                return "none";
            default:   // 1 unavailable, 2 unable to process, 3 time out, 4 no space, 7 / 9 too many tries, 8 the maker's own
                return "error";
        }
    }
}
