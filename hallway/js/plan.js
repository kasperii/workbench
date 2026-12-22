// A placeholder house for the Blueprint design, and the rooms a light can be put in.
// Drawing units: each floor is 950 × 500. Boxes are [x, y, width, height], where a room's lamps go.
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
    walls: `M0 ${UP}H950V${UP + 500}H0Z M590 ${UP}V${UP + 125} M590 ${UP + 187}H770 M768 ${UP}V${UP + 295}H905`
      + ` M303 ${UP}V${UP + 170}H408V${UP + 85} M598 0H935V237H768V70H598Z`,
    windows: [[460, UP, 90, 0], [0, UP + 45, 0, 72], [0, UP + 300, 0, 155], [950, UP + 335, 0, 60], [31, UP + 500, 135, 0], [422, UP + 500, 124, 0], [810, UP + 500, 94, 0]],
    thin: `M304 ${UP + 35}L372 ${UP + 85}M329 ${UP}L375 ${UP + 65}M375 ${UP}L392 ${UP + 62}M408 ${UP}V${UP + 55}M440 ${UP}V${UP + 58}M303 ${UP + 101}L382 ${UP + 119}M303 ${UP + 146}H408`
      + `M0 ${UP + 40}H237V${UP + 138}H280M0 ${UP + 155}H45V${UP + 250}M0 ${UP + 250}H133V${UP + 308}H0`
      + `M217 ${UP + 248}H358M235 ${UP + 248}V${UP + 337}H340V${UP + 248}`
      // A square dining table; two sofas facing each other over a small table.
      + `M45 ${UP + 325}H195V${UP + 485}H45Z`
      + `M560 ${UP + 305}H770V${UP + 352}H560ZM560 ${UP + 316}H770M630 ${UP + 316}V${UP + 352}M700 ${UP + 316}V${UP + 352}`
      + `M595 ${UP + 446}H735V${UP + 493}H595ZM595 ${UP + 482}H735M665 ${UP + 446}V${UP + 482}`
      + `M637 ${UP + 371}H693V${UP + 427}H637Z`
      + bed(950, UP + 12) + bed(935, 3),
    rooms: {
      kitchen: ['Kitchen', [52, UP + 60, 185, 180]],
      dining: ['Dining', [45, UP + 325, 150, 160]],
      living: ['Living room', [775, UP + 312, 172, 180]],
      bath: ['Bathroom', [595, UP + 5, 170, 178]],
      bed1: ['Bedroom 1', [773, UP + 118, 174, 170]],
      loft: ['Loft', [770, 95, 163, 129]],
      hall: ['Hall', [412, UP + 70, 175, 190]],
    },
  },
  small: { rooms: {} },
  spa: { rooms: { sauna: ['Sauna'], tub: ['Hot tub'] } },
};

/** Where a light with no recognisable room goes. */
const REST = { ground: 'hall', up: 'hall', spa: 'tub' };

const NAMES = {
  kitchen: /kitchen|kök/, dining: /dining|matsal|matbord/, living: /living|vardagsrum|soffa|sofa/, loft: /loft/,
  bed1: /(bedroom|sovrum) ?1\b/, bed2: /(bedroom|sovrum) ?2\b/, bed3: /(bedroom|sovrum) ?3\b/, bed4: /(bedroom|sovrum) ?4\b/,
  bath: /bathroom|badrum|toilet|toalett|\bwc\b/, hall: /hall|entr|stair|trapp|landing/,
  sauna: /sauna|bastu/, tub: /./,
};
const matches = (zone, text) => Object.keys(FLOORS[zone].rooms).find((r) => NAMES[r].test(text));
export const roomIn = (zone, text) => matches(zone, text) || REST[zone] || '';

/** Which floor a room name points to, when Home Assistant does not say. */
export const floorOf = (text) => ['ground', 'up'].find((z) => {
  const r = matches(z, text);
  return r && (r !== 'bath' || z === 'ground');
});
