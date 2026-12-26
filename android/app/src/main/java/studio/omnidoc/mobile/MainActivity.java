package studio.omnidoc.mobile;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(SecureVaultPlugin.class);
        registerPlugin(AppUpdaterPlugin.class);
        registerPlugin(InAppAuthPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
