#include "RevCore.hpp"
#include <algorithm>
#include <chrono>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#if defined(__ANDROID__)
#include <sys/resource.h>
#include <unistd.h>
#elif defined(__APPLE__)
#include <pthread.h>
#endif

namespace {
constexpr int VALUES = 25, HEAD = 2 + VALUES, PER = 5;
constexpr size_t TAPE = 48000 * 2 * 120;                            // two minutes
// Very small numbers make CPUs crawl; tell this thread's CPU to round them to zero.
void flushTiny() {
#if defined(__aarch64__)
    uint64_t c; __asm__ volatile("mrs %0, fpcr" : "=r"(c)); c |= 1u << 24; __asm__ volatile("msr fpcr, %0" : : "r"(c));
#elif defined(__arm__)
    uint32_t c; __asm__ volatile("vmrs %0, fpscr" : "=r"(c)); c |= 1u << 24; __asm__ volatile("vmsr fpscr, %0" : : "r"(c));
#endif
    simA.flush();
}
void urgent() {
#if defined(__ANDROID__)
    setpriority(PRIO_PROCESS, gettid(), -16);
#elif defined(__APPLE__)
    pthread_set_qos_class_self_np(QOS_CLASS_USER_INTERACTIVE, 0);
#endif
}
}

RevCore& RevCore::get() { static RevCore* core = new RevCore(); return *core; }
double RevCore::now() { return std::chrono::duration<double>(std::chrono::steady_clock::now().time_since_epoch()).count(); }

void RevCore::init() { if (!count) { count = simA.init(); simB.init(); } }
const std::string& RevCore::specs() {
    std::lock_guard<std::mutex> l(m);
    if (json.empty()) { init(); json = "["; for (int i = 0; i < count; ++i) { if (i) json += ','; json += simA.info(i); } json += ']'; }
    return json;
}

static bool valid(const std::vector<double>& a, int count) {
    if (a.size() < HEAD || a[0] < 0 || a[0] >= count || a[HEAD - 1] < 0 || a[HEAD - 1] > 24) return false;
    for (double x : a) if (!std::isfinite(x)) return false;
    const size_t cyl = HEAD + PER * static_cast<size_t>(a[HEAD - 1]);
    return a.size() == cyl || a.size() == cyl + EXTRAS;
}
void RevCore::setup(const Sim& s, const std::vector<double>& a) {
    s.base(static_cast<int>(a[0]));
    for (int i = 0; i < VALUES; ++i) s.set(i, a[1 + i]);
    const int n = static_cast<int>(a[HEAD - 1]); const size_t x = HEAD + PER * static_cast<size_t>(n);
    if (a.size() > x) for (int i = 0; i < EXTRAS; ++i) s.extra(i, a[x + static_cast<size_t>(i)]);
    // Header length 0 marks a stock layout: the cylinders are only listed for their on/off switch.
    for (int i = 0; i < n; ++i) { const double* c = &a[HEAD + PER * i]; if (c[2] > 0) s.cyl(c[0], static_cast<int>(c[1]), c[2], static_cast<int>(c[3])); }
}

