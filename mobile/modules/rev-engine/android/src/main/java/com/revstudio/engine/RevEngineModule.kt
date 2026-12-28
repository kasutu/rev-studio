package com.revstudio.engine

import android.net.Uri
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File

object Native {
  init { System.loadLibrary("revengine") }
  external fun specs(): String
  external fun play(on: Boolean)
  external fun load(setup: DoubleArray, how: Int)
  external fun morph(setup: DoubleArray)
  external fun command(kind: Int, args: DoubleArray)
  external fun poll(): DoubleArray
  external fun record()
  external fun saveRecording(path: String): Double
}

class RevEngineModule : Module() {
  private var started = false

  override fun definition() = ModuleDefinition {
    Name("RevEngine")

    Function("specs") { Native.specs() }
    AsyncFunction("start") { started = true; Native.play(true) }
    Function("load") { setup: DoubleArray, how: Int -> Native.load(setup, how) }
    Function("morph") { setup: DoubleArray -> Native.morph(setup) }
    Function("command") { kind: Int, args: DoubleArray -> Native.command(kind, args) }
    Function("poll") { Native.poll() }
    Function("record") { Native.record() }
    AsyncFunction("saveRecording") { name: String ->
      val file = File(appContext.cacheDirectory, name)
      if (Native.saveRecording(file.absolutePath) > 0) Uri.fromFile(file).toString() else ""
    }

    OnActivityEntersBackground { if (started) Native.play(false) }
    OnActivityEntersForeground { if (started) Native.play(true) }
    OnDestroy { if (started) Native.play(false) }
  }
}
