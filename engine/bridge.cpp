// WebAssembly bridge: the simulation in ../firing-order.cpp, plus the knobs the studio page turns.
#include <algorithm>
#include <array>
#include <atomic>
#include <chrono>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <filesystem>
#include <functional>
#include <memory>
#include <mutex>
#include <string>
#include <thread>
#include <vector>
#define FIRING_ORDER_NO_APP
#define private public          // a rebuilt engine takes over the speed and gear of the old one
#include "firing-order.cpp"
#include "cars.hpp"
#undef private

#ifdef API                      // the phone app has its own: mobile/modules/rev-engine/cpp/Sim.inc
#elif defined(__wasm__)
#define API(name) extern "C" __attribute__((export_name(#name)))
#else
#define API(name) extern "C"
#endif

// The order is shared with studio.js (P).
enum Param { Litres, Idle, Redline, Inertia, Compression, BurnVar, Breath, Cam,
             HdrDia, PipeLen, PipeDia, Open, CrossMix, Steep, Crackle, ExNoise,
             BlownP, Boost, Spool, Whistle, Bov, ExLevel, InLevel, MechLevel, GearWhine, ParamCount };

static std::vector<EngineSpec> stock;
static EngineSpec cfg;
static double val[ParamCount];
static std::vector<CylSpec> cylCfg;
static std::unique_ptr<Engine> eng;
static std::unique_ptr<Studio> studio;
static AutoDriver driver;
static bool demo = false;
static int baseNow = -1;
static float pcm[4096 * 2];
static double tel[43];                                                             // 0-32 the running engine, 33-42 the drag strip
double gSmooth = 0, runT = -1, runDone = 0, shiftNow = 0, shiftDone = 0;
bool standing = false;
static void clearWatch() { gSmooth = runDone = shiftNow = shiftDone = 0; runT = -1; standing = false; }
static std::string text;

static double read(const EngineSpec& s, int p) {
    switch (p) {
        case Litres: return s.litres;        case Idle: return s.idle;          case Redline: return s.redline;
        case Inertia: return s.inertia;      case Compression: return s.compression;
        case BurnVar: return s.burnVar;      case Breath: return s.breath;      case Cam: return 0;
        case HdrDia: case PipeLen: case PipeDia: case Open: return 1;           // multiples of the stock pipes
        case CrossMix: return s.crossAfter < 0 ? 0 : s.crossMix;
        case Steep: return s.steep;          case Crackle: return s.crackle;    case ExNoise: return s.exNoise;
        case BlownP: return static_cast<int>(s.blown); case Boost: return s.boostBar; case Spool: return s.spool;
        case Whistle: return s.whistle;      case Bov: return static_cast<int>(s.bov);
        case ExLevel: return s.exLevel;      case InLevel: return s.inLevel;
        case MechLevel: return s.mechLevel;  case GearWhine: return s.gearWhine;
    }
    return 0;
}
// Everything else that shapes an engine and its car. The order is shared with mobile/src/engine.ts (K).
enum Extra { Gears, TopSpeed, Spread, ShiftTime, Mass, Grip, Squeal, BoreStroke, Friction, Walls, BurnDur, Runner, Airbox, Duct,
             IdleHiss, IntakeHiss, TurboHiss, Distance, Deep, TopRasp, Catalyst, Chatter, DryClutch, StartLoud, PropLevel, PropBlades,
             Brakes, ReverseWhine, FlutterVol, FlutterRate, FlutterLen, ValveVol, ValveLen, ExtraCount };
struct Knob { double EngineSpec::*field; double least, plain; };           // plain: the stock value of what the simulator has no field for
static const Knob KNOB[ExtraCount] = {
    {nullptr, 1, 0}, {&EngineSpec::vmax, 10, 0}, {&EngineSpec::spread, 1.01, 0}, {&EngineSpec::shiftTime, 0.01, 0}, {&EngineSpec::mass, 40, 0}, {&EngineSpec::grip, 0.05, 0},
    {&EngineSpec::squeal, 0, 0}, {&EngineSpec::boreStroke, 0.2, 0}, {&EngineSpec::friction, 0, 0}, {&EngineSpec::walls, 0, 0}, {&EngineSpec::burnDur, 10, 0},
    {&EngineSpec::runnerLen, 0.03, 0}, {&EngineSpec::plenum, 0.02, 0}, {&EngineSpec::ductLen, 0.03, 0}, {&EngineSpec::idleHiss, 0, 0}, {&EngineSpec::intakeHiss, 0, 0},
    {&EngineSpec::turboHiss, 0, 0}, {&EngineSpec::airHz, 300, 0}, {&EngineSpec::deep, 0, 0}, {&EngineSpec::topRasp, 0, 0}, {&EngineSpec::catalyst, 0, 0},
    {&EngineSpec::chatter, 0, 0}, {&EngineSpec::dryClutch, 0, 0}, {&EngineSpec::startLoud, 0, 0}, {&EngineSpec::propLevel, 0, 0}, {nullptr, 1, 0},
    {nullptr, 0, 1}, {nullptr, 0, 2}, {nullptr, 0, 1}, {nullptr, 0.2, 1}, {nullptr, 0.2, 1}, {nullptr, 0, 1}, {nullptr, 0.2, 1}};
static double extra[ExtraCount], live[ExtraCount];                         // as asked for, and as the running engine has it
static double readExtra(const EngineSpec& s, int i) { return KNOB[i].field ? s.*KNOB[i].field : i == Gears ? s.gears : i == PropBlades ? s.propBlades : KNOB[i].plain; }

// Reverse. A car backing up behaves like one in 1st, seen from behind, so the simulation runs 1st and only the sign is kept here.
bool backwards = false;
bool onStrip();
constexpr double STOPPED = 1.0;                                                   // m/s: slower than this, the direction may change
API(fo_init) int fo_init() { stock = makeEngines(); addCars(stock); studio = std::make_unique<Studio>(); return static_cast<int>(stock.size()); }

API(fo_info) const char* fo_info(int i) {
    const EngineSpec& s = stock[i];
    char b[256]; text = "{\"name\":\"" + s.name + "\",\"blurb\":\"" + s.blurb + "\",\"v\":[";
    for (int p = 0; p < ParamCount; ++p) { std::snprintf(b, sizeof b, "%s%.6g", p ? "," : "", read(s, p)); text += b; }
    std::snprintf(b, sizeof b, "],\"kind\":%d,\"prop\":%d,\"flap\":%d,\"diesel\":%d,\"gears\":%d,\"vmax\":%g,\"cyl\":[",
                  static_cast<int>(s.kind), s.propeller, s.flap, s.diesel, s.gears, s.vmax);
    text += b;
    for (size_t c = 0; c < s.cyl.size(); ++c) {
        std::snprintf(b, sizeof b, "%s[%g,%d,%g,%d]", c ? "," : "", s.cyl[c].fireDeg, s.cyl[c].bank, s.cyl[c].headerLen, s.cyl[c].header); text += b;
    }
    text += "],\"pipes\":[";
    for (size_t c = 0; c < s.exhaust.size(); ++c) { std::snprintf(b, sizeof b, "%s[%g,%g]", c ? "," : "", s.exhaust[c].len, s.exhaust[c].dia); text += b; }
    text += "],\"x\":[";
    for (int i = 0; i < ExtraCount; ++i) { std::snprintf(b, sizeof b, "%s%.6g", i ? "," : "", readExtra(s, i)); text += b; }
    text += "]}";
    return text.c_str();
}

