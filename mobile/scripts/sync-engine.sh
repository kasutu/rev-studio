#!/bin/sh
# Copies the simulation from ../engine into the app's native module. Run after changing anything in ../engine.
set -e
cd "$(dirname "$0")/../.."
cp engine/firing-order.cpp engine/bridge.cpp engine/cars.hpp mobile/modules/rev-engine/cpp/sim/
