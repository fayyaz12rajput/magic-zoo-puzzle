package com.magiczoo.puzzle

import android.annotation.SuppressLint
import android.app.Dialog
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.View
import android.view.ViewGroup
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.TextView
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import android.webkit.JavascriptInterface
import android.os.Handler
import android.os.Looper
import com.google.android.gms.ads.AdError
import com.google.android.gms.ads.AdListener
import com.google.android.gms.ads.AdRequest
import com.google.android.gms.ads.AdSize
import com.google.android.gms.ads.AdView
import com.google.android.gms.ads.FullScreenContentCallback
import com.google.android.gms.ads.LoadAdError
import com.google.android.gms.ads.MobileAds
import com.google.android.gms.ads.interstitial.InterstitialAd
import com.google.android.gms.ads.interstitial.InterstitialAdLoadCallback
import com.google.android.gms.ads.rewarded.RewardedAd
import com.google.android.gms.ads.rewarded.RewardedAdLoadCallback
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

/**
 * Magic Zoo — a Mahjong-style animal tile-matching puzzle game.
 *
 * The game is a fully offline HTML5 game bundled in the app
 * (assets/game/index.html); the WebView loads it from file://, so no
 * internet is needed to play. INTERNET is used ONLY for the forced-update
 * version check (see checkForUpdate): on start and on resume the app
 * fetches version.json from the GitHub repo with a 3-second timeout.
 * If the fetch fails (offline) the game plays normally — nothing is
 * blocked. If version.json reports a newer versionCode, a blocking
 * full-screen update dialog appears (game not playable behind it);
 * "Update Now" opens the update link, and pressing Back closes the game
 * ("Please install the new version to continue playing").
 *
 * Ads: AdMob banner + interstitial + rewarded (v1.4/v1.5). No accounts,
 * no in-app purchases.
 * No loading spinner anywhere: the local game renders as soon as the
 * WebView is ready.
 */
class MainActivity : AppCompatActivity() {

    companion object {
        const val GAME_URL = "file:///android_asset/game/index.html"
        const val VERSION_URL =
            "https://raw.githubusercontent.com/fayyaz12rajput/magic-zoo-puzzle/main/version.json"
        const val CHECK_TIMEOUT_MS = 3000
        // AdMob ad units (Dec 11-12 2026): Banner, Interstitial, Rewarded.
        const val BANNER_AD_UNIT_ID = "ca-app-pub-7211548122441212/8096213798"
        const val INTERSTITIAL_AD_UNIT_ID = "ca-app-pub-7211548122441212/6505900145"
        const val REWARDED_AD_UNIT_ID = "ca-app-pub-7211548122441212/4180612991"
    }

    private lateinit var webView: WebView
    private lateinit var errorView: View
    private var adView: AdView? = null
    private var interstitialAd: InterstitialAd? = null
    private var rewardedAd: RewardedAd? = null

    private var updateCheckRunning = false
    private var updateDialogShowing = false
    private var updateRequired = false
    private var updateStarted = false
    private var updateDismissed = false // user tapped "Later" (non-forced only)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        webView = findViewById(R.id.webView)
        errorView = findViewById(R.id.errorView)

        findViewById<View>(R.id.retryButton).setOnClickListener {
            errorView.visibility = View.GONE
            webView.loadUrl(GAME_URL)
        }

        setupWebView()
        setupBannerAd()
        loadInterstitialAd()
        loadRewardedAd()

