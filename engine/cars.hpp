// Extra engines for the web studio: Toyotas, Supras and every GT-R. Added after the stock list, so saved builds keep their numbers.
#pragma once
static void addCars(std::vector<EngineSpec>& list) {
    auto add = [&](const char* name, const char* blurb, auto fill) { EngineSpec s; s.name = name; s.blurb = blurb; s.reductionStart = true; fill(s); list.push_back(s); };

    // ---- GT-R. The straight-sixes breathe through two groups of three cylinders that join further back. ----
    add("Skyline GT-R S20", "1969 Hakosuka, 2.0 L twin-cam six, triple carbs", [](EngineSpec& s) {
        s.cyl = layout(even(6), {0, 1}, {0.55, 0.60, 0.57, 0.63, 0.59, 0.61});
        s.litres = 1.989; s.boreStroke = 1.306; s.compression = 9.5; s.idle = 950; s.redline = 7500; s.inertia = 0.17;
        s.breath = 1.3; s.evo = 122; s.evc = 384; s.ivo = 338; s.ivc = 600; s.burnVar = 0.06; s.headerDia = 0.038;
        s.exhaust = {{0.60, 0.045, 9000, 0.98}, {1.30, 0.054, 7500, 0.97}, {0.45, 0.130, 3200, 0.94}, {0.50, 0.054, 8000, 0.97}};
        s.crossAfter = 0; s.crossMix = 0.6; s.steep = 1.15; s.crackle = 0.35; s.runnerLen = 0.24; s.inLevel = 0.62; s.mechLevel = 0.30;
        s.mass = 1100; s.vmax = 200; s.gears = 5; s.spread = 3.4; s.shiftTime = 0.24; s.grip = 0.75;
    });
    const auto rb26 = [](EngineSpec& s) {
        s.startFlare = 0.5; s.cyl = layout(even(6), {0, 1}, {0.32, 0.36, 0.34, 0.38, 0.33, 0.37});
        s.litres = 2.568; s.boreStroke = 1.167; s.compression = 8.5; s.idle = 950; s.redline = 8000; s.inertia = 0.18;
        s.evo = 122; s.evc = 378; s.ivo = 344; s.ivc = 594; s.burnVar = 0.04; s.breath = 0.86; s.headerDia = 0.042;
        s.exhaust = {{0.20, 0.050, 3800, 0.84}, {1.80, 0.076, 6800, 0.97}, {0.45, 0.165, 2800, 0.94}, {0.55, 0.080, 7800, 0.97}};
        s.crossAfter = 0; s.crossMix = 0.6; s.steep = 1.1; s.crackle = 0.5; s.exNoise = 1.1; s.runnerLen = 0.22; s.inLevel = 0.45;
        s.blown = Blown::Turbo; s.boostBar = 0.75; s.spool = 0.95; s.bov = Valve::BlowOff; s.whistle = 1.0;
        s.gears = 5; s.spread = 4.1; s.shiftTime = 0.22; s.grip = 1.05; s.gearWhine = 0.12;
    };
    add("GT-R R32 RB26", "Godzilla, 2.6 L twin-turbo six, raw and light", [&](EngineSpec& s) {
        rb26(s); s.spool = 1.05; s.exNoise = 1.2; s.crackle = 0.6; s.mass = 1430; s.vmax = 250;
    });
    add("GT-R R33 RB26", "2.6 L twin-turbo six, smoother, taller geared", [&](EngineSpec& s) {
        rb26(s); s.boostBar = 0.80; s.steep = 1.0; s.exhaust[2] = {0.55, 0.180, 2300, 0.92}; s.mass = 1530; s.vmax = 265;
    });
    add("GT-R R34 RB26", "2.6 L, quick ball-bearing turbos, flutter, 6-speed", [&](EngineSpec& s) {
        rb26(s); s.boostBar = 0.85; s.spool = 0.75; s.bov = Valve::Flutter; s.whistle = 1.25; s.steep = 1.2; s.mass = 1560; s.vmax = 270;
        s.gears = 6; s.spread = 4.8; s.shiftTime = 0.18; s.grip = 1.10;
    });
    add("GT-R R35 VR38", "3.8 L twin-turbo V6, dual-clutch launch monster", [](EngineSpec& s) {
        s.startFlare = 0.7; s.cyl = layout(even(6), {0, 1}, {0.30, 0.33, 0.35, 0.31, 0.34, 0.32});
        s.litres = 3.799; s.boreStroke = 1.080; s.compression = 9.0; s.idle = 800; s.redline = 7000; s.inertia = 0.19;
        s.breath = 1.1; s.evo = 126; s.evc = 376; s.ivo = 346; s.ivc = 592; s.headerDia = 0.044;
        s.exhaust = {{0.20, 0.055, 3600, 0.84}, {1.90, 0.070, 6200, 0.97}, {0.50, 0.190, 2500, 0.93}, {0.35, 0.090, 7000, 0.97}};
        s.crossAfter = 1; s.crossMix = 0.5; s.steep = 1.05; s.crackle = 0.45; s.catalyst = 0.25; s.inLevel = 0.36;
        s.blown = Blown::Turbo; s.boostBar = 0.95; s.spool = 0.75; s.bov = Valve::BlowOff; s.whistle = 1.15;
        s.mass = 1740; s.vmax = 315; s.gears = 6; s.spread = 5.1; s.shiftTime = 0.08; s.grip = 1.15; s.gearWhine = 0.25;
    });

    // ---- Supra ----
    add("Supra Mk3 7M", "1986 A70, 3.0 L long-stroke turbo six", [](EngineSpec& s) {
        s.startFlare = 0.4; s.cyl = layout(even(6), {0}, {0.40, 0.44, 0.38, 0.46, 0.42, 0.48});
        s.litres = 2.954; s.boreStroke = 0.912; s.compression = 8.4; s.idle = 750; s.redline = 6500; s.inertia = 0.22;
        s.burnVar = 0.04; s.breath = 0.74; s.headerDia = 0.040;
        s.exhaust = {{0.20, 0.055, 3200, 0.82}, {2.0, 0.063, 5200, 0.96}, {0.55, 0.180, 2100, 0.92}, {0.45, 0.060, 6200, 0.96}};
        s.steep = 0.9; s.crackle = 0.3; s.blown = Blown::Turbo; s.boostBar = 0.50; s.spool = 1.1; s.bov = Valve::BlowOff; s.whistle = 0.9;
        s.inLevel = 0.36; s.mass = 1550; s.vmax = 235; s.gears = 5; s.spread = 4.3; s.shiftTime = 0.25; s.grip = 0.82;
    });
    add("Supra Mk4 2JZ", "1993 A80, 3.0 L sequential twin-turbo legend", [](EngineSpec& s) {
        s.startFlare = 0.45; s.cyl = layout(even(6), {0}, {0.36, 0.40, 0.38, 0.42, 0.37, 0.41});
        s.litres = 2.997; s.boreStroke = 1.0; s.compression = 8.5; s.idle = 750; s.redline = 7000; s.inertia = 0.20;
        s.breath = 0.8; s.evo = 124; s.evc = 377; s.ivo = 345; s.ivc = 592; s.headerDia = 0.043;
        s.exhaust = {{0.18, 0.055, 3600, 0.83}, {1.9, 0.080, 6800, 0.97}, {0.50, 0.175, 2700, 0.94}, {0.55, 0.095, 7600, 0.97}};
        s.steep = 1.05; s.crackle = 0.55; s.exNoise = 1.1;
        s.blown = Blown::Turbo; s.boostBar = 0.85; s.spool = 1.05; s.bov = Valve::Flutter; s.whistle = 1.35;
        s.inLevel = 0.42; s.mass = 1570; s.vmax = 270; s.gears = 6; s.spread = 4.9; s.shiftTime = 0.20; s.grip = 0.92;
    });
    add("GR Supra B58", "2019 A90, 3.0 L turbo six, crackle and 8 gears", [](EngineSpec& s) {
        s.startFlare = 0.8; s.cyl = layout(even(6), {0}, {0.20, 0.23, 0.21, 0.24, 0.22, 0.25});
        s.litres = 2.998; s.boreStroke = 0.867; s.compression = 10.2; s.idle = 700; s.redline = 7000; s.inertia = 0.17;
        s.breath = 1.05; s.headerDia = 0.040;
        s.exhaust = {{0.15, 0.060, 3800, 0.84}, {2.1, 0.080, 6200, 0.97}, {0.50, 0.200, 2500, 0.93}, {0.40, 0.080, 7200, 0.97}};
        s.steep = 1.1; s.crackle = 0.9; s.catalyst = 0.15; s.blown = Blown::Turbo; s.boostBar = 1.0; s.spool = 0.55; s.bov = Valve::BlowOff; s.whistle = 0.8;
        s.inLevel = 0.34; s.mass = 1540; s.vmax = 270; s.gears = 8; s.spread = 7.8; s.shiftTime = 0.09; s.grip = 1.0;
    });

    // ---- Toyota ----
    add("AE86 4A-GE", "1.6 L twin-cam, light, keen, straight off the touge", [](EngineSpec& s) {
        s.cyl = layout(even(4), {0}, {0.55, 0.60, 0.58, 0.62});
        s.litres = 1.587; s.boreStroke = 1.052; s.compression = 9.4; s.idle = 850; s.redline = 7700; s.inertia = 0.085;
        s.evo = 122; s.evc = 380; s.ivo = 341; s.ivc = 598; s.burnVar = 0.05; s.breath = 1.3; s.headerDia = 0.038;
        s.exhaust = {{0.65, 0.050, 9000, 0.98}, {1.5, 0.054, 7500, 0.97}, {0.40, 0.125, 3200, 0.94}, {0.45, 0.060, 8000, 0.97}};
        s.steep = 1.15; s.crackle = 0.5; s.runnerLen = 0.26; s.inLevel = 0.55; s.mechLevel = 0.24;
        s.mass = 940; s.vmax = 195; s.gears = 5; s.spread = 4.2; s.shiftTime = 0.18; s.grip = 0.75;
    });
    add("Chaser 1JZ", "2.5 L turbo six, the drift car howl", [](EngineSpec& s) {
        s.startFlare = 0.5; s.cyl = layout(even(6), {0}, {0.38, 0.45, 0.40, 0.47, 0.42, 0.44});
        s.litres = 2.492; s.boreStroke = 1.203; s.compression = 8.7; s.idle = 800; s.redline = 7400; s.inertia = 0.16;
        s.breath = 0.76; s.evo = 122; s.evc = 380; s.ivo = 342; s.ivc = 596; s.headerDia = 0.042;
        s.exhaust = {{0.18, 0.055, 4200, 0.85}, {2.0, 0.083, 8500, 0.98}, {0.45, 0.130, 5000, 0.96}, {0.40, 0.095, 9000, 0.98}};
        s.steep = 1.25; s.crackle = 0.8; s.exNoise = 1.2;
        s.blown = Blown::Turbo; s.boostBar = 0.90; s.spool = 1.05; s.bov = Valve::Flutter; s.whistle = 1.2;
        s.inLevel = 0.42; s.mass = 1480; s.vmax = 250; s.gears = 5; s.spread = 3.9; s.shiftTime = 0.20; s.grip = 0.85;
    });
    add("Celica 3S-GTE", "GT-Four rally car, 2.0 L turbo four, bangs", [](EngineSpec& s) {
        s.startFlare = 0.5; s.cyl = layout(even(4), {0}, {0.36, 0.42, 0.39, 0.45});
        s.litres = 1.998; s.boreStroke = 1.0; s.compression = 8.5; s.idle = 900; s.redline = 7300; s.inertia = 0.125;
        s.breath = 0.82; s.burnVar = 0.05; s.headerDia = 0.042;
        s.exhaust = {{0.16, 0.055, 4500, 0.85}, {1.8, 0.076, 8500, 0.98}, {0.45, 0.120, 5000, 0.96}, {0.35, 0.080, 9000, 0.98}};
        s.steep = 1.2; s.crackle = 0.95; s.exNoise = 1.15;
        s.blown = Blown::Turbo; s.boostBar = 1.05; s.spool = 0.95; s.bov = Valve::Flutter; s.whistle = 1.15;
        s.inLevel = 0.42; s.gearWhine = 0.3; s.mass = 1390; s.vmax = 245; s.gears = 5; s.spread = 4.1; s.shiftTime = 0.18; s.grip = 1.05; s.squeal = 0.6;
    });
    add("GR Yaris G16E", "1.6 L turbo triple, small and very angry", [](EngineSpec& s) {
        s.startFlare = 0.6; s.cyl = layout(even(3), {0}, {0.22, 0.26, 0.24});
        s.litres = 1.618; s.boreStroke = 0.975; s.compression = 10.5; s.idle = 850; s.redline = 7200; s.inertia = 0.105;
        s.breath = 0.93; s.headerDia = 0.042;
        s.exhaust = {{0.15, 0.055, 4000, 0.85}, {1.9, 0.070, 6800, 0.97}, {0.45, 0.165, 2800, 0.94}, {0.40, 0.075, 7600, 0.97}};
        s.steep = 1.15; s.crackle = 0.6; s.catalyst = 0.15; s.blown = Blown::Turbo; s.boostBar = 1.50; s.spool = 0.65; s.bov = Valve::BlowOff; s.whistle = 1.0;
        s.inLevel = 0.40; s.mass = 1280; s.vmax = 230; s.gears = 6; s.spread = 4.4; s.shiftTime = 0.16; s.grip = 1.10;
    });
    add("Lexus LFA 1LR", "Toyota's 4.8 L V10, tuned with Yamaha, 9,000 rpm", [](EngineSpec& s) {
        s.startFast = 350; s.startFlare = 1.5; s.startBypass = 0.4; s.startLoud = 2.8;
        s.cyl = layout(even(10), {0, 1}, {0.560, 0.564, 0.568, 0.558, 0.566, 0.562, 0.559, 0.570, 0.565, 0.561});
        s.litres = 4.805; s.boreStroke = 1.114; s.compression = 12.0; s.idle = 900; s.redline = 9300; s.inertia = 0.13;
        s.breath = 1.35; s.evo = 122; s.evc = 380; s.ivo = 341; s.ivc = 600; s.headerDia = 0.042;
        s.exhaust = {{0.75, 0.060, 11000, 0.98}, {0.60, 0.110, 6000, 0.96}, {0.50, 0.055, 11500, 0.98}};
        s.crossAfter = 0; s.crossMix = 0.5; s.steep = 1.15; s.crackle = 0.5; s.runnerLen = 0.22; s.inLevel = 0.52;
        s.mass = 1480; s.vmax = 325; s.gears = 6; s.spread = 4.0; s.shiftTime = 0.09; s.grip = 1.05;
    });
}
