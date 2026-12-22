# Xuanyu Android ProGuard / R8 代码混淆与防逆向规则
# 优化模式：剥离日志、混淆命名、保留核心 SDK 反射与 WebKit 桥接契约

# 1. 基础属性与注解保留
-keepattributes Exceptions,InnerClasses,Signature,Deprecated,SourceFile,LineNumberTable,*Annotation*,EnclosingMethod
-keepattributes JavascriptInterface

# 2. 移除生产环境日志输出
-assumenosideeffects class android.util.Log {
    public static boolean isLoggable(java.lang.String, int);
    public static int v(...);
    public static int d(...);
    public static int i(...);
}

# 3. WebKit 与 WebMessage 监听器
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
-keep class androidx.webkit.** { *; }

# 4. 微信开放平台 SDK (WXPay)
-keep class com.tencent.mm.opensdk.** { *; }
-keep class com.tencent.wxop.** { *; }
-keep class com.tencent.mm.sdk.** { *; }

# 5. 支付宝 SDK
-keep class com.alipay.android.app.** { *; }
-keep class com.alipay.sdk.** { *; }
-keep class com.alipay.apmobilesecuritysdk.** { *; }
-keep class com.ut.device.** { *; }

# 6. Xuanyu 原生桥接与归档策略类保护
-keep class app.xuanyu.client.NavigationPolicy { *; }
-keep class app.xuanyu.client.ArchiveTransferPolicy { *; }
-keep class app.xuanyu.client.wxapi.** { *; }
