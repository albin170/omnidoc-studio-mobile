package studio.omnidoc.mobile;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.IntentSender;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.content.pm.SigningInfo;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.play.core.appupdate.AppUpdateInfo;
import com.google.android.play.core.appupdate.AppUpdateManager;
import com.google.android.play.core.appupdate.AppUpdateManagerFactory;
import com.google.android.play.core.install.InstallStateUpdatedListener;
import com.google.android.play.core.install.model.AppUpdateType;
import com.google.android.play.core.install.model.InstallStatus;
import com.google.android.play.core.install.model.UpdateAvailability;
import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Native Android update bridge supporting:
 * 1. Official Google Play In-App Updates API (Flexible & Immediate).
 * 2. Direct APK download with streaming SHA-256 verification, package & signing certificate
 *    compatibility checks, and user-confirmed Android package installer launch via FileProvider.
 */
@CapacitorPlugin(name = "AppUpdater")
public class AppUpdaterPlugin extends Plugin {
    private static final int PLAY_UPDATE_REQUEST_CODE = 2407;
    private static final String APK_DIR_NAME = "apk_updates";
    private static final String APK_FILE_NAME = "omnidoc-update.apk";

    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private final AtomicBoolean cancelRequested = new AtomicBoolean(false);
    private AppUpdateManager appUpdateManager;
    private InstallStateUpdatedListener installStateListener;

    private AppUpdateManager getUpdateManager() {
        if (appUpdateManager == null) {
            appUpdateManager = AppUpdateManagerFactory.create(getContext());
        }
        return appUpdateManager;
    }

