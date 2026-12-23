package org.christchurchhowick.churchhub;

import java.io.File;
import java.nio.file.Files;
import java.nio.file.LinkOption;

/**
 * The older app (a WebView, up to December 2026) kept its own sign-in, an offline copy of church records and any change still
 * waiting to be sent in this app's private storage. This app installs over it and never reads that copy, so it is deleted the
 * first time the app starts (docs/ANDROID.md, docs/POPIA.md "The Android app").
 *
 * Only the names in OLD are deleted, never "everything". Plain Java, so it is tested without a phone (OldAppCleanupTest).
 * Nothing is logged and nothing is sent anywhere.
 */
final class OldAppCleanup {
    private OldAppCleanup() {}

    /** The note that the clean-up is finished. Kept in no_backup, so it never travels to another phone. */
    static final String DONE = "old_app_cleared";

    /**
     * What the older app left, under the app's data folder. Its own code wrote only cache/camera and no preferences: the rest is
     * what Android's WebView writes for the app that uses it. This app uses no WebView.
     */
    static final String[] OLD = {
        // The WebView's profile: the sign-in, local storage, the databases (IndexedDB: the offline copy of church records and
        // the changes waiting to be sent), cookies, the service worker and its saved files
        "app_webview",
        // The WebView's drawing cache
        "app_textures",
        // The WebView's web cache, including its compiled-script "Code Cache"
        "cache/WebView",
        // The same under the name older WebView versions used
        "cache/org.chromium.android_webview",
        // Photos taken with the older app's "Add photo" camera step
        "cache/camera",
        // The WebView's part of Android's code cache (Android also empties code_cache itself at every update)
        "code_cache/WebView",
        // The WebView's own preference files, and the .bak Android may leave beside one
        "shared_prefs/WebViewChromiumPrefs.xml",
        "shared_prefs/WebViewChromiumPrefs.xml.bak",
        "shared_prefs/WebViewProfilePrefsDefault.xml",
        "shared_prefs/WebViewProfilePrefsDefault.xml.bak",
        "shared_prefs/AwOriginVisitLoggerPrefs.xml",
        "shared_prefs/AwOriginVisitLoggerPrefs.xml.bak",
    };

    /**
     * What androidbrowserhelper 2.7.4 keeps for this app, and must survive: whether notifications were asked for and which
     * browser may show them; which browser the app was opened with; and the opening picture (not used today).
     */
    static final String[] KEPT = {
        "shared_prefs/com.google.androidbrowserhelper.xml",
        "shared_prefs/TrustedWebActivityLauncherPrefs.xml",
        "shared_prefs/splashImagePrefs.xml",
        "files/twa_splash",
    };

    /** How one file or empty folder is removed (a test passes one that fails). */
    interface Remover { void remove(File f); }

    /**
     * Deletes what is left of OLD. Returns true, and notes it in `done`, only when none of it is left; otherwise the next start
     * tries again. Never throws.
     */
    static boolean run(File data, File done, Remover remover) {
        try {
            if (done.exists()) return true;
            for (String name : OLD) {
                try { delete(new File(data, name), remover); } catch (Throwable ignored) { /* the others still go */ }
            }
            for (String name : OLD) {
                // Not "exists": a file that cannot be looked at counts as still there.
                if (!Files.notExists(new File(data, name).toPath(), LinkOption.NOFOLLOW_LINKS)) return false;
            }
            File folder = done.getParentFile();
            if (folder != null) folder.mkdirs();
            done.createNewFile();
            return done.exists();
        } catch (Throwable ignored) {
            return false;
        }
    }

    /** A folder is emptied first. A link is removed itself and never followed. */
    private static void delete(File f, Remover remover) {
        if (!Files.isSymbolicLink(f.toPath()) && f.isDirectory()) {
            File[] inside = f.listFiles();
            if (inside != null) for (File child : inside) delete(child, remover);
        }
        remover.remove(f);
    }
}