void stripOff();
API(fo_base) void fo_base(int i) { baseNow = i; cfg = stock[i]; cylCfg.clear(); for (int p = 0; p < ParamCount; ++p) val[p] = read(cfg, p); for (int x = 0; x < ExtraCount; ++x) extra[x] = readExtra(cfg, x); }
API(fo_set)  void fo_set(int p, double v) { if (p >= 0 && p < ParamCount && std::isfinite(v)) val[p] = v; }
API(fo_extra) void fo_extra(int i, double v) { if (i >= 0 && i < ExtraCount && std::isfinite(v)) extra[i] = i == Gears || i == PropBlades ? std::round(std::max(1.0, std::min(12.0, v))) : std::max(KNOB[i].least, v); }
API(fo_cyl)  void fo_cyl(double deg, int bank, double len, int header) { if (cylCfg.size() < 24) cylCfg.push_back({deg, bank, len, header}); }

static EngineSpec configured() {
    EngineSpec s = cfg;
    for (int i = 0; i < ExtraCount; ++i) if (KNOB[i].field) s.*KNOB[i].field = extra[i];
    s.gears = static_cast<int>(extra[Gears]); s.propBlades = static_cast<int>(extra[PropBlades]);
    const auto same = [&](int p) { return std::fabs(val[p] - read(cfg, p)) < 1e-5 * (1 + std::fabs(val[p])); };
    const double grow = val[Litres] / cfg.litres;
    const double n0 = static_cast<double>(cfg.cyl.size()), n1 = cylCfg.empty() ? n0 : static_cast<double>(cylCfg.size());
    if (!cylCfg.empty()) s.cyl = cylCfg;
    s.litres = val[Litres]; s.idle = val[Idle]; s.redline = std::max(val[Redline], val[Idle] * 2.2);
    s.compression = val[Compression]; s.breath = val[Breath]; s.steep = val[Steep];
    s.burnVar = val[BurnVar]; s.crackle = val[Crackle]; s.exNoise = val[ExNoise]; s.whistle = val[Whistle]; s.inertia = val[Inertia];
    s.exLevel = val[ExLevel]; s.inLevel = val[InLevel]; s.mechLevel = val[MechLevel]; s.gearWhine = val[GearWhine];
    if (val[Cam] > 0 && s.kind != Kind::TwoStroke) {                             // more overlap: burnt gas dilutes the next charge
        s.evc += val[Cam]; s.ivo -= val[Cam]; s.evo -= 0.4 * val[Cam]; s.ivc += 0.4 * val[Cam];
    }
    // A bigger engine gets pipes, plenum and runners to match.
    const double wide = same(Litres) ? 1 : std::cbrt(grow);
    if (n1 != n0 || wide != 1) { s.headerDia *= std::cbrt(grow * n0 / n1); s.plenum *= grow; }
    s.headerDia *= val[HdrDia];
    for (auto& p : s.exhaust) { p.len *= val[PipeLen]; p.dia *= wide * val[PipeDia]; p.lossHz = std::min(20000.0, p.lossHz * val[Open]); }
    // Opened up, a muffler box gets closer to plain pipe.
    if (val[Open] > 1.01) {
        const double k = clampd((val[Open] - 1) / 2, 0, 1); double d = s.exhaust[0].dia;
        for (auto& p : s.exhaust) d = std::min(d, p.dia);
        for (auto& p : s.exhaust) { if (p.dia > d * 1.6) p.dia += (d * 1.25 - p.dia) * k; p.gain += (0.985 - p.gain) * k; }
    }
    if (!same(CrossMix)) {
        s.crossMix = val[CrossMix];
        if (s.crossAfter < 0 && s.crossMix > 0) s.crossAfter = 0;
    }
    s.blown = static_cast<Blown>(static_cast<int>(val[BlownP])); s.bov = static_cast<Valve>(static_cast<int>(val[Bov]));
    s.boostBar = s.blown == Blown::None ? 0 : std::max(0.1, val[Boost]); s.spool = val[Spool];
    s.exNoise *= 0.5; s.idleHiss *= 0.45; s.intakeHiss *= 0.4;                   // less rushing air, more engine
    return s;
}

// The knobs turn the running engine: everything build() derived glides to the values of the new setup.
static const Engine* cutOn = nullptr; static double cutWas = 0;      // sequential shift in progress, and the gearbox's own shift time
static std::unique_ptr<Engine> goal;
static int gliding = 0, builtBase = -1;
static double gains[4], footTime = 0.2;
static bool gainsNew = false;

