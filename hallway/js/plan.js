// A placeholder house for the Blueprint design, and the rooms a light can be put in.
// Drawing units: `size`; each floor of the main house is 950 × 500. Boxes are [x, y, width, height], where a room's lamps go.
// To draw another house, change the paths and boxes; nothing else depends on them.

/** Every bed is the same size, with its head against a wall on the right. */
const bed = (wall, y) => `M${wall} ${y}H${wall - 110}V${y + 98}H${wall}M${wall - 24} ${y}V${y + 98}`;
const UP = 267; // the loft sits above the upper floor in the same drawing

export const FLOORS = {
  ground: {
    size: [950, 500],
    // Gaps in the inner walls are doors.
    walls: 'M0 0H950V500H0Z M290 0V197H236 M184 197H0 M0 308H179 M237 308H355 M408 308H669 M736 308H950 M317 308V500 M633 308V500',
    windows: [[85, 0, 62, 0], [950, 172, 0, 70], [0, 370, 0, 47], [54, 500, 78, 0], [398, 500, 74, 0], [722, 500, 87, 0]],
    thin: 'M408 62H370V191M290 184H370M290 160H370M290 131H370M290 102H370M298 67L370 76M313 4L368 54M361 4L377 54M388 4L399 54'
      + 'M10 212q20-9 40 0t40 0 40 0 40 0'
      + 'M430 45q20-16 40 0t40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0'
      + bed(317, 352) + bed(633, 352) + bed(950, 352),
    rooms: {
      bath: ['Bathroom', [10, 5, 275, 187]],
      hall: ['Hall', [430, 85, 500, 200]],
      bed2: ['Bedroom 2', [5, 325, 200, 165]],
      bed3: ['Bedroom 3', [322, 325, 200, 165]],
      bed4: ['Bedroom 4', [638, 325, 200, 165]],
    },
  },
  up: {
    size: [950, 500 + UP],
    walls: `M0 ${UP}H950V${UP + 500}H0Z M590 ${UP}V${UP + 187}H650 M705 ${UP + 187}H768 M768 ${UP}V${UP + 212} M768 ${UP + 268}V${UP + 295}H950`
      + ` M303 ${UP}V${UP + 170}H408V${UP + 85} M598 0H935V237H768V70H598Z`,
    windows: [[460, UP, 90, 0], [0, UP + 45, 0, 72], [0, UP + 300, 0, 155], [950, UP + 335, 0, 60], [31, UP + 500, 135, 0], [422, UP + 500, 124, 0], [810, UP + 500, 94, 0]],
    thin: `M304 ${UP + 35}L372 ${UP + 85}M329 ${UP}L375 ${UP + 65}M375 ${UP}L392 ${UP + 62}M408 ${UP}V${UP + 55}M440 ${UP}V${UP + 58}M303 ${UP + 101}L382 ${UP + 119}M303 ${UP + 146}H408`
      + `M0 ${UP + 40}H237V${UP + 138}H280M0 ${UP + 152}H45V${UP + 216}H0M0 ${UP + 250}H133V${UP + 308}H0`
      + `M285 ${UP + 248}H426M303 ${UP + 248}V${UP + 337}H408V${UP + 248}`
      // A square dining table; two sofas facing each other over a small table.
      + `M35 ${UP + 345}H147V${UP + 447}H35Z`
      + `M535 ${UP + 305}H745V${UP + 352}H535ZM535 ${UP + 316}H745M605 ${UP + 316}V${UP + 352}M675 ${UP + 316}V${UP + 352}`
      + `M570 ${UP + 446}H710V${UP + 493}H570ZM570 ${UP + 482}H710M640 ${UP + 446}V${UP + 482}`
      + `M612 ${UP + 373}H668V${UP + 425}H612Z`
      + `M810 ${UP}V${UP + 122}H908V${UP}M810 ${UP + 26}H908` + bed(935, 3),
    rooms: {
      kitchen: ['Kitchen', [52, UP + 60, 185, 180]],
      dining: ['Dining', [155, UP + 335, 150, 150]],
      living: ['Living room', [750, UP + 312, 198, 180]],
      bath: ['Bathroom', [595, UP + 5, 170, 178]],
      bed1: ['Bedroom 1', [773, UP + 126, 174, 165]],
      loft: ['Loft', [770, 95, 163, 129]],
      hall: ['Hall', [412, UP + 70, 175, 190]],
    },
  },
  small: {
    size: [930, 970],
    walls: 'M445 130H930V970H175V455H245 M375 455H445V130 M445 455H930',
    windows: [],
    // The deck around it with its steps, and a bed in each room.
    thin: 'M445 0H0V830H175M445 0H930V130M0 530H175M0 580H175M0 630H175M0 680H175M0 730H175M0 780H175'
      + 'M930 610H485V900H930M905 670H820V860H905ZM905 170H795V390H905Z',
    rooms: {
      deck: ['Deck', [5, 25, 435, 430]],
      alcove: ['Bedroom', [450, 130, 340, 325]],
      room: ['Room', [180, 465, 300, 500]],
    },
  },
  small2: {
    size: [600, 280],
    walls: 'M0 0H600V280H210 M120 280H0V0',
    windows: [[600, 90, 0, 90], [60, 0, 110, 0]],
    thin: 'M600 20H400V110H600M560 20V110M0 60H60V220H0',
    rooms: { room: ['Room', [90, 60, 300, 210]] },
  },
  // The hot tub is drawn on its own, so it has no box here.
  spa: {
    size: [670, 950],
    walls: 'M0 0H670V950H0Z M0 320H125 M245 320H670',
    windows: [[0, 155, 0, 80], [0, 635, 0, 255], [80, 950, 220, 0]],
    thin: 'M0 35H395M0 70H395M0 105H395M395 0V180H445V0M540 0V35M500 75a40 40 0 1 0 80 0a40 40 0 1 0-80 0'
      + 'M0 405H100V515H0M30 460a20 20 0 1 0 40 0a20 20 0 1 0-40 0'
      + 'M365 320V950M426 320V950M487 320V950M548 320V950M609 320V950',
    rooms: { change: ['Changing room', [5, 105, 390, 215]], sauna: ['Sauna', [90, 330, 275, 600]], tub: ['Hot tub'] },
  },
};

