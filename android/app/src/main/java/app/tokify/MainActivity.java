package app.tokify;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

/**
 * Casca nativa do Tokify: abre o site dentro de um WebView.
 * O áudio continua quando o app sai da tela porque:
 *  - não pausamos o WebView em onPause (só o Activity), e
 *  - o site avisa (TokifyNative.setPlaying) quando está tocando, e o PlaybackService
 *    roda em primeiro plano com notificação, como os apps de música.
 */
public class MainActivity extends Activity {
    static final String SITE = "https://ookify2.vercel.app/";
    private WebView web;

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
        s.setDomStorageEnabled(true);          // localStorage da biblioteca
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setSupportMultipleWindows(false);

        web.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                // Faz a página achar que continua visível mesmo com o app em segundo plano,
                // para o site e o player do TikTok não pausarem sozinhos ao sair da tela.
                view.evaluateJavascript(KEEP_VISIBLE_JS, null);
            }
        });   // links ficam dentro do app
        web.setWebChromeClient(new WebChromeClient());
        web.addJavascriptInterface(new Bridge(), "TokifyNative");
        web.resumeTimers();
        // Mantém o processo da página com prioridade alta mesmo quando o app sai da tela,
        // senão o Android deixa a página "congelada" e o player não recebe comandos de retomada.
        web.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false);
        web.loadUrl(SITE);
    }

    static final String KEEP_VISIBLE_JS =
        "(function(){try{" +
        "Object.defineProperty(document,'hidden',{configurable:true,get:function(){return false;}});" +
        "Object.defineProperty(document,'visibilityState',{configurable:true,get:function(){return 'visible';}});" +
        "document.addEventListener('visibilitychange',function(e){e.stopImmediatePropagation();},true);" +
        "window.addEventListener('blur',function(e){e.stopImmediatePropagation();},true);" +
        "}catch(e){}})();";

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
    public void onBackPressed() {
        if (web != null && web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    /** Ponte chamada pelo site: avisa quando está tocando ou pausado. */
    class Bridge {
        @JavascriptInterface
        public void setStatus(final String status) {
            runOnUiThread(() -> {
                if (!PlaybackService.running) return;
                startService(new Intent(MainActivity.this, PlaybackService.class).putExtra("web", status));
            });
        }

        @JavascriptInterface
        public void setPlaying(final boolean on) {
            runOnUiThread(() -> {
                Intent i = new Intent(MainActivity.this, PlaybackService.class);
                if (on) startForegroundService(i);
                else stopService(i);
            });
        }
    }
}