static void toward(double& x, double to, double k) { x += (to - x) * k; }
static void room(Delay& d, double samples) {                                    // a longer pipe keeps its waves
    if (samples + 8 < static_cast<double>(d.buf.size())) return;
    Delay n; n.init(samples);
    for (size_t i = d.buf.size(); i > 0; --i) n.write(d.buf[(d.w - i) & d.mask]);
    d = std::move(n);
}
static void roomPipe(Pipe& p, const Pipe& to) { room(p.fwd, to.D * 1.5 + 8); room(p.bwd, to.D * 1.5 + 8); }
static void glidePipe(Pipe& p, const Pipe& to, double k) {
    toward(p.D, to.D, k); toward(p.S, to.S, k); toward(p.Z, to.Z, k); p.Y = 1 / p.Z;
    toward(p.g, to.g, k); toward(p.steep, to.steep, k); toward(p.lossF.a, to.lossF.a, k); toward(p.lossB.a, to.lossB.a, k);
}
static void glide(double k) {
    Engine &e = *eng, &t = *goal; EngineSpec &a = e.spec, &b = t.spec;
    double* const x[] = {&e.Vd, &e.Vc, &e.crankR, &e.rodL, &e.pistonA, &e.Aex, &e.Ain, &e.Athr, &e.Vpl, &e.ductTip.a, &e.peakTorque, &e.exFlowRef, &e.rushRef, &e.gTop,
        &a.litres, &a.idle, &a.redline, &a.inertia, &a.compression, &a.burnVar, &a.breath, &a.evo, &a.evc, &a.ivo, &a.ivc, &a.headerDia, &a.plenum, &a.steep, &a.crackle,
        &a.exNoise, &a.crossMix, &a.boostBar, &a.spool, &a.whistle, &a.exLevel, &a.inLevel, &a.mechLevel, &a.gearWhine};
    const double y[] = {t.Vd, t.Vc, t.crankR, t.rodL, t.pistonA, t.Aex, t.Ain, t.Athr, t.Vpl, t.ductTip.a, t.peakTorque, t.exFlowRef, t.rushRef, t.gTop,
        b.litres, b.idle, b.redline, b.inertia, b.compression, b.burnVar, b.breath, b.evo, b.evc, b.ivo, b.ivc, b.headerDia, b.plenum, b.steep, b.crackle,
        b.exNoise, b.crossMix, b.boostBar, b.spool, b.whistle, b.exLevel, b.inLevel, b.mechLevel, b.gearWhine};
    static_assert(sizeof x / sizeof *x == sizeof y / sizeof *y);
    for (size_t i = 0; i < sizeof y / sizeof *y; ++i) toward(*x[i], y[i], k);
    for (int i = 0; i < ExtraCount; ++i) if (KNOB[i].field && i != ShiftTime) toward(a.*KNOB[i].field, b.*KNOB[i].field, k);
    for (size_t i = 0; i < e.cyls.size(); ++i) { toward(e.cyls[i].s.fireDeg, t.cyls[i].s.fireDeg, k); glidePipe(e.cyls[i].runner, t.cyls[i].runner, k); }
    for (size_t i = 0; i < e.headers.size(); ++i) glidePipe(e.headers[i].pipe, t.headers[i].pipe, k);
    for (size_t i = 0; i < e.banks.size(); ++i) {
        toward(e.banks[i].tip.a, t.banks[i].tip.a, k); toward(e.banks[i].air.a, t.banks[i].air.a, k);
        for (size_t j = 0; j < e.banks[i].pipes.size(); ++j) glidePipe(e.banks[i].pipes[j], t.banks[i].pipes[j], k);
    }
    glidePipe(e.duct, t.duct, k);
    if (b.blown == Blown::None) toward(e.boost, 0, k);
}

// Returns 0 when the layout differs (other engine, cylinders or banks): that needs fo_build().
API(fo_morph) int fo_morph() {
    if (!eng || builtBase != baseNow) return 0;
    auto t = std::make_unique<Engine>(configured(), false);
    Engine& e = *eng;
    if (t->cyls.size() != e.cyls.size() || t->headers.size() != e.headers.size() || t->banks.size() != e.banks.size()) return 0;
    for (size_t i = 0; i < e.cyls.size(); ++i) if (t->cyls[i].header != e.cyls[i].header || t->cyls[i].s.bank != e.cyls[i].s.bank) return 0;
    for (size_t i = 0; i < e.cyls.size(); ++i) roomPipe(e.cyls[i].runner, t->cyls[i].runner);
    for (size_t i = 0; i < e.headers.size(); ++i) roomPipe(e.headers[i].pipe, t->headers[i].pipe);
    for (size_t i = 0; i < e.banks.size(); ++i) for (size_t j = 0; j < e.banks[i].pipes.size(); ++j) roomPipe(e.banks[i].pipes[j], t->banks[i].pipes[j]);
    roomPipe(e.duct, t->duct);
    if (e.spec.crossAfter < 0 && t->spec.crossAfter >= 0) { e.spec.crossAfter = t->spec.crossAfter; e.spec.crossMix = 0; }
    if (t->spec.blown == Blown::None && e.spec.blown != Blown::None) t->spec.boostBar = 0;
    if (e.spec.blown == Blown::None) e.spec.boostBar = std::max(0.1, e.spec.boostBar);
    e.spec.blown = t->spec.blown; e.spec.bov = t->spec.bov;
    (cutOn == &e ? cutWas : e.spec.shiftTime) = t->spec.shiftTime; e.kOpen = t->kOpen; e.kClose = t->kClose; e.spec.propBlades = t->spec.propBlades;
    if (t->spec.gears != e.spec.gears) {                                          // another gearbox while driving: take the gear closest to the one it was in
        const int in = e.shifting ? e.shiftTo : e.gear; const double was = e.ratio(in); int best = 1;
        e.spec.gears = t->spec.gears; e.queued = 0;
        for (int g = 2; g <= e.spec.gears; ++g) if (std::fabs(e.ratio(g) - was) < std::fabs(e.ratio(best) - was)) best = g;
        if (in) { e.gear = e.shiftTo = best; e.shifting = false; e.locked = false; e.bite = 1; }
    }
    std::copy(extra, extra + ExtraCount, live);
    goal = std::move(t); gliding = 400;
    return 1;
}

// Builds the configured engine. Takes a moment: it also runs the loudness calibration.
API(fo_build) void fo_build() {
    cutOn = nullptr;
    eng = std::make_unique<Engine>(configured()); driver.reset(); goal.reset(); gliding = 0; gainsNew = false; builtBase = baseNow; stripOff(); std::copy(extra, extra + ExtraCount, live);
    footTime = eng->spec.pedalTime;
    const int mic = studio->mic; const double level = studio->levelControl;
    studio = std::make_unique<Studio>(); studio->mic = mic; studio->levelControl = level;
}
// The spare instance calibrates a changed engine and hands over its levels.
API(fo_gain) double fo_gain(int i) { return i == 0 ? eng->gEx : i == 1 ? eng->gIn : i == 2 ? eng->gMech : eng->dragK; }
API(fo_gains) void fo_gains(double ex, double in, double mech, double drag) { gains[0] = ex; gains[1] = in; gains[2] = mech; gains[3] = drag; gainsNew = true; }

API(fo_start) void fo_start(int cold) { clearWatch(); backwards = false; if (cold) eng->setCold(1); else eng->setCold(0); eng->start(); }
API(fo_power) void fo_power() { eng->toggleIgnition(); }
API(fo_cold)  void fo_cold() { eng->coldStart(); }
// The gas pedal opens the air valve and nothing else: the revs follow from what the engine makes of that air, against its
// own weight and drag. Out of gear an engine needs very little air (about a fifth open already nears the redline), so
// there the pedal is geared down, like the slow first part of a real throttle cam. Pulling a car, it opens much further.
// Measured: how far the valve is open when each engine, out of gear, holds 15%, 50% and 85% of its rev range.
static const double AIR[][3] = {
    {0.049, 0.111, 0.199}, {0.059, 0.132, 0.184}, {0.053, 0.123, 0.216}, {0.065, 0.131, 0.195}, {0.054, 0.132, 0.193}, {0.081, 0.167, 0.249},
    {0.055, 0.117, 0.185}, {0.068, 0.122, 0.185}, {0.063, 0.139, 0.184}, {0.060, 0.132, 0.203}, {0.061, 0.117, 0.183}, {0.082, 0.140, 0.205},
    {0.052, 0.095, 0.142}, {0.066, 0.128, 0.244}, {0.028, 0.052, 0.079}, {0.116, 0.134, 0.174}, {0.090, 0.196, 0.534}, {0.098, 0.226, 0.496},
    {0.029, 0.045, 0.080}, {0.132, 0.146, 0.210}, {0.056, 0.112, 0.194}, {0.080, 0.142, 0.218}, {0.078, 0.144, 0.209}, {0.070, 0.115, 0.215},
    {0.053, 0.107, 0.151}, {0.053, 0.123, 0.190}, {0.061, 0.131, 0.193}, {0.042, 0.065, 0.089}, {0.053, 0.098, 0.159}, {0.051, 0.095, 0.146},
    {0.071, 0.136, 0.210}, {0.071, 0.136, 0.210}, {0.070, 0.135, 0.210}, {0.061, 0.122, 0.176}, {0.080, 0.148, 0.225}, {0.073, 0.147, 0.216},
    {0.060, 0.126, 0.188}, {0.053, 0.103, 0.170}, {0.061, 0.136, 0.198}, {0.082, 0.150, 0.205}, {0.063, 0.120, 0.170}, {0.055, 0.119, 0.183}};
