// What the app calls each engine. Car and maker names are trademarks, and app stores can turn down a paid app that uses them,
// so the store version goes by engine code and layout. Set REAL_NAMES to true to show the web studio's names instead.
export const REAL_NAMES = false;

type Entry = [internal: string, name: string, badge: string, blurb: string];
export const GROUPS: [title: string, short: string, engines: Entry[]][] = [
  ['Japanese legends', 'JDM', [
    ['Supra Mk4 2JZ', '2JZ Straight-six', 'I6', '3.0 L sequential twin-turbo legend, flutters on lift'],
    ['GT-R R34 RB26', 'RB26 Straight-six, 1999', 'I6', '2.6 L, quick ball-bearing turbos, flutter, 6-speed'],
    ['GT-R R33 RB26', 'RB26 Straight-six, 1995', 'I6', '2.6 L twin-turbo, smoother, taller geared'],
    ['GT-R R32 RB26', 'RB26 Straight-six, 1989', 'I6', '2.6 L twin-turbo, raw and light'],
    ['GT-R R35 VR38', 'VR38 V6', 'V6', '3.8 L twin-turbo, dual-clutch launch monster'],
    ['Skyline GT-R S20', 'S20 Straight-six', 'I6', '1969, 2.0 L twin-cam, triple carbs'],
    ['Lexus LFA 1LR', '1LR V10', 'V10', '4.8 L, 9,000 rpm, tuned like an instrument'],
    ['Supra Mk3 7M', '7M Straight-six', 'I6', '1986, 3.0 L long-stroke turbo'],
    ['Chaser 1JZ', '1JZ Straight-six', 'I6', '2.5 L turbo, the drift car howl'],
    ['GR Supra B58', 'B58 Straight-six', 'I6', '3.0 L turbo, crackle and 8 gears'],
    ['AE86 4A-GE', '4A-GE Twin-cam', 'I4', '1.6 L, light, keen, straight off the mountain'],
    ['Celica 3S-GTE', '3S-GTE Rally Four', 'I4', '2.0 L turbo, bangs on lift'],
    ['GR Yaris G16E', 'G16E Turbo Triple', 'I3', '1.6 L, small and very angry']]],
  ['V engines', 'V', [
    ['Muscle V8', 'Muscle V8', 'V8', '6.2 L cross-plane, X-pipe, street mufflers'],
    ['Supercharged V8', 'Supercharged V8', 'V8', '6.6 L drag car, open headers, big blower'],
    ['Flat-plane V8', 'Flat-plane V8', 'V8', '4.5 L exotic, 9,000 rpm scream'],
    ['VQ35 Trumpet V6', 'VQ35 Trumpet V6', 'V6', '3.5 L, test pipes, Y-pipe, straight-piped'],
    ['Exotic V10', 'Exotic V10', 'V10', '5.2 L, even-firing, two five-cylinder banks'],
    ['Grand Prix V10', 'Grand Prix V10', 'V10', '3.0 L race engine, 18,500 rpm'],
    ['Grand Tourer V12', 'Grand Tourer V12', 'V12', '6.5 L, silky, six cylinders per side'],
    ['Cosworth GMA V12', 'Hypercar V12', 'V12', '4.0 L, 12,100 rpm, nothing revs like it']]],
  ['Fours, fives and sixes', 'Straight and flat', [
    ['Air-cooled Flat-six', 'Air-cooled Flat-six', 'F6', '3.6 L sports car, raspy, fan and valve clatter'],
    ['Turbo Straight-six', 'Big-turbo Straight-six', 'I6', '3.0 L, one large turbo, blow-off valve'],
    ['Rally Five-cylinder', 'Rally Five-cylinder', 'I5', '2.2 L turbo, offbeat warble, flutter, bangs'],
    ['Hot Hatch Four', 'Hot Hatch Four', 'I4', '2.0 L naturally aspirated, 8,400 rpm'],
    ['Boxer Four Turbo', 'Boxer Four Turbo', 'F4', '2.5 L, unequal headers, that off-beat rumble'],
    ['2.0 TSI EA888', 'Turbo Hatch Four', 'I4', '2.0 L, quick spool, dual-clutch'],
    ['1.9 TDI', 'Turbo Diesel Four', 'I4', '1.9 L pump-injector, clatter and early boost'],
    ['VW Type 1 Flat-four', 'Air-cooled Flat-four', 'F4', '1.6 L camper van engine, putters and clatters'],
    ['2 AM Fart Can Civic', '2 AM Fart Can', 'I4', '1.6 L, cat-delete, 4-inch coffee can exhaust']]],
  ['Bikes', 'Bikes', [
    ['Superbike Four', 'Superbike Four', 'I4', '1.0 L, 14,000 rpm, race can'],
    ['Street Triple', 'Naked Triple', 'I3', '765 cc, growl low down, howl up top'],
    ['Ducati Monster 900', 'Dry-clutch L-twin', 'V2', '904 cc, clutch rattle and all'],
    ['KTM 790 Duke', 'Offset Parallel Twin', 'I2', '799 cc, 75 degree crank, uneven beat'],
    ['Cruiser V-twin', 'Cruiser V-twin', 'V2', '1.8 L, 45 degree, potato-potato'],
    ['Two-stroke Dirt Bike', 'Two-stroke Dirt Bike', '1', '200 cc single with an expansion chamber']]],
  ['Rotaries and oddballs', 'Rotary and odd', [
    ['Twin-rotor Rotary', 'Twin-rotor Rotary', 'R2', '1.3 L peripheral port, brapping idle'],
    ['4-Rotor Wankel', 'Four-rotor Rotary', 'R4', '2.6 L peripheral port, 9,500 rpm endurance scream'],
    ['Fart Engine', 'Fart Engine', '1', '100 cc natural gas single, one loose valve, no muffler']]],
  ['Heavy and airborne', 'Heavy', [
    ['Semi-truck Diesel', 'Semi-truck Diesel', 'I6', '13 L turbo, clatter and whistle'],
    ['Radial Aircraft', 'Radial Aircraft', '9', '30 L nine-cylinder and a big propeller'],
    ['Fighter-plane V12', 'Fighter-plane V12', 'V12', '27 L supercharged, twelve open stub exhausts']]]];

const all = new Map(GROUPS.flatMap(g => g[2]).map(e => [e[0], e]));
export const nameOf = (internal: string) => REAL_NAMES ? internal : all.get(internal)?.[1] ?? internal;
export const badgeOf = (internal: string) => all.get(internal)?.[2] ?? '';