    private String extractCertSha256(PackageInfo pkgInfo) {
        try {
            Signature[] sigs = null;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P && pkgInfo.signingInfo != null) {
                SigningInfo signingInfo = pkgInfo.signingInfo;
                if (signingInfo.hasMultipleSigners()) {
                    sigs = signingInfo.getApkContentsSigners();
                } else {
                    sigs = signingInfo.getSigningCertificateHistory();
                }
            } else {
                sigs = pkgInfo.signatures;
            }
            if (sigs == null || sigs.length == 0) return "";
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] digest = md.digest(sigs[0].toByteArray());
            return AppUpdaterLogic.bytesToHexLower(digest);
        } catch (Exception e) {
            return "";
        }
    }

    private long getPackageVersionCode(PackageInfo pkgInfo) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            return pkgInfo.getLongVersionCode();
        }
        return pkgInfo.versionCode;
    }

    private String resolveInstallerPackage(PackageManager pm, String packageName) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                return pm.getInstallSourceInfo(packageName).getInstallingPackageName();
            }
            return pm.getInstallerPackageName(packageName);
        } catch (Exception e) {
            return null;
        }
    }

    @PluginMethod
    public void getInstalledAppInfo(PluginCall call) {
        try {
            Context ctx = getContext();
            PackageManager pm = ctx.getPackageManager();
            String pkgName = ctx.getPackageName();
            int flags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                ? PackageManager.GET_SIGNING_CERTIFICATES
                : PackageManager.GET_SIGNATURES;
            PackageInfo info = pm.getPackageInfo(pkgName, flags);
            String installer = resolveInstallerPackage(pm, pkgName);
            boolean fromPlay = AppUpdaterLogic.isPlayStoreInstaller(installer);

            JSObject ret = new JSObject();
            ret.put("packageName", pkgName);
            ret.put("versionName", info.versionName != null ? info.versionName : "0.0.0");
            ret.put("versionCode", getPackageVersionCode(info));
            ret.put("signingCertSha256", extractCertSha256(info));
            ret.put("installerPackage", installer != null ? installer : "");
            ret.put("installChannel", fromPlay ? "play_store" : "direct_apk");
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Failed to read installed app metadata: " + e.getMessage());
        }
    }

    @PluginMethod
    public void checkPlayUpdate(PluginCall call) {
        try {
            getUpdateManager()
                .getAppUpdateInfo()
                .addOnSuccessListener(info -> {
                    JSObject ret = new JSObject();
                    int availability = info.updateAvailability();
                    boolean available = availability == UpdateAvailability.UPDATE_AVAILABLE
                        || availability == UpdateAvailability.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS;
                    ret.put("playAvailable", true);
                    ret.put("updateAvailable", available);
                    ret.put("availableVersionCode", info.availableVersionCode());
                    ret.put("updatePriority", info.updatePriority());
                    ret.put("flexibleAllowed", info.isUpdateTypeAllowed(AppUpdateType.FLEXIBLE));
                    ret.put("immediateAllowed", info.isUpdateTypeAllowed(AppUpdateType.IMMEDIATE));
                    ret.put("installStatus", info.installStatus());
                    call.resolve(ret);
                })
                .addOnFailureListener(err -> {
                    JSObject ret = new JSObject();
                    ret.put("playAvailable", false);
                    ret.put("updateAvailable", false);
                    ret.put("error", err.getMessage() != null ? err.getMessage() : "Play Store unavailable");
                    call.resolve(ret);
                });
        } catch (Exception e) {
            JSObject ret = new JSObject();
            ret.put("playAvailable", false);
            ret.put("updateAvailable", false);
            ret.put("error", e.getMessage() != null ? e.getMessage() : "Play Store unavailable");
            call.resolve(ret);
        }
    }

    @PluginMethod
    public void startPlayUpdate(PluginCall call) {
        String mode = call.getString("mode", "flexible");
        int updateType = "immediate".equalsIgnoreCase(mode)
            ? AppUpdateType.IMMEDIATE
            : AppUpdateType.FLEXIBLE;

        Activity activity = getActivity();
        if (activity == null) {
            call.reject("Activity unavailable for Play In-App Update flow.");
            return;
        }

        AppUpdateManager manager = getUpdateManager();
        if (installStateListener != null) {
            manager.unregisterListener(installStateListener);
        }
        installStateListener = state -> {
            JSObject progress = new JSObject();
            progress.put("installStatus", state.installStatus());
            progress.put("bytesDownloaded", state.bytesDownloaded());
            progress.put("totalBytesToDownload", state.totalBytesToDownload());
            progress.put("downloaded", state.installStatus() == InstallStatus.DOWNLOADED);
            notifyListeners("playUpdateProgress", progress);
        };
        manager.registerListener(installStateListener);

        manager.getAppUpdateInfo()
            .addOnSuccessListener(info -> {
                if (!info.isUpdateTypeAllowed(updateType)) {
                    call.reject("Requested Google Play update mode is not allowed for this release.");
                    return;
                }
                try {
                    boolean started = manager.startUpdateFlowForResult(
                        info,
                        updateType,
                        activity,
                        PLAY_UPDATE_REQUEST_CODE
                    );
                    JSObject ret = new JSObject();
                    ret.put("started", started);
                    ret.put("mode", updateType == AppUpdateType.IMMEDIATE ? "immediate" : "flexible");
                    call.resolve(ret);
                } catch (IntentSender.SendIntentException e) {
                    call.reject("Failed to launch Play In-App Update flow: " + e.getMessage());
                }
            })
            .addOnFailureListener(err -> call.reject("Play update check failed: " + err.getMessage()));
    }

    @PluginMethod
    public void completePlayUpdate(PluginCall call) {
        getUpdateManager()
            .completeUpdate()
            .addOnSuccessListener(unused -> {
                JSObject ret = new JSObject();
                ret.put("completed", true);
                call.resolve(ret);
            })
            .addOnFailureListener(err -> call.reject("Failed to complete Play update: " + err.getMessage()));
    }

    @PluginMethod
    public void cancelApkDownload(PluginCall call) {
        cancelRequested.set(true);
        JSObject ret = new JSObject();
        ret.put("cancelled", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void downloadAndVerifyApk(PluginCall call) {
        String urlStr = call.getString("url", "");
        String expectedSha = AppUpdaterLogic.normalizeSha256(call.getString("expectedSha256", ""));
        String expectedSig = AppUpdaterLogic.normalizeSha256(call.getString("expectedSigningSha256", ""));

        if (!AppUpdaterLogic.isHttpsUrl(urlStr)) {
            call.reject("Refusing non-HTTPS APK download URL.");
            return;
        }
        if (!AppUpdaterLogic.isValidSha256Hex(expectedSha)) {
            call.reject("A valid 64-character expectedSha256 checksum is required before downloading an APK update.");
            return;
        }

        cancelRequested.set(false);
        executor.execute(() -> {
            File apkDir = new File(getContext().getFilesDir(), APK_DIR_NAME);
            if (!apkDir.exists()) {
                apkDir.mkdirs();
            }
            File outFile = new File(apkDir, APK_FILE_NAME);
            HttpURLConnection conn = null;

            try {
                URL url = new URL(urlStr);
                conn = (HttpURLConnection) url.openConnection();
                conn.setInstanceFollowRedirects(true);
                conn.setConnectTimeout(15000);
                conn.setReadTimeout(30000);
                conn.connect();

                int code = conn.getResponseCode();
                if (code < 200 || code >= 300) {
                    call.reject("APK download failed with HTTP " + code);
                    return;
                }

                long totalBytes = conn.getContentLengthLong();
                long downloaded = 0;
                int lastPercent = -1;
                MessageDigest digest = MessageDigest.getInstance("SHA-256");

                try (InputStream in = new BufferedInputStream(conn.getInputStream());
                     FileOutputStream out = new FileOutputStream(outFile, false)) {
                    byte[] buffer = new byte[16384];
                    int read;
                    while ((read = in.read(buffer)) != -1) {
                        if (cancelRequested.get()) {
                            outFile.delete();
                            call.reject("DOWNLOAD_CANCELLED");
                            return;
                        }
                        out.write(buffer, 0, read);
                        digest.update(buffer, 0, read);
                        downloaded += read;

                        if (totalBytes > 0) {
                            int pct = (int) Math.min(100, (downloaded * 100L) / totalBytes);
                            if (pct != lastPercent) {
                                lastPercent = pct;
                                JSObject evt = new JSObject();
                                evt.put("bytesDownloaded", downloaded);
                                evt.put("totalBytes", totalBytes);
                                evt.put("percent", pct);
                                notifyListeners("apkDownloadProgress", evt);
                            }
                        }
                    }
                    out.flush();
                }

                String actualSha = AppUpdaterLogic.bytesToHexLower(digest.digest());
                if (!AppUpdaterLogic.sha256Matches(actualSha, expectedSha)) {
                    outFile.delete();
                    call.reject("CHECKSUM_MISMATCH: Downloaded APK SHA-256 did not match the verified release checksum.");
                    return;
                }

                // Verify Android package ID & signing certificate compatibility before exposing installer
                Context ctx = getContext();
                PackageManager pm = ctx.getPackageManager();
                int flags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                    ? PackageManager.GET_SIGNING_CERTIFICATES
                    : PackageManager.GET_SIGNATURES;
                PackageInfo archiveInfo = pm.getPackageArchiveInfo(outFile.getAbsolutePath(), flags);
                if (archiveInfo == null || !ctx.getPackageName().equals(archiveInfo.packageName)) {
                    outFile.delete();
                    call.reject("PACKAGE_MISMATCH: Downloaded APK does not match studio.omnidoc.mobile.");
                    return;
                }

                String archiveSig = extractCertSha256(archiveInfo);
                PackageInfo installedInfo = pm.getPackageInfo(ctx.getPackageName(), flags);
                String installedSig = extractCertSha256(installedInfo);

                if (AppUpdaterLogic.isValidSha256Hex(installedSig) && AppUpdaterLogic.isValidSha256Hex(archiveSig)) {
                    if (!AppUpdaterLogic.sha256Matches(archiveSig, installedSig)) {
                        outFile.delete();
                        call.reject("SIGNATURE_MISMATCH: Update APK signing certificate does not match installed app.");
                        return;
                    }
                }
                if (AppUpdaterLogic.isValidSha256Hex(expectedSig) && AppUpdaterLogic.isValidSha256Hex(archiveSig)) {
                    if (!AppUpdaterLogic.sha256Matches(archiveSig, expectedSig)) {
                        outFile.delete();
                        call.reject("SIGNATURE_MISMATCH: Update APK signing certificate does not match release manifest.");
                        return;
                    }
                }

                JSObject ret = new JSObject();
                ret.put("verified", true);
                ret.put("filePath", outFile.getAbsolutePath());
                ret.put("sha256", actualSha);
                ret.put("sizeBytes", downloaded);
                ret.put("archiveVersionName", archiveInfo.versionName != null ? archiveInfo.versionName : "");
                ret.put("archiveVersionCode", getPackageVersionCode(archiveInfo));
                ret.put("signingCertSha256", archiveSig);
                call.resolve(ret);
            } catch (Exception e) {
                if (outFile.exists()) {
                    outFile.delete();
                }
                call.reject("APK verification failed: " + (e.getMessage() != null ? e.getMessage() : e.getClass().getSimpleName()));
            } finally {
                if (conn != null) {
                    conn.disconnect();
                }
            }
        });
    }

    @PluginMethod
    public void installVerifiedApk(PluginCall call) {
        String filePath = call.getString("filePath", "");
        boolean openPermissionSettings = Boolean.TRUE.equals(call.getBoolean("openPermissionSettings", true));
        Context ctx = getContext();
        PackageManager pm = ctx.getPackageManager();

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !pm.canRequestPackageInstalls()) {
            if (openPermissionSettings) {
                Intent permIntent = new Intent(
                    Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + ctx.getPackageName())
                );
                permIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(permIntent);
            }
            JSObject ret = new JSObject();
            ret.put("launched", false);
            ret.put("needsPermission", true);
            call.resolve(ret);
            return;
        }

        File apkFile = new File(filePath);
        if (!apkFile.exists()) {
            call.reject("Verified APK file not found on device. Please download again.");
            return;
        }

        try {
            Uri apkUri = FileProvider.getUriForFile(ctx, ctx.getPackageName() + ".fileprovider", apkFile);
            Intent installIntent = new Intent(Intent.ACTION_VIEW);
            installIntent.setDataAndType(apkUri, "application/vnd.android.package-archive");
            installIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(installIntent);

            JSObject ret = new JSObject();
            ret.put("launched", true);
            ret.put("needsPermission", false);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Unable to launch Android package installer: " + e.getMessage());
        }
    }

    @Override
    protected void handleOnDestroy() {
        if (appUpdateManager != null && installStateListener != null) {
            appUpdateManager.unregisterListener(installStateListener);
        }
        executor.shutdownNow();
        super.handleOnDestroy();
    }
}