static double looseAir(double p) {
    const double* a = AIR[builtBase >= 0 && builtBase < static_cast<int>(sizeof AIR / sizeof *AIR) ? builtBase : 0];
    const double at[] = {0, 0.04, 0.22, 0.54, 0.84, 0.94, 1}, open[] = {0, a[0] * 0.6, a[0], a[1], a[2], std::min(1.0, a[2] * 1.5), 1};
    int i = 1; while (i < 6 && p > at[i]) ++i;
    return open[i - 1] + (open[i] - open[i - 1]) * std::min(1.0, (p - at[i - 1]) / (at[i] - at[i - 1]));
}
// A diesel has no air valve. Its pump has a governor: the pedal sets a speed, and fuel tapers off on the way there.
static double dieselPump(const Engine& e, double p) {
    const double now = (e.rpm() - e.spec.idle) / (e.spec.redline - e.spec.idle);
    return p > 0.96 ? 1 : std::max(0.0, std::min(1.0, 0.13 + 0.06 * p + 1.6 * (p - now)));
}
double asked = 0, foot = 0, geared = 0;
void airValve(double dt) {
    Engine& e = *eng;
    // Lifting off normally cuts the fuel, and the note vanishes while the revs are still high. Keep it firing, so the sound
    // falls with the revs. A tuned engine still skips a few beats in the first second: those are its pops.
    if (!demo) e.fuelCut = std::min(e.fuelCut, e.coasting < 1 ? 0.35 * std::min(1.0, 2 * e.spec.crackle) : 0.0);
    const bool pulling = e.gear > 0 && !e.shifting && e.clutchPedal < 0.5;
    geared += ((pulling ? 1 : 0) - geared) * std::min(1.0, dt * (pulling ? 7 : 25));
    if (demo) return;
    if (e.automatic || e.spec.flap) { foot = std::max(asked, foot - dt / 0.12); e.setThrottle(foot); return; }
    foot += std::max(-dt / 0.12, std::min(dt / 0.18, asked - foot));
    const double p = foot, loose = e.spec.diesel ? dieselPump(e, p) : looseAir(p), pull = std::max(loose, std::pow(p, 1.35));
    e.setThrottle(asked < 0.01 && p < 0.02 ? 0 : loose + (pull - loose) * geared);
}
// At idle, with the foot off and nothing in gear, hold the revs steady: no wandering, and no dip after a rev.
void steadyIdle(double dt) {
    Engine& e = *eng;
    if (demo || !e.ignition || e.startT >= 0 || e.spec.flap || asked > 0.01 || e.pedal > 0.01 || (e.gear > 0 && e.clutchPedal < 0.9)) return;
    const double w = e.spec.idle * 2 * PI / 60, off = e.omega / w - 1;
    if (off > 0.35 || off < -0.5) return;
    e.omega += (w - e.omega) * std::min(1.0, dt * (off < 0 ? 9 : 4));
}
API(fo_pedals) void fo_pedals(double gas, double brake, double clutch) { asked = gas; eng->setBrake(brake * live[Brakes]); eng->setClutch(clutch); }
bool stallAsked = false, autoAsked = false;
// The launch help lets the clutch grip by engine speed only, so in a rolling car it would never pull the
// revs back up from idle. Above idle road speed nothing can stall, so plain friction takes over.
void clutchFeel() {
    if (cutOn == eng.get() && !eng->shifting) { eng->spec.shiftTime = cutWas; cutOn = nullptr; }
    Engine& e = *eng;
    for (auto& f : e.flow) f.cut.a = 0.055;                                       // most of the wind noise goes
    if (backwards && !e.shifting && e.gear == 0 && e.vel < 0.2) backwards = false;
    e.setAutomatic(autoAsked && !backwards);                                      // the automatic would shift up out of reverse
    e.setStall(stallAsked || (!demo && !e.automatic && e.gear > 0 && !e.shifting && e.gearRpm(e.gear) > e.spec.idle * 1.2));
}
API(fo_opts)  void fo_opts(int automatic, int tc, int stall, int demoOn) {
    if (!demoOn && demo) eng->neutral();
    if (demoOn && !demo) driver.reset();
    if (demoOn) backwards = false;
    demo = demoOn; autoAsked = automatic; eng->setAutomatic(automatic && !backwards); eng->setTraction(tc); stallAsked = stall; eng->setStall(stall);
    eng->spec.pedalTime = demo ? footTime : std::min(0.03, footTime) + 0.1 * std::max(0.0, footTime - 0.3);   // your finger is the foot
}
int toGear(int to, int real);
API(fo_shift)   int  fo_shift(int dir) {
    const int in = eng->shifting ? eng->shiftTo : eng->gear;
    if (backwards && in) return dir > 0 ? toGear(0, 0) : 1;                        // R, N, 1, 2: reverse sits below neutral
    if (dir < 0 && !in) return toGear(-1, 0);
    if (backwards && dir > 0) return toGear(1, 0);
    const int r = static_cast<int>(eng->userShift(dir));
    return r == static_cast<int>(Engine::Shift::TooFast) && onStrip() ? toGear(eng->gear + dir, 0) : r;
}
// Puts the lever straight into a gear, -1 is reverse. 0 = done, 1 = already there, 2 = would over-rev, 3 = needs the clutch,
// 4 = the car has to stop first.
// real 0: the simulation works the clutch. 1: H-pattern, needs the pedal. 2: sequential, needs it only to leave neutral;
// on the move a short ignition cut (up) or a blip of gas (down) does the job.
API(fo_gear) int fo_gear(int to, int real) { return toGear(to, real); }
int toGear(int to, int real) {
    Engine& e = *eng;
    const bool back = to < 0, turn = to && back != backwards;
    to = back ? 1 : std::min(to, e.spec.gears);
    if (e.spec.propeller || (!turn && to == (e.shifting ? e.shiftTo : e.gear))) return 1;
    const bool foot = e.clutchTarget > 0.5;
    if (to && (real == 1 || (real == 2 && (turn || e.gear == 0))) && !foot && (e.omega > 1 || e.vel > 0.5)) { e.click(16); return 3; }
    if (turn && e.vel > STOPPED) { if (foot) e.click(16); return 4; }
    if (to && !onStrip() && e.gearRpm(to) > e.spec.redline * 1.02) return 2;                     // racing, a missed shift is yours to make
    if (turn) backwards = back;
    e.queued = 0;
    if (foot) { e.shifting = false; e.shiftTo = to; e.swapGear(); e.locked = false; e.bite = 1; }
    else {
        if (real == 2 && cutOn != &e) { cutOn = &e; cutWas = e.spec.shiftTime; e.spec.shiftTime = std::max(0.015, std::min(0.09, 0.2 * cutWas)); }
        e.beginShift(to);
    }
    return 0;
}
API(fo_neutral) void fo_neutral() { eng->neutral(); }
API(fo_fire)    void fo_fire(int c, int on) { if (c >= 0 && c < static_cast<int>(eng->cyls.size())) eng->setFiring(c, on); }
API(fo_mic)     void fo_mic(int m, double level) { studio->mic = m; studio->levelControl = level; }

