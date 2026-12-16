package app.rixu.workspace;

import android.app.Activity;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Bundle;
import android.provider.OpenableColumns;
import android.util.Base64;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URI;
import java.util.Arrays;
import java.util.function.Consumer;

// User-initiated operations only. File permissions are not retained and web
// pages never navigate the WebView that owns the model and ledger bridges.
final class PreviewFiles {
    private static final int PICK = 731, SAVE = 732, LIMIT = 8 * 1024 * 1024;
    private static final String DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    private static final String XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    private final Activity activity;
    private final Consumer<String> evaluate;
    private int pending;
    private String ticket;
    private String filename;
    private ByteArrayOutputStream output;

    PreviewFiles(Activity activity, Consumer<String> evaluate) {
        this.activity = activity;
        this.evaluate = evaluate;
    }

    private void report(String message) {
        activity.runOnUiThread(() -> evaluate.accept("window.rixuPreviewNotice?.(" + JSONObject.quote(message) + ")"));
    }

    static boolean validAddress(String address) {
        if (address == null || address.length() > 2048 || address.indexOf('\\') >= 0) return false;
        try {
            URI uri = URI.create(address);
            return "https".equals(uri.getScheme()) && uri.getHost() != null &&
                    uri.getRawUserInfo() == null && !"appassets.androidplatform.net".equalsIgnoreCase(uri.getHost());
        } catch (IllegalArgumentException invalid) {
            return false;
        }
    }

