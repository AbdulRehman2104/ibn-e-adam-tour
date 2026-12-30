/*
 * ============================================================
 *  IBN-E-ADAM IT PARK — TOUR DATA (Main Gate + 1st to 4th Floor)
 *  This is the ONLY file you normally need to edit.
 * ============================================================
 *
 *  floors (called "parks" below)  →  places (one 360° photo each)  →  arrows / info points
 *
 *  FLOOR fields:  id, lift (button text: G, 1, 2 ...), name, subtitle, logo (shown while the floor opens), picture (id of the place shown on the home screen, otherwise the first), firstScene, scenes
 *                 A floor with  scenes: []  shows "Coming soon".
 *  PLACE fields:  id, title, image (packed photo .js), thumb, start { yaw, pitch, hfov }, hotspots
 *                 limit: [left, right]   optional: how far the visitor may turn, for a photo with a person behind the camera
 *                 closest: 70            optional: the closest zoom in degrees (normal is 40), for a photo with little detail
 *                 landing: true          optional: a place on the stairs, half a floor above its own floor
 *  ARROW:         { type: "link", to: "<place id>", yaw: 90, pitch: -8, label: "Computer Lab" }
 *                 Arrows lie flat on the floor. For a lift or a door add  mount: "wall".
 *                 The sign on it follows the label (Stairs, Lift, Reception ...). To choose it yourself add
 *                 icon: "stairs" (or lift, door, forward, gate, computer, sofa ... see SIGNS in tour.js).
 *  INFO POINT:    { type: "info", yaw: -40, pitch: 2, title: "...", text: "..." }
 *
 *  Photos:           put the 360° photo (2:1 JPG) in src/photos and a small picture (800 x 450) in
 *                    src/thumbs, both named after the place, for example 2f-reception.jpg,
 *                    then run  node build.mjs  to make the finished one-file tour.
 *  Find yaw/pitch:   open the tour with ?edit at the end of the address,
 *                    click the spot, press "Copy arrow".
 */