// Hand-over between two instances: the running state goes out through tel[], and is written back there before this call.
// warm: frames to run unheard at a steady speed, so pipes and microphone filters are settled.
API(fo_carry) void fo_carry(int warm) {
    clearWatch();
    Engine& e = *eng; const double* t = tel;
    const double rpm = std::min(t[0], e.spec.redline), pedal = t[19];
    e.ignition = t[18] > 0; e.catchT = e.cold = 0; e.startT = -1; e.starter = 0;
    e.omega = e.lastOmega = rpm * 2 * PI / 60; e.lastRpm = rpm;
    e.pedal = e.gasTarget = e.want = pedal; e.thrLP = t[27];
    e.pPlenum = t[6] * PATM; e.idleTrim = t[24]; e.idleSpark = t[25]; e.heat = t[26];
    backwards = !warm && !e.spec.propeller && t[8] < 0;
    if (!e.spec.propeller && !warm) {
        e.gear = std::min(std::abs(static_cast<int>(t[8])), e.spec.gears); e.vel = t[16]; e.wheel = t[17];
        const double w = e.wheel * e.ratio(e.gear);
        if (e.gear && w > e.spec.idle * 1.1 * 2 * PI / 60 && w < e.spec.redline * 1.05 * 2 * PI / 60) { e.omega = e.lastOmega = w; e.locked = true; }
    }
    if (e.spec.blown == Blown::Turbo) e.boost = std::min(t[7], e.spec.boostBar) * 1e5;
    if (warm) {
        const double w = e.omega;
        e.holdRpm = true; e.holdOmega = w; e.glideT = 0;
        for (int left = warm; left > 0; left -= 512) studio->render(e, pcm, 512);
        e.holdRpm = false; e.omega = w;
    } else { studio->env = t[20]; studio->gain = t[21]; studio->lift = 1; }
}

API(fo_rate) int fo_rate() { return RATE; }
API(fo_pcm) float* fo_pcm() { return pcm; }
API(fo_tel) double* fo_tel() { return tel; }