void RevCore::load(const std::vector<double>& a, int how) {
    { std::lock_guard<std::mutex> l(m); init(); if (!valid(a, count)) return;
      if (how == Ahead) { ahead = a; wakeBuild.notify_one(); return; }
      ahead.clear(); nextHow = nextHow == Start ? Start : how; next = wanted = a; calibAt = 0; ++turn; }
    wakeBuild.notify_one();
}
void RevCore::morph(const std::vector<double>& a) {
    { std::lock_guard<std::mutex> l(m); init(); if (!valid(a, count)) return;
      wanted = a; ++turn;
      if (nextHow >= 0 || swapReady) { next = a; if (nextHow < 0) nextHow = Warm; }          // one is on its way already
      else {
          // Dragging a bar sends many of these. Only the last one matters.
          for (size_t i = cmds.size(); i-- > 0;) if (cmds[i].kind == -1) cmds.erase(cmds.begin() + static_cast<long>(i));
          cmds.push_back({-1, a}); calibAt = now() + 0.25;
      } }
    wakeBuild.notify_one();
}
void RevCore::command(int kind, const std::vector<double>& a) {
    static const size_t need[] = {0, 3, 4, 2, 0, 1, 0, 2, 0, 0, 1, 2};
    if (kind < Pedals || kind > Race || a.size() < need[kind]) return;
    for (double x : a) if (!std::isfinite(x)) return;
    std::lock_guard<std::mutex> l(m);
    cmds.push_back({kind, a});
}
std::vector<double> RevCore::poll() {
    std::lock_guard<std::mutex> l(m);
    std::vector<double> o = telOut;
    o.push_back(level[0]); o.push_back(level[1]); o.push_back(recording ? taped.load() / 96000.0 : -1);
    o.insert(o.end(), events.begin(), events.end()); events.clear();
    return o;
}

// ---------- build thread ----------
bool RevCore::buildTick(bool canWait) {
    std::unique_lock<std::mutex> l(m);
    const auto due = [&] { return quit || (!swapReady && (nextHow >= 0 || (calibAt > 0 && now() >= calibAt) || !ahead.empty())); };
    if (!due()) { if (!canWait) return false; wakeBuild.wait_for(l, std::chrono::milliseconds(calibAt > 0 ? 50 : 500), due); if (!due()) return true; }
    if (quit) return false;
    const int spare = playing ? 1 - act : act; const Sim& s = *sim[spare];
    if (nextHow >= 0) {
        const std::vector<double> a = next; const int how = nextHow; const bool warm = how == Warm && telOut[18] > 0;
        std::vector<double> t = telOut; const double mc[2] = {mic[0], mic[1]};
        const bool ready = how == Start && have[spare] == a; have[spare].clear();
        nextHow = -1; calibAt = 0;
        l.unlock();
        if (!ready) { setup(s, a); s.mic(static_cast<int>(mc[0]), mc[1]); s.build(); }
        if (warm) { t[0] = std::max(t[0], a[2] * 0.8); t[18] = 1; std::copy(t.begin(), t.end(), s.tel()); s.carry(6144); }
        l.lock();
        if (nextHow >= 0 && !(nextHow == Warm && how == Start)) return true;                 // already out of date
        if (nextHow >= 0) { nextHow = Start; return true; }
        swapSetup = a; swapHow = how; swapOn = spare; swapReady = true;
    } else if (!(calibAt > 0 && now() >= calibAt)) {
        const std::vector<double> a = ahead; ahead.clear(); have[spare].clear();
        l.unlock(); setup(s, a); s.build(); l.lock(); have[spare] = a;
    } else {
        // Measures the changed engine's loudness, so it plays as loud as a freshly built one.
        const std::vector<double> a = wanted; const long mine = turn; calibAt = 0; have[spare].clear();
        l.unlock(); setup(s, a); s.build(); const std::vector<double> g = {s.gain(0), s.gain(1), s.gain(2), s.gain(3)}; l.lock();
        if (mine == turn && !swapReady) { gainsNew = g; gainsWaiting = true; }
    }
    return true;
}

