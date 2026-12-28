package dev.farisx.eyelend

import android.os.Build
import android.provider.Settings
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel

class MainActivity : FlutterActivity() {
    override fun configureFlutterEngine(engine: FlutterEngine) {
        super.configureFlutterEngine(engine)
        // The name the PC shows for this phone.
        MethodChannel(engine.dartExecutor.binaryMessenger, "eyelend/device").setMethodCallHandler { call, result ->
            if (call.method != "name") return@setMethodCallHandler result.notImplemented()
            val own = try { Settings.Global.getString(contentResolver, Settings.Global.DEVICE_NAME) } catch (_: Exception) { null }
            result.success(own?.takeIf { it.isNotBlank() } ?: "${Build.MANUFACTURER} ${Build.MODEL}")
        }
    }
}