window.TOUR_DATA = {
  title: "Ibn-e-Adam IT Park — Virtual Tour",
  brandName: "Saylani IT",
  logo: "img/logo-saylani-it.png",  // Saylani IT Training logo (white wordmark, for dark backgrounds)
  accent: "blue",                  // the one accent colour of the whole tour: "blue" or "green"
  nadirPatch: 13,                  // paints the floor over the tripod at the bottom of each photo (0 = off)

  kiosk: {
    eyebrow: "Saylani IT · Karachi",
    title: "Ibn-e-Adam IT Park",
    subtitle: "Turn the building, choose a floor and walk through it in 360°.",
    homeScene: "g-main-gate",      // photo that turns slowly behind the home screen
    // places the guided tour stops at, in this order (leave out to visit every place)
    tour: [
      "g-main-gate", "g-saylani-entrance", "g-entrance-ramp",
      "1f-reception-lounge", "1f-entrance", "1f-vocational-corner", "1f-bike-lab", "1f-mobile-lab",
      "2f-lounge", "2f-garden-lounge", "2f-central-lounge", "2f-boardroom", "2f-training-hall",
      "3f-lobby", "3f-kids-lounge", "3f-blue-corner", "3f-computer-lab", "3f-activity-area", "3f-activity-room",
      "4f-lounge", "4f-work-booths", "4f-boardroom", "4f-computer-lab-1", "4f-computer-lab-2"
    ],
    idleSeconds: 90                // back to the home screen after this many seconds without a touch
  },

  defaultPark: "main-gate",

  parks: [
    {
      id: "main-gate",
      lift: "G",                  // label on the lift button
      name: "Main Gate",
      subtitle: "Outside view",
      firstScene: "g-main-gate",
      scenes: [
        {
          id: "g-main-gate",
          title: "Main Gate",
          image: "photos/g-main-gate.jpg?v=7c646646",
          thumb: "thumbs/g-main-gate.jpg?v=85bb99a5",
          outdoor: true,
          start: { yaw: 2, pitch: 22, hfov: 116 },
          hotspots: [
            { type: "link", to: "g-stairs", yaw: 30, pitch: -1, mount: "wall", label: "Stairs & Lift", targetYaw: 40 },
            { type: "link", to: "g-saylani-entrance", yaw: -34, pitch: -8, label: "Saylani Entrance", targetYaw: -3 },
            { type: "info", yaw: 3, pitch: 35, title: "Saylani Ibn-e-Adam IT Park", text: "Four floors of training:\n1 · SMVT\n2 · SBIL\n3 · Techno Kids\n4 · IT Park" }
          ]
        },
        {
          id: "g-saylani-entrance",
          title: "Saylani Entrance",
          image: "photos/g-saylani-entrance.jpg?v=c4cec247",
          thumb: "thumbs/g-saylani-entrance.jpg?v=6456d07a",
          outdoor: true,
          start: { yaw: -3, pitch: 8, hfov: 105 },
          hotspots: [
            { type: "link", to: "g-entrance-ramp", yaw: -4, pitch: -9, label: "Entrance Ramp", targetYaw: 0 },
            { type: "link", to: "g-main-gate", yaw: 122, pitch: -13, label: "Main Gate", targetYaw: 2 }
          ]
        },
        {
          id: "g-entrance-ramp",
          title: "Entrance Ramp",
          image: "photos/g-entrance-ramp.jpg?v=9782c7f3",
          thumb: "thumbs/g-entrance-ramp.jpg?v=55245bca",
          limit: [-138, 138],          // turn only this far (the photographer stands behind)
          start: { yaw: 0, pitch: -4, hfov: 100 },
          hotspots: [
            { type: "link", to: "1f-reception-lounge", yaw: 0, pitch: -7, mount: "wall", label: "Reception · 1st Floor", targetYaw: 12 },
            { type: "link", to: "g-saylani-entrance", yaw: -120, pitch: -16, label: "Saylani Entrance", targetYaw: -3 },
            { type: "info", yaw: -40, pitch: 3, title: "Words on the wall", text: "The ramp up to the 1st floor is lined with words on education from Nelson Mandela, Albert Einstein and Muhammad Ali Jinnah." }
          ]
        },
        {
          id: "g-stairs",
          title: "Stairs & Lift",
          image: "photos/g-stairs.jpg?v=a5a5bc07",
          thumb: "thumbs/g-stairs.jpg?v=c52ff345",
          start: { yaw: 40, pitch: -4, hfov: 100 },
          hotspots: [
            { type: "link", to: "g-stairs-tomorrow", yaw: 47, pitch: -14, mount: "wall", label: "Stairs to 1st Floor", targetYaw: 40 },
            { type: "link", to: "4f-lift-lobby", yaw: 97, pitch: -6, mount: "wall", label: "Lift · 4th Floor", targetYaw: 81 },
            { type: "link", to: "g-main-gate", yaw: 178, pitch: -10, mount: "wall", label: "Main Gate", targetYaw: 2 }
          ]
        },
        {
          id: "g-stairs-tomorrow",
          title: "Tomorrow Wall",
          image: "photos/g-stairs-tomorrow.jpg?v=e5188abb",
          thumb: "thumbs/g-stairs-tomorrow.jpg?v=35e8a893",
          landing: true,
          start: { yaw: 40, pitch: 4, hfov: 105 },
          hotspots: [
            { type: "link", to: "1f-lift-lobby", yaw: 15, pitch: 1, mount: "wall", icon: "stairs", label: "1st Floor", targetYaw: -50 },
            { type: "link", to: "g-stairs", yaw: -15, pitch: -22, mount: "wall", label: "Stairs & Lift", targetYaw: -150 },
            { type: "info", yaw: 178, pitch: -12, title: "Tomorrow", text: "The word painted on the stairs up to the 1st floor: a mystical land where 99% of all human productivity, motivation and achievement is stored." }
          ]
        }
      ]
    },
    {
      id: "first-floor",
      lift: "1",                  // label on the lift button
      name: "1st Floor",
      subtitle: "SMVT · Vocational Training",
      logo: "img/logo-smvt.png",
      picture: "1f-vocational-corner",
      firstScene: "1f-lift-lobby",
      scenes: [
        {
          id: "1f-lift-lobby",
          title: "Lift Lobby",
          image: "photos/1f-lift-lobby.jpg?v=6b98caf5",
          thumb: "thumbs/1f-lift-lobby.jpg?v=f8ccd279",
          start: { yaw: -46, pitch: -3, hfov: 100 },
          hotspots: [
            { type: "link", to: "1f-stairs-grind", yaw: 37, pitch: -8, mount: "wall", label: "Stairs to 2nd Floor", targetYaw: 40 },
            { type: "link", to: "g-stairs-tomorrow", yaw: -1, pitch: -26, mount: "wall", label: "Stairs · Main Gate", targetYaw: -50 },
            { type: "link", to: "g-stairs", yaw: 150, pitch: -5, mount: "wall", label: "Lift · Ground Floor", targetYaw: -150 },
            { type: "link", to: "1f-electrician-plumber-labs", yaw: -40, pitch: -22, label: "SMVT Labs", targetYaw: 90 },
            { type: "info", yaw: -44, pitch: 14, title: "Floor directory", text: "1 · SMVT\n2 · SBIL\n3 · Techno Kids\n4 · IT Park" }
          ]
        },
        {
          id: "1f-stairs-grind",
          title: "Grind Wall",
          image: "photos/1f-stairs-grind.jpg?v=46f6195f",
          thumb: "thumbs/1f-stairs-grind.jpg?v=82f62f55",
          landing: true,
          start: { yaw: 40, pitch: 4, hfov: 105 },
          hotspots: [
            { type: "link", to: "2f-lift-lobby", yaw: 12, pitch: 7, mount: "wall", icon: "stairs", label: "2nd Floor", targetYaw: -100 },
            { type: "link", to: "1f-lift-lobby", yaw: -15, pitch: -24, mount: "wall", icon: "stairs", label: "1st Floor", targetYaw: -50 },
            { type: "info", yaw: 178, pitch: -12, title: "Grind", text: "The word painted on the stairs up to the 2nd floor: hard, focused work, done consistently over a period of time." }
          ]
        },
        {
          id: "1f-electrician-plumber-labs",
          title: "Electrician & Plumber Labs",
          image: "photos/1f-electrician-plumber-labs.jpg?v=6f13b05a",
          thumb: "thumbs/1f-electrician-plumber-labs.jpg?v=6f74c025",
          start: { yaw: 62, pitch: -6, hfov: 100 },
          hotspots: [
            { type: "link", to: "1f-plumber-lab", yaw: 79, pitch: -10, mount: "wall", label: "Plumber Lab", targetYaw: -144 },
            { type: "link", to: "1f-electrician-lab", yaw: 50, pitch: -14, mount: "wall", label: "Electrician Lab", targetYaw: -172 },
            { type: "link", to: "1f-lift-lobby", yaw: -68, pitch: -8, mount: "wall", label: "Lift Lobby", targetYaw: 142 },
            { type: "link", to: "1f-vocational-corner", yaw: 176, pitch: -16, label: "Vocational Corner", targetYaw: -110 },
            { type: "info", yaw: 24, pitch: 15, title: "Electrician Lab", text: "Hands-on lab for the SMVT Electrician course." },
            { type: "info", yaw: 78, pitch: 21, title: "Plumber Lab", text: "Hands-on lab for the SMVT Plumbing Technician course." }
          ]
        },
        {
          id: "1f-plumber-lab",
          title: "Plumber Lab",
          image: "photos/1f-plumber-lab.jpg?v=97e3c4a2",
          thumb: "thumbs/1f-plumber-lab.jpg?v=d5635ec4",
          start: { yaw: 62, pitch: -6, hfov: 100 },
          hotspots: [
            { type: "link", to: "1f-electrician-plumber-labs", yaw: 36, pitch: -8, mount: "wall", label: "Electrician & Plumber Labs", targetYaw: -101 },
            { type: "info", yaw: 86, pitch: 14, title: "Plumber Lab", text: "Practice bathrooms and pipework for the SMVT Plumbing Technician course." }
          ]
        },
        {
          id: "1f-electrician-lab",
          title: "Electrician Lab",
          image: "photos/1f-electrician-lab.jpg?v=1dbba678",
          thumb: "thumbs/1f-electrician-lab.jpg?v=816606a9",
          start: { yaw: 35, pitch: -4, hfov: 100 },
          hotspots: [
            { type: "link", to: "1f-electrician-plumber-labs", yaw: 8, pitch: -6, mount: "wall", label: "Electrician & Plumber Labs", targetYaw: -130 },
            { type: "info", yaw: -66, pitch: 16, title: "Electrician Lab", text: "Hands-on lab for the SMVT Electrician course." }
          ]
        },
        {
          id: "1f-vocational-corner",
          title: "Vocational Corner",
          image: "photos/1f-vocational-corner.jpg?v=74fa3af6",
          thumb: "thumbs/1f-vocational-corner.jpg?v=6bde4196",
          start: { yaw: -64, pitch: -4, hfov: 105 },
          hotspots: [
            { type: "link", to: "1f-mobile-lab", yaw: 143, pitch: -10, mount: "wall", label: "Mobile Repairing Lab", targetYaw: 40 },
            { type: "link", to: "1f-electrician-plumber-labs", yaw: 5, pitch: -14, label: "Electrician & Plumber Labs", targetYaw: 40 },
            { type: "link", to: "1f-bike-repairing-lab", yaw: 179, pitch: -14, label: "Bike & AC Labs", targetYaw: 173 },
            { type: "info", yaw: -34, pitch: 20, title: "Vocational Education", text: "Career · Development · Practical\nLifelong · Professional · Industry" },
            { type: "info", yaw: 92, pitch: 20, title: "Mobile Repairing Lab", text: "Hands-on lab for the SMVT Mobile Repairing course." }
          ]
        },
        {
          id: "1f-mobile-lab",
          title: "Mobile Repairing Lab",
          image: "photos/1f-mobile-lab.jpg?v=0ac71c8c",
          thumb: "thumbs/1f-mobile-lab.jpg?v=79372b51",
          start: { yaw: 30, pitch: -2, hfov: 100 },
          hotspots: [
            { type: "link", to: "1f-vocational-corner", yaw: -140, pitch: -6, mount: "wall", label: "Vocational Corner", targetYaw: -60 },
            { type: "info", yaw: 108, pitch: 16, title: "Mobile Repairing Lab", text: "Hands-on lab for the SMVT Mobile Repairing course, with a microscope at every work place." }
          ]
        },
        {
          id: "1f-bike-repairing-lab",
          title: "Bike & AC Labs",
          image: "photos/1f-bike-repairing-lab.jpg?v=dafabc31",
          thumb: "thumbs/1f-bike-repairing-lab.jpg?v=ef73fab9",
          start: { yaw: 20, pitch: -6, hfov: 100 },
          hotspots: [
            { type: "link", to: "1f-bike-lab", yaw: 36, pitch: -12, mount: "wall", label: "Bike Repairing Lab", targetYaw: -50 },
            { type: "link", to: "1f-ac-lab", yaw: -39, pitch: -12, mount: "wall", label: "AC & Refrigeration Lab", targetYaw: 39 },
            { type: "link", to: "1f-vocational-corner", yaw: -7, pitch: -13, label: "Vocational Corner", targetYaw: -40 },
            { type: "link", to: "1f-admin-office", yaw: 172, pitch: -14, label: "Office Corridor", targetYaw: -180 },
            { type: "info", yaw: 72, pitch: 20, title: "Bike Repairing Lab", text: "Hands-on workshop for the SMVT Bike Repairing course." }
          ]
        },
        {
          id: "1f-bike-lab",
          title: "Bike Repairing Lab",
          image: "photos/1f-bike-lab.jpg?v=2dadfe13",
          thumb: "thumbs/1f-bike-lab.jpg?v=ccc40c30",
          start: { yaw: -20, pitch: -6, hfov: 100 },
          hotspots: [
            { type: "link", to: "1f-bike-repairing-lab", yaw: 130, pitch: -14, label: "Bike & AC Labs", targetYaw: -144 },
            { type: "info", yaw: -105, pitch: 12, title: "Bike Repairing Lab", text: "Hands-on workshop for the SMVT Bike Repairing course." }
          ]
        },
        {
          id: "1f-ac-lab",
          title: "AC & Refrigeration Lab",
          image: "photos/1f-ac-lab.jpg?v=41f1b089",
          thumb: "thumbs/1f-ac-lab.jpg?v=3ab7d93c",
          start: { yaw: 95, pitch: -6, hfov: 100 },
          hotspots: [
            { type: "link", to: "1f-bike-repairing-lab", yaw: -141, pitch: -14, label: "Bike & AC Labs", targetYaw: 141 },
            { type: "info", yaw: 118, pitch: 14, title: "AC & Refrigeration Lab", text: "Hands-on lab for the SMVT AC & Refrigeration course." }
          ]
        },
        {
          id: "1f-admin-office",
          title: "Office Corridor",
          image: "photos/1f-admin-office.jpg?v=a7c8b02c",
          thumb: "thumbs/1f-admin-office.jpg?v=c08c9654",
          start: { yaw: 40, pitch: -5, hfov: 100 },
          hotspots: [
            { type: "link", to: "1f-office", yaw: -140, pitch: -10, mount: "wall", label: "Office", targetYaw: -23 },
            { type: "link", to: "1f-bike-repairing-lab", yaw: 0, pitch: -14, label: "Bike & AC Labs", targetYaw: -8 },
            { type: "link", to: "1f-entrance", yaw: 88, pitch: -17, label: "SMVT Entrance", targetYaw: -165 }
          ]
        },
        {
          id: "1f-office",
          title: "Office",
          image: "photos/1f-office.jpg?v=74a16fee",
          thumb: "thumbs/1f-office.jpg?v=65d1c167",
          start: { yaw: 6, pitch: -4, hfov: 100 },
          hotspots: [
            { type: "link", to: "1f-admin-office", yaw: 157, pitch: -12, label: "Office Corridor", targetYaw: 40 }
          ]
        },
        {
          id: "1f-reception-lounge",
          title: "Reception & Lounge",
          image: "photos/1f-reception-lounge.jpg?v=a70faeeb",
          thumb: "thumbs/1f-reception-lounge.jpg?v=b602f6f2",
          start: { yaw: 54, pitch: -5, hfov: 100 },
          hotspots: [
            { type: "link", to: "g-entrance-ramp", yaw: -168, pitch: -8, mount: "wall", label: "Ramp · Main Gate", targetYaw: -80 },
            { type: "link", to: "1f-entrance", yaw: 104, pitch: -14, label: "SMVT Entrance", targetYaw: 40 },
            { type: "info", yaw: 154, pitch: 10, title: "Supported by TİKA", text: "This simulator-assisted vocational training workshop for youth employment and skills enhancement was set up by the Turkish Cooperation and Coordination Agency (TİKA), a gift from the people of Türkiye, September 2026." }
          ]
        },
        {
          id: "1f-entrance",
          title: "SMVT Entrance",
          image: "photos/1f-entrance.jpg?v=0f1c6947",
          thumb: "thumbs/1f-entrance.jpg?v=e07c22a4",
          start: { yaw: 52, pitch: 12, hfov: 110 },
          hotspots: [
            { type: "link", to: "1f-reception-lounge", yaw: -171, pitch: -9, mount: "wall", label: "Reception & Lounge", targetYaw: -40 },
            { type: "link", to: "1f-admin-office", yaw: 6, pitch: -17, label: "Office & Labs", targetYaw: -50 },
            { type: "info", yaw: 84, pitch: -12, title: "SMVT courses", text: "Bike Repairing\nElectrician\nMobile Repairing\nPlumbing Technician\nAC & Refrigeration" }
          ]
        }
      ]
    },
    {
      id: "second-floor",
      lift: "2",                  // label on the lift button
      name: "2nd Floor",
      subtitle: "SBIL",
      firstScene: "2f-lift-lobby",
      scenes: [
        {
          id: "2f-lift-lobby",
          title: "Lift Lobby",
          image: "photos/2f-lift-lobby.jpg?v=b1bd114b",
          thumb: "thumbs/2f-lift-lobby.jpg?v=7b9d58ee",
          start: { yaw: 3, pitch: -6, hfov: 100 },
          hotspots: [
            { type: "link", to: "2f-lounge", yaw: 3, pitch: -16, label: "SBIL Lounge", targetYaw: -177 },
            { type: "link", to: "g-stairs", yaw: -105, pitch: -6, mount: "wall", label: "Lift · Ground Floor", targetYaw: -150 },
            { type: "link", to: "1f-stairs-grind", yaw: 78, pitch: -18, mount: "wall", label: "Stairs to 1st Floor", targetYaw: -50 },
            { type: "link", to: "2f-stairs-hustle", yaw: 116, pitch: -4, mount: "wall", label: "Stairs to 3rd Floor", targetYaw: -140 }
          ]
        },
        {
          id: "2f-stairs-hustle",
          title: "Hustle Wall",
          image: "photos/2f-stairs-hustle.jpg?v=ff9dfc76",
          thumb: "thumbs/2f-stairs-hustle.jpg?v=d013dae0",
          landing: true,
          start: { yaw: 4, pitch: 18, hfov: 105 },
          hotspots: [
            { type: "link", to: "3f-lift-lobby", yaw: -164, pitch: 4, mount: "wall", icon: "stairs", label: "3rd Floor", targetYaw: -52 },
            { type: "link", to: "2f-lift-lobby", yaw: 162, pitch: -20, mount: "wall", icon: "stairs", label: "2nd Floor", targetYaw: -20 },
            { type: "info", yaw: 0, pitch: -8, title: "Hustle", text: "The word painted on the stairs up to the 3rd floor: let your actions be louder than your mouth." }
          ]
        },
        {
          id: "2f-lounge",
          title: "Lounge",
          image: "photos/2f-lounge.jpg?v=ffcec0e8",
          thumb: "thumbs/2f-lounge.jpg?v=b9a3c202",
          start: { yaw: 50, pitch: -6, hfov: 100 },
          hotspots: [
            { type: "link", to: "2f-lift-lobby", yaw: 3, pitch: -12, label: "Lift Lobby", targetYaw: -177 },
            { type: "link", to: "2f-reception", yaw: -88, pitch: -18, label: "Reception", targetYaw: -85 },
            { type: "link", to: "2f-garden-lounge", yaw: 66, pitch: -14, label: "Garden Lounge", targetYaw: 92 },
            { type: "link", to: "2f-main-hall", yaw: -146, pitch: -14, label: "Main Hall", targetYaw: -102 },
            { type: "info", yaw: 36, pitch: 8, title: "Floor directory", text: "1 · SMVT\n2 · SBIL\n3 · Techno Kids\n4 · IT Park" }
          ]
        },
        {
          id: "2f-reception",
          title: "Reception",
          image: "photos/2f-reception.jpg?v=7b73c729",
          thumb: "thumbs/2f-reception.jpg?v=ae97d88d",
          start: { yaw: -20, pitch: -6, hfov: 100 },
          hotspots: [
            { type: "link", to: "2f-lounge", yaw: 95, pitch: -14, label: "Lounge", targetYaw: 92 },
            { type: "link", to: "2f-main-hall", yaw: 142, pitch: -14, label: "Main Hall", targetYaw: -102 }
          ]
        },
        {
          id: "2f-garden-lounge",
          title: "Garden Lounge",
          image: "photos/2f-garden-lounge.jpg?v=d987b672",
          thumb: "thumbs/2f-garden-lounge.jpg?v=4f3df20d",
          start: { yaw: 60, pitch: -4, hfov: 100 },
          hotspots: [
            { type: "link", to: "2f-lounge", yaw: -88, pitch: -16, label: "Lounge", targetYaw: -114 }
          ]
        },
        {
          id: "2f-main-hall",
          title: "Main Hall",
          image: "photos/2f-main-hall.jpg?v=d8c550fd",
          thumb: "thumbs/2f-main-hall.jpg?v=8aa50350",
          start: { yaw: -30, pitch: -6, hfov: 100 },
          hotspots: [
            { type: "link", to: "2f-lounge", yaw: 78, pitch: -14, label: "Lounge", targetYaw: 34 },
            { type: "link", to: "2f-meeting-corner", yaw: -76, pitch: -14, label: "Meeting Corner", targetYaw: -90 },
            { type: "link", to: "2f-prayer-area", yaw: 4, pitch: -14, label: "Prayer Area", targetYaw: -12 }
          ]
        },
        {
          id: "2f-meeting-corner",
          title: "Meeting Corner",
          image: "photos/2f-meeting-corner.jpg?v=dbe6e476",
          thumb: "thumbs/2f-meeting-corner.jpg?v=5ab4a622",
          start: { yaw: -10, pitch: -8, hfov: 100 },
          hotspots: [
            { type: "link", to: "2f-sofa-lounge", yaw: -18, pitch: -12, label: "Stairs & Sofa Lounge", targetYaw: 15 },
            { type: "link", to: "2f-main-hall", yaw: 90, pitch: -14, label: "Main Hall", targetYaw: 104 }
          ]
        },
        {
          id: "2f-sofa-lounge",
          title: "Stairs & Sofa Lounge",
          image: "photos/2f-sofa-lounge.jpg?v=ef221647",
          thumb: "thumbs/2f-sofa-lounge.jpg?v=a8cb9775",
          start: { yaw: 30, pitch: -6, hfov: 100 },
          hotspots: [
            { type: "link", to: "2f-meeting-corner", yaw: -165, pitch: -14, label: "Meeting Corner", targetYaw: 162 },
            { type: "link", to: "2f-central-lounge", yaw: 56, pitch: -14, label: "Central Lounge", targetYaw: 64 }
          ]
        },
        {
          id: "2f-prayer-area",
          title: "Prayer Area",
          image: "photos/2f-prayer-area.jpg?v=7eb16f0d",
          thumb: "thumbs/2f-prayer-area.jpg?v=2af98450",
          start: { yaw: 110, pitch: -6, hfov: 100 },
          hotspots: [
            { type: "link", to: "2f-main-hall", yaw: 168, pitch: -14, label: "Main Hall", targetYaw: -176 },
            { type: "link", to: "2f-central-lounge", yaw: -20, pitch: -14, label: "Central Lounge", targetYaw: -29 }
          ]
        },
        {
          id: "2f-boardroom",
          title: "Boardroom",
          image: "photos/2f-boardroom.jpg?v=d2c483a9",
          thumb: "thumbs/2f-boardroom.jpg?v=81fc662a",
          start: { yaw: 90, pitch: -6, hfov: 100 },
          hotspots: [
            { type: "link", to: "2f-central-lounge", yaw: -95, pitch: -6, mount: "wall", label: "Central Lounge", targetYaw: -8 }
          ]
        },
        {
          id: "2f-auditorium",
          title: "Auditorium",
          image: "photos/2f-auditorium.jpg?v=09a4e6d9",
          thumb: "thumbs/2f-auditorium.jpg?v=2883f20f",
          start: { yaw: -5, pitch: -6, hfov: 100 },
          hotspots: [
            { type: "link", to: "2f-central-lounge", yaw: 155, pitch: -10, mount: "wall", label: "Central Lounge", targetYaw: -51 }
          ]
        },
        {
          id: "2f-central-lounge",
          title: "Central Lounge",
          image: "photos/2f-central-lounge.jpg?v=af732f45",
          thumb: "thumbs/2f-central-lounge.jpg?v=c8ef7ab9",
          start: { yaw: 0, pitch: -6, hfov: 100 },
          hotspots: [
            { type: "link", to: "2f-training-hall", yaw: -39, pitch: -10, mount: "wall", label: "Training Hall", targetYaw: -40 },
            { type: "link", to: "2f-green-corridor", yaw: 27, pitch: -16, label: "Green Corridor", targetYaw: -12 },
            { type: "link", to: "2f-auditorium", yaw: 129, pitch: -8, mount: "wall", label: "Auditorium", targetYaw: -25 },
            { type: "link", to: "2f-boardroom", yaw: 172, pitch: -14, label: "Boardroom", targetYaw: 85 },
            { type: "link", to: "2f-sofa-lounge", yaw: -116, pitch: -18, label: "Stairs & Sofa Lounge", targetYaw: -124 },
            { type: "link", to: "2f-prayer-area", yaw: 151, pitch: -20, label: "Prayer Area", targetYaw: 160 }
          ]
        },
        {
          id: "2f-training-hall",
          title: "Training Hall",
          image: "photos/2f-training-hall.jpg?v=b7617493",
          thumb: "thumbs/2f-training-hall.jpg?v=7118639d",
          start: { yaw: -45, pitch: -6, hfov: 100 },
          hotspots: [
            { type: "link", to: "2f-central-lounge", yaw: 140, pitch: -6, mount: "wall", label: "Central Lounge", targetYaw: 141 }
          ]
        },
        {
          id: "2f-green-corridor",
          title: "Green Corridor",
          image: "photos/2f-green-corridor.jpg?v=3133c59d",
          thumb: "thumbs/2f-green-corridor.jpg?v=d2f8d0d3",
          start: { yaw: 35, pitch: -6, hfov: 100 },
          hotspots: [
            { type: "link", to: "2f-central-lounge", yaw: 168, pitch: -14, label: "Central Lounge", targetYaw: -153 }
          ]
        }
      ]
    },
    {
      id: "third-floor",
      lift: "3",                  // label on the lift button
      name: "3rd Floor",
      subtitle: "Techno Kids",
      firstScene: "3f-lift-lobby",
      scenes: [
        {
          id: "3f-lift-lobby",
          title: "Lift Lobby",
          image: "photos/3f-lift-lobby.jpg?v=0680d4d8",
          thumb: "thumbs/3f-lift-lobby.jpg?v=e73c6477",
          start: { yaw: -60, pitch: -5, hfov: 100 },
          hotspots: [
            { type: "link", to: "3f-lobby", yaw: -88, pitch: -17, icon: "kids", label: "Techno Kids", targetYaw: -160 },
            { type: "link", to: "3f-stairs-success", yaw: 22, pitch: 0, mount: "wall", label: "Stairs to 4th Floor", targetYaw: 20 },
            { type: "link", to: "2f-stairs-hustle", yaw: -9, pitch: -22, mount: "wall", label: "Stairs to 2nd Floor", targetYaw: 140 },
            { type: "link", to: "g-stairs", yaw: 172, pitch: -5, mount: "wall", label: "Lift · Ground Floor", targetYaw: -150 }
          ]
        },
        {
          id: "3f-stairs-success",
          title: "Success Wall",
          image: "photos/3f-stairs-success.jpg?v=48b17146",
          thumb: "thumbs/3f-stairs-success.jpg?v=7901fde6",
          landing: true,
          start: { yaw: 178, pitch: 16, hfov: 105 },
          hotspots: [
            { type: "link", to: "4f-lift-lobby", yaw: 13, pitch: 8, mount: "wall", icon: "stairs", label: "4th Floor", targetYaw: -60 },
            { type: "link", to: "3f-lift-lobby", yaw: -14, pitch: -24, mount: "wall", icon: "stairs", label: "3rd Floor", targetYaw: -52 },
            { type: "info", yaw: 178, pitch: -8, title: "Success", text: "The word painted on the stairs up to the 4th floor: the result of showing up, working hard and believing in what comes next." }
          ]
        },
        {
          id: "3f-lobby",
          title: "Techno Kids Lobby",
          image: "photos/3f-lobby.jpg?v=e589ef1b",
          thumb: "thumbs/3f-lobby.jpg?v=1763b853",
          start: { yaw: 125, pitch: -4, hfov: 100 },
          hotspots: [
            { type: "link", to: "3f-garden-corner", yaw: 97, pitch: -14, label: "Garden Corner", targetYaw: 10 },
            { type: "link", to: "3f-kids-lounge", yaw: -136, pitch: -9, mount: "wall", icon: "kids", label: "Kids Lounge", targetYaw: 150 },
            { type: "link", to: "3f-reception", yaw: -95, pitch: -13, label: "Reception", targetYaw: -94 },
            { type: "link", to: "3f-lift-lobby", yaw: 0, pitch: -14, mount: "wall", label: "Lift Lobby", targetYaw: 10 },
            { type: "info", yaw: 48, pitch: -9, title: "Floor directory", text: "1 · SMVT\n2 · SBIL\n3 · Techno Kids\n4 · IT Park" }
          ]
        },
        {
          id: "3f-garden-corner",
          title: "Garden Corner",
          image: "photos/3f-garden-corner.jpg?v=0a152c41",
          thumb: "thumbs/3f-garden-corner.jpg?v=b7e605c2",
          start: { yaw: 4, pitch: -8, hfov: 100 },
          hotspots: [
            { type: "link", to: "3f-lobby", yaw: -86, pitch: -14, label: "Techno Kids Lobby", targetYaw: -110 }
          ]
        },
        {
          id: "3f-reception",
          title: "Reception",
          image: "photos/3f-reception.jpg?v=7332d77f",
          thumb: "thumbs/3f-reception.jpg?v=f7b2b96d",
          start: { yaw: -94, pitch: 5, hfov: 100 },
          hotspots: [
            { type: "link", to: "3f-lobby", yaw: 97, pitch: -12, label: "Techno Kids Lobby", targetYaw: 110 },
            { type: "link", to: "3f-kids-lounge", yaw: 130, pitch: -5, mount: "wall", icon: "kids", label: "Kids Lounge", targetYaw: 150 },
            { type: "info", yaw: -103, pitch: -6, title: "Techno Kids reception", text: "The front desk of the 3rd floor, with the Saylani Ibn-e-Adam IT Park sign on the green wall." }
          ]
        },
        {
          id: "3f-kids-lounge",
          title: "Kids Lounge",
          image: "photos/3f-kids-lounge.jpg?v=16041b71",
          thumb: "thumbs/3f-kids-lounge.jpg?v=91a0bc0a",
          start: { yaw: 140, pitch: -5, hfov: 100 },
          hotspots: [
            { type: "link", to: "3f-lobby", yaw: 0, pitch: -9, mount: "wall", label: "Techno Kids Lobby", targetYaw: 60 },
            { type: "link", to: "3f-step-seating", yaw: -68, pitch: -12, label: "Step Seating", targetYaw: 70 },
            { type: "link", to: "3f-blue-corner", yaw: 173, pitch: -16, label: "Blue Corner", targetYaw: -60 },
            { type: "link", to: "3f-office", yaw: 155, pitch: -4, mount: "wall", label: "Glass Office", targetYaw: 5 }
          ]
        },
        {
          id: "3f-office",
          title: "Glass Office",
          image: "photos/3f-office.jpg?v=95c7b947",
          thumb: "thumbs/3f-office.jpg?v=0bbfb25b",
          start: { yaw: 8, pitch: -6, hfov: 100 },
          hotspots: [
            { type: "link", to: "3f-blue-corner", yaw: 90, pitch: -11, label: "Blue Corner", targetYaw: -60 },
            { type: "link", to: "3f-kids-lounge", yaw: 150, pitch: -7, mount: "wall", icon: "kids", label: "Kids Lounge", targetYaw: -15 }
          ]
        },
        {
          id: "3f-blue-corner",
          title: "Blue Corner",
          image: "photos/3f-blue-corner.jpg?v=453caa78",
          thumb: "thumbs/3f-blue-corner.jpg?v=ac4d9ddc",
          start: { yaw: -72, pitch: -4, hfov: 100 },
          hotspots: [
            { type: "link", to: "3f-meeting-pod", yaw: -18, pitch: -14, label: "Meeting Pod", targetYaw: -80 },
            { type: "link", to: "3f-kids-lounge", yaw: 118, pitch: -13, icon: "kids", label: "Kids Lounge", targetYaw: -15 },
            { type: "link", to: "3f-office", yaw: 178, pitch: -4, mount: "wall", label: "Glass Office", targetYaw: 5 }
          ]
        },
        {
          id: "3f-meeting-pod",
          title: "Meeting Pod",
          image: "photos/3f-meeting-pod.jpg?v=5a715ded",
          thumb: "thumbs/3f-meeting-pod.jpg?v=1e798e71",
          start: { yaw: -62, pitch: -6, hfov: 100 },
          hotspots: [
            { type: "link", to: "3f-computer-lab", yaw: 30, pitch: -3, mount: "wall", label: "Computer Lab", targetYaw: 55 },
            { type: "link", to: "3f-step-seating", yaw: 52, pitch: -5, mount: "wall", label: "Step Seating", targetYaw: 70 },
            { type: "link", to: "3f-blue-corner", yaw: -174, pitch: -12, label: "Blue Corner", targetYaw: -110 }
          ]
        },
        {
          id: "3f-computer-lab",
          title: "Computer Lab",
          image: "photos/3f-computer-lab.jpg?v=b498190b",
          thumb: "thumbs/3f-computer-lab.jpg?v=92b0625b",
          start: { yaw: 58, pitch: -6, hfov: 100 },
          hotspots: [
            { type: "link", to: "3f-step-seating", yaw: 168, pitch: -6, mount: "wall", label: "Step Seating", targetYaw: 100 },
            { type: "link", to: "3f-meeting-pod", yaw: -174, pitch: -6, mount: "wall", label: "Meeting Pod", targetYaw: -100 }
          ]
        },
        {
          id: "3f-step-seating",
          title: "Step Seating",
          image: "photos/3f-step-seating.jpg?v=7332017c",
          thumb: "thumbs/3f-step-seating.jpg?v=4b808d84",
          start: { yaw: 82, pitch: -6, hfov: 100 },
          hotspots: [
            { type: "link", to: "3f-activity-area", yaw: 6, pitch: -12, label: "Activity Area", targetYaw: 30 },
            { type: "link", to: "3f-computer-lab", yaw: -60, pitch: -5, mount: "wall", label: "Computer Lab", targetYaw: 55 },
            { type: "link", to: "3f-meeting-pod", yaw: -114, pitch: -1, mount: "wall", label: "Meeting Pod", targetYaw: -100 },
            { type: "link", to: "3f-kids-lounge", yaw: -174, pitch: -12, icon: "kids", label: "Kids Lounge", targetYaw: 120 }
          ]
        },
        {
          id: "3f-activity-area",
          title: "Activity Area",
          image: "photos/3f-activity-area.jpg?v=e4708851",
          thumb: "thumbs/3f-activity-area.jpg?v=9518fe04",
          start: { yaw: 68, pitch: -5, hfov: 100 },
          hotspots: [
            { type: "link", to: "3f-activity-room", yaw: -30, pitch: -6, mount: "wall", label: "Activity Room", targetYaw: 0 },
            { type: "link", to: "3f-step-seating", yaw: -173, pitch: -12, label: "Step Seating", targetYaw: 150 }
          ]
        },
        {
          id: "3f-activity-room",
          title: "Activity Room",
          image: "photos/3f-activity-room.jpg?v=4d8ecb9f",
          thumb: "thumbs/3f-activity-room.jpg?v=bb285518",
          start: { yaw: 0, pitch: -8, hfov: 100 },
          hotspots: [
            { type: "link", to: "3f-activity-area", yaw: -155, pitch: -7, mount: "wall", label: "Activity Area", targetYaw: 68 }
          ]
        }
      ]
    },
    {
      id: "fourth-floor",
      lift: "4",                  // label on the lift button
      name: "4th Floor",
      subtitle: "IT Park",
      firstScene: "4f-lift-lobby",
      scenes: [
        {
          id: "4f-lift-lobby",
          title: "Lift Lobby",
          image: "photos/4f-lift-lobby.jpg?v=93a6548f",
          thumb: "thumbs/4f-lift-lobby.jpg?v=0d01d720",
          start: { yaw: 3, pitch: -6, hfov: 100 },
          hotspots: [
            { type: "link", to: "4f-lounge", yaw: 3, pitch: -16, label: "IT Park Lounge", targetYaw: -86 },
            { type: "link", to: "g-stairs", yaw: -99, pitch: -6, mount: "wall", label: "Lift · Ground Floor", targetYaw: -150 },
            { type: "link", to: "3f-stairs-success", yaw: 72, pitch: -16, mount: "wall", label: "Stairs to 3rd Floor", targetYaw: -30 }
          ]
        },
        {
          id: "4f-lounge",
          title: "IT Park Lounge",
          image: "photos/4f-lounge.jpg?v=f57f14e7",
          thumb: "thumbs/4f-lounge.jpg?v=9370fbbb",
          start: { yaw: 10, pitch: -6, hfov: 100 },
          hotspots: [
            { type: "link", to: "4f-lift-lobby", yaw: 94, pitch: -10, mount: "wall", label: "Lift Lobby", targetYaw: -177 },
            { type: "link", to: "4f-work-booths", yaw: -82, pitch: -14, label: "Work Booths", targetYaw: -96 },
            { type: "link", to: "4f-boardroom-side", yaw: 4, pitch: -14, label: "Boardroom Side", targetYaw: 12 },
            { type: "info", yaw: 113, pitch: 8, title: "Floor directory", text: "1 · SMVT\n2 · SBIL\n3 · Techno Kids\n4 · IT Park" }
          ]
        },
        {
          id: "4f-work-booths",
          title: "Work Booths",
          image: "photos/4f-work-booths.jpg?v=d45587b4",
          thumb: "thumbs/4f-work-booths.jpg?v=02557cff",
          start: { yaw: -50, pitch: -6, hfov: 100 },
          hotspots: [
            { type: "link", to: "4f-lounge", yaw: 84, pitch: -14, label: "IT Park Lounge", targetYaw: 98 },
            { type: "link", to: "4f-think-corner", yaw: 14, pitch: -14, label: "Think Corner", targetYaw: 14 }
          ]
        },
        {
          id: "4f-think-corner",
          title: "Think Corner",
          image: "photos/4f-think-corner.jpg?v=b378b4be",
          thumb: "thumbs/4f-think-corner.jpg?v=c7c91f64",
          start: { yaw: 20, pitch: -6, hfov: 100 },
          hotspots: [
            { type: "link", to: "4f-work-booths", yaw: -166, pitch: -16, label: "Work Booths", targetYaw: -166 },
            { type: "link", to: "4f-labs-corridor", yaw: 27, pitch: -12, label: "Labs Corridor", targetYaw: 92 }
          ]
        },
        {
          id: "4f-boardroom-side",
          title: "Boardroom Side",
          image: "photos/4f-boardroom-side.jpg?v=e6c781cf",
          thumb: "thumbs/4f-boardroom-side.jpg?v=b3fb2dfb",
          start: { yaw: -40, pitch: -6, hfov: 100 },
          hotspots: [
            { type: "link", to: "4f-boardroom", yaw: -129, pitch: -8, mount: "wall", label: "Boardroom", targetYaw: 30 },
            { type: "link", to: "4f-labs-corridor", yaw: -5, pitch: -14, label: "Labs Corridor", targetYaw: -22 },
            { type: "link", to: "4f-lounge", yaw: -168, pitch: -14, label: "IT Park Lounge", targetYaw: -176 }
          ]
        },
        {
          id: "4f-boardroom",
          title: "Boardroom",
          image: "photos/4f-boardroom.jpg?v=48969b5e",
          thumb: "thumbs/4f-boardroom.jpg?v=f5d664b8",
          start: { yaw: 60, pitch: -4, hfov: 100 },
          hotspots: [
            { type: "link", to: "4f-boardroom-side", yaw: -150, pitch: -4, mount: "wall", label: "Boardroom Side", targetYaw: 51 }
          ]
        },
        {
          id: "4f-labs-corridor",
          title: "Labs Corridor",
          image: "photos/4f-labs-corridor.jpg?v=bb37adb8",
          thumb: "thumbs/4f-labs-corridor.jpg?v=d9bd5d09",
          start: { yaw: 10, pitch: -6, hfov: 100 },
          hotspots: [
            { type: "link", to: "4f-computer-labs", yaw: 1, pitch: -14, label: "Computer Labs", targetYaw: -3 },
            { type: "link", to: "4f-think-corner", yaw: -88, pitch: -14, label: "Think Corner", targetYaw: -153 },
            { type: "link", to: "4f-boardroom-side", yaw: 158, pitch: -14, label: "Boardroom Side", targetYaw: 175 }
          ]
        },
        {
          id: "4f-computer-labs",
          title: "Computer Labs",
          image: "photos/4f-computer-labs.jpg?v=889b7ad8",
          thumb: "thumbs/4f-computer-labs.jpg?v=3bac5ecf",
          start: { yaw: 20, pitch: -6, hfov: 100 },
          hotspots: [
            { type: "link", to: "4f-computer-lab-1", yaw: -112, pitch: -10, mount: "wall", label: "Computer Lab 1", targetYaw: -68 },
            { type: "link", to: "4f-computer-lab-2", yaw: 34, pitch: -10, mount: "wall", label: "Computer Lab 2", targetYaw: -68 },
            { type: "link", to: "4f-labs-corridor", yaw: 177, pitch: -14, label: "Labs Corridor", targetYaw: -179 }
          ]
        },
        {
          id: "4f-computer-lab-1",
          title: "Computer Lab 1",
          image: "photos/4f-computer-lab-1.jpg?v=51bdefa0",
          thumb: "thumbs/4f-computer-lab-1.jpg?v=577f479f",
          start: { yaw: -20, pitch: -6, hfov: 100 },
          hotspots: [
            { type: "link", to: "4f-computer-labs", yaw: 112, pitch: -8, mount: "wall", label: "Computer Labs", targetYaw: 68 }
          ]
        },
        {
          id: "4f-computer-lab-2",
          title: "Computer Lab 2",
          image: "photos/4f-computer-lab-2.jpg?v=ffddd42c",
          thumb: "thumbs/4f-computer-lab-2.jpg?v=23977d14",
          start: { yaw: 20, pitch: -6, hfov: 100 },
          hotspots: [
            { type: "link", to: "4f-computer-labs", yaw: 112, pitch: -6, mount: "wall", label: "Computer Labs", targetYaw: -146 }
          ]
        }
      ]
    }
  ]
};