// ---------- render thread ----------
void RevCore::obey(const Cmd& c) {
    const Sim& s = *sim[act]; const auto& a = c.a; const auto n = [&](size_t i) { return static_cast<int>(a[i]); };
    const auto tell = [&](double e) { std::lock_guard<std::mutex> l(m); events.push_back(e); };
    // These are remembered for the next engine too.
    if (c.kind == Pedals) std::copy(a.begin(), a.begin() + 3, ped);
    else if (c.kind == Opts) std::copy(a.begin(), a.begin() + 4, opts);
    else if (c.kind == Mic) std::copy(a.begin(), a.begin() + 2, mic);
    else if (c.kind == Volume) volTo = std::max(0.0, std::min(4.0, a[0]));
    if (!playing) return;
    switch (c.kind) {
        case Pedals: s.pedals(a[0], a[1], a[2]); break;
        case Opts: s.opts(n(0), n(1), n(2), n(3)); break;
        case Mic: s.mic(n(0), a[1]); break;
        case Fire: for (size_t i = 0; i < a.size(); ++i) s.fire(static_cast<int>(i), n(i)); break;
        case Shift: { const int r = s.shift(n(0)); if (r > 1) tell(r == 4 ? Refused4 : TooFast); break; }
        case Neutral: s.neutral(); break;
        case Gear: { const int r = s.gear(n(0), n(1)); if (r > 1) tell(r == 2 ? Refused2 : r == 3 ? Refused3 : Refused4); break; }
        case Race: s.race(a[0], n(1)); if (a[0] < 0) break; beeps = (n(1) & 3) == 2 && a.size() > 2 && a[2] > 0; reds = 0; beepFor = 0; break;
        case Power: s.power(); break;
        case Cold: s.cold(); break;
        case -1:
            setup(s, a);
            if (!s.morph()) { std::lock_guard<std::mutex> l(m); next = wanted; if (nextHow < 0) nextHow = Warm; calibAt = 0; }
            else for (int i = 0; i < static_cast<int>(a[HEAD - 1]); ++i) s.fire(i, a[HEAD + PER * i + 4] > 0);
            break;
        default: break;
    }
}
void RevCore::swapOver(const std::vector<double>& a, int how, int to) {
    float tail[BLOCK * 2]{}; std::vector<double> t; bool had = false;
    if (playing) { const Sim& o = *sim[act]; had = o.render(BLOCK, 1, 0); if (had) { std::copy(o.pcm(), o.pcm() + BLOCK * 2, tail); t.assign(o.tel(), o.tel() + TEL); } }
    act = to;
    const Sim& s = *sim[act]; const auto i = [](double x) { return static_cast<int>(x); };
    s.opts(i(opts[0]), i(opts[1]), i(opts[2]), i(opts[3])); s.mic(i(mic[0]), mic[1]);
    if (had && how == Warm && !(t[18] > 0 && t[0] < a[2] * 0.7)) { std::copy(t.begin(), t.end(), s.tel()); s.carry(0); } else s.start(0);
    s.pedals(ped[0], ped[1], ped[2]);
    for (int k = 0; k < i(a[HEAD - 1]); ++k) s.fire(k, a[HEAD + PER * k + 4] > 0);
    playing = true;
    if (s.render(BLOCK, 0, 1)) for (int k = 0; k < BLOCK * 2; ++k) tail[k] += s.pcm()[k];
    output(tail, BLOCK);
}
void RevCore::output(const float* pcm, int n) {
    long long w = wrote.load(std::memory_order_relaxed);
    double e[2] = {0, 0}; const double from = vol; vol += (volTo - vol) * 0.25;
    std::unique_lock<std::mutex> tl(tapeLock, std::defer_lock); const bool rec = recording && tl.try_lock();
    for (int i = 0; i < n; ++i) {
        const double g = from + (vol - from) * i / n;
        for (int c = 0; c < 2; ++c) {
            const float dry = pcm[2 * i + c]; double y = dry * g; const double over = std::fabs(y) - 0.8;
            if (over > 0) y = std::copysign(0.8 + 0.19 * std::tanh(over / 0.19), y);             // round loud bangs off, never cut them flat
            const float x = static_cast<float>(y);
            e[c] += x * x; ring[static_cast<size_t>(((w + i) & (RING - 1)) * 2 + c)] = x;
            if (rec && tape.size() < TAPE) tape.push_back(static_cast<int16_t>(std::max(-1.0f, std::min(1.0f, dry)) * 32767));
        }
    }
    if (rec) taped = static_cast<long>(tape.size());
    wrote.store(w + n, std::memory_order_release);
    energyAt = (energyAt + 1) & 7;
    for (int c = 0; c < 2; ++c) { energy[energyAt][c] = e[c] / n; double s = 0; for (auto& x : energy) s += x[c] / 8; level[c] = std::max(-48.0, std::min(0.0, 10 * std::log10(s + 1e-9))); }
}
// The Formula 1 start: a beep for each red light, a longer one an octave up when they go out, a low buzz for a jump start.
void RevCore::beep(const double* t, float* mix) {
    const auto say = [&](double hz, double sec) { beepHz = hz; beepAt = 0; beepFor = static_cast<int>(sec * 48000); };
    if (beeps) {
        const int now = t[33] >= 3 && t[33] < 4 ? static_cast<int>((t[33] - 3) * 10 + 1.5) : 0;
        if (t[34] > 0) { say(150, 0.45); beeps = false; }
        else if (now > reds) { reds = now; say(660, 0.14); }
        else if (t[33] >= 6) { if (reds) say(1320, 0.5); beeps = false; }
    }
    for (int i = 0; i < BLOCK && beepAt < beepFor; ++i, ++beepAt) {
        const double edge = std::min(1.0, std::min(beepAt / 200.0, (beepFor - beepAt) / 1400.0)), w = std::sin(6.283185307179586 * beepHz * beepAt / 48000);
        const float x = static_cast<float>(edge * (beepHz < 200 ? 0.22 * std::tanh(6 * w) : 0.32 * w)); mix[2 * i] += x; mix[2 * i + 1] += x;
    }
    if (beepAt >= beepFor) beepFor = 0;
}
bool RevCore::renderTick() {
    std::vector<Cmd> todo; bool swap = false; int how = 0, to = 0; std::vector<double> a, g;
    {
        std::lock_guard<std::mutex> l(m);
        if (paused) return false;
        if (wrote - readTo >= goal && !(swapReady && !playing)) return false;
        todo.swap(cmds); swap = swapReady; if (swap) { a = swapSetup; how = swapHow; to = swapOn; gainsWaiting = false; }
        if (gainsWaiting) { g.swap(gainsNew); gainsWaiting = false; }
    }
    // A command meant for the new engine must not reach the old one, so the swap comes first.
    if (swap) { swapOver(a, how, to); { std::lock_guard<std::mutex> l(m); swapReady = false; events.push_back(Loaded); } wakeBuild.notify_one(); }
    for (const Cmd& c : todo) obey(c);
    if (g.size() == 4 && playing) sim[act]->gains(g[0], g[1], g[2], g[3]);
    if (!playing) return false;
    const Sim& s = *sim[act];
    if (!s.render(BLOCK, 1, 1)) {
        static const float quiet[BLOCK * 2]{}; output(quiet, BLOCK);
        std::lock_guard<std::mutex> l(m); playing = false; events.push_back(Failed); std::fill(telOut.begin(), telOut.end(), 0.0); return true;
    }
    if (beeps || beepFor > 0) { float mix[BLOCK * 2]; std::copy(s.pcm(), s.pcm() + BLOCK * 2, mix); beep(s.tel(), mix); output(mix, BLOCK); } else output(s.pcm(), BLOCK);
    std::lock_guard<std::mutex> l(m); std::copy(s.tel(), s.tel() + TEL, telOut.begin());
    return true;
}

