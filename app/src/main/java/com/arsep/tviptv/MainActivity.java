package com.arsep.tviptv;

import android.app.Activity;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.ConsoleMessage;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import androidx.annotation.Nullable;
import androidx.media3.common.AudioAttributes;
import androidx.media3.common.C;
import androidx.media3.common.Format;
import androidx.media3.common.MediaItem;
import androidx.media3.common.MimeTypes;
import androidx.media3.common.PlaybackException;
import androidx.media3.common.Player;
import androidx.media3.common.TrackSelectionOverride;
import androidx.media3.common.TrackSelectionParameters;
import androidx.media3.common.Tracks;
import androidx.media3.common.VideoSize;
import androidx.media3.datasource.DefaultHttpDataSource;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.exoplayer.analytics.AnalyticsListener;
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory;
import androidx.media3.ui.AspectRatioFrameLayout;
import androidx.media3.ui.PlayerView;
import androidx.webkit.WebViewAssetLoader;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

/**
 * TV IPTV untuk Android.
 *
 * WebView menampilkan UI yang sama dengan versi Tizen, sementara video diputar
 * oleh ExoPlayer di lapisan TextureView tepat di belakang WebView. WebView dibuat
 * transparan saat pemutar aktif, jadi kontrol overlay yang sudah ada tetap dipakai.
 */
public class MainActivity extends Activity implements Player.Listener, AnalyticsListener {

    private static final String TAG = "TVIPTV";
    private static final String DOMAIN = "appassets.androidplatform.net";
    private static final String START_URL = "https://" + DOMAIN + "/assets/www/index.html";
    private static final String DEFAULT_UA =
            "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 "
                    + "(KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36";

    private WebView webView;
    private PlayerView playerView;
    private ExoPlayer player;
    private WebViewAssetLoader assetLoader;
    private final Handler handler = new Handler(Looper.getMainLooper());

    private float volume = 1f;
    private boolean muted = false;
    private boolean readySent = false;
    private long droppedFrames = 0;
    private Runnable ticker;

    private final List<TrackChoice> trackChoices = new ArrayList<>();

    private static final class TrackChoice {
        final int type;
        final androidx.media3.common.TrackGroup group;
        final int trackIndex;
        final int index;

        TrackChoice(int type, androidx.media3.common.TrackGroup group, int trackIndex, int index) {
            this.type = type;
            this.group = group;
            this.trackIndex = trackIndex;
            this.index = index;
        }
    }

    // ------------------------------------------------------------------ life

    @Override
    protected void onCreate(@Nullable Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        hideSystemUi();

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.BLACK);
        setContentView(root);

