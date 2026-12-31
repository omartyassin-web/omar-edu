package iq.omar.edu;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.ModelDownloadListener;
import android.speech.RecognitionListener;
import android.speech.RecognitionSupport;
import android.speech.RecognitionSupportCallback;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import org.json.JSONObject;
import java.util.ArrayList;
import java.util.List;

/** Explicit Android on-device speech service only. No cloud recognizer is ever used. */
final class EduVoiceController {
    interface Reply { void send(String id, JSONObject data); }
    static final int MIC_PERMISSION=57;
    private final Activity activity;
    private final Reply reply;
    private final Handler handler=new Handler(Looper.getMainLooper());
    private SpeechRecognizer recognizer;
    private String activeId, activeLang, activeAction;
    private boolean awaitingPermission;
    private Runnable timeout;
    EduVoiceController(Activity activity,Reply reply){this.activity=activity;this.reply=reply;}

    private static boolean validLanguage(String lang){return lang!=null && lang.matches("ar(-(?:IQ|SA|EG|AE|JO|LB))?");}
    private static JSONObject result(String status,String error,String text){
        JSONObject o=new JSONObject();
        try{o.put("status",status);if(error!=null)o.put("error",error);if(text!=null){o.put("ok",true);o.put("text",text.length()>300?text.substring(0,300):text);}}catch(Exception ignored){}
        return o;
    }
    private void dispose(){
        if(timeout!=null){handler.removeCallbacks(timeout);timeout=null;}
        awaitingPermission=false;
        if(recognizer!=null){try{recognizer.cancel();}catch(Exception ignored){}try{recognizer.destroy();}catch(Exception ignored){}recognizer=null;}
    }
    private void complete(String id,JSONObject data){
        if(!id.equals(activeId))return;
        activeId=null;activeLang=null;activeAction=null;dispose();reply.send(id,data);
    }
    void cancel(){String id=activeId;if(id!=null)complete(id,result("error","أُلغي التسجيل أو فحص الحزمة.",null));else dispose();}
    void stopRecording(){if("speak".equals(activeAction)&&!awaitingPermission)cancel();}
    private Intent intent(String lang){
        return new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL,RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE,lang)
            .putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE,true)
            .putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS,false)
            .putExtra(RecognizerIntent.EXTRA_MAX_RESULTS,1);
    }
    void run(String id,String action,String lang){
        if(id==null||!id.matches("eduvoice-[0-9]{10,16}-[0-9]{1,10}")||!validLanguage(lang)
            ||!("check".equals(action)||"install".equals(action)||"speak".equals(action)))return;
        if(activeId!=null){reply.send(id,result("error","هناك عملية صوتية قيد التنفيذ.",null));return;}
        boolean available;try{available=Build.VERSION.SDK_INT>=31 && SpeechRecognizer.isOnDeviceRecognitionAvailable(activity);}catch(Exception e){available=false;}
        if(!available){
            reply.send(id,result("unsupported","لا يوفر نظام أندرويد على هذا الجهاز محرك تعرف محلياً. جرّب تحديث خدمات التعرف الصوتي والنظام.",null));return;
        }
        activeId=id;activeLang=lang;activeAction=action;
        timeout=()->complete(id,result("error","انتهت المهلة؛ افحص الحزمة مجدداً.",null));
        handler.postDelayed(timeout,"install".equals(action)?85000:"speak".equals(action)?40000:15000);
        try{
            if("speak".equals(action)){
                if(activity.checkSelfPermission(Manifest.permission.RECORD_AUDIO)!=PackageManager.PERMISSION_GRANTED){
                    awaitingPermission=true;
                    activity.requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO},MIC_PERMISSION);return;
                }
                listen(id,lang);
            }else if(Build.VERSION.SDK_INT<33){
                complete(id,result("unknown","هذا الإصدار يدعم محاولة التحدث محلياً، لكنه لا يتيح فحص حزمة اللغة أو تنزيلها برمجياً. حدّث أندرويد إلى 13 أو أحدث، أو جهّز اللغة من إعدادات التعرف الصوتي.",null));
            }else{
                create();
                inspect(id,lang,"install".equals(action));
            }
        }catch(Exception e){complete(id,result("error","تعذر تشغيل خدمة التعرف المحلية على الجهاز.",null));}
    }
    private void create(){recognizer=SpeechRecognizer.createOnDeviceSpeechRecognizer(activity);}
    void permissionResult(boolean allowed){
        final String id=activeId,lang=activeLang;
        if(!awaitingPermission||id==null)return;
        awaitingPermission=false;
        if(allowed){try{listen(id,lang);}catch(Exception e){complete(id,result("error","تعذّر تشغيل الميكروفون المحلي.",null));}}
        else complete(id,result("error","لم يُسمح باستخدام الميكروفون. امنح الإذن عند الضغط على تحدث الآن.",null));
    }
    private static boolean contains(List<String> langs,String lang){if(langs!=null)for(String item:langs)if(lang.equalsIgnoreCase(item))return true;return false;}
    private void inspect(String id,String lang,boolean download){
        if(Build.VERSION.SDK_INT<33)return;
        recognizer.checkRecognitionSupport(intent(lang),activity.getMainExecutor(),new RecognitionSupportCallback(){
            @Override public void onSupportResult(RecognitionSupport support){
                if(!id.equals(activeId))return;
                if(contains(support.getInstalledOnDeviceLanguages(),lang)){complete(id,result("available",null,null));return;}
                if(contains(support.getPendingOnDeviceLanguages(),lang)){complete(id,result("downloading",null,null));return;}
                if(contains(support.getSupportedOnDeviceLanguages(),lang)){
                    if(download)trigger(id,lang);else complete(id,result("downloadable",null,null));
                    return;
                }
                complete(id,result("unavailable",null,null));
            }
            @Override public void onError(int code){if(!id.equals(activeId))return;if(download)trigger(id,lang);else complete(id,result("unknown",null,null));}
        });
    }
    private void trigger(String id,String lang){
        if(!id.equals(activeId)||recognizer==null)return;
        try{
            if(Build.VERSION.SDK_INT>=34){
                recognizer.triggerModelDownload(intent(lang),activity.getMainExecutor(),new ModelDownloadListener(){
                    @Override public void onProgress(int progress){}
                    @Override public void onSuccess(){complete(id,result("available",null,null));}
                    @Override public void onScheduled(){complete(id,result("downloading",null,null));}
                    @Override public void onError(int error){complete(id,result(error==SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED?"unavailable":"error","لم يتم تنزيل اللغة من خدمة أندرويد المحلية؛ افحصها مجدداً أو اختر لغة أخرى.",null));}
                });
            }else if(Build.VERSION.SDK_INT>=33){
                recognizer.triggerModelDownload(intent(lang));
                // API 33 has no completion listener. Installation must be checked again.
                handler.postDelayed(()->complete(id,result("downloading",null,null)),1500);
            }
        }catch(Exception e){complete(id,result("error","لم تستطع خدمة الجهاز طلب تنزيل الحزمة.",null));}
    }
    private void listen(String id,String lang){
        create();
        recognizer.setRecognitionListener(new RecognitionListener(){
            @Override public void onReadyForSpeech(Bundle b){}
            @Override public void onBeginningOfSpeech(){}
            @Override public void onRmsChanged(float rms){}
            @Override public void onBufferReceived(byte[] b){}
            @Override public void onEndOfSpeech(){}
            @Override public void onPartialResults(Bundle b){}
            @Override public void onEvent(int type,Bundle b){}
            @Override public void onResults(Bundle b){
                ArrayList<String> values=b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                String value=values==null||values.isEmpty()?"":values.get(0);
                complete(id,value==null||value.trim().isEmpty()?result("error","لم يتم التقاط كلام واضح.",null):result("available",null,value.trim()));
            }
            @Override public void onError(int error){
                if(error==SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED){complete(id,result("unavailable","لا يدعم المحرك المحلي هذه اللغة. اختر لغة عربية أخرى.",null));return;}
                if(error==SpeechRecognizer.ERROR_LANGUAGE_UNAVAILABLE){complete(id,result("downloadable","حزمة اللغة غير مثبتة. اضغط تنزيل حزمة اللغة المحلية.",null));return;}
                if(error==SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS){complete(id,result("error","لم يُسمح باستخدام الميكروفون.",null));return;}
                complete(id,result("error","تعذر التقاط الكلام محلياً. جرّب مرة أخرى أو اكتب الأمر.",null));
            }
        });
        recognizer.startListening(intent(lang));
    }
}
