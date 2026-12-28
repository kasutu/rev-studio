// Runs the simulation for the app: builds engines on one thread, plays them on another, and crossfades between them.
#pragma once
#include <atomic>
#include <condition_variable>
#include <mutex>
#include <string>
#include <thread>
#include <vector>
#include "Sim.hpp"

class RevCore {
public:
    // Numbers shared with src/native.ts.
    enum Kind { Pedals = 1, Opts, Mic, Fire, Shift, Neutral, Gear, Power, Cold, Volume, Race };
    enum Event { TooFast = 1, Refused2, Refused3, Failed, Loaded, Refused4 };
    enum How { Start = 0, Warm = 1, Ahead = 2 };                    // Ahead: build it now, it will probably be asked for next

    static RevCore& get();
    const std::string& specs();                                     // JSON list of every engine
    // setup: [base, 25 values, cylinders, then degrees, bank, header length, header, fires for each, then 33 extras]
    void load(const std::vector<double>& setup, int how);           // build it, then swap over
    void morph(const std::vector<double>& setup);                   // turn the running engine into it
    void command(int kind, const std::vector<double>& args);
    std::vector<double> poll();                                     // telemetry, level L, level R, recorded seconds, events...
    void record(bool on);
    double saveRecording(const std::string& path);                  // seconds written, 0 when there was nothing

    void run();                                                     // start the two threads
    void pause(bool on);                                            // app in the background
    void pull(float* out, int frames);                              // audio callback: never blocks

    // The threads call these; tests and the web build call them by hand.
    bool renderTick();                                              // false: buffer is full or there is nothing to play
    bool buildTick(bool canWait);                                   // false: nothing to build

private:
    struct Cmd { int kind; std::vector<double> a; };
    static constexpr int BLOCK = 256, RING = 1 << 14;               // frames
    const Sim* sim[2] = {&simA, &simB};
    std::string json;
    int count = 0;

    std::mutex m;                                                   // guards everything up to the next blank line
    std::condition_variable wakeBuild, wakeRender;
    std::vector<Cmd> cmds;
    std::vector<double> next, wanted, ahead, have[2];              // have: what a spare engine was built as, when it is still untouched
    int nextHow = -1;             // next: to build. wanted: latest setup asked for
    double calibAt = 0; long turn = 0;
    bool swapReady = false; int swapHow = 0, swapOn = 0; std::vector<double> swapSetup;
    std::vector<double> events, telOut = std::vector<double>(TEL, 0.0);
    bool paused = false;

    // render thread only
    int act = 0; bool playing = false;
    double opts[4] = {0, 1, 0, 0}, mic[2] = {0, 1}, ped[3] = {0, 0, 0};
    std::vector<double> gainsNew; bool gainsWaiting = false;        // written under m
    double vol = 1, volTo = 1; double energy[8][2]{}; int energyAt = 0;
    std::vector<int16_t> tape;

    std::vector<float> ring = std::vector<float>(RING * 2);
    std::atomic<long long> wrote{0}, readTo{0};
    std::atomic<int> goal{BLOCK * 4}; std::atomic<bool> flowing{false};
    float last[2]{}, fadeIn = 1;                                    // audio callback only
    std::atomic<double> level[2] = {{-48}, {-48}};
    std::atomic<bool> recording{false}; std::atomic<long> taped{0}; std::mutex tapeLock;
    bool threads = false; std::atomic<bool> quit{false}; std::thread renderer, builder;

    void init();
    void obey(const Cmd& c);
    void swapOver(const std::vector<double>& s, int how, int to);
    void output(const float* pcm, int n);
    void beep(const double* tel, float* mix);
    bool beeps = false; int reds = 0, beepAt = 0, beepFor = 0; double beepHz = 0;     // the start lights' beeps
    static void setup(const Sim& s, const std::vector<double>& a);
    static double now();
    void stop();
    void buildLoop();
    void renderLoop();
};
