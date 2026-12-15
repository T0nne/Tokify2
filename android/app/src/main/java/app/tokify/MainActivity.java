package app.tokify;

import android.Manifest;
import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import androidx.core.content.FileProvider;
import androidx.webkit.JavaScriptReplyProxy;
import androidx.webkit.WebMessageCompat;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;

import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Collections;

/**
 * Casca nativa do Tokify: abre o site dentro de um WebView.
 * - A ponte com o site (TokifyNative) só aceita mensagens da origem do site, e só do frame principal.
 *   Nada de addJavascriptInterface, que expõe o objeto para qualquer iframe (ex.: o do TikTok).
 * - Links para fora do site abrem no navegador, não dentro do app.
 */
public class MainActivity extends Activity {
    static final String HOST = "ookify2.vercel.app";
    static final String ORIGIN = "https://" + HOST;
    static final String SITE = ORIGIN + "/";
    static final String BRIDGE = "TokifyNative";

    static final String KEEP_VISIBLE_JS =
        "(function(){try{" +
        "Object.defineProperty(document,'hidden',{configurable:true,get:function(){return false;}});" +
        "Object.defineProperty(document,'visibilityState',{configurable:true,get:function(){return 'visible';}});" +
        "document.addEventListener('visibilitychange',function(e){e.stopImmediatePropagation();},true);" +
        "window.addEventListener('blur',function(e){e.stopImmediatePropagation();},true);" +
        "}catch(e){}})();";

    private WebView web;
    private ValueCallback<Uri[]> filePicked;
    static final int REQ_FILE = 1001;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);

        if (Build.VERSION.SDK_INT >= 33) {
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 1);
        }

        web = new WebView(this);
        setContentView(web);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setSupportMultipleWindows(false);

        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri u = request.getUrl();
                String scheme = u.getScheme();
                if (HOST.equals(u.getHost()) || "blob".equals(scheme) || "about".equals(scheme) || "data".equals(scheme)) {
                    return false; // continua dentro do app
                }
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception ignored) { }
                return true; // abre no navegador
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                view.evaluateJavascript(KEEP_VISIBLE_JS, null);
            }
        });

        // Seletor de arquivo (botão Importar): sem isso o WebView não abre nada ao tocar em "escolher arquivo"
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (filePicked != null) filePicked.onReceiveValue(null);
                filePicked = callback;
                try {
                    startActivityForResult(params.createIntent(), REQ_FILE);
                } catch (Exception e) {
                    filePicked.onReceiveValue(null);
                    filePicked = null;
                    return false;
                }
                return true;
            }
        });

        web.resumeTimers();
        web.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false);

        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            WebViewCompat.addWebMessageListener(web, BRIDGE, Collections.singleton(ORIGIN),
                (view, message, sourceOrigin, isMainFrame, reply) -> {
                    if (!isMainFrame) return;
                    handle(message, reply);
                });
        }

        web.loadUrl(SITE);
    }

    private void handle(WebMessageCompat message, JavaScriptReplyProxy reply) {
        final String data = message.getData();
        if (data == null) return;
        try {
            final JSONObject o = new JSONObject(data);
            switch (o.optString("t")) {
                case "playing": {
                    final boolean on = o.optBoolean("on");
                    runOnUiThread(() -> {
                        Intent i = new Intent(MainActivity.this, PlaybackService.class);
                        if (on) startForegroundService(i);
                        else stopService(i);
                    });
                    break;
                }
                case "status": {
                    final String st = o.optString("s");
                    runOnUiThread(() -> {
                        if (PlaybackService.running) {
                            startService(new Intent(MainActivity.this, PlaybackService.class).putExtra("web", st));
                        }
                    });
                    break;
                }
                case "save": {
                    final String name = o.optString("name", "tokify.json");
                    final String text = o.optString("text");
                    runOnUiThread(() -> saveAndShare(name, text));
                    break;
                }
                case "paste": {
                    final int id = o.optInt("id");
                    runOnUiThread(() -> {
                        String txt = "";
                        ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                        if (cm != null && cm.hasPrimaryClip()) {
                            ClipData cd = cm.getPrimaryClip();
                            if (cd != null && cd.getItemCount() > 0) {
                                CharSequence c = cd.getItemAt(0).coerceToText(MainActivity.this);
                                txt = c == null ? "" : c.toString();
                            }
                        }
                        try {
                            JSONObject r = new JSONObject();
                            r.put("id", id);
                            r.put("text", txt);
                            reply.postMessage(r.toString());
                        } catch (Exception ignored) { }
                    });
                    break;
                }
                default:
                    break;
            }
        } catch (Exception ignored) { }
    }

    /** Grava o arquivo no cache do app e abre o menu de compartilhar (Drive, WhatsApp, Arquivos...). */
    private void saveAndShare(String name, String text) {
        try {
            File dir = new File(getCacheDir(), "export");
            dir.mkdirs();
            File f = new File(dir, name.replaceAll("[^A-Za-z0-9._-]", "_"));
            try (FileOutputStream out = new FileOutputStream(f)) {
                out.write(text.getBytes(StandardCharsets.UTF_8));
            }
            Uri uri = FileProvider.getUriForFile(this, getPackageName() + ".fileprovider", f);
            Intent send = new Intent(Intent.ACTION_SEND);
            send.setType("application/json");
            send.putExtra(Intent.EXTRA_STREAM, uri);
            send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            startActivity(Intent.createChooser(send, "Salvar backup"));
        } catch (Exception ignored) { }
    }

    @Override
    protected void onStart() {
        super.onStart();
        appStatus("app na tela");
    }

    @Override
    protected void onStop() {
        super.onStop();
        appStatus("app fora da tela");
    }

    private void appStatus(String s) {
        if (PlaybackService.running) startService(new Intent(this, PlaybackService.class).putExtra("app", s));
    }

    @Override
    protected void onPause() {
        // Não chamamos web.onPause(): assim o WebView (e o áudio) continua com o app em segundo plano.
        super.onPause();
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQ_FILE && filePicked != null) {
            Uri[] result = WebChromeClient.FileChooserParams.parseResult(resultCode, data);
            filePicked.onReceiveValue(result);
            filePicked = null;
        }
    }

    @Override
    public void onBackPressed() {
        if (web != null && web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }
}
