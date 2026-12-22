import com.android.build.api.artifact.SingleArtifact

plugins { id("com.android.application") }

val releaseStoreFile = System.getenv("XUANYU_ANDROID_STORE_FILE")?.trim().orEmpty()
val releaseStorePassword = System.getenv("XUANYU_ANDROID_STORE_PASSWORD")?.trim().orEmpty()
val releaseKeyAlias = System.getenv("XUANYU_ANDROID_KEY_ALIAS")?.trim().orEmpty()
val releaseKeyPassword = System.getenv("XUANYU_ANDROID_KEY_PASSWORD")?.trim().orEmpty()
val androidUpdateFeed = System.getenv("XUANYU_ANDROID_UPDATE_FEED")?.trim()
    ?: "https://github.com/dingyou349/xuanyu/releases/latest/download/android-latest.json"
val androidUpdateMirrors = System.getenv("XUANYU_ANDROID_UPDATE_MIRRORS")?.trim().orEmpty()
val androidUpdatePublicKey = System.getenv("XUANYU_ANDROID_UPDATE_PUBLIC_KEY")?.trim().orEmpty()
val hasReleaseSigning = releaseStoreFile.isNotEmpty() && releaseStorePassword.isNotEmpty() &&
    releaseKeyAlias.isNotEmpty() && releaseKeyPassword.isNotEmpty()

fun escapeBuildConfigString(value: String): String =
    "\"" + value.replace("\\", "\\\\").replace("\"", "\\\"") + "\""

android {
    namespace = "app.xuanyu.client"
    compileSdk = 36
    defaultConfig {
        applicationId = "app.xuanyu.client"
        minSdk = 26
        targetSdk = 36
        versionCode = 3
        versionName = "0.3.0"
        buildConfigField("String", "XUANYU_ANDROID_UPDATE_FEED", escapeBuildConfigString(androidUpdateFeed))
        buildConfigField("String", "XUANYU_ANDROID_UPDATE_MIRRORS", escapeBuildConfigString(androidUpdateMirrors))
        buildConfigField("String", "XUANYU_ANDROID_UPDATE_PUBLIC_KEY", escapeBuildConfigString(androidUpdatePublicKey))
    }
    buildFeatures { buildConfig = true }
    signingConfigs {
        if (hasReleaseSigning) {
            create("release") {
                storeFile = file(releaseStoreFile)
                storePassword = releaseStorePassword
                keyAlias = releaseKeyAlias
                keyPassword = releaseKeyPassword
            }
        }
    }
    buildTypes {
        debug { manifestPlaceholders["cleartext"] = "true" }
        release {
            manifestPlaceholders["cleartext"] = "false"
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            if (hasReleaseSigning) {
                signingConfig = signingConfigs.getByName("release")
            }
        }
    }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
}
dependencies {
    implementation("androidx.core:core:1.15.0")
    implementation("androidx.webkit:webkit:1.18.0")
    implementation("com.github.luben:zstd-jni:1.5.6-9@aar")
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.json:json:20240303")
    testImplementation("com.github.luben:zstd-jni:1.5.6-9")
}
val verifyBundledWeb = tasks.register("verifyBundledWeb") {
    doLast {
        val directory = file("src/main/assets/web")
        check(directory.resolve("index.html").isFile) { "Run web build and scripts/sync-web-assets.py first" }
        val config = directory.resolve("native-build.json")
        check(config.isFile) { "Native API build configuration is missing" }
    }
}
tasks.named("preBuild") { dependsOn(verifyBundledWeb) }

val releaseWebDirectory = rootProject.projectDir.resolve("../..")
val isOfflineBundle = providers.gradleProperty("xuanyuOfflineBundle").map { it.equals("true", ignoreCase = true) }.getOrElse(false)
val webBuildDir = providers.gradleProperty("xuanyuWebBuildDir").getOrElse(if (isOfflineBundle) "web/dist-android" else "web/dist")
val verifyWebArgs = if (isOfflineBundle) {
    listOf("python", "scripts/sync-web-assets.py", "--build", webBuildDir, "--verify-offline-bundle", "android")
} else {
    listOf("python", "scripts/sync-web-assets.py", "--build", webBuildDir, "--verify-native", "android")
}
val verifyReleaseWebAssets = tasks.register<Exec>("verifyReleaseWebAssets") {
    workingDir(releaseWebDirectory)
    commandLine(verifyWebArgs)
}
tasks.matching { it.name == "preReleaseBuild" }.configureEach { dependsOn(verifyReleaseWebAssets) }

androidComponents.onVariants(androidComponents.selector().withBuildType("release")) { variant ->
    val apkDirectory = variant.artifacts.get(SingleArtifact.APK)
    val builtArtifacts = variant.artifacts.getBuiltArtifactsLoader()
    val name = variant.name.replaceFirstChar { it.uppercaseChar() }
    val verifyPackaged = tasks.register<Exec>("verify${name}PackagedWebAssets") {
        workingDir(releaseWebDirectory)
        inputs.dir(apkDirectory)
        doFirst {
            val packages = builtArtifacts.load(apkDirectory.get())?.elements.orEmpty()
            check(packages.isNotEmpty()) { "Release did not produce any APKs" }
            commandLine(verifyWebArgs + packages.flatMap { listOf("--package", it.outputFile) })
        }
    }
    val namedApkDir = layout.buildDirectory.dir("outputs/release")
    val appVersion = android.defaultConfig.versionName ?: "0.3.0"
    val packageNamedApk = tasks.register("packageNamed${name}Apk") {
        dependsOn(verifyPackaged)
        inputs.dir(apkDirectory)
        outputs.dir(namedApkDir)
        doLast {
            val packages = builtArtifacts.load(apkDirectory.get())?.elements.orEmpty()
            check(packages.isNotEmpty()) { "Release did not produce any APKs" }
            val sourceApk = file(packages.first().outputFile)
            val targetDir = namedApkDir.get().asFile
            targetDir.mkdirs()
            sourceApk.copyTo(targetDir.resolve("玄语_${appVersion}_android.apk"), overwrite = true)
        }
    }
    tasks.matching { it.name == "assemble$name" }.configureEach {
        dependsOn(verifyPackaged, packageNamedApk)
    }
}
