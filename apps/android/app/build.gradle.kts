import com.android.build.api.artifact.SingleArtifact

plugins { id("com.android.application") }
android {
    namespace = "com.horosa.mobile"
    compileSdk = 36
    defaultConfig { applicationId = "com.horosa.mobile"; minSdk = 26; targetSdk = 36; versionCode = 3; versionName = "0.3.0" }
    buildFeatures { buildConfig = true }
    buildTypes {
        debug { manifestPlaceholders["cleartext"] = "true" }
        release {
            manifestPlaceholders["cleartext"] = "false"
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
        }
    }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
}
dependencies {
    implementation("androidx.webkit:webkit:1.18.0")
    implementation("com.tencent.mm.opensdk:wechat-sdk-android:6.8.40")
    implementation("com.alipay.sdk:alipaysdk-android:15.8.42")
    testImplementation("junit:junit:4.13.2")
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
val verifyWebArgs = listOf("python", "scripts/sync-web-assets.py", "--verify-native", "android")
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
    tasks.matching { it.name == "assemble$name" }.configureEach { dependsOn(verifyPackaged) }
}
