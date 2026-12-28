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
    a.push_back(n); a.insert(a.end(), c.begin(), c.end());
    p = std::strstr(p, "\"x\":[") + 5; for (int i = 0; i < EXTRAS; ++i) { a.push_back(std::strtod(p, &e)); p = e + 1; } return a;
}
int main(int argc, char** argv) {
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
        s.insert(s.end() - EXTRAS, {100, 0, .6, -1, 1}); s[26] += 1; r.morph(s); play(0.4); check(t[3] > was - 15 && t[18] > 0, "another cylinder while driving");
        r.record(true); play(1); const double sec = r.saveRecording("/tmp/rev-test.wav"); check(std::fabs(sec - 1) < 0.03, "records a second"); std::remove("/tmp/rev-test.wav");
        r.pause(true); play(0.3); peak = 0; play(0.2); check(peak == 0, "quiet when paused"); r.pause(false);
        r.command(RevCore::Pedals, {0, 0, 0});
        double worst = 0; int worstAt = 0, silent = 0;
        for (int i = 0; i < 42; ++i) { r.load(setupOf(js, i, i % 2), RevCore::Start); play(0.05); r.command(RevCore::Pedals, {1, 0, 0}); peak = 0; const auto a = clk::now(); play(1.2); const double used = std::chrono::duration<double>(clk::now() - a).count() / 1.2;
            if (used > worst) { worst = used; worstAt = i; } if (peak < 0.02 || t[18] <= 0) { ++silent; std::printf("     silent: %d\n", i); } r.command(RevCore::Pedals, {0, 0, 0}); }
        check(silent == 0, "every engine starts and sounds"); std::printf("     heaviest: engine %d, %.0f%% of one core\n", worstAt, worst * 100);
        r.load({99}, 0); r.load(V(27, NAN), 0); r.command(RevCore::Race, {NAN, 0}); r.command(99, {}); r.command(1, {}); r.command(1, {NAN, 0, 0}); r.load(setupOf(js, 35), 0); play(1); r.command(1, {NAN, NAN, NAN}); play(1); check(t[18] > 0 && t[0] > 400, "bad input is ignored");
        // Reverse sits below neutral and needs a standstill.
        const auto cmd = [&](int k, V a) { r.command(k, a); }; const auto told = [&](double e) { for (size_t i = TEL + 3; i < t.size(); ++i) if (t[i] == e) return true; return false; };
        const auto fresh = [&](V a, V o) { cmd(RevCore::Pedals, {0, 0, 0}); cmd(RevCore::Opts, o); r.load(a, RevCore::Start); play(2); };
        fresh(setupOf(js, 35), {1, 1, 0, 0}); cmd(RevCore::Gear, {-1, 0}); cmd(RevCore::Pedals, {.6, 0, 0}); play(4); check(t[8] == -1 && t[3] > 8, "backs up in reverse, and the automatic stays there"); std::printf("     %.0f km/h\n", t[3]);
        cmd(RevCore::Gear, {1, 0}); play(.1); check(told(RevCore::Refused4) && t[8] == -1, "must stop before going forward");
        cmd(RevCore::Pedals, {0, 1, 0}); play(3); cmd(RevCore::Gear, {1, 0}); cmd(RevCore::Pedals, {1, 0, 0}); play(3); check(t[8] >= 1 && t[3] > 40, "forward again");
        cmd(RevCore::Gear, {-1, 0}); play(.1); check(told(RevCore::Refused4), "no reverse at speed");
        fresh(setupOf(js, 35), {0, 1, 0, 0}); cmd(RevCore::Gear, {-1, 1}); play(.1); check(told(RevCore::Refused3), "reverse needs the clutch in H-gate");
        cmd(RevCore::Pedals, {0, 0, 1}); play(.2); cmd(RevCore::Gear, {-1, 1}); play(.2); check(t[8] == -1, "clutch in, reverse goes in"); cmd(RevCore::Gear, {0, 1}); cmd(RevCore::Pedals, {0, 0, 0}); play(.5); check(t[8] == 0, "and out again");
        // The strip: 402 m, both trees, a clean start, a jumped one.
        for (int pro = 0; pro < 2; ++pro) {
            fresh(setupOf(js, 35), {1, 1, 0, 0}); cmd(RevCore::Race, {402.336, double(pro)}); cmd(RevCore::Gear, {1, 0}); double wait = 0; int seen = 0;
            while (t[33] < 6 && wait < 8) { play(.01); wait += .01; seen |= 1 << int(t[33]); } check(t[33] == 6 && t[35] == 0 && t[34] == 0 && seen == (pro ? 0b1100110 : 0b1111110), "the tree counts down and the car waits");
            cmd(RevCore::Pedals, {1, 0, 0}); play(20); check(t[33] == 7 && !t[34] && t[36] > 0 && t[37] > 1 && t[37] < t[38] && t[38] < t[39] && t[39] < t[40] && t[40] < t[41] && t[41] < 20, "runs the quarter mile");
            std::printf("     tree %.2f s, reaction %.3f, 60 ft %.2f, 1/8 %.2f, 1/4 %.2f at %.0f km/h\n", wait, t[36], t[37], t[39], t[41], t[42]); }
        cmd(RevCore::Race, {100, 0}); cmd(RevCore::Pedals, {0, 0, 0}); play(.5); cmd(RevCore::Gear, {1, 0}); while (t[33] < 3) play(.01); cmd(RevCore::Pedals, {1, 0, 0}); play(8); check(t[33] == 7 && t[34] == 1 && t[36] < 0 && t[39] == 0, "jumping the light is a foul");
        cmd(RevCore::Pedals, {0, 0, 0}); cmd(RevCore::Race, {100, 1}); cmd(RevCore::Gear, {1, 0}); while (t[33] < 2) play(.01); cmd(RevCore::Pedals, {1, 1, 0}); play(.6); check(!t[34], "brake and gas together hold the car"); cmd(RevCore::Pedals, {1, 0, 0}); play(.1);
        cmd(RevCore::Pedals, {0, 0, 0}); cmd(RevCore::Race, {100, 1}); play(.5); cmd(RevCore::Gear, {1, 0}); while (t[33] < 2) play(.01); cmd(RevCore::Pedals, {1, 0, 0}); play(.8); check(t[34] == 1 && t[36] < -.3, "gas while staged is a foul"); std::printf("     %.2f s early\n", t[36]);
        // The Formula 1 start: five reds a second apart, out after 0.2 to 3 s, and the clock stops when the car moves.
        double least = 99, most = 0;
        for (int k = 0; k < 6; ++k) { cmd(RevCore::Pedals, {0, 0, 0}); cmd(RevCore::Race, {60, 2, double(k % 2)}); play(.2); cmd(RevCore::Gear, {1, 0}); double w = 0, on[7]{}; int n = 0;
            while (t[33] < 6 && w < 14) { play(.01); w += .01; const int now = t[33] >= 3 && t[33] < 4 ? int((t[33] - 3) * 10 + 1.5) : 0; if (now > n) on[n = now] = w; }
            const double hold = w - on[5]; least = std::min(least, hold); most = std::max(most, hold);
            check(t[33] == 6 && n == 5 && std::abs(on[2] - on[1] - 1) < .1 && std::abs(on[5] - on[4] - 1) < .1 && hold > .15 && hold < 3.05 && !t[34] && t[35] == 0, "five reds, then out");
            if (k > 1) continue; cmd(RevCore::Pedals, {1, 0, 0}); play(8); check(t[33] == 7 && !t[34] && t[36] > 0 && t[36] < .05, "reacts at once"); std::printf("     lights out after %.2f s, reaction %.3f\n", hold, t[36]); }
        check(most - least > .3, "nobody can predict it"); cmd(RevCore::Pedals, {0, 0, 0}); cmd(RevCore::Race, {60, 2}); play(.2); cmd(RevCore::Gear, {1, 0}); while (t[33] < 3.15) play(.01); cmd(RevCore::Pedals, {1, 1, 0}); play(.6); check(!t[34], "brake and gas hold it under red"); cmd(RevCore::Pedals, {1, 0, 0}); play(.6); check(t[34] == 1 && t[36] < 0, "jump start");
        cmd(RevCore::Pedals, {0, 0, 0}); cmd(RevCore::Race, {60, 2 + 4}); play(.2); cmd(RevCore::Gear, {1, 0}); play(6); check(t[33] == 1 && t[35] == 0, "the lights wait for the driver"); cmd(RevCore::Race, {-1, 0}); play(1.8); check(t[33] >= 3 && t[33] < 4, "and start when ready");
        // No rules about gears: any of them on the line, none at all, reverse, and a downshift that over-revs.
        const auto line = [&](int g) { cmd(RevCore::Pedals, {0, 0, 1}); cmd(RevCore::Race, {60, 2 + 4}); play(.1); cmd(RevCore::Gear, {double(g), 1}); play(.1); cmd(RevCore::Pedals, {0, 0, 0}); play(.3); cmd(RevCore::Race, {-1, 0}); double w = 0; while (t[33] < 6 && w < 12) { play(.01); w += .01; } return t[33] == 6 && !t[34] && t[8] == g; };
        cmd(RevCore::Opts, {0, 1, 0, 0}); check(line(3), "lights start in 3rd"); cmd(RevCore::Pedals, {1, 0, 0}); play(12); check(t[33] == 7 && !t[34], "pulls away in 3rd");
        cmd(RevCore::Pedals, {0, 0, 1}); play(.1); cmd(RevCore::Race, {60, 2 + 4}); play(.1); check(t[8] == (t[8] > 3 ? t[8] : 3), "keeps the gear it was in");
        check(line(0), "lights start in neutral"); cmd(RevCore::Pedals, {1, 0, 0}); play(1); check(t[36] == 0 && t[3] < 1 && t[0] > 2000, "revs and goes nowhere");
        check(line(-1), "lights start in reverse"); cmd(RevCore::Pedals, {1, 0, 0}); play(2); check(t[3] > 5 && t[8] == -1 && t[35] == 0, "goes backwards"); 
        cmd(RevCore::Pedals, {0, 0, 1}); cmd(RevCore::Race, {1000, 2 + 4}); play(.1); cmd(RevCore::Gear, {1, 0}); cmd(RevCore::Opts, {1, 1, 0, 0}); cmd(RevCore::Pedals, {0, 0, 0}); cmd(RevCore::Race, {-1, 0}); while (t[33] < 6) play(.01); cmd(RevCore::Pedals, {1, 0, 0}); play(12); cmd(RevCore::Opts, {0, 1, 0, 0});
        { const double before = t[3]; double most = 0; cmd(RevCore::Pedals, {0, 0, 1}); play(.1); cmd(RevCore::Gear, {1, 1}); play(.05); check(t[8] == 1, "takes 1st at speed"); cmd(RevCore::Pedals, {0, 0, 0}); for (int k = 0; k < 300; ++k) { play(.01); most = std::max(most, t[0]); } std::printf("     money shift at %.0f km/h: %.0f rpm, 3 s later %.0f km/h\n", before, most, t[3]); check(std::isfinite(most) && most < 60000 && t[18] > 0, "and lives"); }
        // Its beeps: 660 Hz with each red, 1320 Hz when they go out, 150 Hz for a jump start, and none when switched off.
        for (int on = 1; on >= 0; --on) { cmd(RevCore::Pedals, {0, 0, 0}); cmd(RevCore::Race, {60, 2, double(on)}); play(.2); cmd(RevCore::Gear, {1, 0}); int low = 0, high = 0; bool l0 = false, h0 = false;
            for (int k = 0; k < 280 && (t[33] < 6 || k < 230); ++k) { double s[4]{}; for (int b = 0; b < 8; ++b) { play(256. / 48000); for (int i = 0; i < 256; ++i) for (int f = 0; f < 2; ++f) { const double a = 6.283185307 * (f ? 1320 : 660) * (b * 256 + i) / 48000; s[2 * f] += out[2 * i] * std::cos(a); s[2 * f + 1] += out[2 * i] * std::sin(a); } }
                const bool l = std::hypot(s[0], s[1]) / 1024 > .1, h = std::hypot(s[2], s[3]) / 1024 > .1; low += l && !l0; high += h && !h0; l0 = l; h0 = h; if (h && on) break; }
            check(low == (on ? 5 : 0) && high == on, "beeps with the lights"); std::printf("     beeps %d + %d\n", low, high); }
        cmd(RevCore::Race, {0, 0}); play(.1); check(t[33] == 0, "leaves the strip");
        // An engine built ahead of time plays like any other.
        r.load(setupOf(js, 9), RevCore::Ahead); play(.1); r.load(setupOf(js, 9), RevCore::Start); play(1.5); check(t[18] > 0 && t[0] > 300, "an engine built ahead starts");
    } else if (argv[1][0] == 'x') {                                          // every extra setting at its ends, while driving
        float out[512]; V t; int fails = 0; const double lo[] = {1,40,1.05,.02,50,.3,0,.5,0,0,20,.05,.1,.1,0,0,0,300,0,0,0,0,0,0,0,1,.2,0,0,.4,.4,0,.4}, hi[] = {10,600,1.9,1,20000,3,3,1.6,.5,2,100,1.5,20,3,2,3,3,12000,3,2,1,3,3,3,3,8,3,3,3,2.5,2.5,3,2.5};
        const auto play = [&](double sec) { double p = 0; for (int i = 0; i < sec * 48000 / 256; ++i) { while (r.buildTick(false)) {} while (r.renderTick()) {} r.pull(out, 256); for (float x : out) { if (!std::isfinite(x)) ++fails; p += std::fabs(x); } } t = r.poll(); for (size_t i = TEL + 3; i < t.size(); ++i) if (t[i] == RevCore::Failed) ++fails; return p; };
        r.command(RevCore::Volume, {1}); r.command(RevCore::Opts, {1, 1, 0, 0});
        const int part = argv[1][1] ? argv[1][1] - '0' : -1, which[] = {35, 9, 17, 22, 30, 41}; for (int k = 0; k < 6; ++k) if (part < 0 || k == part) { const V base = setupOf(js, which[k]); const size_t x = base.size() - EXTRAS;
            for (int i = 0; i < EXTRAS; ++i) for (int end = 0; end < 2; ++end) { V s = base; s[x + i] = end ? hi[i] : lo[i]; r.command(RevCore::Pedals, {0, 0, 0}); r.load(base, RevCore::Start); play(.6); r.command(RevCore::Pedals, {1, 0, 0}); play(.7); r.morph(s); const double p = play(.5); r.command(RevCore::Pedals, {0, 0, 0}); play(.3); const int was = fails;
                if (p < 1 || t[18] <= 0 || was) { std::printf("     engine %d extra %d %s: %s\n", which[k], i, end ? "max" : "min", was ? "ran away" : "silent"); ++fails; }
                r.load(s, RevCore::Start); play(.6); r.command(RevCore::Pedals, {1, 0, 0}); if (play(.4) < 1 || fails != was) { std::printf("     engine %d extra %d %s, built: bad\n", which[k], i, end ? "max" : "min"); ++fails; } } }
        check(fails == 0, "every extra setting works at its ends");
        if (part <= 0) for (int g = 1; g <= 10; ++g) { V s = setupOf(js, 35); s[s.size() - EXTRAS] = g; r.load(s, RevCore::Start); r.command(RevCore::Pedals, {1, 0, 0}); play(6); if (t[8] > g || t[3] < (g > 1 ? 60 : 25)) { ++fails; std::printf("     %d gears: gear %.0f at %.0f km/h\n", g, t[8], t[3]); } V u = setupOf(js, 35); u[u.size() - EXTRAS] = 11 - g; const double v = t[3]; r.morph(u); play(.5); if (t[8] > 11 - g || t[3] < v - 6) { ++fails; std::printf("     %d to %d gears: gear %.0f, %.0f to %.0f km/h\n", g, 11 - g, t[8], v, t[3]); } }
        check(fails == 0, "1 to 10 gears, and changing them while driving");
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
