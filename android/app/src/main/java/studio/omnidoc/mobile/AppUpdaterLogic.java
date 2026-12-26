package studio.omnidoc.mobile;

import java.security.MessageDigest;

/**
 * Pure JVM helper logic for APK checksum & signing-certificate verification,
 * separated from Android framework classes for fast unit testing.
 */
public final class AppUpdaterLogic {
    private AppUpdaterLogic() {}

    public static String bytesToHexLower(byte[] bytes) {
        if (bytes == null) return "";
        StringBuilder sb = new StringBuilder(bytes.length * 2);
        for (byte b : bytes) {
            sb.append(String.format("%02x", b & 0xff));
        }
        return sb.toString();
    }

    public static String normalizeSha256(String raw) {
        if (raw == null) return "";
        return raw.trim().replace(":", "").toLowerCase();
    }

    public static boolean isValidSha256Hex(String raw) {
        String normalized = normalizeSha256(raw);
        if (normalized.length() != 64) return false;
        for (int i = 0; i < normalized.length(); i++) {
            char c = normalized.charAt(i);
            boolean hex = (c >= '0' && c <= '9') || (c >= 'a' && c <= 'f');
            if (!hex) return false;
        }
        return true;
    }

    public static boolean sha256Matches(String actualSha256, String expectedSha256) {
        if (!isValidSha256Hex(actualSha256) || !isValidSha256Hex(expectedSha256)) {
            return false;
        }
        return MessageDigest.isEqual(
            normalizeSha256(actualSha256).getBytes(),
            normalizeSha256(expectedSha256).getBytes()
        );
    }

    public static boolean isHttpsUrl(String url) {
        return url != null && url.trim().toLowerCase().startsWith("https://");
    }

    public static boolean isPlayStoreInstaller(String installerPackageName) {
        return "com.android.vending".equals(installerPackageName);
    }
}
