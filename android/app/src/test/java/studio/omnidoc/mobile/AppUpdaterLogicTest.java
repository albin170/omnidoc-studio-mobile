package studio.omnidoc.mobile;

import static org.junit.Assert.*;

import org.junit.Test;

public class AppUpdaterLogicTest {
    private static final String SAMPLE_HEX =
        "fb82c807d4b6fd61a2ff0ac981324e15bfb5a328ad54cd594d019cd588ad4f48";

    @Test
    public void normalizesAndValidatesSha256() {
        String colonUpper =
            "FB:82:C8:07:D4:B6:FD:61:A2:FF:0A:C9:81:32:4E:15:BF:B5:A3:28:AD:54:CD:59:4D:01:9C:D5:88:AD:4F:48";
        assertEquals(SAMPLE_HEX, AppUpdaterLogic.normalizeSha256(colonUpper));
        assertTrue(AppUpdaterLogic.isValidSha256Hex(colonUpper));
        assertTrue(AppUpdaterLogic.sha256Matches(colonUpper, SAMPLE_HEX));
        assertFalse(AppUpdaterLogic.sha256Matches(SAMPLE_HEX, "0000"));
        assertFalse(AppUpdaterLogic.isValidSha256Hex("not-a-hex-digest"));
    }

    @Test
    public void enforcesHttpsAndPlayInstallerDetection() {
        assertTrue(AppUpdaterLogic.isHttpsUrl("https://omnidoc-studio-jet.vercel.app/api/v1/mobile-releases/manifest"));
        assertFalse(AppUpdaterLogic.isHttpsUrl("http://insecure.example.com/app.apk"));
        assertTrue(AppUpdaterLogic.isPlayStoreInstaller("com.android.vending"));
        assertFalse(AppUpdaterLogic.isPlayStoreInstaller("com.google.android.packageinstaller"));
        assertFalse(AppUpdaterLogic.isPlayStoreInstaller(null));
    }
}
