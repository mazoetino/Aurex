plugins {
    id("com.android.application") version "8.7.3"
    id("org.jetbrains.kotlin.android") version "2.0.21"
}
android {
    namespace = "org.aurex.assistant"
    compileSdk = 35
    defaultConfig {
        applicationId = "org.aurex.assistant"
        minSdk = 26
        targetSdk = 35
        versionCode = 4
        versionName = "0.3.1"
    }
    buildTypes {
        getByName("debug") { applicationIdSuffix = ".preview" }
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