        playerView = (PlayerView) getLayoutInflater().inflate(R.layout.player_view, root, false);
        playerView.setVisibility(View.GONE);
        playerView.setUseController(false);
        playerView.setShutterBackgroundColor(Color.TRANSPARENT);
        root.addView(playerView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        webView = new WebView(this);
        configureWebView();
        root.addView(webView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        assetLoader = new WebViewAssetLoader.Builder()
                .setDomain(DOMAIN)
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();

        webView.loadUrl(START_URL);
    }

    @Override
    protected void onPause() {
        if (player != null && player.isPlaying()) player.pause();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        hideSystemUi();
    }

    @Override
    protected void onDestroy() {
        stopTicker();
        releasePlayer();
        if (webView != null) {
            webView.removeJavascriptInterface("AndroidPlayer");
            webView.destroy();
        }
        super.onDestroy();
    }

    @Override
    public void onBackPressed() {
        if (webView == null) {
            super.onBackPressed();
            return;
        }
        String js = "(function(){try{"
                + "if(window.UI&&UI.isOpen&&UI.isOpen()){UI.close();return 'ui';}"
                + "if(window.Player&&Player.isActive&&Player.isActive()){Player.handleKey({action:'BACK'});return 'player';}"
                + "if(window.App&&App.back){App.back();return 'app';}"
                + "}catch(e){}return 'none';})()";
        webView.evaluateJavascript(js, value -> {
            if (value == null || "\"none\"".equals(value)) finish();
        });
    }

    private void hideSystemUi() {
        getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                        | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
    }

    // ------------------------------------------------------------------- web

    private void configureWebView() {
        WebView.setWebContentsDebuggingEnabled(true);
        webView.setBackgroundColor(Color.TRANSPARENT);
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);

        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(false);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        s.setUserAgentString(DEFAULT_UA + " TVIPTV/0.1");

        webView.addJavascriptInterface(new Bridge(), "AndroidPlayer");
        webView.setWebViewClient(new Client());
        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onConsoleMessage(ConsoleMessage m) {
                Log.d(TAG, "console: " + m.message());
                return true;
            }
        });
    }

    private final class Client extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            String host = uri.getHost();
            String scheme = uri.getScheme();
            if (DOMAIN.equals(host)) return assetLoader.shouldInterceptRequest(uri);
            if ("http".equals(scheme) || "https".equals(scheme)) {
                Map<String, String> reqHeaders = request.getRequestHeaders();
                boolean cors = "OPTIONS".equalsIgnoreCase(request.getMethod())
                        || (reqHeaders != null && reqHeaders.containsKey("Origin"));
                if (cors) return proxyRequest(request);
            }
            return null;
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            return !(DOMAIN.equals(uri.getHost()) || "http".equals(uri.getScheme()) || "https".equals(uri.getScheme()));
        }
    }

    /**
     * Ambil data di sisi native lalu balas dengan header CORS, supaya XHR dari
     * WebView (asal appassets) bisa membaca playlist/EPG tanpa diblokir CORS.
     */
    private WebResourceResponse proxyRequest(WebResourceRequest request) {
        Map<String, String> headers = corsHeaders();
        if ("OPTIONS".equalsIgnoreCase(request.getMethod())) {
            headers.put("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
            return new WebResourceResponse("text/plain", "UTF-8", 204, "No Content",
                    headers, new ByteArrayInputStream(new byte[0]));
        }

        HttpURLConnection conn = null;
        try {
            conn = (HttpURLConnection) new URL(request.getUrl().toString()).openConnection();
            conn.setConnectTimeout(15000);
            conn.setReadTimeout(90000);
            conn.setInstanceFollowRedirects(true);
            conn.setRequestMethod("GET");

            Map<String, String> incoming = request.getRequestHeaders();
            String userAgent = null;
            if (incoming != null) {
                for (Map.Entry<String, String> e : incoming.entrySet()) {
                    if (e.getKey() == null) continue;
                    String key = e.getKey().toLowerCase(Locale.US);
                    if (key.equals("host") || key.equals("connection") || key.equals("content-length")
                            || key.equals("accept-encoding") || key.equals("origin")
                            || key.equals("referer") || key.equals("user-agent")) {
                        if (key.equals("user-agent")) userAgent = e.getValue();
                        continue;
                    }
                    try {
                        conn.setRequestProperty(e.getKey(), e.getValue());
                    } catch (Exception ignored) {
                    }
                }
            }
            conn.setRequestProperty("Accept-Encoding", "identity");
            conn.setRequestProperty("User-Agent", userAgent != null ? userAgent : DEFAULT_UA);

            int code = conn.getResponseCode();
            InputStream stream = code >= 400 ? conn.getErrorStream() : conn.getInputStream();
            if (stream == null) stream = new ByteArrayInputStream(new byte[0]);

            String contentType = conn.getContentType();
            String mime = "text/plain";
            String encoding = "UTF-8";
            if (contentType != null) {
                String[] parts = contentType.split(";");
                if (parts.length > 0 && parts[0].trim().length() > 0) mime = parts[0].trim();
                for (int i = 1; i < parts.length; i++) {
                    String p = parts[i].trim();
                    if (p.toLowerCase(Locale.US).startsWith("charset=")) {
                        encoding = p.substring("charset=".length()).trim().replace("\"", "");
                    }
                }
            }
            if (!mime.startsWith("text/") && !mime.contains("json") && !mime.contains("xml")) {
                encoding = null;
            }

            headers.put("Cache-Control", "no-store");
            String message = conn.getResponseMessage();
            return new WebResourceResponse(mime, encoding, code,
                    message != null ? message : "OK", headers, stream);
        } catch (Exception e) {
            Log.w(TAG, "proxy gagal: " + e.getMessage());
            if (conn != null) conn.disconnect();
            String msg = "Gagal mengambil data: " + (e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage());
            return new WebResourceResponse("text/plain", "UTF-8", 502, "Bad Gateway",
                    headers, new ByteArrayInputStream(msg.getBytes()));
        }
    }

    private static Map<String, String> corsHeaders() {
        Map<String, String> h = new HashMap<>();
        h.put("Access-Control-Allow-Origin", "*");
        h.put("Access-Control-Allow-Headers", "*");
        h.put("Access-Control-Expose-Headers", "*");
        h.put("Access-Control-Max-Age", "86400");
        return h;
    }

    // ---------------------------------------------------------------- player

    private void startPlayback(String url, String headersJson) {
        releasePlayer();
        readySent = false;
        droppedFrames = 0;

        Map<String, String> headers = parseHeaders(headersJson);
        String userAgent = headers.remove("User-Agent");
        if (userAgent == null) userAgent = headers.remove("user-agent");

        DefaultHttpDataSource.Factory http = new DefaultHttpDataSource.Factory()
                .setDefaultRequestProperties(headers)
                .setUserAgent(userAgent != null ? userAgent : DEFAULT_UA)
                .setAllowCrossProtocolRedirects(true)
                .setConnectTimeoutMs(15000)
                .setReadTimeoutMs(30000);

        player = new ExoPlayer.Builder(this)
                .setMediaSourceFactory(new DefaultMediaSourceFactory(http))
                .setAudioAttributes(AudioAttributes.DEFAULT, true)
                .setHandleAudioBecomingNoisy(true)
                .build();
        player.addListener(this);
        player.addAnalyticsListener(this);
        player.setVolume(muted ? 0f : volume);

        playerView.setPlayer(player);
        playerView.setVisibility(View.VISIBLE);

        MediaItem item = new MediaItem.Builder()
                .setUri(Uri.parse(url))
                .setMimeType(inferMime(url))
                .build();
        player.setMediaItem(item);
        player.prepare();
        player.setPlayWhenReady(true);

        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        startTicker();
    }

    @Nullable
    private static String inferMime(String url) {
        String u = url.toLowerCase(Locale.US);
        if (u.contains(".m3u8")) return MimeTypes.APPLICATION_M3U8;
        if (u.contains(".mpd")) return MimeTypes.APPLICATION_MPD;
        if (u.contains(".ism")) return MimeTypes.APPLICATION_SS;
        return null;
    }

    private void stopPlayback() {
        releasePlayer();
        if (playerView != null) {
            playerView.setPlayer(null);
            playerView.setVisibility(View.GONE);
        }
        getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        stopTicker();
    }

    private void releasePlayer() {
        if (player != null) {
            try {
                player.release();
            } catch (Exception ignored) {
            }
            player = null;
        }
    }

    private void applyVolume() {
        if (player != null) player.setVolume(muted ? 0f : volume);
    }

    private void updateSubtitle(boolean on) {
        if (player == null) return;
        TrackSelectionParameters params = player.getTrackSelectionParameters()
                .buildUpon()
                .setTrackTypeDisabled(C.TRACK_TYPE_TEXT, !on)
                .build();
        player.setTrackSelectionParameters(params);
    }

    private void startTicker() {
        stopTicker();
        ticker = new Runnable() {
            @Override
            public void run() {
                if (player == null) return;
                double pos = Math.max(0, player.getCurrentPosition()) / 1000.0;
                long durationMs = player.getDuration();
                double dur = durationMs == C.TIME_UNSET || durationMs < 0 ? 0 : durationMs / 1000.0;
                String state;
                if (player.isPlaying()) state = "PLAYING";
                else if (player.getPlaybackState() == Player.STATE_BUFFERING) state = "BUFFERING";
                else if (player.getPlaybackState() == Player.STATE_READY) state = "PAUSED";
                else state = "IDLE";
                emit("time", pos, dur, state);
                handler.postDelayed(this, 500);
            }
        };
        handler.post(ticker);
    }

    private void stopTicker() {
        if (ticker != null) {
            handler.removeCallbacks(ticker);
            ticker = null;
        }
    }

    // --------------------------------------------------------------- events

    private void emit(String method, Object... args) {
        StringBuilder sb = new StringBuilder("window.AndroidPlayerEvents&&AndroidPlayerEvents.")
                .append(method).append('(');
        for (int i = 0; i < args.length; i++) {
            if (i > 0) sb.append(',');
            Object arg = args[i];
            if (arg instanceof Number) {
                sb.append(String.format(Locale.US, "%s", arg));
            } else if (arg instanceof Boolean) {
                sb.append(arg);
            } else {
                sb.append(JSONObject.quote(String.valueOf(arg)));
            }
        }
        sb.append(");");
        final String js = sb.toString();
        webView.post(() -> {
            try {
                webView.evaluateJavascript(js, null);
            } catch (Exception ignored) {
            }
        });
    }

    @Override
    public void onPlaybackStateChanged(int state) {
        if (state == Player.STATE_BUFFERING) {
            emit("buffering", true);
        } else if (state == Player.STATE_READY) {
            emit("buffering", false);
            if (!readySent) {
                readySent = true;
                emit("ready");
            }
        } else if (state == Player.STATE_ENDED) {
            emit("ended");
        }
    }

    @Override
    public void onIsPlayingChanged(boolean isPlaying) {
        if (isPlaying) emit("buffering", false);
    }

    @Override
    public void onPlayerError(PlaybackException error) {
        emit("error", error.errorCode, error.getMessage() == null ? "Stream tidak bisa diputar" : error.getMessage());
    }

    @Override
    public void onVideoSizeChanged(VideoSize videoSize) {
        emit("videoSize", videoSize.width, videoSize.height);
    }

    @Override
    public void onDroppedVideoFrames(EventTime eventTime, int droppedFrames, long elapsedMs) {
        this.droppedFrames += droppedFrames;
    }

    // ---------------------------------------------------------------- bridge

    private final class Bridge {

        @JavascriptInterface
        public void play(String url, String headersJson) {
            runOnUiThread(() -> startPlayback(url, headersJson));
        }

        @JavascriptInterface
        public void stop() {
            runOnUiThread(MainActivity.this::stopPlayback);
        }

        @JavascriptInterface
        public void pause() {
            runOnUiThread(() -> {
                if (player != null) player.pause();
            });
        }

        @JavascriptInterface
        public void resume() {
            runOnUiThread(() -> {
                if (player != null) player.play();
            });
        }

        @JavascriptInterface
        public void seek(double seconds) {
            runOnUiThread(() -> {
                if (player != null) player.seekTo(Math.max(0, (long) (seconds * 1000)));
            });
        }

        @JavascriptInterface
        public void setVolume(double value) {
            runOnUiThread(() -> {
                volume = (float) Math.max(0, Math.min(1, value));
                applyVolume();
            });
        }

        @JavascriptInterface
        public void setMuted(boolean value) {
            runOnUiThread(() -> {
                muted = value;
                applyVolume();
            });
        }

        @JavascriptInterface
        public void setAspect(String mode) {
            runOnUiThread(() -> {
                if (playerView == null) return;
                playerView.setResizeMode("fill".equals(mode)
                        ? AspectRatioFrameLayout.RESIZE_MODE_ZOOM
                        : AspectRatioFrameLayout.RESIZE_MODE_FIT);
            });
        }

        @JavascriptInterface
        public void setSubtitles(boolean on) {
            runOnUiThread(() -> updateSubtitle(on));
        }

        @JavascriptInterface
        public String tracks() {
            return onUiThread(() -> buildTracksJson(), "{\"supported\":false,\"audio\":[],\"text\":[],\"currentAudio\":-1}");
        }

        @JavascriptInterface
        public boolean selectTrack(String type, int index) {
            Boolean ok = onUiThread(() -> selectTrackInternal(type, index), Boolean.FALSE);
            return Boolean.TRUE.equals(ok);
        }

        @JavascriptInterface
        public String streamInfo() {
            return onUiThread(MainActivity.this::buildStreamInfoJson,
                    "{\"backend\":\"ExoPlayer\",\"width\":\"\",\"height\":\"\",\"fps\":\"\",\"bitrate\":\"\",\"buffer\":\"\",\"dropped\":\"\",\"codec\":\"\"}");
        }

        @JavascriptInterface
        public String state() {
            return onUiThread(() -> {
                if (player == null) return "IDLE";
                if (player.isPlaying()) return "PLAYING";
                if (player.getPlaybackState() == Player.STATE_BUFFERING) return "BUFFERING";
                if (player.getPlaybackState() == Player.STATE_READY) return "PAUSED";
                return "IDLE";
            }, "IDLE");
        }
    }

    private <T> T onUiThread(Callable<T> callable, T fallback) {
        if (Looper.myLooper() == Looper.getMainLooper()) {
            try {
                return callable.call();
            } catch (Exception e) {
                return fallback;
            }
        }
        final Object[] result = {fallback};
        CountDownLatch latch = new CountDownLatch(1);
        runOnUiThread(() -> {
            try {
                result[0] = callable.call();
            } catch (Exception ignored) {
            } finally {
                latch.countDown();
            }
        });
        try {
            latch.await(2, TimeUnit.SECONDS);
        } catch (InterruptedException ignored) {
            Thread.currentThread().interrupt();
        }
        //noinspection unchecked
        return (T) result[0];
    }

    private String buildTracksJson() {
        JSONObject out = new JSONObject();
        JSONArray audio = new JSONArray();
        JSONArray text = new JSONArray();
        trackChoices.clear();
        int index = 0;
        int currentAudio = -1;
        if (player != null) {
            Tracks tracks = player.getCurrentTracks();
            for (Tracks.Group group : tracks.getGroups()) {
                int type = group.getType();
                if (type != C.TRACK_TYPE_AUDIO && type != C.TRACK_TYPE_TEXT) continue;
                for (int t = 0; t < group.length; t++) {
                    Format f = group.getTrackFormat(t);
                    JSONObject entry = new JSONObject();
                    try {
                        entry.put("index", index);
                        entry.put("lang", f.language == null ? "" : f.language);
                        entry.put("name", f.label == null ? "" : f.label);
                        entry.put("codec", f.codecs == null ? "" : f.codecs);
                        if (type == C.TRACK_TYPE_AUDIO) {
                            entry.put("channels", f.channelCount);
                            audio.put(entry);
                            if (group.isTrackSelected(t)) currentAudio = index;
                        } else {
                            text.put(entry);
                        }
                    } catch (Exception ignored) {
                    }
                    trackChoices.add(new TrackChoice(type, group.getMediaTrackGroup(), t, index));
                    index++;
                }
            }
        }
        try {
            out.put("supported", true);
            out.put("audio", audio);
            out.put("text", text);
            out.put("currentAudio", currentAudio);
        } catch (Exception ignored) {
        }
        return out.toString();
    }

    private boolean selectTrackInternal(String type, int index) {
        if (player == null) return false;
        int wanted = "TEXT".equalsIgnoreCase(type) ? C.TRACK_TYPE_TEXT : C.TRACK_TYPE_AUDIO;
        for (TrackChoice choice : trackChoices) {
            if (choice.index == index && choice.type == wanted) {
                TrackSelectionParameters params = player.getTrackSelectionParameters()
                        .buildUpon()
                        .setOverrideForType(new TrackSelectionOverride(choice.group, choice.trackIndex))
                        .build();
                player.setTrackSelectionParameters(params);
                return true;
            }
        }
        return false;
    }

    private String buildStreamInfoJson() {
        JSONObject out = new JSONObject();
        String width = "";
        String height = "";
        String fps = "";
        String bitrate = "";
        String codec = "";
        String buffer = "";
        if (player != null) {
            Tracks tracks = player.getCurrentTracks();
            for (Tracks.Group group : tracks.getGroups()) {
                if (group.getType() != C.TRACK_TYPE_VIDEO || !group.isSelected()) continue;
                for (int t = 0; t < group.length; t++) {
                    if (!group.isTrackSelected(t)) continue;
                    Format f = group.getTrackFormat(t);
                    if (f.width > 0) width = String.valueOf(f.width);
                    if (f.height > 0) height = String.valueOf(f.height);
                    if (f.frameRate > 0) fps = String.format(Locale.US, "%.1f", f.frameRate);
                    if (f.bitrate > 0) bitrate = String.valueOf(f.bitrate);
                    if (f.codecs != null) codec = f.codecs;
                    break;
                }
                break;
            }
            long ahead = player.getBufferedPosition() - player.getCurrentPosition();
            if (ahead > 0) buffer = String.format(Locale.US, "%.1f", ahead / 1000.0);
        }
        try {
            out.put("backend", "ExoPlayer");
            out.put("width", width);
            out.put("height", height);
            out.put("fps", fps);
            out.put("bitrate", bitrate);
            out.put("buffer", buffer);
            out.put("dropped", droppedFrames);
            out.put("codec", codec);
        } catch (Exception ignored) {
        }
        return out.toString();
    }

    private static Map<String, String> parseHeaders(String json) {
        Map<String, String> headers = new HashMap<>();
        if (json == null || json.length() < 3) return headers;
        try {
            JSONObject obj = new JSONObject(json);
            Iterator<String> keys = obj.keys();
            while (keys.hasNext()) {
                String key = keys.next();
                Object value = obj.opt(key);
                if (value != null) headers.put(key, String.valueOf(value));
            }
        } catch (Exception e) {
            Log.w(TAG, "header tidak valid: " + e.getMessage());
        }
        return headers;
    }
}
