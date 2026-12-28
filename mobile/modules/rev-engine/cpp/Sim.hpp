// One complete copy of the simulation. The app keeps two: while one plays, the other builds the next engine.
#pragma once
struct Sim {
    void (*flush)();
    int (*init)();
    const char* (*info)(int);
    void (*base)(int);
    void (*set)(int, double);
    void (*extra)(int, double);
    void (*cyl)(double, int, double, int);
    int (*morph)();
    void (*build)();
    double (*gain)(int);
    void (*gains)(double, double, double, double);
    void (*start)(int);
    void (*power)();
    void (*cold)();
    void (*pedals)(double, double, double);
    void (*opts)(int, int, int, int);
    int (*shift)(int);
    int (*gear)(int, int);
    void (*neutral)();
    void (*race)(double, int);
    void (*fire)(int, int);
    void (*mic)(int, double);
    void (*carry)(int);
    float* (*pcm)();
    double* (*tel)();
    int (*render)(int, double, double);
};
extern const Sim simA, simB;
constexpr int TEL = 43, EXTRAS = 33;
