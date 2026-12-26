package studio.omnidoc.mobile;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import androidx.browser.customtabs.CustomTabColorSchemeParams;
import androidx.browser.customtabs.CustomTabsIntent;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Opens Google OAuth inside an in-app Chrome Custom Tab overlay attached to the current
 * MainActivity task so completing Google sign-in returns straight back to the app via
 * omnidoc://auth/callback without leaving the user stuck on the web app in an external browser.
 */
@CapacitorPlugin(name = "InAppAuth")
public class InAppAuthPlugin extends Plugin {
    @PluginMethod
    public void openAuthSession(PluginCall call) {
        String urlStr = call.getString("url", "");
        if (urlStr == null || !urlStr.startsWith("https://")) {
            call.reject("In-app auth requires a valid HTTPS URL.");
            return;
        }

        Activity activity = getActivity();
        if (activity == null) {
            call.reject("Activity unavailable for in-app authentication.");
            return;
        }

        activity.runOnUiThread(() -> {
            Uri uri = Uri.parse(urlStr);
            try {
                CustomTabColorSchemeParams colorParams = new CustomTabColorSchemeParams.Builder()
                    .setToolbarColor(Color.parseColor("#080D18"))
                    .setSecondaryToolbarColor(Color.parseColor("#101A2C"))
                    .setNavigationBarColor(Color.parseColor("#080D18"))
                    .build();

                CustomTabsIntent customTabsIntent = new CustomTabsIntent.Builder()
                    .setDefaultColorSchemeParams(colorParams)
                    .setShowTitle(true)
                    .setShareState(CustomTabsIntent.SHARE_STATE_OFF)
                    .build();

                // Launch inside the existing app task (no FLAG_ACTIVITY_NEW_TASK) so
                // omnidoc://auth/callback closes the Custom Tab and resumes MainActivity (singleTask).
                customTabsIntent.launchUrl(activity, uri);

                JSObject ret = new JSObject();
                ret.put("opened", true);
                ret.put("mode", "custom_tab");
                call.resolve(ret);
            } catch (Exception primaryErr) {
                try {
                    Intent fallback = new Intent(Intent.ACTION_VIEW, uri);
                    activity.startActivity(fallback);
                    JSObject ret = new JSObject();
                    ret.put("opened", true);
                    ret.put("mode", "system_browser");
                    call.resolve(ret);
                } catch (Exception fallbackErr) {
                    call.reject("Unable to launch authentication view: " + fallbackErr.getMessage());
                }
            }
        });
    }
}
