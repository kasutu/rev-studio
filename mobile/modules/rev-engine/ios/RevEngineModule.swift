import ExpoModulesCore

public class RevEngineModule: Module {
  public func definition() -> ModuleDefinition {
    Name("RevEngine")

    Function("specs") { () -> String in RevAudio.shared().specs() }
    AsyncFunction("start") { RevAudio.shared().start() }.runOnQueue(.main)
    Function("load") { (setup: [Double], how: Int) in RevAudio.shared().load(setup as [NSNumber], how: how) }
    Function("morph") { (setup: [Double]) in RevAudio.shared().morph(setup as [NSNumber]) }
    Function("command") { (kind: Int, args: [Double]) in RevAudio.shared().command(kind, args: args as [NSNumber]) }
    Function("poll") { () -> [Double] in RevAudio.shared().poll().map { $0.doubleValue } }
    Function("record") { RevAudio.shared().record() }
    AsyncFunction("saveRecording") { (name: String) -> String in
      let url = FileManager.default.temporaryDirectory.appendingPathComponent(name)
      return RevAudio.shared().saveRecording(url.path) > 0 ? url.absoluteString : ""
    }

    OnAppEntersBackground { RevAudio.shared().pause(true) }
    OnAppEntersForeground { RevAudio.shared().pause(false) }
  }
}
