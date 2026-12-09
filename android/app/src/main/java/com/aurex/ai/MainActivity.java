package com.aurex.ai;

import android.app.Activity;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.widget.Toast;
import androidx.credentials.Credential;
import androidx.credentials.CredentialManager;
import androidx.credentials.CredentialManagerCallback;
import androidx.credentials.GetCredentialRequest;
import androidx.credentials.GetCredentialResponse;
import androidx.credentials.exceptions.GetCredentialException;
import com.google.android.libraries.identity.googleid.GetGoogleIdOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;
import java.util.concurrent.Executor;
import java.util.concurrent.Executors;
import org.json.JSONObject;

public class MainActivity extends Activity {
    private WebView web;
    private CredentialManager credentialManager;
    private final Executor executor = Executors.newSingleThreadExecutor();
    private static final String WEB_CLIENT_ID = "224054895079-rnur4npc7td0qn0oq97uo75lrca7aooh.apps.googleusercontent.com";

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        credentialManager = CredentialManager.create(this);
        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !"127.0.0.1".equals(request.getUrl().getHost()) && !"localhost".equals(request.getUrl().getHost());
            }
        });
        web.addJavascriptInterface(new NativeGoogle(), "AurexNative");
        setContentView(web);
        web.loadUrl("http://127.0.0.1:3000");
    }

    private class NativeGoogle {
        @JavascriptInterface public void signIn() {
            runOnUiThread(() -> {
                GetGoogleIdOption option = new GetGoogleIdOption.Builder()
                    .setFilterByAuthorizedAccounts(false)
                    .setServerClientId(WEB_CLIENT_ID)
                    .setAutoSelectEnabled(false)
                    .build();
                GetCredentialRequest request = new GetCredentialRequest.Builder()
                    .addCredentialOption(option).build();
                credentialManager.getCredentialAsync(MainActivity.this, request, null, executor,
                    new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                        @Override public void onResult(GetCredentialResponse response) {
                            try {
                                Credential credential = response.getCredential();
                                if (credential instanceof androidx.credentials.CustomCredential &&
                                    GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL.equals(credential.getType())) {
                                    GoogleIdTokenCredential google = GoogleIdTokenCredential.createFrom(((androidx.credentials.CustomCredential) credential).getData());
                                    JSONObject payload = new JSONObject();
                                    payload.put("idToken", google.getIdToken());
                                    payload.put("displayName", google.getDisplayName());
                                    payload.put("email", google.getId());
                                    final String json = payload.toString();
                                    runOnUiThread(() -> web.evaluateJavascript("window.__aurexNativeGoogleSuccess && window.__aurexNativeGoogleSuccess(" + JSONObject.quote(json) + ")", null));
                                } else fail("Unsupported Google credential");
                            } catch (Exception e) { fail(e.getMessage()); }
                        }
                        @Override public void onError(GetCredentialException e) { fail(e.getMessage()); }
                    });
            });
        }
        private void fail(String message) {
            final String m = message == null ? "Google sign-in failed" : message;
            runOnUiThread(() -> web.evaluateJavascript("window.__aurexNativeGoogleError && window.__aurexNativeGoogleError(" + JSONObject.quote(m) + ")", null));
        }
    }

    @Override public void onBackPressed() {
        if (web != null && web.canGoBack()) web.goBack(); else super.onBackPressed();
    }
}
