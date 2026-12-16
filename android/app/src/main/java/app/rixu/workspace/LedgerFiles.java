package app.rixu.workspace;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.util.Base64;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.time.LocalDate;
import java.util.function.Consumer;

/** Only user-selected content URIs are accepted. No persistent storage grant. */
final class LedgerFiles {
    private static final int READ = 513;
    private static final int WRITE = 514;
    private static final int MAX_IMPORT = 3_000_000;
    private static final int MAX_EXPORT = 24_000_000;
    private final Activity activity;
    private final Consumer<String> evaluate;
    private String format;
    private ByteArrayOutputStream file;
    private boolean pending;

    LedgerFiles(Activity activity, Consumer<String> evaluate) {
        this.activity = activity;
        this.evaluate = evaluate;
    }

    private void notice(String message) {
        activity.runOnUiThread(() -> evaluate.accept("window.rixuLedgerNotice?.(" + JSONObject.quote(message) + ")"));
    }

    void handle(JSONObject event) {
        if (pending) return;
        try {
            switch (event.optString("type")) {
                case "ledgerExport":
                    format = event.optString("format");
                    file = ("xlsx".equals(format) || "csv".equals(format) || "rixu".equals(format))
                        ? new ByteArrayOutputStream() : null;
                    break;
                case "ledgerChunk":
                    if (file == null) return;
                    byte[] chunk = Base64.decode(event.optString("data"), Base64.NO_WRAP);
                    if (file.size() + chunk.length > MAX_EXPORT) {
                        file = null;
                        notice("文件超过 24 MB，请尝试导出 CSV。");
                    } else file.write(chunk, 0, chunk.length);
                    break;
                case "ledgerWrite":
                    if (file == null || file.size() == 0) return;
                    pending = true;
                    String mime = "rixu".equals(format) ? "application/octet-stream" : "csv".equals(format) ? "text/csv" :
                        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
                    activity.startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT)
                        .addCategory(Intent.CATEGORY_OPENABLE).setType(mime)
                        .putExtra(Intent.EXTRA_TITLE, "日序-" + LocalDate.now() + "." + format), WRITE);
                    break;
                case "ledgerRead":
                    pending = true;
                    activity.startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT)
                        .addCategory(Intent.CATEGORY_OPENABLE).setType("*/*")
                        .putExtra(Intent.EXTRA_LOCAL_ONLY, true)
                        .putExtra(Intent.EXTRA_MIME_TYPES, new String[] {
                            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                            "text/csv", "text/plain", "text/comma-separated-values", "application/csv",
                            "application/vnd.ms-excel", "application/octet-stream"
                        }), READ);
                    break;
            }
        } catch (RuntimeException failure) {
            file = null;
            pending = false;
            notice("未能打开文件选择器，请稍后重试。");
        }
    }

    void result(int request, int result, Intent data) {
        if (request != READ && request != WRITE) return;
        pending = false;
        ByteArrayOutputStream output = file;
        file = null;
        if (result != Activity.RESULT_OK || data == null || data.getData() == null) return;
        Uri uri = data.getData();
        if (!"content".equals(uri.getScheme()) || (request == WRITE && output == null)) {
            notice("文件不可用，请重新选择。");
            return;
        }
        new Thread(() -> {
            try {
                if (request == WRITE) {
                    try (OutputStream stream = activity.getContentResolver().openOutputStream(uri, "wt")) {
                        if (stream == null) throw new IOException();
                        output.writeTo(stream);
                    }
                    notice("账本文件已保存。");
                } else read(uri);
            } catch (IOException | RuntimeException error) {
                notice(request == WRITE ? "未能写入，请选择其他保存位置。" : "无法读取文件，请重新选择。");
            }
        }, "LedgerFiles").start();
    }

    private void read(Uri uri) throws IOException {
        ByteArrayOutputStream csv = new ByteArrayOutputStream();
        try (InputStream stream = activity.getContentResolver().openInputStream(uri)) {
            if (stream == null) throw new IOException();
            byte[] buffer = new byte[16384];
            int count;
            while ((count = stream.read(buffer)) != -1) {
                if (csv.size() + count > MAX_IMPORT) {
                    notice("请选择 3 MB 以内的文件。");
                    return;
                }
                csv.write(buffer, 0, count);
            }
        }
        String encoded = Base64.encodeToString(csv.toByteArray(), Base64.NO_WRAP);
        activity.runOnUiThread(() -> {
            final int size = 32768;
            evaluate.accept("window.rixuLedgerChunks=[]");
            for (int offset = 0; offset < encoded.length(); offset += size) {
                String chunk = encoded.substring(offset, Math.min(offset + size, encoded.length()));
                evaluate.accept("window.rixuLedgerChunks?.push('" + chunk + "')");
            }
            evaluate.accept("window.rixuReceiveLedgerFile?.(window.rixuLedgerChunks?.join('')||'');delete window.rixuLedgerChunks");
        });
    }
}

