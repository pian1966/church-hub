package org.christchurchhowick.churchhub;

import android.app.Application;
import android.os.Process;

import java.io.File;

/** Runs when the app's process starts. Its one job: clear what the older app left (OldAppCleanup), off the main thread. */
public class ChurchAndTrellisApp extends Application {
    @Override
    public void onCreate() {
        super.onCreate();
        try {
            new Thread(() -> {
                try {
                    Process.setThreadPriority(Process.THREAD_PRIORITY_BACKGROUND);
                    OldAppCleanup.run(getDataDir(), new File(getNoBackupFilesDir(), OldAppCleanup.DONE), File::delete);
                } catch (Throwable ignored) { /* never stops the app; tried again next time */ }
            }).start();
        } catch (Throwable ignored) { /* the same */ }
    }
}
