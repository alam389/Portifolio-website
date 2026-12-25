import type { Racket } from "./types";

export const rackets: Racket[] = [
  {
    id: "voltric-lite",
    name: "Yonex Voltric Lite",
    tagline: "A light, forgiving racket with a head-heavy swing.",
    poster: {
      src: "/rackets/voltric-lite/poster.webp",
      alt: "Head of a black and yellow Yonex Voltric Lite racket",
    },
    surfaceMaps: false,
    specs: [
      { label: "Weight", value: "4U, about 83 g" },
      { label: "Grip size", value: "G4" },
      { label: "Balance", value: "Head-heavy" },
      { label: "Flex", value: "Hi-flex" },
      { label: "Frame", value: "Graphite, tungsten" },
      { label: "Shaft", value: "Graphite" },
      { label: "String tension", value: "19–24 lb" },
      { label: "Colour", value: "Black / yellow" },
    ],
    parts: [
      {
        id: "frame",
        name: "Frame",
        meshes: ["frame", "grommets"],
        material: "Graphite with tungsten",
        role: "The squared-off isometric head gives a bigger sweet spot than a round one, so off-centre hits still carry. Weight in the head adds power.",
      },
      {
        id: "strings",
        name: "Strings",
        meshes: ["strings"],
        material: "Factory string, 22 × 22",
        role: "They catch the shuttle and throw it back. Lower tension gives easier power, higher tension gives more control.",
      },
      {
        id: "shaft",
        name: "Shaft",
        meshes: ["shaft"],
        material: "Graphite, hi-flex",
        role: "It bends on the backswing and whips forward at contact, which adds power without a fast swing.",
      },
      {
        id: "cone",
        name: "Cone",
        meshes: ["cone"],
        material: "Gloss-painted cap",
        role: "It joins the shaft to the handle, and is where the thumb and finger sit for quick net shots.",
      },
      {
        id: "grip",
        name: "Grip",
        meshes: ["grip", "cap"],
        material: "Black synthetic wrap, G4",
        role: "Eight flat sides let you feel the racket's angle, so you can switch between forehand and backhand without looking.",
      },
    ],
    dimensions: [
      { label: "Length", value: "675 mm", from: [114, 0], to: [114, 675] },
      { label: "Head width", value: "205 mm", from: [-102.4, 690], to: [102.4, 690] },
      { label: "Opening", value: "242 mm", from: [-114, 426.3], to: [-114, 668.5] },
      { label: "Shaft", value: "7.2 mm thick", from: [-3.6, 255], to: [3.6, 255] },
      { label: "Grip", value: "170 mm", from: [-34, 0], to: [-34, 169.7] },
    ],
    goodFor: [
      "Learning: the flexible shaft helps a slower swing.",
      "Clears and smashes with easy power.",
      "Casual doubles, because 4U is light enough to move quickly.",
    ],
    notFor: [
      "Fast, flat drives, where a soft shaft lags behind the hand.",
      "Tight string beds: it's rated to 24 lb.",
    ],
    modelNote:
      "Built from shop photos, not measured from my own racket. The length assumes Yonex's \"10 mm longer\" means 665 + 10 mm. Frame depth, grip depth and the butt cap design are estimates.",
    sources: [
      {
        label: "Badminton Warehouse",
        href: "https://www.badmintonwarehouse.com/collections/badminton-selection-results/products/yonex-voltric-lite-badminton-racket",
      },
      { label: "SP Sport", href: "https://www.spsport.com.au/products/20vtltge" },
    ],
  },
  {
    id: "astrox-88s-pro",
    name: "Yonex Astrox 88S Pro",
    tagline: "A stiff, head-heavy racket made for the front court in doubles.",
    poster: {
      src: "/rackets/astrox-88s-pro/poster.webp",
      alt: "Head of a silver, black and teal Yonex Astrox 88S Pro racket",
    },
    surfaceMaps: true,
    specs: [
      { label: "Weight", value: "4U, about 83 g" },
      { label: "Grip size", value: "G5" },
      { label: "Balance", value: "Head-heavy" },
      { label: "Flex", value: "Stiff" },
      { label: "Frame", value: "HM graphite, CFR, tungsten" },
      { label: "Shaft", value: "HM graphite, 2G-Namd Flex Force, Ultra PE Fiber" },
      { label: "String tension", value: "20–28 lb" },
      { label: "Colour", value: "Silver / black, 3rd gen" },
    ],
    parts: [
      {
        id: "frame",
        name: "Frame",
        meshes: ["frame", "grommets"],
        material: "HM graphite, CFR and tungsten",
        role: "High-modulus graphite keeps the head from twisting at contact. The teal bumper protects the tip, where frames get scraped most.",
      },
      {
        id: "strings",
        name: "Strings",
        meshes: ["strings"],
        material: "Yonex Exbolt 68, 22 × 21",
        role: "A thin 0.68 mm string, modelled from Yonex's product photo. Thinner strings feel livelier but wear out sooner.",
      },
      {
        id: "shaft",
        name: "Shaft",
        meshes: ["shaft"],
        material: "HM graphite, 2G-Namd Flex Force, Ultra PE Fiber",
        role: "A stiff shaft snaps back fast, so quick, short swings at the net stay precise. It needs good technique to bend.",
      },
      {
        id: "cone",
        name: "Cone",
        meshes: ["cone"],
        material: "Energy Boost Cap Plus",
        role: "Yonex's shaped cap where the shaft meets the handle. It's also where the thumb and finger sit for quick net shots.",
      },
      {
        id: "grip",
        name: "Grip",
        meshes: ["grip", "cap"],
        material: "Black synthetic wrap, G5",
        role: "G5 is a size slimmer than G4, which leaves room for an overgrip and makes finger-powered shots easier.",
      },
    ],
    dimensions: [
      { label: "Length", value: "670 mm", from: [114, 0], to: [114, 670] },
      { label: "Head width", value: "202 mm", from: [-101, 685], to: [101, 685] },
      { label: "Opening", value: "239 mm", from: [-114, 423.9], to: [-114, 662.6] },
      { label: "Shaft", value: "6.9 mm thick", from: [-3.45, 255], to: [3.45, 255] },
      { label: "Grip", value: "166 mm", from: [-34, 0], to: [-34, 166.4] },
    ],
    goodFor: [
      "Front-court doubles: interceptions, net kills and pushes.",
      "Fast drives and blocks, where the stiff shaft keeps up.",
      "Players with a quick, developed swing.",
    ],
    notFor: [
      "Beginners: a stiff shaft gives little back to a slow swing.",
      "Smashing from the back all game. Its sibling, the 88D Pro, is the rear-court version.",
    ],
    modelNote:
      "Built from Yonex's product photos and one reviewer's measurements. The back of the black side, the shaft lettering and the handle depth are estimates.",
    sources: [
      { label: "RacquetGuys", href: "https://racquetguys.ca/products/yonex-astrox-88s-pro-badminton-racquet-silver-black" },
      {
        label: "CKYew review",
        href: "https://www.ckyew.com/post/gen-3-yonex-astrox-88s-pro-astrox-88d-pro-can-they-get-any-better",
      },
    ],
  },
];
