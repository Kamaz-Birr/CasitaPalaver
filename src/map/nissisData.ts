export type RegionCategory =
  | 'Highland'
  | 'Woodland'
  | 'Settlement'
  | 'Water'
  | 'Desert'
  | 'Plain'
  | 'Threshold';

export type MapSymbol =
  | 'none'
  | 'square'
  | 'hourglass'
  | 'ring'
  | 'crosshatch'
  | 'arrow-east'
  | 'arrow-south';

export interface Territory {
  id: string;
  name: string;
  gridRef: string;
  sector: 'North' | 'Central' | 'East' | 'West' | 'South';
  category: RegionCategory;
  symbol: MapSymbol;
  /** Grid coordinate u in [0, 8] (columns 1..8) */
  u: number;
  /** Grid coordinate v in [0, 6] (rows A..F) */
  v: number;
  /** Camera dive offset (azimuthal approach in world units) */
  cameraOffset: { dx: number; dy: number; dz: number };
  /** Whether this territory is a primary chapter in the bottom journey rail */
  journeyOrder?: number;
  subtitle: string;
  elevationLabel: string;
  climateNote: string;
  chronicle: string[];
  fieldNote: string;
  neighbors: string[];
}

export const NISSIS_TERRITORIES: Territory[] = [
  {
    id: 'eglantine-country',
    name: 'Eglantine Country',
    gridRef: 'A2–A4',
    sector: 'North',
    category: 'Plain',
    symbol: 'none',
    u: 2.75,
    v: 0.38,
    cameraOffset: { dx: 1.5, dy: 7.2, dz: 10.5 },
    journeyOrder: 1,
    subtitle: 'Northern Chalk Downs & Wild Rose Borderland',
    elevationLabel: '140m Chalk Uplands',
    climateNote: 'Brisk northern crosswinds across pale limestone pasture',
    chronicle: [
      "Along the upper rule of Nissis, where the cartographer’s ink thins toward the northern margin, Eglantine Country opens in long terraces of wild briar and dry turf. Lying North of Doussa with many scattered independent nations, it's notable locations in this country are; the Barrow-Downs, within which Melon's Patch is located and the Dark Halls, within which Wulja is located. West of the Eglantine country is the Green Forest.",
      'Travellers entering from the outer folio pass beneath low hedgerows that mark old grazing bounds—neither walled nor wholly untamed, but tended by seasonal palaver between ridge and wood.',
    ],
    fieldNote: 'Known for pale chalk outcrops that catch the first morning wash along the A-row meridian.',
    neighbors: ['greean-forest', 'barrow-downs', 'cragnors-beach'],
  },
  {
    id: 'greean-forest',
    name: 'The Greean Forest',
    gridRef: 'A1–B2',
    sector: 'West',
    category: 'Woodland',
    symbol: 'none',
    u: 1.05,
    v: 1.12,
    cameraOffset: { dx: 4.5, dy: 6.8, dz: 9.8 },
    journeyOrder: 2,
    subtitle: 'Dense Stippled Canopy of the Northwest March',
    elevationLabel: '185m Wooded Crest',
    climateNote: 'Damp moss mist lingering beneath tight cedar and oak crowns',
    chronicle: [
      'Drawn in the heaviest stipple of the entire plate, The Greean Forest anchors the upper-left quadrant with deep, layered timber and mossy ravines.',
      'Beneath its unbroken crown, old charcoal tracks wind between granite boulders before dropping south into the sudden glare of The Stone Desert.'
    ],
    fieldNote: 'Cartographic shading indicates steep western folds sheltered from arid desert gusts.',
    neighbors: ['eglantine-country', 'barrow-downs', 'stone-desert'],
  },
  {
    id: 'barrow-downs',
    name: 'The Barrow-Downs',
    gridRef: 'A3–B3',
    sector: 'North',
    category: 'Highland',
    symbol: 'none',
    u: 2.82,
    v: 0.88,
    cameraOffset: { dx: -2.0, dy: 6.2, dz: 8.8 },
    subtitle: 'Crescent Ridge of Ancient Turf Mounds',
    elevationLabel: '230m Mound Ridge',
    climateNote: 'Clear visibility across the central plateau and Melon’s Patch',
    chronicle: [
      'Sweeping in a quiet arc beneath Eglantine Country, The Barrow-Downs hold grassy tumuli aligned to winter solstices.',
      'Shepherds use the crest as a natural sightline toward Doussa’s watch-square and the distant iron cliffs of Ironi.'
    ],
    fieldNote: 'Curved calligraphy on the plate traces the exact saddle contour between columns 3 and 4.',
    neighbors: ['eglantine-country', 'melons-patch', 'greean-forest'],
  },
  {
    id: 'melons-patch',
    name: "Melon's Patch",
    gridRef: 'B3–B4',
    sector: 'North',
    category: 'Desert',
    symbol: 'hourglass',
    u: 3.15,
    v: 1.18,
    cameraOffset: { dx: 2.2, dy: 5.5, dz: 8.2 },
    subtitle: 'Barren Ash-Crust & Surveyed Waste',
    elevationLabel: '122m Barren Pan',
    climateNote: 'Dry parched air over salt-bleached gravel where nothing takes root',
    chronicle: [
      "An area of barrenness in the Barrow Downs. The soil is rich in nutrients, but no plant or animal life exists on the patch. Plants planted on Melon's patch never germinate despite the rich nutrients in the soil. Plants transplanted onto Melon's patch always wither and die.",
    ],
    fieldNote: 'Despite its ironic name, the patch remains an alkali flat untouched by plough or rain.',
    neighbors: ['barrow-downs', 'doussa', 'dark-halls'],
  },
  {
    id: 'doussa',
    name: 'Doussa',
    gridRef: 'B4',
    sector: 'Central',
    category: 'Settlement',
    symbol: 'square',
    u: 3.35,
    v: 1.72,
    cameraOffset: { dx: -3.2, dy: 5.8, dz: 8.5 },
    journeyOrder: 3,
    subtitle: 'Northern Market Bastion Above the Ironi Rim',
    elevationLabel: '165m Limestone Terrace',
    climateNote: 'Crisp valley drafts rising off the central cliff line',
    chronicle: [
      'An independent mega city-market, all traders from all over the continent come here to trade their wares. It is a thing of honour among merchants to own a home-stall in Doussa. The city is administered by a council of 12 merchants, headed by Atanaidis, known colloquially as the Grand Merchant of Doussa but addressed formally as the Magnate Superior of the Council of Doussa.',
      'Located on the western gate tower of the Iron Colony, Doussa is offered paid protection by the legions of the Iron Colony. In return, the Iron Colony takes 5% of the taxes imposed on all goods traded and stored in Doussa. This has made the Iron Colony very rich.',
      'However, Atanaidis is a greedy man, and he takes 80% of the taxes for his coffers and leaves 15% for the council, thus secretly making Atanaidis the wealthiest man on the continent.',
    ],
    fieldNote: 'One of two settlements marked with a solid black survey square on the Nissis plate.',
    neighbors: ['melons-patch', 'ironi', 'dark-halls'],
  },
  {
    id: 'dark-halls',
    name: 'The Dark Halls',
    gridRef: 'B5–B6',
    sector: 'North',
    category: 'Highland',
    symbol: 'crosshatch',
    u: 4.88,
    v: 0.98,
    cameraOffset: { dx: 2.4, dy: 6.2, dz: 8.8 },
    subtitle: 'Shattered Castle Ruins Surrounding Lake Wella',
    elevationLabel: '175m Ruined Ramparts',
    climateNote: 'Cool lake mist drifting through broken battlements and ashlar arches',
    chronicle: [
      'Drawn in dense cross-hatched strokes arching around Lake Wella, The Dark Halls are the weathered ruins of an ancient ring-fortress that once guarded the river’s source.',
      'Broken keeps, roofless galleries, and half-collapsed drum towers encircle the water’s edge, casting long ink shadows across the northern shore.'
    ],
    fieldNote: 'The cross-hatch arc (xxxxx) traces the shattered perimeter walls embracing Lake Wella.',
    neighbors: ['wella', 'doussa', 'cragnors-beach'],
  },
  {
    id: 'wella',
    name: 'Wella',
    gridRef: 'B6',
    sector: 'Central',
    category: 'Water',
    symbol: 'ring',
    u: 5.08,
    v: 1.45,
    cameraOffset: { dx: -2.8, dy: 5.8, dz: 8.6 },
    journeyOrder: 4,
    subtitle: 'Lake Wulya · The source of all life in the Great Mid-River',
    elevationLabel: '112m Source Lake',
    climateNote: 'Still, cold spring waters breathing mist into the surrounding ruins',
    chronicle: [
      'Cradled inside the broken ring of The Dark Halls, Lake Wella is a deep spring-fed oval tarn whose clear waters reflect the shattered ramparts above its banks.',
      'From its southern lip, a steady outlet spills water, teeming with every kind of fish that dwells in the Great Mid-River to the Sea of Avenda, southward through Dzava to join the source of the Great Mid-River and thus become the true source of all life in the Great Mid-River. Legend holds that all life that wells out of Wulya comes from the Red Vale. Thus suggesting some subterranean connection between Wulya and the Red Vale.',
    ],
    fieldNote: 'On the Nissis plate, the enclosed oval marks Lake Wella’s shoreline and river headwater.',
    neighbors: ['dark-halls', 'dzava', 'great-mid-river'],
  },
  {
    id: 'cragnors-beach',
    name: "Cragnor's Beach",
    gridRef: 'A7',
    sector: 'East',
    category: 'Water',
    symbol: 'none',
    u: 6.32,
    v: 0.48,
    cameraOffset: { dx: -4.2, dy: 6.4, dz: 9.0 },
    subtitle: 'Shingle Headland Beneath the Northern Ridge',
    elevationLabel: '12m Tidal Shingle',
    climateNote: 'Salt spray breaking against dark slate spurs',
    chronicle: [
      'Where The Rocky Ridge plunges abruptly into the northeastern margin, Cragnor’s Beach collects pale driftwood and slate pebbles inside a crescent cove.',
      'Fishermen dry nets along the leeward rock shelves before the ridge climbs sharply southward toward The Red Vale.'
    ],
    fieldNote: 'Marks the northern terminus of the great eastern mountain spine.',
    neighbors: ['eglantine-country', 'rocky-ridge', 'red-vale'],
  },
  {
    id: 'red-vale',
    name: 'The Red Vale',
    gridRef: 'B8',
    sector: 'East',
    category: 'Threshold',
    symbol: 'arrow-east',
    u: 7.35,
    v: 1.55,
    cameraOffset: { dx: -5.2, dy: 6.2, dz: 8.2 },
    journeyOrder: 5,
    subtitle: 'Eastern Iron-Ochre Pass Beyond the Ridge',
    elevationLabel: '245m High Saddle',
    climateNote: 'Warm crimson atmospheric haze thickening beyond the eastern border',
    chronicle: [
      'Beyond the great rocky ridge (Gifu) are the burn-lands covered in red mist. The earth is uninhabited, jagged, hot and barren and covered with a thin layer of hot, steamy water. This earth is rich in ceraxes, the king-metal (A Javan word, axes - king, cer - metal).',
      'Ceraxes reflects a brilliant vermillion, but the metal itself is burnt ochre in its raw form and aureolin on polishing. Such is the beauty of this metal, and it is ever so difficult and treacherous to find and mine, stubborn and unyielding to the smith, that it is priced high and set for kings and other great men of nobility. The value of ceraxes lies not only in its beauty, but in its strength, for there is none more sturdy nor more hardy than ceraxes.',
      'The King of Dzava owns all ceraxes in Nissis. By this decree, no one truly owns ceraxes by purchase. Rather, money transacted grants the right to hold ceraxes for a given tenure. Thus, the King of Dzava is officially the richest individual on the continent.',
    ],
    fieldNote: 'The eastward triangle marker (▸) designates an overland frontier exit.',
    neighbors: ['cragnors-beach', 'rocky-ridge', 'dzava'],
  },
  {
    id: 'ironi',
    name: 'Ironi',
    gridRef: 'C4–C5',
    sector: 'Central',
    category: 'Highland',
    symbol: 'none',
    u: 3.72,
    v: 2.28,
    cameraOffset: { dx: 3.6, dy: 6.4, dz: 9.2 },
    journeyOrder: 6,
    subtitle: 'Central Escarpment & Watch-Plateau',
    elevationLabel: '310m Cliff Plateau',
    climateNote: 'High sun and abrupt thermals along the southern cliff drop',
    chronicle: [
      'Called the Iron colony by the common folk, it is a city-state built into a large plateau of rock. It is considered to be one of the greatest masterpieces of architecture. The inside of the city is lit up by reflecting light that pierces through the crags and crevices and reflecting the light of heavily polished sections of the stone walls. Vents were built all over the city to take the hot air out while the extremely cold air sinks slowly through the crags into the city, thus keeping the temperature optimal.',
      "The entrance into the city is via chain lifts that carry people and/or goods up to the high-set entrance. Upon the plateau itself are vast farmlands and the King's Court; there he meets his guests. Only the Ironis are allowed to enter this hallowed city.",
      "From within the rocks in the city's eastern section springs the purest water, flowing as a waterfall down the plateau and into the Great Mid-River, which divides Nissis in half. Ironi is fabled to be the source of all the waters of the Great Mid-River, while the mysterious lake called Wulya (Wella) is the source of all life in the sea (more on this later). The Great Mid-River flows into the Sea of Avenda.",
    ],
    fieldNote: 'Steep hachured cliff strokes on the plate indicate an abrupt vertical drop of nearly 150 meters.',
    neighbors: ['doussa', 'dzava', 'mortavi-et-lur'],
  },
  {
    id: 'dzava',
    name: 'Dzava',
    gridRef: 'C6–C7',
    sector: 'East',
    category: 'Plain',
    symbol: 'none',
    u: 5.72,
    v: 2.52,
    cameraOffset: { dx: -3.5, dy: 6.5, dz: 9.4 },
    journeyOrder: 7,
    subtitle: 'Broad Eastern Steppe Between Wella and the Ridge',
    elevationLabel: '115m Alluvial Steppe',
    climateNote: 'Temperate afternoon breezes descending from the Rocky Ridge',
    chronicle: [
      'Erroneously spelt and pronounced as Java by other peoples, including myself, as I’m not a citizen of Java. The Javans consider themselves the oldest inhabitants on the continent. Their country lies upon the very fertile Sandy Mountains. Java is the source of many fruits, salts and grains for the continent.',
      'East of Java lies the great rocky ridge, a long chain of high mountains, the highest in the continent, that forms a border on the eastern edge of the continent. Beyond the rocky ridge lie lands unknown to all of the continent except the Javans who controlled the only passageway through the Rocky Ridge. The passageway lies at the tail of the Black Forest, which the Javans guard heavily from everyone, including Javans. Only those with a direct mandate from the King of Java himself are allowed to proceed into the Black Forest or through the Rocky Pass.',
      "At the northernmost end of the Rocky Ridge, the mountains split into two angry halves and break into glaciers that lead to the **Mist Continent**. This area is called **Cragnor's Beach**.",
      'Southwards, the Rocky Ridge runs down the entire length of Beauchenaland into **the Fifth**, the great and warm ocean of the South.',
    ],
    fieldNote: 'Bounded on the west by the upper tributary trace and on the east by the Ridge foothills.',
    neighbors: ['wella', 'rocky-ridge', 'black-forest', 'ironi'],
  },
  {
    id: 'rocky-ridge',
    name: 'The Rocky Ridge',
    gridRef: 'B7–F8',
    sector: 'East',
    category: 'Highland',
    symbol: 'none',
    u: 6.72,
    v: 3.25,
    cameraOffset: { dx: -6.2, dy: 8.2, dz: 10.2 },
    journeyOrder: 8,
    subtitle: 'The Great North–South Mountain Spine',
    elevationLabel: '640m Granite Spine',
    climateNote: 'Cold ridge updrafts and drifting high-altitude mist',
    chronicle: [
      'Running nearly the entire vertical span of the folio, The Rocky Ridge walls off eastern Nissis in serrated granite teeth and deep shadowed gullies.',
      'Only narrow goat paths cross its upper saddles, while melting snows feed the springs that wind westward into The Great Mid-River.'
    ],
    fieldNote: 'The highest topographic relief in Nissis, rendered with dramatic pen-and-ink crest hachures.',
    neighbors: ['red-vale', 'dzava', 'black-forest', 'waliland'],
  },
  {
    id: 'stone-desert',
    name: 'The Stone Desert',
    gridRef: 'C1–E3',
    sector: 'West',
    category: 'Desert',
    symbol: 'none',
    u: 1.15,
    v: 3.55,
    cameraOffset: { dx: 4.8, dy: 6.8, dz: 10.2 },
    journeyOrder: 9,
    subtitle: 'Wind-Scoured Gravel & Shimmering Scree',
    elevationLabel: '95m Gravel Basin',
    climateNote: 'Dry thermal shimmer and mineral grit carried off the western flats',
    chronicle: [
      'Covering the mid-western flank in fine scattered stipple, The Stone Desert is not soft sand alone, but cracked flint flats and wind-carved yardangs.',
      'At dusk the heat lifts off the grey stone, revealing faint cairn lines that guide travellers safely south toward the coast of Avenda.'
    ],
    fieldNote: 'Stipple density peaks along the central scree fan in D1–D2 before thinning toward the river.',
    neighbors: ['greean-forest', 'mortavi-et-lur', 'sea-of-avenda'],
  },
  {
    id: 'mortavi-et-lur',
    name: 'Mortavi et Lur',
    gridRef: 'D4–D5',
    sector: 'Central',
    category: 'Settlement',
    symbol: 'square',
    u: 4.18,
    v: 3.58,
    cameraOffset: { dx: -2.4, dy: 5.8, dz: 8.6 },
    journeyOrder: 10,
    subtitle: 'The light of the continent.',
    elevationLabel: '130m River Terrace',
    climateNote: 'Mild river-valley mists meeting dry central plain air',
    chronicle: [
      'Commonly called Mortav, it is the scholastic city-state, a city built on the flat by the Great Mid-River. Anchored by the second solid survey square on the plate, Mortavi et Lur grew from two rival river-wardens’ halls fused into a single stone borough.',
      'Led by Giraldus Sotomayer, the Emeritus, a title for their leaders who were always former professors. It is rumoured that the Mortavi built the Iron Colony and they had built secret passageways beneath the mountain to the Iron Colony.',
      'Other rumours held that the Mortavi had an eternal alliance with the Javans and it was their knowledge in Alchemy that helped the Javans refine ceraxes. Archivists here keep the copperplate folios of Nissis, recording every barge toll along The Great Mid-River.',
    ],
    fieldNote: 'Positioned directly north of the central river bend at the intersection of all inland trails.',
    neighbors: ['ironi', 'black-forest', 'great-mid-river', 'stone-desert'],
  },
  {
    id: 'black-forest',
    name: 'The Black Forest',
    gridRef: 'D6–E6',
    sector: 'East',
    category: 'Woodland',
    symbol: 'none',
    u: 5.82,
    v: 3.68,
    cameraOffset: { dx: -3.2, dy: 5.6, dz: 8.2 },
    subtitle: 'Dark Pine Enclave Beside the River Fork',
    elevationLabel: '155m Timber Knoll',
    climateNote: 'Deep shadow under resinous firs; hushed windfall floor',
    chronicle: [
      'A dense, ink-dark pocket of ancient firs clinging to a low rise between Dzava and Waliland, The Black Forest marks the headwaters of the Great Mid-River.',
      'Woodcutters rarely enter past its outer clearing, preferring the sunlit meadows along its southern margin.'
    ],
    fieldNote: 'Distinct from The Greean Forest by its tight, sharply bounded silhouette.',
    neighbors: ['dzava', 'waliland', 'mortavi-et-lur', 'rocky-ridge'],
  },
  {
    id: 'waliland',
    name: 'Waliland',
    gridRef: 'E6–E7',
    sector: 'East',
    category: 'Plain',
    symbol: 'none',
    u: 5.75,
    v: 4.28,
    cameraOffset: { dx: -3.4, dy: 5.8, dz: 8.6 },
    subtitle: 'Sheltered Foothill Vale Beneath the Black Forest',
    elevationLabel: '105m Sheltered Vale',
    climateNote: 'Warm afternoon light banked against the western wall of the Ridge',
    chronicle: [
      'A small independent colony on the eastern mouth of the Black Forest, tucked between the banks of the Great Mid-River and the towering crags of The Rocky Ridge, Waliland is a quiet pastoral pocket of terraced orchards and stone barns.',
      'Its narrow lanes lead southward along the base of the peaks toward Beauchenaland.',
    ],
    fieldNote: 'Shielded from coastal gales by Beauchenaland’s rising southern downs.',
    neighbors: ['black-forest', 'rocky-ridge', 'beauchenaland'],
  },
  {
    id: 'great-mid-river',
    name: 'The Great Mid-River',
    gridRef: 'D5–F3',
    sector: 'Central',
    category: 'Water',
    symbol: 'none',
    u: 3.12,
    v: 4.82,
    cameraOffset: { dx: 3.2, dy: 6.2, dz: 9.4 },
    journeyOrder: 11,
    subtitle: 'The Winding Artery Rising from Lake Wella',
    elevationLabel: '45m River Channel',
    climateNote: 'Cool waters flowing from Lake Wella past Mortavi et Lur to Avenda',
    chronicle: [
      'Issuing out of Lake Wella in the north and sweeping diagonally past The Black Forest toward the southwestern sea, The Great Mid-River is the living spine of Nissis.',
      'Flat-bottomed skiffs drift past reed banks and ferry-piers, separating the stone plains of Mortavi et Lur from the southern expanse of Beauchenaland.'
    ],
    fieldNote: 'Traceable continuously from Lake Wella in B6 down through four quadrants to F2.',
    neighbors: ['wella', 'mortavi-et-lur', 'beauchenaland', 'sea-of-avenda'],
  },
  {
    id: 'beauchenaland',
    name: 'Beauchenaland',
    gridRef: 'E4–F6',
    sector: 'South',
    category: 'Plain',
    symbol: 'none',
    u: 4.42,
    v: 5.05,
    cameraOffset: { dx: -2.8, dy: 6.8, dz: 9.8 },
    journeyOrder: 12,
    subtitle: 'Southern Beech-Plains & Wide Horizon',
    elevationLabel: '90m Rolling Commons',
    climateNote: 'Soft maritime breezes rising off the Sea of Avenda',
    chronicle: [
      'Sweeping across the southern third of Nissis in grand cursive letters, Beauchenaland is a land of wide commons, beech groves, and stone milestones. Beauchenaland is the largest nation by land mass, rich with agriculture and nicknamed the food basket of the continent.',
      'Bordered on the east by the much steeper stretch of the Rocky Ridge, the ridge traps a lot of rainfall which flows down the mountain and washes down water and rich soil nutrients from the mountain, thus making the lands of Beauchenaland extremely fertile.',
      'The Chenas (as they are called) built layers of mountain dams to control and direct the flow of water to their farms. The Chenas have no interest in crossing the rocky ridge, and they pay the Javans to secure the waters of the Fifth on their behalf.',
    ],
    fieldNote: 'Forms the largest continuous lowland expanse south of the river divide.',
    neighbors: ['great-mid-river', 'waliland', 'the-fifth', 'sea-of-avenda'],
  },
  {
    id: 'the-fifth',
    name: 'The Fifth',
    gridRef: 'F5–F6',
    sector: 'South',
    category: 'Water',
    symbol: 'arrow-south',
    u: 5.38,
    v: 5.75,
    cameraOffset: { dx: 0.0, dy: 6.0, dz: 9.0 },
    journeyOrder: 13,
    subtitle: 'Southern Sea Spilling Beyond the Atlas Margin',
    elevationLabel: '0m Southern Sea',
    climateNote: 'Wide open-water swells rolling past the southern rule of the folio',
    chronicle: [
      'A great warm ocean. So named because it begins at longitude 5.',
      "The Fifth is plagued with Crakes (Water Dragons) pronounced /'krei-kid/",
    ],
    fieldNote: 'The Fifth and The Sea of Avenda frame the southern coast where the atlas yields to open ocean.',
    neighbors: ['beauchenaland', 'waliland'],
  },
  {
    id: 'sea-of-avenda',
    name: 'The Sea of Avenda',
    gridRef: 'F1–F2',
    sector: 'South',
    category: 'Water',
    symbol: 'none',
    u: 0.72,
    v: 5.45,
    cameraOffset: { dx: 4.5, dy: 6.2, dz: 9.2 },
    journeyOrder: 14,
    subtitle: 'Ink-Rippled Southwestern Tidal Bay',
    elevationLabel: '0m Sea Level',
    climateNote: 'Briny mist and rhythmic Atlantic-style swells along the shingle',
    chronicle: [
      'In the lower-left corner, gentle scalloped lines and curled wave-strokes announce The Sea of Avenda, where The Great Mid-River surrenders to open water.',
      'Sails bound for outer archipelagos catch the morning ebb tide beneath the distant silhouette of The Stone Desert dunes.'
    ],
    fieldNote: 'Wave-glyph hatching marks calm sheltered waters within the southwestern bay.',
    neighbors: ['great-mid-river', 'stone-desert', 'beauchenaland'],
  },
];

export const JOURNEY_CHAPTERS: Territory[] = NISSIS_TERRITORIES.filter(
  (t) => typeof t.journeyOrder === 'number'
).sort((a, b) => (a.journeyOrder ?? 99) - (b.journeyOrder ?? 99));

export function getTerritoryById(id: string): Territory | undefined {
  return NISSIS_TERRITORIES.find((t) => t.id === id);
}
