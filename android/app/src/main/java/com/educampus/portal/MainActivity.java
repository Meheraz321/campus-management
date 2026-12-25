package com.educampus.portal;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;
import java.util.regex.Pattern;
import org.json.JSONException;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {

    private static final String PREFS_NAME = "educampus_mobile_auth";
    private static final String KEY_PKCE_VERIFIER = "pkce_verifier";
    private static final String KEY_PKCE_STATE = "pkce_state";
    private static final String KEY_PKCE_ROLE = "pkce_role";
    private static final String KEY_PKCE_TS = "pkce_ts";
    private static final String KEY_PENDING_CODE = "pending_code";
    private static final String KEY_PENDING_STATE = "pending_state";
    private static final String KEY_PENDING_ERROR = "pending_error";
    private static final String CALLBACK_SCHEME = "com.educampus.portal";
    private static final String CALLBACK_HOST = "auth-callback";
    private static final Pattern SAFE_TOKEN_PATTERN = Pattern.compile("^[A-Za-z0-9._-]+$");
    private static final Pattern SAFE_ROLE_PATTERN = Pattern.compile("^(STUDENT|TEACHER|HOD|PRINCIPAL)$");
    private static final long PKCE_TTL_MS = 10 * 60 * 1000L; // 10 minutes

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);

        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().addJavascriptInterface(new NativeAuthBridge(this), "NativeAndroidAuth");
        }

        handleAuthIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleAuthIntent(intent);
    }

    private SharedPreferences getAuthPrefs() {
        return getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
    }

    private void handleAuthIntent(Intent intent) {
        if (intent == null || !Intent.ACTION_VIEW.equals(intent.getAction())) {
            return;
        }
        Uri data = intent.getData();
        if (data == null) {
            return;
        }
        if (!CALLBACK_SCHEME.equals(data.getScheme()) || !CALLBACK_HOST.equals(data.getHost())) {
            return;
        }

        String code = data.getQueryParameter("code");
        String state = data.getQueryParameter("state");
        String error = data.getQueryParameter("error");

        SharedPreferences.Editor editor = getAuthPrefs().edit();
        if (error != null && !error.isEmpty()) {
            String safeErr = error.length() > 160 ? error.substring(0, 160) : error;
            editor.remove(KEY_PENDING_CODE);
            editor.putString(KEY_PENDING_STATE, sanitizeToken(state));
            editor.putString(KEY_PENDING_ERROR, safeErr);
            editor.apply();
            dispatchCallbackEventToWebView();
            return;
        }

        String safeCode = sanitizeToken(code);
        String safeState = sanitizeToken(state);
        if (safeCode.isEmpty() || safeState.isEmpty() || safeCode.length() > 2048 || safeState.length() > 256) {
            return;
        }

        editor.putString(KEY_PENDING_CODE, safeCode);
        editor.putString(KEY_PENDING_STATE, safeState);
        editor.remove(KEY_PENDING_ERROR);
        editor.apply();

        dispatchCallbackEventToWebView();
    }

    private String sanitizeToken(String value) {
        if (value == null) return "";
        String trimmed = value.trim();
        if (trimmed.isEmpty() || !SAFE_TOKEN_PATTERN.matcher(trimmed).matches()) {
            return "";
        }
        return trimmed;
    }

    private void dispatchCallbackEventToWebView() {
        runOnUiThread(() -> {
            if (getBridge() != null && getBridge().getWebView() != null) {
                WebView webView = getBridge().getWebView();
                webView.evaluateJavascript(
                    "window.dispatchEvent(new CustomEvent('nativeGoogleAuthCallback'));",
                    null
                );
            }
        });
    }

    public class NativeAuthBridge {

        private final MainActivity activity;

        NativeAuthBridge(MainActivity activity) {
            this.activity = activity;
        }

        @JavascriptInterface
        public boolean isAvailable() {
            return true;
        }

        @JavascriptInterface
        public boolean openExternalBrowser(String url) {
            if (url == null) return false;
            Uri uri = Uri.parse(url.trim());
            String scheme = uri.getScheme();
            if (!"https".equalsIgnoreCase(scheme)) {
                return false;
            }
            String host = uri.getHost();
            if (host == null || host.isEmpty()) {
                return false;
            }
            try {
                Intent browserIntent = new Intent(Intent.ACTION_VIEW, uri);
                browserIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                activity.startActivity(browserIntent);
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public boolean savePkceSession(String verifier, String state, String role) {
            String safeVerifier = sanitizeToken(verifier);
            String safeState = sanitizeToken(state);
            String safeRole = role != null && SAFE_ROLE_PATTERN.matcher(role.trim()).matches()
                ? role.trim()
                : "STUDENT";
            if (safeVerifier.isEmpty() || safeState.isEmpty()) {
                return false;
            }
            activity.getAuthPrefs().edit()
                .putString(KEY_PKCE_VERIFIER, safeVerifier)
                .putString(KEY_PKCE_STATE, safeState)
                .putString(KEY_PKCE_ROLE, safeRole)
                .putLong(KEY_PKCE_TS, System.currentTimeMillis())
                .remove(KEY_PENDING_CODE)
                .remove(KEY_PENDING_STATE)
                .remove(KEY_PENDING_ERROR)
                .apply();
            return true;
        }

        @JavascriptInterface
        public String consumePkceSession() {
            SharedPreferences prefs = activity.getAuthPrefs();
            String verifier = prefs.getString(KEY_PKCE_VERIFIER, "");
            String state = prefs.getString(KEY_PKCE_STATE, "");
            String role = prefs.getString(KEY_PKCE_ROLE, "STUDENT");
            long ts = prefs.getLong(KEY_PKCE_TS, 0L);

            prefs.edit()
                .remove(KEY_PKCE_VERIFIER)
                .remove(KEY_PKCE_STATE)
                .remove(KEY_PKCE_ROLE)
                .remove(KEY_PKCE_TS)
                .apply();

            if (verifier == null || verifier.isEmpty() || state == null || state.isEmpty()) {
                return "";
            }
            if (System.currentTimeMillis() - ts > PKCE_TTL_MS) {
                return "";
            }
            try {
                JSONObject json = new JSONObject();
                json.put("codeVerifier", verifier);
                json.put("state", state);
                json.put("role", role);
                return json.toString();
            } catch (JSONException e) {
                return "";
            }
        }

        @JavascriptInterface
        public String consumePendingAuthCallback() {
            SharedPreferences prefs = activity.getAuthPrefs();
            String code = prefs.getString(KEY_PENDING_CODE, "");
            String state = prefs.getString(KEY_PENDING_STATE, "");
            String error = prefs.getString(KEY_PENDING_ERROR, "");

            if ((code == null || code.isEmpty()) && (error == null || error.isEmpty())) {
                return "";
            }

            prefs.edit()
                .remove(KEY_PENDING_CODE)
                .remove(KEY_PENDING_STATE)
                .remove(KEY_PENDING_ERROR)
                .apply();

            try {
                JSONObject json = new JSONObject();
                if (code != null && !code.isEmpty()) json.put("code", code);
                if (state != null && !state.isEmpty()) json.put("state", state);
                if (error != null && !error.isEmpty()) json.put("error", error);
                return json.toString();
            } catch (JSONException e) {
                return "";
            }
        }
    }
}