    private void openBrowser(String address, boolean internal) {
        if (!validAddress(address)) {
            report("请选择有效的 HTTPS 链接。");
            return;
        }
        URI uri = URI.create(address);
        if (internal) {
            activity.startActivity(new Intent(activity, BrowserActivity.class).setData(Uri.parse(uri.toASCIIString())));
            return;
        }
        // Custom Tabs protocol. A browser without support can open the same URL normally.
        Bundle extras = new Bundle();
        extras.putBinder("android.support.customtabs.extra.SESSION", null);
        Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(uri.toASCIIString()));
        intent.addCategory(Intent.CATEGORY_BROWSABLE);
        intent.putExtras(extras);
        intent.putExtra("android.support.customtabs.extra.TITLE_VISIBILITY", 1);
        activity.startActivity(intent);
    }

    private String mime(String suffix) {
        return switch (suffix) {
            case "xlsx" -> XLSX;
            case "docx" -> DOCX;
            case "html" -> "text/html";
            case "md" -> "text/markdown";
            case "csv" -> "text/csv";
            case "json" -> "application/json";
            case "txt","tsv" -> "text/plain";
            default -> throw new IllegalArgumentException();
        };
    }

    void handle(JSONObject message) {
        if (pending != 0) return;
        String op = message.optString("op");
        String id = message.optString("ticket");
        try {
            if ("website".equals(op) || "browse".equals(op)) {
                openBrowser(message.optString("url"), "browse".equals(op));
                return;
            }
            if (!id.matches("[a-f0-9-]{16,48}")) return;
            switch (op) {
                case "read" -> {
                    output = null;
                    ticket = id;
                    pending = PICK;
                    activity.startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT)
                            .addCategory(Intent.CATEGORY_OPENABLE).setType("*/*")
                            .putExtra(Intent.EXTRA_LOCAL_ONLY, true)
                            .putExtra(Intent.EXTRA_MIME_TYPES, message.optBoolean("bill") ?
                                    new String[]{XLSX,"text/csv","text/plain","application/csv","application/vnd.ms-excel","application/octet-stream","image/jpeg","image/png","image/webp"} :
                                    new String[]{DOCX,XLSX,"text/*","application/json","application/octet-stream","application/zip","application/vnd.ms-excel","image/jpeg","image/png","image/webp"}), PICK);
                }
                case "start" -> {
                    String kind = message.optString("kind");
                    mime(kind);
                    ticket = id;
                    String title = message.optString("title").replaceAll("[\\p{Cntrl}/\\\\:*?\"<>|]", "").trim();
                    filename = (title.isEmpty() || title.length() > 100 ? "日序文档" : title) + "." + kind;
                    output = new ByteArrayOutputStream();
                }
                case "chunk" -> {
                    if (output == null || !id.equals(ticket)) return;
                    byte[] bytes = Base64.decode(message.optString("data"), Base64.NO_WRAP);
                    if (output.size() + bytes.length > LIMIT) throw new IllegalArgumentException();
                    output.write(bytes, 0, bytes.length);
                }
                case "save" -> {
                    if (output == null || !id.equals(ticket) || output.size() == 0) return;
                    pending = SAVE;
                    activity.startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT)
                            .addCategory(Intent.CATEGORY_OPENABLE).setType(mime(filename.substring(filename.lastIndexOf('.')+1)))
                            .putExtra(Intent.EXTRA_TITLE, filename), SAVE);
                }
            }
        } catch (RuntimeException error) {
            clear();
            report(("website".equals(op) || "browse".equals(op)) ? "无法打开网页，请检查网址和系统浏览器。" : "无法打开系统文件选择器，请重试。");
        }
    }

    private void clear() {
        pending = 0;
        ticket = filename = null;
        output = null;
    }

    void result(int request, int result, Intent data) {
        if (pending == 0 || request != pending) return;
        final String id = ticket;
        final ByteArrayOutputStream content = output;
        clear();
        if (result != Activity.RESULT_OK || data == null) return;
        Uri uri = data.getData();
        if (uri == null || !"content".equals(uri.getScheme())) {
            report("请从系统文件选择器选择文档。");
            return;
        }
        new Thread(() -> {
            try {
                if (request == PICK) read(uri, id);
                else {
                    try (OutputStream stream = activity.getContentResolver().openOutputStream(uri, "wt")) {
                        if (stream == null || content == null) throw new IOException();
                        content.writeTo(stream);
                    }
                    report("已保存文档。");
                }
            } catch (IOException | RuntimeException e) {
                report(request == PICK ? "无法读取此文件，请选择本机文档。" : "保存失败，请尝试其他位置。");
            }
        }, "RixuDocument").start();
    }

    private void read(Uri uri, String id) throws IOException {
        String displayName = null;
        try (Cursor cursor = activity.getContentResolver().query(uri,
                new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (cursor != null && cursor.moveToFirst()) displayName = cursor.getString(0);
        }
        if (displayName == null || displayName.length() > 512) throw new IOException();
        String suffix = displayName.substring(displayName.lastIndexOf('.') + 1).toLowerCase(java.util.Locale.ROOT);
        if (!suffix.matches("docx|xlsx|xlxs|md|markdown|txt|csv|tsv|html|htm|json|png|jpe?g|webp")) {
            report("请选择文档、网页、表格或账单图片。");
            return;
        }
        // Only a type is required to decode a document. Transfer its display name
        // via base64 to avoid interpolating external strings into JavaScript.
        String name = Base64.encodeToString(displayName.getBytes(java.nio.charset.StandardCharsets.UTF_8),Base64.NO_WRAP);
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        try (InputStream stream = activity.getContentResolver().openInputStream(uri)) {
            if (stream == null) throw new IOException();
            byte[] buffer = new byte[16384];
            for (int n; (n=stream.read(buffer)) != -1;) {
                if (bytes.size()+n > LIMIT) {
                    report("请选择 8 MB 以内的文件。");
                    return;
                }
                bytes.write(buffer,0,n);
            }
        }
        byte[] raw = bytes.toByteArray();
        activity.runOnUiThread(() -> {
            for (int i=0;i<raw.length;i+=24576) {
                String part = Base64.encodeToString(raw,i,Math.min(24576,raw.length-i),Base64.NO_WRAP);
                evaluate.accept("window.rixuPreviewChunk?.('"+id+"','"+part+"')");
            }
            Arrays.fill(raw,(byte)0);
            evaluate.accept("window.rixuPreviewFinish?.('"+id+"','"+name+"')");
        });
    }
}
