package app.rixu.workspace;

import androidx.activity.ComponentActivity;
import androidx.activity.OnBackPressedCallback;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Insets;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.text.TextUtils;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.CookieManager;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import java.io.ByteArrayInputStream;
import java.util.Collections;

// This activity lives in :browser. It has no workspace asset loader, file
// chooser, Javascript interface, or access to the assistant's message port.
public final class BrowserActivity extends ComponentActivity {
    private static boolean profileInitialized;
    private WebView web;
    private TextView host;
    private TextView back;
    private ProgressBar progress;

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    private TextView control(LinearLayout bar, String label, String description, Runnable action) {
        TextView button = new TextView(this);
        button.setText(label);
        button.setTextSize(22);
        button.setTextColor(0xff28374b);
        button.setContentDescription(description);
        button.setGravity(Gravity.CENTER);
        button.setOnClickListener(v -> action.run());
        button.setBackgroundResource(android.R.drawable.list_selector_background);
        bar.addView(button, dp(44), dp(48));
        return button;
    }

    @Override
    @SuppressWarnings({"SetJavaScriptEnabled", "deprecation"})
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        String address = getIntent().getDataString();
        if (!PreviewFiles.validAddress(address)) {
            finish();
            return;
        }
        if (Build.VERSION.SDK_INT >= 28 && !profileInitialized) {
            WebView.setDataDirectorySuffix("browser");
            profileInitialized = true;
        }
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(0xfffcfcfa);
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener((v, insets) -> {
                int types = WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime();
                Insets safe = insets.getInsets(types);
                v.setPadding(safe.left, safe.top, safe.right, safe.bottom);
                return new WindowInsets.Builder(insets).setInsets(types, Insets.NONE).build();
            });
        }
        LinearLayout bar = new LinearLayout(this);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setPadding(dp(4), 0, dp(4), 0);
        root.addView(bar, -1, dp(56));
        control(bar, "×", "关闭网页", this::finish);
        back = control(bar, "‹", "返回上一页", this::goBack);
        host = new TextView(this);
        host.setSingleLine();
        host.setEllipsize(TextUtils.TruncateAt.START);
        host.setTextDirection(View.TEXT_DIRECTION_LTR);
        host.setTextColor(0xff253348);
        host.setTextSize(14);
        host.setGravity(Gravity.CENTER);
        host.setPadding(dp(10), 0, dp(10), 0);
        GradientDrawable fill = new GradientDrawable();
        fill.setColor(0xffedf0f3);
        fill.setCornerRadius(dp(18));
        host.setBackground(fill);
        bar.addView(host, new LinearLayout.LayoutParams(0, dp(36), 1));
        control(bar, "↻", "重新加载", () -> web.reload());
        control(bar, "↗", "在外部浏览器中打开", () -> {
            String current = web.getUrl();
            if (!PreviewFiles.validAddress(current)) return;
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(current)).addCategory(Intent.CATEGORY_BROWSABLE));
            } catch (RuntimeException unavailable) {
                Toast.makeText(this, "没有可用的外部浏览器", Toast.LENGTH_SHORT).show();
            }
        });
        progress = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        root.addView(progress, -1, dp(2));
        web = new WebView(this);
        root.addView(web, new LinearLayout.LayoutParams(-1, 0, 1));
        setContentView(root);
        WebSettings settings = web.getSettings();
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setGeolocationEnabled(false);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setSupportMultipleWindows(true); // no onCreateWindow handler
        settings.setBuiltInZoomControls(true);
        settings.setDisplayZoomControls(false);
        settings.setJavaScriptEnabled(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, false);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                return !PreviewFiles.validAddress(req.getUrl().toString());
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
                if ("https".equals(req.getUrl().getScheme()) &&
                        (!req.isForMainFrame() || PreviewFiles.validAddress(req.getUrl().toString()))) return null;
                return new WebResourceResponse("text/plain", "UTF-8", 403, "Forbidden",
                        Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
            }
            @Override public void onPageStarted(WebView view, String url, Bitmap icon) {
                if (!PreviewFiles.validAddress(url)) {
                    view.stopLoading();
                    finish();
                    return;
                }
                updateAddress(url);
            }
            @Override public void doUpdateVisitedHistory(WebView view, String url, boolean reload) {
                updateAddress(url);
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onProgressChanged(WebView view, int value) {
                progress.setProgress(value);
                progress.setVisibility(value < 100 ? View.VISIBLE : View.INVISIBLE);
            }
        });
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override public void handleOnBackPressed() { goBack(); }
        });
        updateAddress(address);
        web.loadUrl(address);
    }

    private void updateAddress(String url) {
        host.setText(PreviewFiles.validAddress(url) ? Uri.parse(url).getAuthority() : "");
        back.setEnabled(web.canGoBack());
        back.setAlpha(back.isEnabled() ? 1f : .35f);
    }

    private void goBack() {
        if (web != null && web.canGoBack()) web.goBack();
        else finish();
    }

    @Override protected void onDestroy() {
        if (web != null) {
            ((LinearLayout) web.getParent()).removeView(web);
            web.destroy();
        }
        super.onDestroy();
    }
}
