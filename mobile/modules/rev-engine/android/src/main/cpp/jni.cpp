// Plays the simulation through Oboe, and hands calls from RevEngineModule.kt to it.
#include <jni.h>
#include <oboe/Oboe.h>
#include <android/log.h>
#include <memory>
#include <mutex>
#include <vector>
#include "RevCore.hpp"

class Speaker : public oboe::AudioStreamDataCallback, public oboe::AudioStreamErrorCallback {
public:
    oboe::DataCallbackResult onAudioReady(oboe::AudioStream*, void* out, int32_t frames) override {
        RevCore::get().pull(static_cast<float*>(out), frames);
        return oboe::DataCallbackResult::Continue;
    }
    // Headphones in or out: this stream is gone, open one on the new device.
    void onErrorAfterClose(oboe::AudioStream*, oboe::Result) override {
        std::lock_guard<std::mutex> l(lock); stream.reset(); if (wanted) open();
    }
    void play(bool on) {
        std::lock_guard<std::mutex> l(lock); wanted = on; RevCore::get().pause(!on);
        if (on) open(); else if (stream) { stream->stop(); stream->close(); stream.reset(); }
    }
private:
    std::mutex lock; std::shared_ptr<oboe::AudioStream> stream; bool wanted = false;
    void open() {
        if (stream) return;
        oboe::AudioStreamBuilder b;
        b.setDirection(oboe::Direction::Output)->setPerformanceMode(oboe::PerformanceMode::LowLatency)->setSharingMode(oboe::SharingMode::Shared)
            ->setFormat(oboe::AudioFormat::Float)->setFormatConversionAllowed(true)->setChannelCount(2)->setChannelConversionAllowed(true)
            ->setSampleRate(48000)->setSampleRateConversionQuality(oboe::SampleRateConversionQuality::Medium)
            ->setUsage(oboe::Usage::Media)->setContentType(oboe::ContentType::Music)->setDataCallback(this)->setErrorCallback(this);
        oboe::Result r = b.openStream(stream);
        if (r == oboe::Result::OK) { stream->setBufferSizeInFrames(stream->getFramesPerBurst() * 2); r = stream->requestStart(); }
        if (r != oboe::Result::OK) { __android_log_print(ANDROID_LOG_ERROR, "RevEngine", "no audio: %s", oboe::convertToText(r)); stream.reset(); }
    }
};
static Speaker& speaker() { static Speaker* s = new Speaker(); return *s; }
static std::vector<double> numbers(JNIEnv* env, jdoubleArray a) {
    std::vector<double> v(static_cast<size_t>(env->GetArrayLength(a)));
    env->GetDoubleArrayRegion(a, 0, static_cast<jsize>(v.size()), v.data()); return v;
}
#define JNI(type, name) extern "C" JNIEXPORT type JNICALL Java_com_revstudio_engine_Native_##name
JNI(jstring, specs)(JNIEnv* env, jobject) { return env->NewStringUTF(RevCore::get().specs().c_str()); }
JNI(void, play)(JNIEnv*, jobject, jboolean on) { if (on) RevCore::get().run(); speaker().play(on); }
JNI(void, load)(JNIEnv* env, jobject, jdoubleArray a, jint how) { RevCore::get().load(numbers(env, a), how); }
JNI(void, morph)(JNIEnv* env, jobject, jdoubleArray a) { RevCore::get().morph(numbers(env, a)); }
JNI(void, command)(JNIEnv* env, jobject, jint kind, jdoubleArray a) { RevCore::get().command(kind, numbers(env, a)); }
JNI(jdoubleArray, poll)(JNIEnv* env, jobject) {
    const std::vector<double> v = RevCore::get().poll(); jdoubleArray a = env->NewDoubleArray(static_cast<jsize>(v.size()));
    if (a) env->SetDoubleArrayRegion(a, 0, static_cast<jsize>(v.size()), v.data()); return a;
}
JNI(void, record)(JNIEnv*, jobject) { RevCore::get().record(true); }
JNI(jdouble, saveRecording)(JNIEnv* env, jobject, jstring path) {
    const char* p = env->GetStringUTFChars(path, nullptr); const double s = RevCore::get().saveRecording(p); env->ReleaseStringUTFChars(path, p); return s;
}