// ---------- audio callback ----------
void RevCore::pull(float* out, int frames) {
    long long r = readTo.load(std::memory_order_relaxed); const long long have = wrote.load(std::memory_order_acquire) - r;
    // Ask for enough to cover this device's bursts; when it still runs dry, keep more in hand.
    const int least = std::min(RING - BLOCK, std::max(BLOCK * 3, frames * 2 + BLOCK));
    if (goal < least) goal = least;
    // When the sound comes late, the last note fades out and the next one fades in. A jump to zero would click.
    const auto rest = [&](int from) { for (int i = from; i < frames; ++i) for (int c = 0; c < 2; ++c) { last[c] *= 0.985f; if (std::fabs(last[c]) < 1e-6f) last[c] = 0; out[2 * i + c] = last[c]; } };
    if (!flowing && have < std::min<long long>(goal, frames + BLOCK)) { rest(0); fadeIn = 0; return; }
    flowing = true;
    const int n = static_cast<int>(std::min<long long>(have, frames));
    for (int i = 0; i < n; ++i) for (int c = 0; c < 2; ++c) last[c] = out[2 * i + c] = ring[static_cast<size_t>(((r + i) & (RING - 1)) * 2 + c)] * std::min(1.0f, fadeIn + static_cast<float>(i) / 256);
    fadeIn = std::min(1.0f, fadeIn + static_cast<float>(n) / 256);
    if (n < frames) {
        rest(n); fadeIn = 0;
        flowing = false; goal = std::min(BLOCK * 24, goal + BLOCK * 2);
    }
    readTo.store(r + n, std::memory_order_release);
}

