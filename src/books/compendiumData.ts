export interface CompendiumBook {
  number: number;
  roman: string;
  title: string;
  subtitle: string;
  available: boolean;
  coverImage: string | null;
  coverThumb: string | null;
  spineColor: string;
  spineAccent: string;
  spineTextColor: string;
  summary: string;
}

export interface BirdEntry {
  id: string;
  plateNumber: string;
  commonName: string;
  scientificName: string;
  region: string;
  alcovePosition: string;
  fieldNote: string;
  imageUrl: string;
}

export const COMPENDIUM_BOOKS: CompendiumBook[] = [
  {
    number: 1,
    roman: 'I',
    title: 'The Book of the Tiddly Flying Birds, Part I',
    subtitle: 'Volume I',
    available: true,
    coverImage: '/assets/books/volume-1-cover.webp',
    coverThumb: '/assets/books/volume-1-cover-thumb.webp',
    spineColor: '#9A5B2C',
    spineAccent: '#E2B878',
    spineTextColor: '#FFF9F0',
    summary:
      'Small songbirds, waxbills, weavers, firefinches, and garden passers gathered in the first part of Volume I.',
  },
  {
    number: 2,
    roman: 'I',
    title: 'The Book of the Tiddly Flying Birds, Part II',
    subtitle: 'Volume I',
    available: false,
    coverImage: null,
    coverThumb: null,
    spineColor: '#E4E4E7',
    spineAccent: '#A1A1AA',
    spineTextColor: '#52525B',
    summary: 'Forthcoming volume currently in preparation.',
  },
  {
    number: 3,
    roman: 'II',
    title: 'The Book of the More Corpulent Flying Birds, Part I',
    subtitle: 'Volume II',
    available: false,
    coverImage: null,
    coverThumb: null,
    spineColor: '#D4D4D8',
    spineAccent: '#A1A1AA',
    spineTextColor: '#52525B',
    summary: 'Forthcoming volume currently in preparation.',
  },
  {
    number: 4,
    roman: 'II',
    title: 'The Book of the More Corpulent Flying Birds, Part II',
    subtitle: 'Volume II',
    available: false,
    coverImage: null,
    coverThumb: null,
    spineColor: '#E4E4E7',
    spineAccent: '#A1A1AA',
    spineTextColor: '#52525B',
    summary: 'Forthcoming volume currently in preparation.',
  },
  {
    number: 5,
    roman: 'III',
    title: 'The Book of the Birds of the Rapine & Carrion, Part I',
    subtitle: 'Volume III',
    available: false,
    coverImage: null,
    coverThumb: null,
    spineColor: '#D4D4D8',
    spineAccent: '#A1A1AA',
    spineTextColor: '#52525B',
    summary: 'Forthcoming volume currently in preparation.',
  },
  {
    number: 6,
    roman: 'III',
    title: 'The Book of the Birds of the Rapine & Carrion, Part II',
    subtitle: 'Volume III',
    available: false,
    coverImage: null,
    coverThumb: null,
    spineColor: '#E4E4E7',
    spineAccent: '#A1A1AA',
    spineTextColor: '#52525B',
    summary: 'Forthcoming volume currently in preparation.',
  },
];