// Returns 0 when the numbers blew up and the engine has to go.
// A piston engine that skips a beat at idle leaves fuel in the pipe, and it cracks like a snare drum at random.
// Drop that fuel at idle only. Rotaries, two-strokes and the flap keep theirs, and so do cylinders you cut.
void calmIdle() {
    Engine& e = *eng;
    if (e.spec.kind != Kind::FourStroke || e.plain || e.gasTarget > 0.01 || e.pedal > 0.01 || e.fuelCut > 0.01 || e.rpm() > e.spec.idle * 1.4) return;
    for (const auto& c : e.cyls) if (!c.fires) return;
    for (auto& b : e.banks) b.fuel = 0;
}
// Turbo flutter. Shut the throttle on a boosted turbo and the air has nowhere to go: it surges back through the wheel,
// "stu-tu-tu-tu". The simulator's own version is a row of 10 ms ticks, like a ratchet, so it is muted and this plays.
// Modelled on measurements of a 2JZ Supra on video: the whistle climbs with boost to nearly 9 kHz; on the lift a deep
// whoosh bursts out and dies in half a second; puffs grow out of it, low at first and then bright (around 4 kHz), about
// 13 a second for up to 3 s, never quite silent in between, while the whistle dives from 7 to 2.5 kHz.
// Every lift plays on its own voice, so a new one layers over the last. Back on the gas nothing is cut: it dies away.
constexpr double STEPS = 48000.0 / RATE;                                              // slow devices run at a lower rate: per-sample glides take bigger steps
static double clamp01(double x) { return std::max(0.0, std::min(1.0, x)); }
static double svf(double x, double f0, double q, double* s) {                         // band-pass, 0 dB at the centre
    const double f = 2 * std::sin(PI * std::min(f0, 0.1417 * RATE) / RATE);
    s[0] += f * s[1]; s[1] += f * (x - s[0] - s[1] / q); return s[1] / q;
}
static void mixIn(float& out, double add) {                                           // round off rather than clip
    double y = out + add; const double over = std::fabs(y) - 0.85;
    if (over > 0) y = std::copysign(0.85 + 0.13 * std::tanh(over / 0.13), y);
    out = static_cast<float>(y);
}
static double micPlace(int mic) { return mic == 0 ? 0.8 : mic == 1 ? 1.2 : 0.5; }
template <class V, int N> struct Voices {
    V v[N];
    V& next() { V* best = &v[0]; for (V& x : v) { if (x.t < 0) return x; if (x.loud() < best->loud()) best = &x; } return *best; }
    bool busy() const { for (const V& x : v) if (x.t >= 0) return true; return false; }
};
struct Surge {                                                                        // one lift's whoosh and puffs
    double t = -1, amp = 0, len = 0, tp = 0, gap = 0, hit = 1, puff = 0, rel = 1, size = 1;
    double low[2][2]{}, mid[2][2]{}, high[2][2]{}, top[2][2]{};
    double loud() const { return amp * rel * clamp01((len - t) / (0.40 * len)); }
    void start(double boost, double sz) { *this = Surge(); t = 0; amp = 0.35 + 0.65 * boost; len = (1.2 + 1.7 * boost) * live[FlutterLen]; gap = 0.10 / live[FlutterRate]; size = sz; }
    void run(double dt, bool gas, double bright, Rng& rng, double* wet) {
        t += dt; tp += dt;
        if (gas) rel -= rel * dt / 0.38;                                              // the air flows again
        if (tp >= gap) { tp = 0; gap = (0.100 - 0.026 * clamp01(t / 0.6)) / (size * live[FlutterRate]) * (1 + 0.11 * rng.bi()); hit = 1 + 0.16 * rng.bi(); }
        const double rate = std::max(1.0, live[FlutterRate]), x = tp - 0.028 / rate, swell = x < 0 ? std::exp(-x * x / (2 * 0.011 * 0.011) * rate * rate) : std::exp(-x / 0.021 * rate);
        const double floor = 0.60 - 0.34 * clamp01(t / 0.7);                          // buried in the whoosh first, then clear
        puff += ((floor + (1 - floor) * swell * hit) - puff) * 0.010 * STEPS;
        const double all = amp * rel * clamp01(t / 0.015) * clamp01((len - t) / (0.40 * len));
        const double whoosh = std::exp(-t / 0.42), deep = std::exp(-t / (0.75 * live[FlutterLen])), late = clamp01(t / 0.5), both = rng.bi();
        for (int c = 0; c < 2; ++c) {
            const double w = 0.8 * both + 0.6 * rng.bi();
            const double a = svf(w, 720 * size, 0.9, low[c]) * (1.2 * whoosh + 3.2 * deep * puff * puff);
            const double b = svf(w, 1900 * size, 0.7, mid[c]) * (1.3 * whoosh + 0.45 * puff);
            const double d = svf(w, 3950 * size * bright, 2.2, high[c]) * (0.4 * whoosh + (0.5 + 1.1 * late) * puff);
            const double h = svf(w, 6600 * bright, 0.7, top[c]) * (0.06 + 0.62 * std::exp(-t / 0.55)) * puff;
            wet[c] += (a + b + d + h) * all;
        }
        if (t >= len || rel < 0.003) t = -1;
    }
};
struct Flutter : Voices<Surge, 4> {
    double ph = 0, hz = 2000, sung = 0, since = 9, amp = 0; Rng rng;
    bool active() const { return busy() || sung > 1e-4; }
    void add(Engine& e, float* out, int n, int mic, double level) {
        const bool fits = e.spec.bov == Valve::Flutter && e.spec.blown == Blown::Turbo;
        const double size = std::pow(std::max(0.4, std::min(1.9, e.spec.spool)), -0.35);      // big turbos: slower and deeper
        if (fits && e.bovT > 0 && e.bovAmp > 0) { next().start(e.bovAmp, size); amp = 0.35 + 0.65 * e.bovAmp; since = 0; e.bovAmp = 0; e.bovT = 0.25; }
        if (!fits && !active()) return;
        const double place = level * micPlace(mic), bright = mic == 2 ? 0.6 : 1;
        const double sing = std::max(0.15, std::min(1.6, 0.15 + (e.spec.whistle - 1.0) / 0.3)) * bright;
        const double spin = clamp01(e.turbo), pull = fits ? spin * spin * spin * clamp01(e.thrLP * 1.3) : 0;
        const bool gas = e.gasTarget > 0.3;
        for (int i = 0; i < n; ++i) {
            const double dt = 1.0 / RATE;
            double wet[2]{};
            for (Surge& v : v) if (v.t >= 0) v.run(dt, gas && v.t > 0.10, bright, rng, wet);
            // The wheel's whistle, one wheel for all voices: climbs while pulling, dives when the air stalls.
            since += dt; const bool dive = !gas && since < 3;
            hz += (dive ? (1900 * size - hz) * 1.35 : ((1700 + 7000 * std::pow(spin, 1.5)) * size - hz) * 6) * dt;
            ph += hz * dt; ph -= std::floor(ph);
            const double want = std::max(dive ? 0.36 * amp * std::exp(-since) * clamp01((3 - since) / 0.6) : 0, 0.17 * pull);
            sung += (want - sung) * (want > sung ? 0.002 : 0.00014) * STEPS;
            const double tone = (std::sin(2 * PI * ph) + (hz < 7000 ? 0.12 * std::sin(4 * PI * ph) : 0)) * sung * sing;
            for (int c = 0; c < 2; ++c) mixIn(out[2 * i + c], (wet[c] + tone) * place);
        }
    }
};
// Blow-off valve, "pshhh". The air leaves through a slot past an edge, which is a whistle. Measured from an HKS valve on
// video: it opens at once, holds one steady note near 6.2 kHz and dies in half a second; GReddy ones are mostly breath
// around 4 kHz whose top fades first. The Whistle setting picks how much of each.
struct Blast {
    double t = -1, amp = 0, len = 0, ph = 0, drift = 0, rel = 1, size = 1;
    double low[2][2]{}, mid[2][2]{}, top[2][2]{}, reed[2]{};
    double loud() const { return amp * rel * std::exp(-t / 0.4); }
    void start(double boost, double sz) { *this = Blast(); t = 0; amp = 0.4 + 0.6 * boost; len = (1.2 + 0.9 * boost) * live[ValveLen]; size = sz; }
    void run(double dt, bool gas, double bright, double pipe, Rng& rng, double* wet) {
        t += dt;
        if (gas) rel -= rel * dt / 0.30;                                              // the valve closes, the air runs out
        const double all = amp * rel * clamp01(t / 0.006) * clamp01((len - t) / 0.4);
        const double u = t / live[ValveLen], note = std::exp(-u / 0.21), both = rng.bi(), hz = std::min(6500.0, 6150 * size * (1 + 0.012 * std::exp(-t / 0.05)));
        drift += 0.004 * STEPS * (rng.bi() - drift);
        ph += hz * (1 + 0.08 * drift) * dt; ph -= std::floor(ph);
        const double whistle = (0.55 * std::sin(2 * PI * ph) + 2.6 * svf(both, hz, 30, reed)) * note * pipe;
        for (int c = 0; c < 2; ++c) {
            const double w = 0.8 * both + 0.6 * rng.bi();
            const double breath = 0.45 * svf(w, 1900 * size, 0.8, low[c]) * std::exp(-u / 0.55)
                + 1.15 * svf(w, 4100 * size * bright, 1.3, mid[c]) * std::exp(-u / 0.42)
                + 0.55 * svf(w, 6700 * bright, 0.7, top[c]) * std::exp(-u / 0.22);
            wet[c] += (whistle + breath) * all;
        }
        if (t >= len || rel < 0.003) t = -1;
    }
};
struct BlowOff : Voices<Blast, 4> {
    Rng rng;
    void add(Engine& e, float* out, int n, int mic, double level) {
        if (e.spec.bov == Valve::BlowOff && e.spec.blown == Blown::Turbo) {
            if (e.bovT > 0 && e.bovAmp > 0) { next().start(e.bovAmp, std::pow(std::max(0.4, std::min(1.9, e.spec.spool)), -0.12)); e.bovAmp = 0; }
            else if (e.bovT > 0.25 && e.bovT < 0.50) e.bovT = 0.25;                     // ready for the next lift soon
        }
        if (!busy()) return;
        const double place = level * micPlace(mic), bright = mic == 2 ? 0.7 : 1;
        const double pipe = std::max(0.2, std::min(1.3, 0.2 + (e.spec.whistle - 0.7) / 0.5)) * bright;
        const bool gas = e.gasTarget > 0.3;
        for (int i = 0; i < n; ++i) {
            double wet[2]{};
            for (Blast& v : v) if (v.t >= 0) v.run(1.0 / RATE, gas && v.t > 0.08, bright, pipe, rng, wet);
            for (int c = 0; c < 2; ++c) mixIn(out[2 * i + c], wet[c] * place);
        }
    }
};
static BlowOff blowOff;
static double BLOWOFF = 0.17;
static Flutter flutter;
static double FLUTTER = 0.14;
// Evens out the loudness: a quiet idle, louder with revs and with air going in. It only ever nudges, so hiss is not pulled up.
double heard = 0.01, follow = 1;
void levelByRevs(float* out, int n) {
    const Engine& e = *eng;
    double p = 0;
    for (int i = 0; i < 2 * n; ++i) p += out[i] * out[i] / (2.0 * n);
    heard += (p - heard) * (p > heard ? 0.012 : 0.004);
    double to = 1;
    if (e.ignition && !e.spec.flap && e.startT < 0 && e.rpm() > e.spec.idle * 0.6) {
        const double rev = std::max(0.0, std::min(1.0, (e.rpm() - e.spec.idle) / (e.spec.redline - e.spec.idle)));
        const double db = -31 + 11 * std::sqrt(rev) + 4 * std::min(1.0, 3 * e.thrLP) - 10 * std::log10(heard + 1e-7);
        to = std::pow(10, std::max(-7.0, std::min(2.0, db)) * studio->levelControl / 20);
    }
    const double from = follow; follow += (to - follow) * 0.01;
    for (int i = 0; i < 2 * n; ++i) {
        const double x = out[i] * (from + (follow - from) * (i / 2) / n), a = std::fabs(x);
        out[i] = static_cast<float>(a <= 0.7 ? x : (x > 0 ? 1 : -1) * (0.7 + 0.28 * std::tanh((a - 0.7) / 0.28)));
    }
}
// Off the gas the engine loses its push at once, and the sound fell 10 dB in a blink, then swelled back. Real ones fade
// with the revs. For a moment after a lift this holds the level up, so it slides down instead.
double loudNow = -30, loudWas = -30, hold = 0, lifted = 9, gasWas = 0;
void fadeNotDrop(float* out, int n) {
    const Engine& e = *eng;
    const double dt = static_cast<double>(n) / RATE;
    double p = 1e-9; for (int i = 0; i < 2 * n; ++i) p += out[i] * out[i] / (2.0 * n);
    static double pw = 1e-4; pw += (p - pw) * std::min(1.0, dt / 0.030);
    loudNow = 10 * std::log10(pw + 1e-9);
    if (e.thrLP < gasWas - 0.12 && lifted > 0.25) lifted = 0;
    gasWas += (e.thrLP - gasWas) * std::min(1.0, dt / 0.08); lifted += dt;
    if (lifted < 1.0 && e.ignition) loudWas = std::max(std::min(loudWas, loudWas - 11 * dt), -60.0); else loudWas += (loudNow - loudWas) * std::min(1.0, dt / 0.10);
    const double w = clamp01((1.0 - lifted) / 0.5), to = e.ignition ? w * std::max(0.0, std::min(9.0, loudWas - loudNow)) : 0;
    const double from = hold; hold += (to - hold) * std::min(1.0, dt / 0.020);
    if (from < 0.01 && hold < 0.01) return;
    const double a = std::pow(10, from / 20), b = std::pow(10, hold / 20);
    for (int i = 0; i < n; ++i) for (int c = 0; c < 2; ++c) { const double y = out[2 * i + c] * (a + (b - a) * i / n); out[2 * i + c] = 0; mixIn(out[2 * i + c], y); }
}
// Stopwatch, in the simulation's own time: standstill to 100 km/h, and how long the last gear change took.
void stopwatch(double dt) {
    const Engine& e = *eng;
    const double kmh = e.vel * 3.6;
    gSmooth += (e.accel / 9.81 - gSmooth) * std::min(1.0, dt / 0.12);
    if (backwards) { standing = false; runT = -1; }
    else if (kmh < 0.5) { standing = true; runT = -1; }
    else if (standing) { standing = false; runT = 0; }
    else if (runT >= 0) { runT += dt; if (e.brake > 0.3 || runT > 60) runT = -1; else if (kmh >= 100) { runDone = runT; runT = -1; } }
    if (e.shifting && e.shiftTo > 0 && e.shiftFrom > 0) shiftNow += dt; else if (shiftNow > 0) { shiftDone = shiftNow; shiftNow = 0; }
}
// ---------- drag strip ----------
// Timed inside the simulation, so the screen's frame rate does not matter. As on a real strip the clock starts when the
// car has rolled a foot out of the stage beam, not when the light turns green: that gap is the reaction time.
enum Lights { Off, PreStaged, Staged, Amber1, Amber2, Amber3, Green, Done };
constexpr double ROLLOUT = 0.3048, SPLIT[4] = {18.288, 100.584, 201.168, 304.8};       // 60 ft, 330 ft, 1/8 mile, 1000 ft
struct Strip {
    int lights = Off, tree = 0, reds = 0; bool foul = false, left = false, held = false;
    double roll() const { return tree == 2 ? 0 : ROLLOUT; }
    double finish = 402.336, wait = 0, clock = 0, gone = 0, react = 0, et = 0, trap = 0, split[4]{};
} strip;
bool onStrip() { return strip.lights != Off; }
Rng luck;
void stripOff() { strip = Strip(); }
// Puts the car on the line. metres 0 leaves the strip. tree 0: ambers one by one, 0.5 s apart. 1: all at once, green 0.4 s later.
// 2: the Formula 1 start, as the FIA's recommended light signals have it: five reds a second apart, then all out after
// a delay of 0.2 to 3.0 s.
// There the reaction is the driver's own: it ends when the gas is on and brake and clutch are let go. Under red that is a jump start.
// Add 4 to tree and the lights stay off until the driver is ready: metres -1 says so.
API(fo_race) void fo_race(double metres, int tree) {
    if (metres < 0) { if (strip.held) { strip.held = false; strip.wait = 0.8; } return; }
    strip = Strip(); Engine& e = *eng; luck.s = (luck.s * 31 + static_cast<uint32_t>(e.thetaDeg * 1e4)) | 1;     // no two countdowns alike
    if (!(metres > 0) || e.spec.propeller) return;
    strip.finish = std::max(5.0, std::min(20000.0, metres)); strip.tree = tree & 3; strip.held = tree & 4; strip.lights = PreStaged; strip.wait = 1.2;
    const bool foot = e.clutchTarget > 0.5; backwards = false; e.vel = e.wheel = 0; e.queued = 0; e.locked = false; clearWatch();
    if (e.shifting || !foot) { e.shifting = false; e.gear = e.shiftTo = 0; e.bite = 1; }
}
void dragStrip(double dt) {
    Strip& s = strip; Engine& e = *eng;
    if (s.lights == Off || s.lights == Done) return;
    const auto gone = [&] { return s.tree == 2 ? e.vel > 0.05 || (e.gear > 0 && foot >= 0.05 && e.brakeTarget < 0.1 && e.clutchTarget < 0.5) : s.gone >= ROLLOUT; };
    const double way = backwards ? -e.vel : e.vel;
    if (s.lights < Amber1) {
        // The tree waits for the driver, not for a gear: neutral, 1st or 3rd is their business. Until the car is staged, the brakes hold it.
        const double early = s.tree == 2 ? 5.6 : s.tree ? 0.4 : 1.5;
        const bool ready = !s.held && e.ignition;
        if (s.lights == PreStaged || foot < 0.05) { e.vel = e.wheel = 0; s.gone = 0; }
        else if (s.gone += way * dt, gone()) { s.left = s.foul = true; s.lights = Green; s.react = -s.clock - early; s.clock = s.react; return; }      // left before the lights even started
        s.lights = ready && s.wait <= 0 ? Staged : PreStaged;
        if (s.lights == PreStaged) { s.wait = std::max(0.0, s.wait - dt); s.clock = s.tree == 2 ? 0.6 : 0.9 + 1.1 * luck.uni(); return; }
        if ((s.clock -= dt) <= 0) { s.lights = s.tree == 1 ? Amber3 : Amber1; s.reds = 1; s.wait = 0; s.clock = s.tree == 2 ? -(4.2 + 2.8 * luck.uni()) : -early; }
        return;
    }
    s.clock += dt; s.wait += dt; s.gone += way * dt;                                          // clock: seconds since green, negative before it
    if (!s.left && !gone() && s.clock < 0 && foot < 0.05) { e.vel = e.wheel = 0; s.gone = 0; }        // idling, held by the brakes
    if (!s.left && gone()) { s.left = true; s.react = s.clock; if (s.clock < 0) { s.foul = true; s.lights = Green; } }
    if (s.lights < Green) s.lights = s.clock >= 0 ? Green : s.tree == 2 ? Amber1 : s.tree == 1 ? Amber3 : s.clock >= -0.5 ? Amber3 : s.clock >= -1.0 ? Amber2 : Amber1;
    s.reds = std::min(5, 1 + static_cast<int>(s.wait));
    if (!s.left) return;
    s.et = s.clock - s.react;
    const double run = s.gone - s.roll();
    for (int i = 0; i < 4; ++i) if (!s.split[i] && run >= SPLIT[i] && SPLIT[i] < s.finish) s.split[i] = s.et;
    if (run >= s.finish) { s.et -= (run - s.finish) / std::max(0.1, e.vel); s.trap = e.vel * 3.6; s.lights = Done; }
}

