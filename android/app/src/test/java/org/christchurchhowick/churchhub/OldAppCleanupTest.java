package org.christchurchhowick.churchhub;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import java.io.File;
import java.io.IOException;
import java.nio.file.Files;

import org.junit.Before;
import org.junit.Rule;
import org.junit.Test;
import org.junit.rules.TemporaryFolder;

/** OldAppCleanup on made-up folders (no phone needed). */
public class OldAppCleanupTest {
    @Rule public TemporaryFolder tmp = new TemporaryFolder();
    private File data, done;

    private static final String[] UNKNOWN = {
        "files/something-else", "shared_prefs/unknown.xml", "cache/other/file", "code_cache/other", "databases/unknown.db",
        "app_unknown/file",
    };

    @Before
    public void folders() throws IOException {
        data = tmp.newFolder("data");
        done = new File(data, "no_backup/" + OldAppCleanup.DONE);
    }

    private File make(String path) throws IOException {
        File f = new File(data, path);
        f.getParentFile().mkdirs();
        Files.write(f.toPath(), new byte[] { 1 });
        return f;
    }

    /** A file for a preference, a folder with something deep inside for the rest. */
    private void makeOld() throws IOException {
        for (String name : OldAppCleanup.OLD) make(name.startsWith("shared_prefs/") ? name : name + "/Default/deep/file");
    }

    private boolean run() { return OldAppCleanup.run(data, done, File::delete); }

    @Test
    public void oldGoesAndTheRestStays() throws IOException {
        makeOld();
        for (String name : OldAppCleanup.KEPT) make(name);
        for (String name : UNKNOWN) make(name);
        assertTrue(run());
        for (String name : OldAppCleanup.OLD) assertFalse(name, new File(data, name).exists());
        for (String name : OldAppCleanup.KEPT) assertTrue(name, new File(data, name).exists());
        for (String name : UNKNOWN) assertTrue(name, new File(data, name).exists());
        assertTrue(done.exists());
    }

    @Test
    public void nothingThereIsFine() {
        assertTrue(run());
        assertTrue(done.exists());
        assertEquals(1, data.list().length);   // only the note's own folder
    }

    @Test
    public void someFoldersMissing() throws IOException {
        make("app_webview/Default/Cookies");
        assertTrue(run());
        assertFalse(new File(data, "app_webview").exists());
    }

    @Test
    public void aFileThatCannotBeDeletedIsTriedAgain() throws IOException {
        makeOld();
        File stuck = make("app_webview/Default/stuck");
        assertFalse(OldAppCleanup.run(data, done, f -> { if (!f.equals(stuck)) f.delete(); }));
        assertTrue(stuck.exists());
        assertFalse(done.exists());
        assertFalse(new File(data, "cache/camera").exists());   // the others still went
        assertTrue(run());
        assertFalse(stuck.exists());
        assertTrue(done.exists());
    }

    @Test
    public void anErrorWhileDeletingIsSwallowed() throws IOException {
        makeOld();
        assertFalse(OldAppCleanup.run(data, done, f -> { throw new SecurityException(); }));
        assertFalse(done.exists());
    }

    @Test
    public void onceDoneItDeletesNothing() throws IOException {
        makeOld();
        assertTrue(run());
        File later = make("cache/camera/later");
        assertTrue(run());
        assertTrue(later.exists());
    }

    @Test
    public void aLinkIsNotFollowed() throws IOException {
        File outside = make("files/outside/keep");
        new File(data, "app_webview").mkdirs();
        Files.createSymbolicLink(new File(data, "app_webview/link").toPath(), outside.getParentFile().toPath());
        assertTrue(run());
        assertTrue(outside.exists());
    }

    @Test
    public void nothingKeptIsInsideAnythingDeleted() {
        for (String kept : OldAppCleanup.KEPT)
            for (String old : OldAppCleanup.OLD)
                assertFalse(kept, kept.equals(old) || kept.startsWith(old + "/") || old.startsWith(kept + "/"));
    }
}
