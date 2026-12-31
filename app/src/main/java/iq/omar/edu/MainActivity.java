package iq.omar.edu;

import android.Manifest;
import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.*;
import android.print.PrintManager;
import android.util.Base64;
import android.webkit.*;
import android.widget.*;
import java.io.OutputStream;
import org.json.JSONObject;

public class MainActivity extends Activity {
    static final String HOME="https://omartyassin-web.github.io/omar-edu/";
    private WebView web; private ValueCallback<Uri[]> files; private byte[] pending;
    private String pendingMime; private String[] pendingAlerts; private EduVoiceController voice;
    private static final int FILE=51, SAVE=52, NOTICE=53, WHISPER_MIC=54;
    private long whisperArmedUntil=0;
    private PermissionRequest whisperRequest;
    private boolean validWhisperRequest(PermissionRequest r){
        Uri o=r.getOrigin();String[] resources=r.getResources();
        return inside() && o!=null && "https".equals(o.getScheme()) && "omartyassin-web.github.io".equals(o.getHost())
            && (o.getPort()==-1||o.getPort()==443) && resources.length==1 && PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resources[0]);
    }
    private void cancelWhisperRequest(){
        whisperArmedUntil=0;
        if(whisperRequest!=null){whisperRequest.deny();whisperRequest=null;}
    }
    private void allowWhisperRequest(PermissionRequest r){
        boolean armed=SystemClock.elapsedRealtime()<=whisperArmedUntil;
        whisperArmedUntil=0;
        if(!armed||whisperRequest!=null||!validWhisperRequest(r)){r.deny();return;}
        if(checkSelfPermission(Manifest.permission.RECORD_AUDIO)==PackageManager.PERMISSION_GRANTED){
            r.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});return;
        }
        whisperRequest=r;
        requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO},WHISPER_MIC);
    }
    private boolean trusted(Uri uri) { return uri!=null && "https".equals(uri.getScheme()) && "omartyassin-web.github.io".equals(uri.getHost()) && uri.getPort()==-1 && uri.getPath()!=null && uri.getPath().startsWith("/omar-edu/"); }
    private boolean inside(){return web!=null && trusted(Uri.parse(web.getUrl()==null?"":web.getUrl()));}
    @Override public void onCreate(Bundle b) {
        super.onCreate(b); web=new WebView(this); web.setBackgroundColor(Color.rgb(10,19,34)); setContentView(web);
        WebSettings s=web.getSettings(); s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false); s.setAllowContentAccess(true); s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setSupportMultipleWindows(false); s.setJavaScriptCanOpenWindowsAutomatically(false);
        if(Build.VERSION.SDK_INT>=26)s.setSafeBrowsingEnabled(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web,false);
        WebView.setWebContentsDebuggingEnabled(false);
        voice=new EduVoiceController(this,(id,data)->{if(inside())web.evaluateJavascript("window.OmarVoice?._nativeReply("+JSONObject.quote(id)+","+data.toString()+")",null);});
        web.addJavascriptInterface(new Bridge(),"OmarEduNative");
        web.setWebViewClient(new WebViewClient(){
            @Override public void onPageStarted(WebView v,String url,android.graphics.Bitmap icon){if(voice!=null)voice.cancel();cancelWhisperRequest();}
            @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){
                if(!r.isForMainFrame())return !trusted(r.getUrl());
                if(trusted(r.getUrl()))return false;
                external(r.getUrl());return true;
            }
            @Override public boolean shouldOverrideUrlLoading(WebView v,String url){Uri u=Uri.parse(url);if(trusted(u))return false;external(u);return true;}
            @Override public void onReceivedSslError(WebView view,SslErrorHandler handler,android.net.http.SslError error){handler.cancel();}
            @Override public void onReceivedError(WebView view,WebResourceRequest request,WebResourceError error){if(request.isForMainFrame())new AlertDialog.Builder(MainActivity.this).setMessage("تعذّر الاتصال بـ OMAR EDU. تحقق من الإنترنت.").setPositiveButton("إعادة المحاولة",(d,w)->web.loadUrl(HOME)).setNegativeButton("إغلاق",null).show();}
        });
        web.setWebChromeClient(new WebChromeClient(){
            @Override public boolean onShowFileChooser(WebView v,ValueCallback<Uri[]> callback,FileChooserParams p){
                if(!inside())return false;if(files!=null)files.onReceiveValue(null);files=callback;
                try{startActivityForResult(p.createIntent(),FILE);return true;}catch(Exception ex){files=null;return false;}
            }
            @Override public void onPermissionRequest(PermissionRequest r){allowWhisperRequest(r);}
            @Override public void onPermissionRequestCanceled(PermissionRequest r){if(whisperRequest==r)whisperRequest=null;}
        });
        web.setDownloadListener((url,agent,disposition,mime,length)->{
            if(inside()&&url.startsWith("https://"))external(Uri.parse(url));
        });
        Uri requested=getIntent().getData();String entry=trusted(requested)?requested.getQueryParameter("entry"):null;
        String start=("admin".equals(entry)||"parent".equals(entry))?HOME+"?entry="+entry+("admin".equals(entry)&&"1".equals(requested.getQueryParameter("voice"))?"&voice=1":""):HOME;
        if(b==null)web.loadUrl(start);else if(web.restoreState(b)==null)web.loadUrl(start);
    }
    @Override protected void onStop(){super.onStop();if(voice!=null)voice.stopRecording();whisperArmedUntil=0;}
    @Override protected void onDestroy(){if(voice!=null)voice.cancel();cancelWhisperRequest();super.onDestroy();}
    private void external(Uri u){if(!"https".equals(u.getScheme()))return;try{startActivity(new Intent(Intent.ACTION_VIEW,u));}catch(Exception ignored){}}
    @Override protected void onSaveInstanceState(Bundle b){super.onSaveInstanceState(b);web.saveState(b);}
    @Override public void onBackPressed(){if(web.canGoBack())web.goBack();else super.onBackPressed();}
    private void save(String name,String mime,String encoded){
        if(!inside()||pending!=null||!name.matches("[a-zA-Z0-9_.-]{1,100}")||encoded.length()>28000000)return;
        if(!"application/json".equals(mime)&&!"text/csv".equals(mime)&&!"image/png".equals(mime)&&!"application/pdf".equals(mime))return;
        try{pending=Base64.decode(encoded,Base64.DEFAULT);if(pending.length>20*1024*1024)throw new IllegalArgumentException();pendingMime=mime;
            Intent i=new Intent(Intent.ACTION_CREATE_DOCUMENT);i.addCategory(Intent.CATEGORY_OPENABLE);i.setType(mime);i.putExtra(Intent.EXTRA_TITLE,name);startActivityForResult(i,SAVE);
        }catch(Exception e){pending=null;Toast.makeText(this,"تعذّر حفظ الملف",Toast.LENGTH_LONG).show();}
    }
    @Override protected void onActivityResult(int req,int result,Intent data){super.onActivityResult(req,result,data);
        if(req==FILE&&files!=null){files.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result,data));files=null;}
        if(req==SAVE){try{if(result==RESULT_OK&&data!=null&&data.getData()!=null&&pending!=null){try(OutputStream o=getContentResolver().openOutputStream(data.getData())){if(o==null)throw new Exception();o.write(pending);}Toast.makeText(this,"تم حفظ الملف",Toast.LENGTH_SHORT).show();}}catch(Exception e){Toast.makeText(this,"تعذّر حفظ الملف",Toast.LENGTH_SHORT).show();}finally{pending=null;pendingMime=null;}}
    }
    private void activateAlerts(String role,String uid,String rt){try{EduNotificationJob.enable(this,role,uid,rt);Toast.makeText(this,"تم تفعيل التنبيهات الدورية",Toast.LENGTH_SHORT).show();}catch(Exception e){Toast.makeText(this,"تعذّر تفعيل التنبيهات",Toast.LENGTH_SHORT).show();}}
    @Override public void onRequestPermissionsResult(int request,String[] permissions,int[] grants){super.onRequestPermissionsResult(request,permissions,grants);
        if(request==WHISPER_MIC){PermissionRequest r=whisperRequest;whisperRequest=null;if(r!=null){
            if(grants.length>0&&grants[0]==PackageManager.PERMISSION_GRANTED&&validWhisperRequest(r))r.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});else r.deny();}return;}
        if(request==EduVoiceController.MIC_PERMISSION){if(voice!=null)voice.permissionResult(inside()&&grants.length>0&&grants[0]==PackageManager.PERMISSION_GRANTED);return;}if(request==NOTICE){String[] values=pendingAlerts;pendingAlerts=null;if(values!=null&&inside()&&grants.length>0&&grants[0]==PackageManager.PERMISSION_GRANTED)activateAlerts(values[0],values[1],values[2]);}}
    public class Bridge {
        @JavascriptInterface public void armWhisperMic(){runOnUiThread(()->{if(inside()){if(voice!=null)voice.cancel();whisperArmedUntil=SystemClock.elapsedRealtime()+10000;}});}
        @JavascriptInterface public void voiceLocal(String id,String action,String lang){runOnUiThread(()->{if(inside()&&voice!=null)voice.run(id,action,lang);});}
        @JavascriptInterface public void cancelVoice(){runOnUiThread(()->{if(inside()&&voice!=null)voice.cancel();});}
        @JavascriptInterface public void printPage(){runOnUiThread(()->{if(inside())((PrintManager)getSystemService(PRINT_SERVICE)).print("OMAR EDU",web.createPrintDocumentAdapter("OMAR EDU"),null);});}
        @JavascriptInterface public void saveFile(String name,String mime,String encoded){if(name!=null&&mime!=null&&encoded!=null)runOnUiThread(()->save(name,mime,encoded));}
        @JavascriptInterface public void enableAlerts(String role,String uid,String rt){runOnUiThread(()->{if(!inside())return;
            if(Build.VERSION.SDK_INT>=33&&checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED){pendingAlerts=new String[]{role,uid,rt};requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},NOTICE);return;}
            activateAlerts(role,uid,rt);
        });}
        @JavascriptInterface public void disableAlerts(){runOnUiThread(()->{if(inside()){pendingAlerts=null;EduNotificationJob.disable(MainActivity.this);}});}
    }
}