API(fo_render) int fo_render(int frames, double fade0, double fade1) {
    clutchFeel();
    if (demo) driver.drive(*eng, frames / static_cast<double>(RATE));
    if (!eng->ignition && eng->still <= 0 && eng->coolT <= 0 && !flutter.active() && !blowOff.busy()) std::memset(pcm, 0, sizeof(float) * 2 * frames);   // stopped: nothing to hear
    else {
        constexpr int STEP = 16;                                                // glide in small steps, so no click is heard
        for (int i = 0; i < frames; i += STEP) {
            if (gliding > 0) { glide(--gliding ? 0.022 : 1); if (!gliding) goal.reset(); }
            if (gainsNew) { toward(eng->gEx, gains[0], 0.003); toward(eng->gIn, gains[1], 0.003); toward(eng->gMech, gains[2], 0.003); toward(eng->dragK, gains[3], 0.003); }
            const double a = static_cast<double>(i) / frames, b = static_cast<double>(i + STEP) / frames;
            airValve(static_cast<double>(STEP) / RATE);
            steadyIdle(static_cast<double>(STEP) / RATE);
            calmIdle();
            stopwatch(static_cast<double>(STEP) / RATE);
            dragStrip(static_cast<double>(STEP) / RATE);
            const double whine = eng->spec.gearWhine;                              // reverse has straight-cut gears, and you hear them
            if (backwards) eng->spec.gearWhine = std::max(whine, live[ReverseWhine]);
            studio->render(*eng, pcm + 2 * i, STEP, 1, 1);
            eng->spec.gearWhine = whine;
            levelByRevs(pcm + 2 * i, STEP);                                    // the engine alone, so turbo sounds never push it down
            fadeNotDrop(pcm + 2 * i, STEP);
            flutter.add(*eng, pcm + 2 * i, STEP, studio->mic, FLUTTER * live[FlutterVol]);
            blowOff.add(*eng, pcm + 2 * i, STEP, studio->mic, BLOWOFF * live[ValveVol]);
            for (int k = 0; k < STEP; ++k) { const float f = static_cast<float>(fade0 + (fade1 - fade0) * (a + (b - a) * k / STEP)); pcm[2 * (i + k)] *= f; pcm[2 * (i + k) + 1] *= f; }
        }
    }
    const Telemetry t = eng->telemetry();
    const double o[] = {t.rpm, t.throttle, t.brake, t.kmh, t.kw, t.nm, t.map, t.boost, static_cast<double>(backwards ? -t.gear : t.gear), t.g, t.slip,
                        static_cast<double>(t.running), static_cast<double>(t.starting), static_cast<double>(t.limiter), static_cast<double>(t.launch), static_cast<double>(t.traction),
                        eng->vel, eng->wheel, eng->ignition ? 1.0 : 0.0, eng->pedal, studio->env, studio->gain, eng->thetaDeg, eng->cycle,
                        eng->idleTrim, eng->idleSpark, eng->heat, eng->thrLP, 1 - eng->cold, gSmooth, runT, runDone, shiftDone,
                        strip.lights + (strip.tree == 2 && strip.lights == Amber1 ? (strip.reds - 1) / 10.0 : 0), strip.foul ? 1.0 : 0.0, std::max(0.0, strip.gone - strip.roll()), strip.react, strip.split[0], strip.split[1], strip.split[2], strip.split[3], strip.et, strip.trap};
    static_assert(sizeof o == sizeof tel);
    std::copy(std::begin(o), std::end(o), tel);
    if (!std::isfinite(t.rpm)) return 0;
    for (int i = 0; i < frames * 2; i += 7) if (!std::isfinite(pcm[i])) return 0;
    return 1;
}
