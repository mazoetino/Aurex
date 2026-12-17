plugins {
    id("com.chaquo.python") version "16.1.0"
    id("com.android.application") version "8.7.3"
    id("org.jetbrains.kotlin.android") version "2.0.21"
}
chaquopy { defaultConfig { version = "3.12" } }
android {
    namespace = "org.aurex.assistant"
    compileSdk = 35
    defaultConfig {
        applicationId = "org.aurex.assistant"
        minSdk = 26
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
        ndk { abiFilters += listOf("arm64-v8a", "x86_64") }
        targetSdk = 35
        versionCode = 10
        versionName = "0.5.0"
    }
    buildTypes {
        getByName("debug") { applicationIdSuffix = ".phonepreview.v050"; resValue("string", "app_name", "AUREX Phone 0.5.0") }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}

val workspaceAssets = tasks.register<Sync>("workspaceAssets") {
    from(rootProject.file("../web"))
    include("index.html","app.js","app.css","icon.svg","manifest.webmanifest")
    into(layout.buildDirectory.dir("generated/workspaceAssets"))
}
android.sourceSets.getByName("main").assets.srcDir(layout.buildDirectory.dir("generated/workspaceAssets"))
tasks.named("preBuild").configure { dependsOn(workspaceAssets) }

dependencies {
    androidTestImplementation("androidx.test:runner:1.6.2")
    androidTestImplementation("androidx.test.ext:junit:1.2.1")
    implementation("com.google.mediapipe:tasks-genai:0.10.24")
}
