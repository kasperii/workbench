// A placeholder house for the Blueprint design, and the rooms a light can be put in.
// Drawing units: each floor is 950 × 500. Boxes are [x, y, width, height], where a room's lamps go.
// To draw another house, change the paths and boxes; nothing else depends on them.

const UP = 267; // the loft sits above the upper floor in the same drawing

export const FLOORS = {
  ground: {
    size: [950, 500],
    walls: 'M0 0H950V500H0Z M290 0V197H0 M0 308H225 M265 308H950 M268 308V500 M300 308V500 M590 308V500 M608 308V500',
    windows: [[85, 0, 62, 0], [950, 172, 0, 70], [0, 370, 0, 47], [54, 500, 78, 0], [398, 500, 74, 0], [722, 500, 87, 0]],
    thin: 'M307 37L357 70M350 12L384 50M297 80L355 98M297 128H372M297 164H384M297 188H392'
      + 'M10 212q22-9 44 0t44 0 44 0 44 0 44 0'
      + 'M420 45q20-16 40 0t40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0'
      + 'M268 350H175V450H268M590 350H497V450H590M950 350H790V450H950',
    rooms: {
      bath: ['Bathroom', [10, 5, 275, 187]],
      hall: ['Hall', [410, 85, 530, 200]],
      bed2: ['Bedroom 2', [5, 325, 165, 165]],
      bed3: ['Bedroom 3', [308, 325, 185, 165]],
      bed4: ['Bedroom 4', [614, 325, 172, 165]],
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
      + `M570 ${UP + 300}H780V${UP + 355}H570ZM640 ${UP + 310}V${UP + 355}M710 ${UP + 310}V${UP + 355}M575 ${UP + 498}V${UP + 452}H775V${UP + 498}`
      + 'M800 14H935V82H800ZM905 14V82',
    rooms: {
      kitchen: ['Kitchen', [52, UP + 60, 185, 180]],
      dining: ['Dining', [30, UP + 325, 200, 165]],
      living: ['Living room', [775, UP + 312, 172, 180]],
      bath: ['Bathroom', [595, UP + 5, 170, 178]],
      bed1: ['Bedroom 1', [773, UP + 5, 174, 285]],
      loft: ['Loft', [770, 98, 163, 135]],
      stairs: ['Stairs', [412, UP + 70, 170, 200]],
    },
  },
  small: { rooms: {} },
  spa: { rooms: { sauna: ['Sauna'], tub: ['Hot tub'] } },
};

/** Where a light with no recognisable room goes. */
const REST = { ground: 'hall', up: 'stairs', spa: 'tub' };

const NAMES = {
  kitchen: /kitchen|kök/, dining: /dining|matsal|matbord/, living: /living|vardagsrum|soffa|sofa/, loft: /loft/,
  bed1: /(bedroom|sovrum) ?1\b/, bed2: /(bedroom|sovrum) ?2\b/, bed3: /(bedroom|sovrum) ?3\b/, bed4: /(bedroom|sovrum) ?4\b/,
  bath: /bathroom|badrum|toilet|toalett|\bwc\b/, stairs: /stair|trapp|landing/, hall: /hall|entr/,
  sauna: /sauna|bastu/, tub: /./,
};
const matches = (zone, text) => Object.keys(FLOORS[zone].rooms).find((r) => NAMES[r].test(text));
export const roomIn = (zone, text) => matches(zone, text) || REST[zone] || '';

/** Which floor a room name points to, when Home Assistant does not say. */
export const floorOf = (text) => ['ground', 'up'].find((z) => {
  const r = matches(z, text);
  return r && (r !== 'bath' || z === 'ground');
});
