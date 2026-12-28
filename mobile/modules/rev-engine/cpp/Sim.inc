// Include after defining SIM_SPACE and SIM_NAME. The simulation keeps its state in globals, so each copy gets a namespace.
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
#if defined(__SSE2__)
#include <xmmintrin.h>
#endif
#include "Sim.hpp"
#define API(name)
namespace SIM_SPACE {
#include "sim/bridge.cpp"
}
using namespace SIM_SPACE;
const Sim SIM_NAME = {flushDenormals, fo_init, fo_info, fo_base, fo_set, fo_cyl, fo_morph, fo_build, fo_gain, fo_gains, fo_start, fo_power, fo_cold,
                      fo_pedals, fo_opts, fo_shift, fo_gear, fo_neutral, fo_fire, fo_mic, fo_carry, fo_pcm, fo_tel, fo_render};