// ---------- recording ----------
void RevCore::record(bool on) {
    if (on) { std::lock_guard<std::mutex> l(tapeLock); tape.clear(); tape.reserve(TAPE); taped = 0; }
    recording = on;
}
double RevCore::saveRecording(const std::string& path) {
    recording = false;
    std::vector<int16_t> t; { std::lock_guard<std::mutex> l(tapeLock); t.swap(tape); }
    if (t.empty()) return 0;
    std::FILE* f = std::fopen(path.c_str(), "wb"); if (!f) return 0;
    const uint32_t bytes = static_cast<uint32_t>(t.size() * 2), rate = 48000, all = 36 + bytes, sixteen = 16, bps = rate * 4;
    const uint16_t pcm = 1, two = 2, four = 4, bits = 16;
    bool ok = std::fwrite("RIFF", 1, 4, f) == 4; std::fwrite(&all, 4, 1, f); std::fwrite("WAVEfmt ", 1, 8, f); std::fwrite(&sixteen, 4, 1, f);
    std::fwrite(&pcm, 2, 1, f); std::fwrite(&two, 2, 1, f); std::fwrite(&rate, 4, 1, f); std::fwrite(&bps, 4, 1, f); std::fwrite(&four, 2, 1, f); std::fwrite(&bits, 2, 1, f);
    std::fwrite("data", 1, 4, f); std::fwrite(&bytes, 4, 1, f); ok = std::fwrite(t.data(), 2, t.size(), f) == t.size() && ok;
    ok = std::fclose(f) == 0 && ok;
    return ok ? static_cast<double>(t.size()) / 96000 : 0;
}

// ---------- threads ----------
void RevCore::pause(bool on) {
    { std::lock_guard<std::mutex> l(m); paused = on; if (on) { telOut[1] = 0; } }
    if (!on) wakeRender.notify_one();
}
void RevCore::renderLoop() {
    urgent(); flushTiny();
    while (!quit) {
        if (renderTick()) continue;
        std::unique_lock<std::mutex> l(m);
        if (paused) wakeRender.wait(l, [&] { return !paused || quit; }); else wakeRender.wait_for(l, std::chrono::milliseconds(1));
    }
}
void RevCore::buildLoop() { flushTiny(); while (!quit) buildTick(true); }
void RevCore::run() {
    { std::lock_guard<std::mutex> l(m); if (threads) return; threads = true; init(); }
    renderer = std::thread([this] { renderLoop(); }); builder = std::thread([this] { buildLoop(); });
    std::atexit([] { get().stop(); });                              // before the simulation's globals are torn down
}
void RevCore::stop() {
    { std::lock_guard<std::mutex> l(m); quit = true; }
    wakeRender.notify_all(); wakeBuild.notify_all();
    if (renderer.joinable()) renderer.join();
    if (builder.joinable()) builder.join();
}