        // Back button: let the game handle it first (close a popup, show
        // the exit confirm). The game answers 'handled' or 'exit'.
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (updateDialogShowing) return // dialog handles Back itself
                webView.evaluateJavascript(
                    "window.MagicZooBack ? window.MagicZooBack() : 'exit'"
                ) { result ->
                    val answer = result?.trim('"') ?: "exit"
                    if (answer == "exit") {
                        isEnabled = false
                        onBackPressedDispatcher.onBackPressed()
                    }
                    // 'handled' -> the game dealt with the press; stay.
                }
            }
        })

        if (savedInstanceState == null) {
            webView.loadUrl(GAME_URL)
        }
        checkForUpdate()
    }

    override fun onResume() {
        super.onResume()
        webView.onResume()
        // Music only inside the app (Muhammad, Dec 12 2026).
        webView.evaluateJavascript(
            "window.MagicZooResumeAudio && window.MagicZooResumeAudio()", null
        )
        adView?.resume()
        checkForUpdate()
    }

    override fun onPause() {
        // Stop background music BEFORE pausing the WebView, so the
        // JavaScript actually runs. Music must not play outside the app.
        webView.evaluateJavascript(
            "window.MagicZooPauseAudio && window.MagicZooPauseAudio()", null
        )
        adView?.pause()
        webView.onPause()
        super.onPause()
    }

    override fun onDestroy() {
        adView?.destroy()
        webView.destroy()
        super.onDestroy()
    }

    /**
     * AdMob banner anchored at the bottom (v1.4). The layout reserves the
     * space below the WebView, so the ad never covers game controls.
     * Adaptive size fits the screen width. If no ad fills, the container
     * simply stays empty and the game plays normally.
     */
    private fun setupBannerAd() {
        MobileAds.initialize(this) {}
        val container = findViewById<android.widget.FrameLayout>(R.id.adContainer)
        val ad = AdView(this)
        ad.adUnitId = BANNER_AD_UNIT_ID
        val widthDp = (resources.displayMetrics.widthPixels /
            resources.displayMetrics.density).toInt()
        ad.setAdSize(
            AdSize.getCurrentOrientationAnchoredAdaptiveBannerAdSize(this, widthDp)
        )
        container.addView(ad)
        adView = ad
        // Retry when no ad fills (limited serving on a new app means
        // early requests often fail; without retry the footer would stay
        // empty until the app restarts). Muhammad, Dec 12 2026.
        ad.adListener = object : AdListener() {
            override fun onAdFailedToLoad(error: LoadAdError) {
                Handler(Looper.getMainLooper()).postDelayed({
                    adView?.loadAd(AdRequest.Builder().build())
                }, 30_000)
            }
        }
        ad.loadAd(AdRequest.Builder().build())
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun setupWebView() {
        val settings: WebSettings = webView.settings
        settings.javaScriptEnabled = true
        settings.domStorageEnabled = true // localStorage: levels, stars, lifelines
        settings.databaseEnabled = true
        settings.cacheMode = WebSettings.LOAD_DEFAULT
        settings.mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
        // Local game assets (HTML/CSS/JS/images) load from file://.
        settings.allowFileAccess = true
        settings.allowContentAccess = true
        settings.allowFileAccessFromFileURLs = true
        settings.allowUniversalAccessFromFileURLs = false
        settings.mediaPlaybackRequiresUserGesture = false // WebAudio music
        settings.setSupportZoom(false)
        settings.builtInZoomControls = false

        webView.addJavascriptInterface(AdsBridge(), "AndroidAds")

        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(
                view: WebView,
                request: WebResourceRequest
            ): Boolean {
                val url = request.url.toString()
                val scheme = request.url.scheme ?: ""
                return when {
                    // The local game stays in the app.
                    scheme == "file" -> false
                    // Everything else (Privacy Policy page, update link,
                    // Play Store) opens in the external browser.
                    scheme == "http" || scheme == "https" ||
                        scheme == "tel" || scheme == "mailto" || scheme == "market" -> {
                        openExternally(url)
                        true
                    }
                    else -> false
                }
            }

            override fun onPageStarted(view: WebView, url: String?, favicon: android.graphics.Bitmap?) {
                errorView.visibility = View.GONE
            }

            override fun onReceivedError(
                view: WebView,
                request: WebResourceRequest,
                error: WebResourceError
            ) {
                // Only the main frame failing gets the error screen.
                if (request.isForMainFrame) {
                    errorView.visibility = View.VISIBLE
                }
            }
        }
    }

    /** JS bridge: game calls AndroidAds.showInterstitial() every 3rd
        level end and AndroidAds.showRewarded() from the home-screen
        "Watch Ad +3 Lifelines" button. Reward is granted back into the
        game via window.MagicZooReward(). */
    inner class AdsBridge {
        @JavascriptInterface
        fun showInterstitial() {
            runOnUiThread {
                val ad = interstitialAd
                if (ad != null) {
                    ad.fullScreenContentCallback = object : FullScreenContentCallback() {
                        override fun onAdDismissedFullScreenContent() {
                            interstitialAd = null
                            loadInterstitialAd()
                        }
                        override fun onAdFailedToShowFullScreenContent(error: AdError) {
                            interstitialAd = null
                            loadInterstitialAd()
                        }
                    }
                    ad.show(this@MainActivity)
                } else {
                    loadInterstitialAd()
                }
            }
        }

        @JavascriptInterface
        fun showRewarded() {
            runOnUiThread {
                val ad = rewardedAd
                if (ad != null) {
                    ad.fullScreenContentCallback = object : FullScreenContentCallback() {
                        override fun onAdDismissedFullScreenContent() {
                            rewardedAd = null
                            loadRewardedAd()
                        }
                        override fun onAdFailedToShowFullScreenContent(error: AdError) {
                            rewardedAd = null
                            loadRewardedAd()
                            webView.evaluateJavascript(
                                "window.MagicZooRewardUnavailable && window.MagicZooRewardUnavailable()",
                                null
                            )
                        }
                    }
                    ad.show(this@MainActivity) {
                        webView.evaluateJavascript(
                            "window.MagicZooReward && window.MagicZooReward()",
                            null
                        )
                    }
                } else {
                    loadRewardedAd()
                    webView.evaluateJavascript(
                        "window.MagicZooRewardUnavailable && window.MagicZooRewardUnavailable()",
                        null
                    )
                }
            }
        }
    }

    private fun loadInterstitialAd() {
        InterstitialAd.load(
            this,
            INTERSTITIAL_AD_UNIT_ID,
            AdRequest.Builder().build(),
            object : InterstitialAdLoadCallback() {
                override fun onAdLoaded(ad: InterstitialAd) {
                    interstitialAd = ad
                }
                override fun onAdFailedToLoad(error: LoadAdError) {
                    interstitialAd = null
                    Handler(Looper.getMainLooper()).postDelayed(
                        { loadInterstitialAd() }, 30_000
                    )
                }
            }
        )
    }

    private fun loadRewardedAd() {
        RewardedAd.load(
            this,
            REWARDED_AD_UNIT_ID,
            AdRequest.Builder().build(),
            object : RewardedAdLoadCallback() {
                override fun onAdLoaded(ad: RewardedAd) {
                    rewardedAd = ad
                }
                override fun onAdFailedToLoad(error: LoadAdError) {
                    rewardedAd = null
                    Handler(Looper.getMainLooper()).postDelayed(
                        { loadRewardedAd() }, 30_000
                    )
                }
            }
        )
    }

    private fun openExternally(url: String) {
        try {
            startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
        } catch (e: Exception) {
            Toast.makeText(this, "Cannot open link", Toast.LENGTH_SHORT).show()
        }
    }

    // ---- Forced update check ----

    private fun installedVersionCode(): Long {
        return try {
            val info = packageManager.getPackageInfo(packageName, 0)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) info.longVersionCode
            else info.versionCode.toLong()
        } catch (e: Exception) {
            0L
        }
    }

    /** Fetches version.json (3 s timeout) on a background thread. Any
        failure — offline, timeout, bad JSON — means "play normally",
        nothing is blocked. Only a successful fetch with a HIGHER
        versionCode shows the update dialog. */
    private fun checkForUpdate() {
        if (updateCheckRunning || updateDialogShowing || updateRequired || updateStarted || updateDismissed) return
        updateCheckRunning = true
        Thread {
            var remoteCode = -1L
            var remoteName = ""
            var apkUrl = ""
            var force = true
            try {
                val conn = URL(VERSION_URL).openConnection() as HttpURLConnection
                conn.connectTimeout = CHECK_TIMEOUT_MS
                conn.readTimeout = CHECK_TIMEOUT_MS
                conn.requestMethod = "GET"
                conn.connect()
                if (conn.responseCode == 200) {
                    val body = conn.inputStream.bufferedReader().use { it.readText() }
                    val json = JSONObject(body)
                    remoteCode = json.optLong("versionCode", -1)
                    remoteName = json.optString("versionName", "")
                    apkUrl = json.optString("apkUrl", "")
                    force = json.optBoolean("forceUpdate", true)
                }
                conn.disconnect()
            } catch (e: Exception) {
                // Offline / timeout / any error: play normally.
            }
            runOnUiThread {
                updateCheckRunning = false
                if (remoteCode > installedVersionCode() && apkUrl.isNotEmpty()) {
                    showUpdateDialog(remoteName, apkUrl, force)
                }
            }
        }.start()
    }

    private fun showUpdateDialog(versionName: String, apkUrl: String, force: Boolean) {
        if (updateDialogShowing) return
        updateDialogShowing = true
        if (force) updateRequired = true
        val dialog = Dialog(this)
        dialog.setContentView(R.layout.dialog_update)
        dialog.window?.setLayout(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.MATCH_PARENT
        )
        dialog.setCancelable(true) // Back press -> onCancel -> game closes
        dialog.setCanceledOnTouchOutside(false)
        dialog.findViewById<TextView>(R.id.updateTitle).text =
            "🎉 New version available! (v$versionName)"
        dialog.findViewById<TextView>(R.id.updateMessage).text = if (force) {
            "A new version of Magic Zoo is ready. Please install it to keep playing — Install karein."
        } else {
            "A new version of Magic Zoo is ready. Update now for the latest levels and fixes."
        }
        dialog.findViewById<Button>(R.id.updateNowButton).setOnClickListener {
            updateStarted = true
            openExternally(apkUrl)
            Toast.makeText(this, "Opening update…", Toast.LENGTH_SHORT).show()
            dialog.dismiss()
            finish()
        }
        if (!force) {
            val later = dialog.findViewById<Button>(R.id.updateLaterButton)
            later.visibility = View.VISIBLE
            later.setOnClickListener {
                updateDismissed = true
                dialog.dismiss()
            }
        }
        dialog.setOnCancelListener {
            // Back pressed (or dismissed) without updating.
            updateDialogShowing = false
            if (force && !updateStarted) {
                Toast.makeText(
                    this,
                    "Please install the new version to continue playing",
                    Toast.LENGTH_LONG
                ).show()
                finish()
            }
        }
        dialog.setOnDismissListener { updateDialogShowing = false }
        dialog.show()
    }
}
