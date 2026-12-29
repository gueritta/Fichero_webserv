package com.lj.ficherostudio

import android.Manifest
import android.app.Activity
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat

/**
 * Demande les permissions Bluetooth nécessaires à la découverte de l'imprimante.
 *
 * Depuis Android 12 (API 31) il faut BLUETOOTH_SCAN + BLUETOOTH_CONNECT à l'exécution.
 * Sans elles, `navigator.bluetooth` existe mais `requestDevice()` échoue.
 */
object Permissions {
    private const val REQ = 4210

    fun ensureBluetooth(activity: Activity) {
        val perms = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            listOf(Manifest.permission.BLUETOOTH_SCAN, Manifest.permission.BLUETOOTH_CONNECT)
        } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            listOf(Manifest.permission.ACCESS_FINE_LOCATION)
        } else {
            return
        }
        val need = perms.filter {
            ContextCompat.checkSelfPermission(activity, it) != PackageManager.PERMISSION_GRANTED
        }
        if (need.isEmpty()) return
        ActivityCompat.requestPermissions(activity, need.toTypedArray(), REQ)
    }
}
