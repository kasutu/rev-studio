// Exercises RevCore on a computer: g++ -std=c++20 -O2 -pthread test/core.cpp cpp/*.cpp -o /tmp/core && /tmp/core
#include "../cpp/RevCore.hpp"
#include <chrono>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstring>
using V = std::vector<double>;
static int bad = 0;
static void check(bool ok, const char* what) { std::printf("%s %s\n", ok ? "ok  " : "FAIL", what); bad += !ok; }
// Reads the numbers after "key": out of one engine's JSON.
static V setupOf(const std::string& js, int engine, bool list = true) {
    size_t at = 0; for (int i = 0; i <= engine; ++i) at = js.find("{\"name\"", at + (i > 0));
    const char* p = std::strstr(js.c_str() + at, "\"v\":[") + 5; V a = {double(engine)}; char* e;
    for (int i = 0; i < 25; ++i) { a.push_back(std::strtod(p, &e)); p = e + 1; }
    p = std::strstr(p, "\"cyl\":[") + 7; V c; int n = 0;
    while (*p == '[') { ++p; double x[4]; for (double& q : x) { q = std::strtod(p, &e); p = e + 1; } c.insert(c.end(), {x[0], x[1], list ? x[2] : 0, x[3], 1}); ++n; if (*p == ',') ++p; }
    a.push_back(n); a.insert(a.end(), c.begin(), c.end()); return a;
}
int main(int argc, char**) {
    RevCore& r = RevCore::get(); const std::string js = r.specs(); using clk = std::chrono::steady_clock;
    int engines = 0; for (size_t p = 0; (p = js.find("{\"name\"", p)) != std::string::npos; ++p) ++engines;
    check(engines == 42, "42 engines");
    if (argc == 1) {                                                       // by hand, one thread
        float out[512]; double peak = 0, jump = 0; float last = 0; V t;
        const auto play = [&](double sec) { for (int i = 0; i < sec * 48000 / 256; ++i) { while (r.buildTick(false)) {} while (r.renderTick()) {} r.pull(out, 256);
            for (int k = 0; k < 512; k += 2) { peak = std::max<double>(peak, std::fabs(out[k])); jump = std::max<double>(jump, std::fabs(out[k] - last)); last = out[k]; } } t = r.poll(); };
        r.command(RevCore::Volume, {1}); r.load(setupOf(js, 35), RevCore::Start); play(3);
        check(t[18] > 0 && std::fabs(t[0] - 760) < 150, "Supra starts and idles"); std::printf("     idle %.0f\n", t[0]);
        r.command(RevCore::Pedals, {1, 0, 0}); play(1); check(t[0] > 5500, "gas revs it"); std::printf("     revs %.0f boost %.2f level %.1f dB\n", t[0], t[6], t[33]);
        r.command(RevCore::Pedals, {0, 0, 0}); play(3); check(t[0] < 1500, "comes back to idle");
        r.command(RevCore::Opts, {1, 1, 0, 0}); r.command(RevCore::Pedals, {1, 0, 0}); play(6); check(t[3] > 80 && t[8] > 1, "automatic drives away"); std::printf("     %.0f km/h gear %.0f, 0-100 %.2f\n", t[3], t[8], t[31]);
        const double was = t[3]; V s = setupOf(js, 35); s[1 + 11] = 2.8; r.morph(s); play(0.2); check(t[3] > was - 5, "tuning keeps it rolling");
        s[1 + 16] = 2; s[1 + 0] = 4; r.load(s, RevCore::Warm); play(0.3); check(t[3] > was - 10 && t[18] > 0, "a rebuild keeps it rolling");
        s.insert(s.end(), {100, 0, .6, -1, 1}); s[26] += 1; r.morph(s); play(0.4); check(t[3] > was - 15 && t[18] > 0, "another cylinder while driving");
        r.record(true); play(1); const double sec = r.saveRecording("/tmp/rev-test.wav"); check(std::fabs(sec - 1) < 0.03, "records a second"); std::remove("/tmp/rev-test.wav");
        r.pause(true); play(0.3); peak = 0; play(0.2); check(peak == 0, "quiet when paused"); r.pause(false);
        r.command(RevCore::Pedals, {0, 0, 0});
        double worst = 0; int worstAt = 0, silent = 0;
        for (int i = 0; i < 42; ++i) { r.load(setupOf(js, i, i % 2), RevCore::Start); play(0.05); r.command(RevCore::Pedals, {1, 0, 0}); peak = 0; const auto a = clk::now(); play(1.2); const double used = std::chrono::duration<double>(clk::now() - a).count() / 1.2;
            if (used > worst) { worst = used; worstAt = i; } if (peak < 0.02 || t[18] <= 0) { ++silent; std::printf("     silent: %d\n", i); } r.command(RevCore::Pedals, {0, 0, 0}); }
        check(silent == 0, "every engine starts and sounds"); std::printf("     heaviest: engine %d, %.0f%% of one core\n", worstAt, worst * 100);
        r.load({99}, 0); r.load(V(27, NAN), 0); r.command(99, {}); r.command(1, {}); r.command(1, {NAN, 0, 0}); r.load(setupOf(js, 35), 0); play(1); r.command(1, {NAN, NAN, NAN}); play(1); check(t[18] > 0 && t[0] > 400, "bad input is ignored");
    } else {                                                               // real threads, wild tapping
        r.run(); float out[1024]; long dry = 0, n = 0; const auto end = clk::now() + std::chrono::seconds(20); auto tick = clk::now(); V t; int loads = 0; std::srand(1);
        r.command(RevCore::Volume, {1}); r.load(setupOf(js, 35), 0);
        while (clk::now() < end) {
            r.pull(out, 480); tick += std::chrono::milliseconds(10); double p = 0; for (int i = 0; i < 960; ++i) p += std::fabs(out[i]); ++n; if (p == 0) ++dry;
            const int k = std::rand() % 40;
            if (k == 0) { r.load(setupOf(js, std::rand() % 42), std::rand() % 2); ++loads; }
            else if (k < 6) { V s = setupOf(js, 35); s[1 + 9] = 0.5 + (std::rand() % 20) / 10.0; r.morph(s); }
            else if (k < 20) r.command(RevCore::Pedals, {(std::rand() % 3) / 2.0, 0, 0});
            else if (k == 21) r.command(RevCore::Shift, {1}); else if (k == 22) { r.pause(true); r.pause(false); } else if (k == 23) r.record(std::rand() % 2);
            t = r.poll(); std::this_thread::sleep_until(tick);
        }
        std::printf("     %d loads, %ld of %ld callbacks silent\n", loads, dry, n); check(t.size() >= 36, "survived");
    }
    std::printf(bad ? "FAILED %d\n" : "all good\n", bad); return bad;
}
