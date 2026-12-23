import java.util.Properties
import org.gradle.api.GradleException
import org.jetbrains.kotlin.gradle.dsl.JvmTarget

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("rust")
}

val tauriProperties = Properties().apply {
    val propFile = file("tauri.properties")
    if (propFile.exists()) {
        propFile.inputStream().use { load(it) }
    }
}

val releaseKeystorePath = System.getenv("AFTERDOT_ANDROID_KEYSTORE_PATH")?.takeIf { it.isNotBlank() }
val releaseKeystorePassword = System.getenv("AFTERDOT_ANDROID_KEYSTORE_PASSWORD")?.takeIf { it.isNotBlank() }
val releaseKeyAlias = System.getenv("AFTERDOT_ANDROID_KEY_ALIAS")?.takeIf { it.isNotBlank() }
val releaseKeyPassword = System.getenv("AFTERDOT_ANDROID_KEY_PASSWORD")?.takeIf { it.isNotBlank() }
val releaseSigningVars = mapOf(
    "AFTERDOT_ANDROID_KEYSTORE_PATH" to releaseKeystorePath,
    "AFTERDOT_ANDROID_KEYSTORE_PASSWORD" to releaseKeystorePassword,
    "AFTERDOT_ANDROID_KEY_ALIAS" to releaseKeyAlias,
    "AFTERDOT_ANDROID_KEY_PASSWORD" to releaseKeyPassword,
)
val missingSigningVars = releaseSigningVars.filterValues { it == null }.keys
val hasAnySigningVar = releaseSigningVars.values.any { it != null }
val hasCompleteSigningConfig = missingSigningVars.isEmpty()
val requireReleaseSigning =
    (findProperty("afterdotRequireReleaseSigning")?.toString()?.equals("true", ignoreCase = true) == true) ||
        System.getenv("AFTERDOT_REQUIRE_RELEASE_SIGNING") == "1"

if (requireReleaseSigning || hasAnySigningVar) {
    if (!hasCompleteSigningConfig) {
        throw GradleException(
            "Incomplete Android release signing configuration. Missing: ${missingSigningVars.joinToString(", ")}"
        )
    }
    val keystoreFile = file(releaseKeystorePath!!)
    if (!keystoreFile.isFile) {
        throw GradleException("Android release keystore file not found: ${keystoreFile.path}")
    }
}

android {
    compileSdk = 36
    ndkVersion = "27.0.12077973"
    namespace = "work.r1.afterdot"
    defaultConfig {
        manifestPlaceholders["usesCleartextTraffic"] = "false"
        applicationId = "work.r1.afterdot"
        minSdk = 24
        targetSdk = 36
        versionCode = tauriProperties.getProperty("tauri.android.versionCode", "1").toInt()
        versionName = tauriProperties.getProperty("tauri.android.versionName", "0.5.0")
    }
    signingConfigs {
        if (hasCompleteSigningConfig) {
            create("release") {
                storeFile = file(releaseKeystorePath!!)
                storePassword = releaseKeystorePassword
                keyAlias = releaseKeyAlias
                keyPassword = releaseKeyPassword
            }
        }
    }
    buildTypes {
        getByName("debug") {
            manifestPlaceholders["usesCleartextTraffic"] = "true"
            isDebuggable = true
            isMinifyEnabled = false
        }
        getByName("release") {
            if (hasCompleteSigningConfig) {
                signingConfig = signingConfigs.getByName("release")
            } else if (System.getenv("AFTERDOT_TRIAL") == "1") {
                signingConfig = signingConfigs.getByName("debug")
            }
            isMinifyEnabled = System.getenv("AFTERDOT_TRIAL") != "1"
            proguardFiles(
                *fileTree(".") {
                  include("**/*.pro")
                  exclude("build/**")
                }.files.toTypedArray()
            )
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_1_8
        targetCompatibility = JavaVersion.VERSION_1_8
    }
    buildFeatures {
        buildConfig = true
    }
}

kotlin {
    compilerOptions {
        jvmTarget = JvmTarget.JVM_1_8
    }
}

rust {
    rootDirRel = "../../../"
}

dependencies {
    implementation("androidx.webkit:webkit:1.14.0")
    implementation("androidx.appcompat:appcompat:1.7.1")
    implementation("androidx.activity:activity-ktx:1.10.1")
    implementation("com.google.android.material:material:1.12.0")
    testImplementation("junit:junit:4.13.2")
    androidTestImplementation("androidx.test.ext:junit:1.1.4")
    androidTestImplementation("androidx.test.espresso:espresso-core:3.5.0")
}

apply(from = file("tauri.build.gradle.kts"))
