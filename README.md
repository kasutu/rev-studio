# Rev Studio

A sandbox engine sound studio for your phone. Pick one of 42 engines, press the gas and hear it, live. Every sound is
simulated in the browser; there are no recordings.

## Run it

Needs Node 20 or newer. There is nothing to install.

    npm start

Then open http://localhost:3000. Set `PORT` to use another port.

## Deploy to Railway

1. In Railway: New Project, then Deploy from GitHub repo, and choose this one.
2. When it is up: Settings, Networking, Generate Domain.

Railway runs `npm start` by itself. No variables are needed.

## Change it

- `public/index.html`: the dash, the controls and the tuning panel
- `engine/bridge.cpp`: the pedals, gearbox, idle and loudness
- `engine/cars.hpp`: the added Nissan and Toyota engines
- `engine/firing-order.cpp`: the simulator, unmodified

After changing anything in `engine/`, run `engine/build.sh` to rebuild `public/engine.js` and the two lighter engines for slow devices. It needs
[Emscripten](https://emscripten.org).

## Phone app

`mobile/` is the iPhone and Android version, with the simulator built in as native code. See its README.

## Credit

The simulator is [Firing Order](https://github.com/Meenic/firing-order) by Meenic, MIT licence.
