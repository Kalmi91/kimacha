package com.kalmi.kimacha.installer

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageInstaller
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.ContextCompat
import androidx.core.content.IntentCompat
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File

// Installs the next APK of this app over itself. The permissions it needs are in the manifest of the sideload build only
// (plugins/withSelfUpdate.js); in any other build Android refuses.
class AppInstallerModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("AppInstaller")

    Function("canInstall") {
      Build.VERSION.SDK_INT < Build.VERSION_CODES.O || context.packageManager.canRequestPackageInstalls()
    }

    Function("openInstallSettings") {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        context.startActivity(
          Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:${context.packageName}"))
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        )
      }
    }

    AsyncFunction("install") { paths: List<String>, promise: Promise ->
      install(context, paths.map(::File), promise)
    }
  }

  private fun install(context: Context, parts: List<File>, promise: Promise) {
    val installer = context.packageManager.packageInstaller
    val bytes = parts.sumOf { it.length() }
    val params = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL).apply {
      setAppPackageName(context.packageName)
      setSize(bytes)
      // An app that updates itself may do it without the system's question; Android still asks when it wants to.
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED)
      }
    }
    val id = installer.createSession(params)
    try {
      installer.openSession(id).use { session ->
        session.openWrite("base.apk", 0, bytes).use { out ->
          parts.forEach { part -> part.inputStream().use { it.copyTo(out, 1 shl 20) } }
          session.fsync(out)
        }
        session.commit(listen(context, id, promise).intentSender)
      }
    } catch (e: Exception) {
      runCatching { installer.abandonSession(id) }
      throw e
    }
  }

  /** Reports the result of the session to the promise, and opens Android's own question when there is one. */
  private fun listen(context: Context, id: Int, promise: Promise): PendingIntent {
    val action = "${context.packageName}.INSTALL_$id"
    val receiver = object : BroadcastReceiver() {
      override fun onReceive(receiverContext: Context, intent: Intent) {
        val status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)
        if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
          IntentCompat.getParcelableExtra(intent, Intent.EXTRA_INTENT, Intent::class.java)
            ?.let { context.startActivity(it.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
          return
        }
        context.unregisterReceiver(this)
        if (status == PackageInstaller.STATUS_SUCCESS) {
          promise.resolve(null)
        } else {
          val message = intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE)
          val code = if (status == PackageInstaller.STATUS_FAILURE_ABORTED) "ERR_INSTALL_ABORTED" else "ERR_INSTALL"
          promise.reject(CodedException(code, "status $status: $message", null))
        }
      }
    }
    ContextCompat.registerReceiver(context, receiver, IntentFilter(action), ContextCompat.RECEIVER_NOT_EXPORTED)
    // mutable: Android writes the result into it
    val flags = PendingIntent.FLAG_UPDATE_CURRENT or if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) PendingIntent.FLAG_MUTABLE else 0
    return PendingIntent.getBroadcast(context, id, Intent(action).setPackage(context.packageName), flags)
  }
}
