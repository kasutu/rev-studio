// The app's core as WebAssembly, so the screens can be tried in a browser. Only for development: the phone builds use cpp/ directly.
#include "../cpp/RevCore.hpp"
#define OUT(name) extern "C" __attribute__((export_name(#name)))
static double io[512]; static float pcm[4096 * 2];
static std::vector<double> in(int n) { return std::vector<double>(io, io + n); }
OUT(rc_io) double* rc_io() { return io; }
OUT(rc_specs) const char* rc_specs() { return RevCore::get().specs().c_str(); }
OUT(rc_load) void rc_load(int n, int how) { RevCore::get().load(in(n), how); }
OUT(rc_morph) void rc_morph(int n) { RevCore::get().morph(in(n)); }
OUT(rc_command) void rc_command(int kind, int n) { RevCore::get().command(kind, in(n)); }
OUT(rc_poll) int rc_poll() { const auto v = RevCore::get().poll(); const int n = static_cast<int>(v.size() < 512 ? v.size() : 512); for (int i = 0; i < n; ++i) io[i] = v[static_cast<size_t>(i)]; return n; }
OUT(rc_build) void rc_build() { RevCore::get().buildTick(false); }
OUT(rc_pull) float* rc_pull(int frames) { while (RevCore::get().renderTick()) {} RevCore::get().pull(pcm, frames); return pcm; }
