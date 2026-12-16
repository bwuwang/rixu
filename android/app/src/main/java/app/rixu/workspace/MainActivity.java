package app.rixu.workspace;

import android.animation.ValueAnimator;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.graphics.Color;
import android.graphics.Bitmap;
import android.net.Uri;
import android.os.Build;
import android.speech.RecognizerIntent;
import android.view.HapticFeedbackConstants;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.TextView;
import androidx.activity.OnBackPressedCallback;

import androidx.webkit.JavaScriptReplyProxy;
import androidx.webkit.WebViewAssetLoader;
import androidx.webkit.WebMessageCompat;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.util.Collections;

public final class MainActivity extends androidx.activity.ComponentActivity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String ORIGIN = "https://" + HOST;
    private static final String ENTRY_PATH = "/assets/index.html";
    private static final int MIN_WEBVIEW_MAJOR = 108;
    private FrameLayout content;
    private NativeWorkspace surface;

    @Override public boolean dispatchTouchEvent(android.view.MotionEvent event) {
        if (surface != null && event.getActionMasked() == android.view.MotionEvent.ACTION_UP)
            surface.lastTouch(event.getX(), event.getY());
        return super.dispatchTouchEvent(event);
    }
    private WebView webView;
    private LedgerFiles ledgerFiles;
    private PreviewFiles previewFiles;
    private boolean overlayOpen;
    private boolean resumed;
    private android.net.ConnectivityManager networkMonitor;
    private final android.net.ConnectivityManager.NetworkCallback networkChanges =
            new android.net.ConnectivityManager.NetworkCallback() {
                private void refreshConnection() {
                    runOnUiThread(() -> {
                        if (resumed) evaluate("window.rixuNetworkChanged?.()");
                    });
                }
                @Override public void onAvailable(android.net.Network network) { refreshConnection(); }
                @Override public void onLost(android.net.Network network) { refreshConnection(); }
            };
    private boolean screenProtected = true;
    private long screenRevision;
    private boolean keyboardVisible;
    private final OnBackPressedCallback backCallback = new OnBackPressedCallback(false) {
        @Override public void handleOnBackPressed() { handleWorkspaceBack(); }
    };
    private static final int DICTATE_COMMENT = 728;
    private String commentRequest;

    @Override
    protected void onCreate(Bundle savedState) {
        super.onCreate(savedState);
        getOnBackPressedDispatcher().addCallback(this, backCallback);
        protectWindow();
        if (Build.VERSION.SDK_INT >= 31) getWindow().setHideOverlayWindows(true);
        if (Build.VERSION.SDK_INT >= 33) setRecentsScreenshotEnabled(false);
        content = new FrameLayout(this);
        setContentView(content);
        configureWindow();
        content.setBackgroundColor(0xffecf5fc);

        if (!supportedWebView()) {
            TextView message = new TextView(this);
            message.setText(R.string.webview_required);
            message.setTextSize(17);
            message.setGravity(Gravity.CENTER);
            int padding = Math.round(24 * getResources().getDisplayMetrics().density);
            message.setPadding(padding, padding, padding, padding);
            content.addView(message, new FrameLayout.LayoutParams(-1, -1));
            return;
        }

        WebViewAssetLoader loader = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();
        // The off-screen, network-disabled script host retains the previous
        // IndexedDB origin. Android Views own the window and all interaction.
        surface = new NativeWorkspace(this, content, this::evaluate);
        webView = new WebView(this);
        previewFiles = new PreviewFiles(this, script -> {
            if (webView != null && isWorkspaceView(webView)) evaluate(script);
        });
        ledgerFiles = new LedgerFiles(this, script -> {
            if (webView != null && isWorkspaceView(webView)) evaluate(script);
        });
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setBlockNetworkLoads(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        // WebView text scaling is independent of page zoom.
        settings.setTextZoom(Math.round(100 * getResources().getConfiguration().fontScale));
        webView.setWebViewClient(new WorkspaceClient(loader));
        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            WebViewCompat.addWebMessageListener(webView, "rixuNative", Collections.singleton(ORIGIN),
                    (view, message, sourceOrigin, isMainFrame, reply) -> {
                        if (isMainFrame && isAppOrigin(sourceOrigin) && message.getType() == WebMessageCompat.TYPE_STRING) {
                            receiveWorkspaceMessage(view, message.getData(), reply);
                        }
                    });
        }
        String action = getIntent().getAction();
        webView.loadUrl(ORIGIN + ENTRY_PATH + (LedgerReminder.OPEN.equals(action) ? "#ledger" :
                TaskAlarm.OPEN.equals(action) ? "#due" : "#today"));
        content.requestApplyInsets();
    }

    private boolean supportedWebView() {
        PackageInfo provider = WebView.getCurrentWebViewPackage();
        if (provider == null || provider.versionName == null) return false;
        String majorVersion = provider.versionName.split("\\.", 2)[0];
        try {
            return Integer.parseInt(majorVersion) >= MIN_WEBVIEW_MAJOR;
        } catch (NumberFormatException ignored) {
            return false;
        }
    }

    @SuppressWarnings("deprecation")
    private void configureWindow() {
        Window window = getWindow();
        WindowCompat.setDecorFitsSystemWindows(window, false);
        window.setStatusBarColor(Color.TRANSPARENT);
        window.setNavigationBarColor(Build.VERSION.SDK_INT >= 27 ? Color.TRANSPARENT : 0x66000000);
        if (Build.VERSION.SDK_INT >= 29) {
            window.setNavigationBarContrastEnforced(false);
            window.setStatusBarContrastEnforced(false);
        }
        if (Build.VERSION.SDK_INT >= 28) {
            android.view.WindowManager.LayoutParams attrs = window.getAttributes();
            attrs.layoutInDisplayCutoutMode = Build.VERSION.SDK_INT >= 30
                    ? android.view.WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
                    : android.view.WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            window.setAttributes(attrs);
        }
        // Let Compose place interactive elements inside safe areas while artwork stays full bleed.
        ViewCompat.setOnApplyWindowInsetsListener(content, (view, insets) -> {
            updateKeyboard(insets.isVisible(WindowInsetsCompat.Type.ime()));
            return insets;
        });
    }

    private void receiveWorkspaceMessage(WebView view, String json, JavaScriptReplyProxy reply) {
        if (json == null || json.length() > 4 * 1024 * 1024) return;
        try {
            JSONObject message = new JSONObject(json);
            if (!isWorkspaceView(view)) return;
            if ("screen".equals(message.optString("type"))) {
                screenProtected=message.optBoolean("secure",true);
                if(screenProtected)protectWindow();
                overlayOpen=message.optBoolean("canBack");
                updateBackCallback();
                surface.draw(message);
                releaseAfterDraw();
                return;
            }
            if ("taskAlarm".equals(message.optString("type"))) {
                TaskAlarm.sync(this,message.optJSONArray("schedule"),message.optBoolean("request"));
                return;
            }
            if ("toast".equals(message.optString("type"))) {
                android.widget.Toast.makeText(this,message.optString("text"),android.widget.Toast.LENGTH_SHORT).show();
                return;
            }
            if ("celebrate".equals(message.optString("type"))) {surface.celebrate(message);return;}
            if (json.length() > 16 * 1024 && !("model".equals(message.optString("type"))
                    && "reply".equals(message.optString("action")))) return;
            switch (message.optString("type")) {
                case "screenPrivacy":
                    if (!isWorkspaceView(view)) return;
                    updateScreenPrivacy(message.optBoolean("blocked", true), message.optInt("token", -1));
                    break;
                case "theme":
                    String canvas = message.optString("canvas");
                    if (canvas.matches("#[0-9a-fA-F]{6}")) {
                        content.setBackgroundColor(Color.parseColor(canvas));
                    }
                    break;
                case "overlay":
                    overlayOpen = message.optBoolean("open");
                    updateBackCallback();
                    break;
                case "haptic":
                    if (!isWorkspaceView(view) || !view.hasWindowFocus()) return;
                    int feedback = HapticFeedbackConstants.CLOCK_TICK;
                    if ("confirm".equals(message.optString("kind"))) {
                        feedback = Build.VERSION.SDK_INT >= 30
                            ? HapticFeedbackConstants.CONFIRM : HapticFeedbackConstants.VIRTUAL_KEY;
                    }
                    view.performHapticFeedback(feedback);
                    break;
                case "dictateComment":
                    if (resumed && commentRequest == null)
                        dictateComment(message.optString("id"));
                    break;
                case "preview":
                    if (resumed) previewFiles.handle(message);
                    break;
                case "ledgerRead":
                case "ledgerExport":
                case "ledgerChunk":
                case "ledgerWrite":
                    if (isWorkspaceView(view)) ledgerFiles.handle(message);
                    break;
                case "ledgerReminder":
                    if (isWorkspaceView(view)) {
                        LedgerReminder.update(this, message.optString("time"));
                        if (!LedgerReminder.allowed(this) && !message.optString("time").isEmpty()) {
                            if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS)
                                    != android.content.pm.PackageManager.PERMISSION_GRANTED) {
                                requestPermissions(new String[]{android.Manifest.permission.POST_NOTIFICATIONS}, 512);
                            } else showNotificationHint();
                        }
                    }
                    break;
                case "model":
                    if (!isWorkspaceView(view)) return;
                    WorkspaceModels.get(this).submit(message, result -> runOnUiThread(() -> {
                        if (isWorkspaceView(view) && WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
                            reply.postMessage(result);
                        }
                    }));
                    break;
                default:
                    break;
            }
        } catch (JSONException ignored) {
            // The bundled page sends structured messages only.
        }
    }

    private void protectWindow() {
        screenRevision++;
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
    }

    private boolean isLedger(WebView view) {
        return view.getUrl() != null && "ledger".equals(Uri.parse(view.getUrl()).getFragment());
    }

    private void updateScreenPrivacy(boolean blocked, int token) {
        screenProtected = blocked;
        if (blocked) {
            protectWindow();
            // The page masks newly sensitive content until Android applies the flag.
            WebView view = webView;
            view.postOnAnimation(() -> {
                if (token >= 0 && screenProtected && isWorkspaceView(view))
                    evaluate("window.rixuPrivacyReady?.(" + token + ")");
            });
        } else {
            releaseAfterDraw();
        }
    }

    private void releaseAfterDraw() {
        final WebView view = webView;
        if (!resumed || screenProtected || view == null || !isWorkspaceView(view) || isLedger(view)) return;
        final long requested = ++screenRevision;
        // Wait for two native frames before releasing the previous protected screen.
        content.postOnAnimation(() -> content.postOnAnimation(() -> {
                    if (requested == screenRevision && resumed && !screenProtected &&
                            isWorkspaceView(view) && !isLedger(view)) {
                        getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
                    }
        }));
    }

    private boolean isWorkspaceView(WebView view) {
        if (view != webView) return false;
        String url = view.getUrl();
        return url != null && isWorkspace(Uri.parse(url));
    }

    // The system speech activity receives no conversation text or credentials.
    private void dictateComment(String id) {
        if (!id.matches("[a-zA-Z0-9_-]{1,64}")) return;
        commentRequest = id;
        try {
            Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                    .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                    .putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true)
                    .putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
                    .putExtra(RecognizerIntent.EXTRA_PROMPT, "说出你的评论");
            startActivityForResult(intent, DICTATE_COMMENT);
        } catch (android.content.ActivityNotFoundException | SecurityException error) {
            finishComment("", true);
        }
    }

    private void finishComment(String value, boolean unavailable) {
        String id = commentRequest;
        commentRequest = null;
        if (id != null && webView != null && isWorkspaceView(webView))
            evaluate("window.rixuCommentResult?.(" + JSONObject.quote(id) + "," + JSONObject.quote(value) + "," + unavailable + ")");
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request == DICTATE_COMMENT) {
            java.util.ArrayList<String> words = result == RESULT_OK && data != null
                    ? data.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS) : null;
            finishComment(words == null || words.isEmpty() || words.get(0) == null ? "" : words.get(0), false);
            return;
        }
        if (previewFiles != null) previewFiles.result(request, result, data);
        if (ledgerFiles != null) ledgerFiles.result(request, result, data);
    }

    @Override
    public void onRequestPermissionsResult(int request, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(request, permissions, results);
        if (request == 512 && !LedgerReminder.allowed(this)) showNotificationHint();
        if (request==736 && (results.length==0 || results[0]!=android.content.pm.PackageManager.PERMISSION_GRANTED))
            android.widget.Toast.makeText(this,"系统通知未开启，仍会在应用内提醒。",android.widget.Toast.LENGTH_SHORT).show();
    }

    private void showNotificationHint() {
        if (webView != null && isWorkspaceView(webView)) {
            evaluate("window.rixuLedgerNotice?.('提醒时间已保存。请在系统设置中允许日序发送记账通知。')");
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        if (TaskAlarm.OPEN.equals(intent.getAction())) evaluate("window.nativeWake?.()");
        if (LedgerReminder.OPEN.equals(intent.getAction()) && !overlayOpen && webView != null && isWorkspaceView(webView)) {
            protectWindow();
            evaluate("window.nativeNavigate?.('ledger')");
        }
    }

    private void updateKeyboard(boolean visible) {
        if (visible == keyboardVisible) return;
        keyboardVisible = visible;
        evaluate("window.rixuExperience?.keyboard(" + visible + ")");
    }

    private void evaluate(String script) {
        if (webView != null) webView.evaluateJavascript(script, null);
    }

    private void publishSystemState() {
        evaluate("window.rixuExperience?.keyboard(" + keyboardVisible + ");"
                + "window.rixuExperience?.reduceMotion(" + !ValueAnimator.areAnimatorsEnabled() + ");"
                + "window.rixuExperience?.refreshTheme()");
    }

    @Override
    protected void onResume() {
        super.onResume();
        resumed = true;
        if (webView != null) releaseAfterDraw();
        publishSystemState();
        evaluate("window.dispatchEvent(new Event('rixu-resume'))");
        try {
            networkMonitor = getSystemService(android.net.ConnectivityManager.class);
            if (networkMonitor != null) networkMonitor.registerDefaultNetworkCallback(networkChanges);
        } catch (RuntimeException unavailable) {
            networkMonitor = null; // The user can still refresh manually.
        }
    }

    @Override
    protected void onPause() {
        resumed = false;
        if (networkMonitor != null) {
            networkMonitor.unregisterNetworkCallback(networkChanges);
            networkMonitor = null;
        }
        protectWindow();
        evaluate("window.nativePause?.()");
        super.onPause();
    }

    private boolean awayFromToday() {
        if (webView == null || webView.getUrl() == null) return false;
        String fragment = Uri.parse(webView.getUrl()).getFragment();
        return fragment != null && !fragment.isEmpty() && !"today".equals(fragment);
    }

    private void updateBackCallback() {
        backCallback.setEnabled(webView != null && overlayOpen);
    }

    private void handleWorkspaceBack() {
        if (webView == null) return;
        if (overlayOpen) {
            webView.evaluateJavascript("window.rixuHandleBack?.() === true", handled -> {
                if (!"true".equals(handled)) {
                    overlayOpen = false;
                    goBackInWorkspace();
                }
            });
        } else {
            goBackInWorkspace();
        }
    }

    private void goBackInWorkspace() {
        if (webView == null) return;
        if (webView.canGoBack()) webView.goBack();
        else if (awayFromToday()) evaluate("location.replace('#today')");
        else {
            updateBackCallback();
            finish();
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            if(surface!=null)surface.close();
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

    private static boolean isWorkspace(Uri uri) {
        return isAppOrigin(uri) && ENTRY_PATH.equals(uri.getEncodedPath()) && uri.getQuery() == null;
    }

    private static boolean isAppOrigin(Uri uri) {
        return "https".equals(uri.getScheme()) && HOST.equals(uri.getEncodedAuthority());
    }

    private final class WorkspaceClient extends WebViewClient {
        private final WebViewAssetLoader loader;

        WorkspaceClient(WebViewAssetLoader loader) {
            this.loader = loader;
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            // Local, opaque sandbox frames contain the sanitized HTML previews.
            // The workspace still rejects all network and file subframes.
            if (!request.isForMainFrame()) return !"about:srcdoc".equals(request.getUrl().toString());
            return !isWorkspace(request.getUrl());
        }

        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            if (request.isForMainFrame() && isWorkspace(request.getUrl())) {
                WebResourceResponse asset = loader.shouldInterceptRequest(request.getUrl());
                if (asset != null) return asset;
            }
            return new WebResourceResponse("text/plain", "UTF-8", 403, "Forbidden",
                    Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
        }

        @Override
        public void onPageStarted(WebView view, String url, Bitmap favicon) {
            screenProtected = true;
            protectWindow();
        }

        @Override
        public void onPageFinished(WebView view, String url) {
            if (!isWorkspace(Uri.parse(url))) return;
            evaluate("window.rixuSyncPrivacy?.()");
            publishSystemState();
            updateBackCallback();
        }

        @Override
        public void doUpdateVisitedHistory(WebView view, String url, boolean isReload) {
            if ("ledger".equals(Uri.parse(url).getFragment())) protectWindow();
            else releaseAfterDraw();
            updateBackCallback();
        }
    }
}
