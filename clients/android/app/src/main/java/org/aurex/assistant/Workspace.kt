package org.aurex.assistant

import android.Manifest
import android.app.Activity
import android.net.Uri
import android.webkit.*
import java.io.ByteArrayInputStream

private fun trusted(uri:Uri)=uri.scheme=="https" && uri.encodedAuthority=="aurex-assistant.onrender.com"
private val assetsByPath=mapOf(
    "/" to Pair("index.html","text/html"),
    "/app.js" to Pair("app.js","text/javascript"),
    "/app.css" to Pair("app.css","text/css"),
    "/icon.svg" to Pair("icon.svg","image/svg+xml"),
    "/manifest.webmanifest" to Pair("manifest.webmanifest","application/manifest+json")
)
private fun blocked()=WebResourceResponse("text/plain","UTF-8",403,"Forbidden",emptyMap(),ByteArrayInputStream(byteArrayOf()))

@Suppress("SetJavaScriptEnabled")
class Workspace(activity:Activity,media:(PermissionRequest,String)->Unit,cancel:(PermissionRequest)->Unit):WebView(activity){
    init {
        setBackgroundColor(android.graphics.Color.rgb(6,9,20))
        isSaveEnabled=false
        importantForAutofill=IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS
        settings.apply {
            javaScriptEnabled=true
            allowFileAccess=false
            allowContentAccess=false
            javaScriptCanOpenWindowsAutomatically=false
            mixedContentMode=WebSettings.MIXED_CONTENT_NEVER_ALLOW
            cacheMode=WebSettings.LOAD_NO_CACHE
            mediaPlaybackRequiresUserGesture=false
            setGeolocationEnabled(false)
        }
        CookieManager.getInstance().setAcceptThirdPartyCookies(this,false)
        webViewClient=object:WebViewClient(){
            override fun shouldOverrideUrlLoading(view:WebView,request:WebResourceRequest):Boolean =
                !trusted(request.url)||request.url.encodedPath!="/"||!request.isForMainFrame
            override fun shouldInterceptRequest(view:WebView,request:WebResourceRequest):WebResourceResponse?{
                val uri=request.url
                if(!trusted(uri))return blocked()
                val path=uri.encodedPath?:return blocked()
                if(!request.isForMainFrame && path.startsWith("/api/v1/"))return null
                if(request.method!="GET")return blocked()
                val asset=assetsByPath[path]?:return blocked()
                if(request.isForMainFrame && path!="/")return blocked()
                val headers=mapOf(
                    "Cache-Control" to "no-store",
                    "Referrer-Policy" to "no-referrer",
                    "X-Content-Type-Options" to "nosniff",
                    "Content-Security-Policy" to "default-src 'self'; connect-src 'self'; media-src 'self' blob:; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'"
                )
                return WebResourceResponse(asset.second,"UTF-8",200,"OK",headers,activity.assets.open(asset.first))
            }
        }
        webChromeClient=object:WebChromeClient(){
            override fun onPermissionRequest(request:PermissionRequest){
                if(!trusted(request.origin)){request.deny();return}
                when(request.resources.singleOrNull()){
                    PermissionRequest.RESOURCE_AUDIO_CAPTURE->media(request,Manifest.permission.RECORD_AUDIO)
                    PermissionRequest.RESOURCE_VIDEO_CAPTURE->media(request,Manifest.permission.CAMERA)
                    else->request.deny()
                }
            }
            override fun onPermissionRequestCanceled(request:PermissionRequest){cancel(request)}
        }
    }
}