window.TOUR_HD = {"cols":8,"rows":4,"w":1488,"h":992,"url":"hd/","v":"?v=628a882a","places":["1f-ac-lab","1f-admin-office","1f-bike-lab","1f-bike-repairing-lab","1f-electrician-lab","1f-electrician-plumber-labs","1f-entrance","1f-lift-lobby","1f-mobile-lab","1f-office","1f-plumber-lab","1f-reception-lounge","1f-stairs-grind","1f-vocational-corner","2f-auditorium","2f-boardroom","2f-central-lounge","2f-garden-lounge","2f-green-corridor","2f-lift-lobby","2f-lounge","2f-main-hall","2f-meeting-corner","2f-prayer-area","2f-reception","2f-sofa-lounge","2f-stairs-hustle","2f-training-hall","3f-activity-area","3f-activity-room","3f-blue-corner","3f-computer-lab","3f-garden-corner","3f-kids-lounge","3f-lift-lobby","3f-lobby","3f-meeting-pod","3f-office","3f-reception","3f-stairs-success","3f-step-seating","4f-boardroom","4f-boardroom-side","4f-computer-lab-1","4f-computer-lab-2","4f-computer-labs","4f-labs-corridor","4f-lift-lobby","4f-lounge","4f-think-corner","4f-work-booths","g-entrance-ramp","g-main-gate","g-saylani-entrance","g-stairs","g-stairs-tomorrow"]};
if (window.TOUR_LITE) {
  Object.assign(window.TOUR_HD, { cols: 4, rows: 2, url: 'phone/hd/', ext: '.webp' });
  TOUR_DATA.parks.forEach(function (p) { p.scenes.forEach(function (s) { s.image = 'phone/' + s.image; if (s.thumb) s.thumb = 'phone/' + s.thumb; }); });
}