FLOORS.out = { rooms: {} };

/** Where a light with no recognisable room goes. */
const REST = { ground: 'hall', up: 'hall', small: 'room', small2: 'room', spa: 'tub' };

const NAMES = {
  kitchen: /kitchen|kök/, dining: /dining|matsal|matbord/, living: /living|vardagsrum|soffa|sofa/, loft: /loft/,
  bed1: /(bedroom|sovrum) ?1\b/, bed2: /(bedroom|sovrum) ?2\b/, bed3: /(bedroom|sovrum) ?3\b/, bed4: /(bedroom|sovrum) ?4\b/,
  bath: /bathroom|badrum|toilet|toalett|\bwc\b/, hall: /hall|entr|stair|trapp|landing/,
  deck: /porch|deck|altan|veranda|terrace|terrass|outside|utomhus/, alcove: /bedroom|sovrum|alcove|alkov/, room: /./,
  change: /changing|shower|omkläd|dusch/, sauna: /sauna|bastu/, tub: /./,
};
const matches = (zone, text) => Object.keys(FLOORS[zone].rooms).find((r) => NAMES[r].test(text));
export const roomIn = (zone, text) => matches(zone, text) || REST[zone] || '';

/** Which floor a room name points to, when Home Assistant does not say. */
export const floorOf = (text) => ['ground', 'up'].find((z) => {
  const r = matches(z, text);
  return r && (r !== 'bath' || z === 'ground');
});