export const BOOK_ONE_BIRDS: BirdEntry[] = [
  {
    id: 'bird-1-laughing-dove',
    plateNumber: 'Plate I',
    commonName: 'The Laughing Dove',
    scientificName: 'Spilopelia senegalensis',
    region: 'Towns, courtyards, and open acacia farmlands across Nigeria',
    alcovePosition: 'Upper Wall · Fourth Niche',
    fieldNote:
      'A gentle sandy-rose dove with warm vinous breast plumage, a speckled russet collar, slate-tinged wings, and crisp white tail margins.',
    imageUrl: '/assets/books/laughing-dove-tile.webp',
  },
  {
    id: 'bird-2-rock-firefinch',
    plateNumber: 'Plate II',
    commonName: 'The Rock Firefinch',
    scientificName: 'Lagonosticta sanguinodorsalis',
    region: 'Granite inselbergs and rocky outcrops of central Nigeria',
    alcovePosition: 'Upper Wall · First Niche',
    fieldNote:
      'Deep crimson-russet finch endemic to Nigeria’s northern plateau boulders, marked by a slate-blue bill and rich wine-red flanks.',
    imageUrl: '/assets/books/rock-firefinch-tile.webp',
  },
  {
    id: 'bird-3-jos-plateau-indigobird',
    plateNumber: 'Plate III',
    commonName: 'The Jos Plateau Indigobird',
    scientificName: 'Vidua maryae',
    region: 'Rocky highland grasslands surrounding the Jos Plateau',
    alcovePosition: 'Courtyard Specimen · Rocky Verge',
    fieldNote:
      'Glossy steel-blue and black breeding plumage with a pale pinkish-white bill and warm brown flight edges, closely bound to upland savannah ridges and its Rock Firefinch host.',
    imageUrl: '/assets/books/jos-plateau-indigobird-tile.webp',
  },
  {
    id: 'bird-4-african-thrush',
    plateNumber: 'Plate IV',
    commonName: 'The African Thrush',
    scientificName: 'Turdus pelios',
    region: 'Wooded compounds, riverine thickets, and forest clearings',
    alcovePosition: 'Lower Wall · Central Niche',
    fieldNote:
      'Warm olive-brown thrush with an amber-yellow bill, pale streaked throat, and bright rufous flanks ringing clear dawn melodies.',
    imageUrl: '/assets/books/african-thrush-tile.webp',
  },
  {
    id: 'bird-5-anambra-waxbill',
    plateNumber: 'Plate V',
    commonName: 'The Anambra Waxbill',
    scientificName: 'Estrilda poliopareia',
    region: 'Alluvial grasslands and marsh edges along the lower Niger and Anambra basins',
    alcovePosition: 'Upper Wall · Ivy Pier',
    fieldNote:
      'Delicate Nigerian riverine endemic wearing pale fawn plumage, a vivid scarlet rump, and fine dusky barring along the flanks.',
    imageUrl: '/assets/books/volume-1-bird-2.webp',
  },
  {
    id: 'bird-6-ibadan-malimbe',
    plateNumber: 'Plate VI',
    commonName: 'The Ibadan Malimbe',
    scientificName: 'Malimbus ibadanensis',
    region: 'Lowland forest edges and wooded patches in southwestern Nigeria',
    alcovePosition: 'Woodland Alcove Study',
    fieldNote:
      'Rare forest weaver restricted to western Nigeria, striking in glossy ebony plumage crowned with a saturated crimson hood and breast.',
    imageUrl: '/assets/books/volume-1-bird-1.webp',
  },
  {
    id: 'bird-7-yellow-fronted-canary',
    plateNumber: 'Plate VII',
    commonName: 'The Yellow-fronted Canary',
    scientificName: 'Crithagra mozambica',
    region: 'Orchard bush, savannah edges, and sunny parkland statewide',
    alcovePosition: 'Upper Wall · Fifth Niche',
    fieldNote:
      'Vivid saffron-yellow songbird with clean olive back, golden supercilium, and crisp dark facial markings caught square in warm light.',
    imageUrl: '/assets/books/volume-1-bird-4.webp',
  },
  {
    id: 'bird-8-african-pied-wagtail',
    plateNumber: 'Plate VIII',
    commonName: 'The African Pied Wagtail',
    scientificName: 'Motacilla aguimp',
    region: 'Stream banks, courtyard roofs, and stony river shallows across Nigeria',
    alcovePosition: 'Lower Wall · Courtyard Ledge',
    fieldNote:
      'Crisp black-and-white passerine with a bold white throat band and long bobbing tail pacing along sunlit ledges and water edges.',
    imageUrl: '/assets/books/volume-1-bird-5.webp',
  },
  {
    id: 'bird-9-red-cheeked-cordonbleu',
    plateNumber: 'Plate IX',
    commonName: 'The Red-Cheeked Cordonbleu',
    scientificName: 'Uraeginthus bengalus',
    region: 'Dry savannah scrub, acacia groves, and compound borders',
    alcovePosition: 'Lower Wall · Fifth Niche',
    fieldNote:
      'Powdery turquoise breast and tail paired with warm earth-brown upperparts and a bright crimson cheek patch flashing in flight.',
    imageUrl: '/assets/books/volume-1-bird-7.webp',
  },
  {
    id: 'bird-10-bronze-mannikin',
    plateNumber: 'Plate X',
    commonName: 'The Bronze Mannikin',
    scientificName: 'Spermestes cucullata',
    region: 'Grassy verges, gardens, and cultivated clearings throughout Nigeria',
    alcovePosition: 'Lower Wall · Second Niche',
    fieldNote:
      'Petite gregarious finch with a bronzed blackish hood, neat dark shoulder patches, and crisp barred flanks perched along grass stalks.',
    imageUrl: '/assets/books/volume-1-bird-5.webp',
  },
  {
    id: 'bird-11-common-bulbul',
    plateNumber: 'Plate XI',
    commonName: 'The Common Bulbul',
    scientificName: 'Pycnonotus barbatus',
    region: 'Ubiquitous across Nigerian gardens, woodlands, and fruiting trees',
    alcovePosition: 'Shaded Courtyard Study',
    fieldNote:
      'Expressive dark-crowned passerine with earth-brown plumage, upright crest silhouette, and bright, restless calls throughout the day.',
    imageUrl: '/assets/books/volume-1-bird-6.webp',
  },
];

export interface SliderDirectionState {
  hasLeft: boolean;
  hasRight: boolean;
  prevBookNumber: number | null;
  nextBookNumber: number | null;
  pulseDirection: 'left' | 'right' | 'both' | null;
}

/**
 * Computes which directional arrows should appear on the left and right edges
 * of the open cover slider given the currently focused book number (1..6).
 */
export function getSliderDirectionState(
  activeBookNumber: number | null,
  totalBooks = COMPENDIUM_BOOKS.length
): SliderDirectionState {
  if (activeBookNumber === null || activeBookNumber < 1 || activeBookNumber > totalBooks) {
    return {
      hasLeft: false,
      hasRight: false,
      prevBookNumber: null,
      nextBookNumber: null,
      pulseDirection: null,
    };
  }

  const hasLeft = activeBookNumber > 1;
  const hasRight = activeBookNumber < totalBooks;

  return {
    hasLeft,
    hasRight,
    prevBookNumber: hasLeft ? activeBookNumber - 1 : null,
    nextBookNumber: hasRight ? activeBookNumber + 1 : null,
    pulseDirection: hasLeft && hasRight ? 'both' : hasRight ? 'right' : hasLeft ? 'left' : null,
  };
}

export function stepBookSlider(
  currentBookNumber: number,
  delta: -1 | 1,
  totalBooks = COMPENDIUM_BOOKS.length
): number {
  const next = currentBookNumber + delta;
  return Math.max(1, Math.min(totalBooks, next));
}

export function isBookAccessible(
  bookNumber: number,
  books: CompendiumBook[] = COMPENDIUM_BOOKS
): boolean {
  const match = books.find((b) => b.number === bookNumber);
  return Boolean(match?.available);
}
