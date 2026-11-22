# NightWatch: Command

*Kestrel Ridge · 0217 hrs. SENTINEL's night shift is coming up the valley.*

A Halo Wars–style real-time strategy game set in the world of **Sniper Cell: NightWatch**. It plays like
**Hell Pods** (defend and grow a base, drop squads anywhere by pod, counter the enemy's mix of
infantry, armor and air) but everything you see and hear is NightWatch: the Multicam Black operators,
SENTINEL's officers, juggernauts, bulwarks and titans, the patrol drones and spotlight helicopters, the
black van, the cyan / red / amber interface, the inked cel-shaded look, the night soundscape and the
recorded radio voices of Ra, Rōnin and Overwatch.

![Contact: fireteams trade fire with SENTINEL patrol drones and an Augment squad at night](docs/screenshots/onslaught-contact.png)

**Play:** serve this folder over HTTP and open `index.html` (everything is vendored, no build or install
needed to play):

```
python3 -m http.server 8080      # then open http://localhost:8080
```

## Screenshots

| Main menu | The command post |
| --- | --- |
| ![Main menu: NIGHT WATCH title, Onslaught, Skirmish and Spec Ops, the staging-area fireteam in the background](docs/screenshots/main-menu.png) | ![Command post at night: sodium-lit pad, ops block with cyan windows, uplink array, drone bay, motor pool and turrets](docs/screenshots/command-post.png) |
| **Skirmish: SENTINEL Garrison** | **Skirmish: SENTINEL Augments** |
| ![The Garrison compound: a data-center tower with lit office windows, helipad, barracks, titan armory and substation](docs/screenshots/skirmish-garrison-compound.png) | ![The Augment core: a hard-light temple of gunmetal, amber trim, cyan channels and red crystals](docs/screenshots/skirmish-augment-core.png) |
| **Spec Ops: Operation Cold Archive** | **NightWatch operators** |
| ![Spec Ops inside a SENTINEL data center: dark raised floor, server racks, helmet-cam feed](docs/screenshots/spec-ops-cold-archive.png) | ![Close-up of a fireteam: hooded shooter, ball-cap spotter and helmeted assaulter in Multicam Black](docs/screenshots/operators.png) |

## How the two games are combined

| Hell Pods | NightWatch: Command |
| --- | --- |
| ODST squads (6 troopers) | **NightWatch fireteams**: six operators built from the NightWatch operator model, in three looks per team: the shooter (urban-digital poncho, chest rig, goggles), the spotter (ball cap, headset, FDE plate carrier) and an assaulter (high-cut helmet). They carry NightWatch's weapons: the SENTINEL-pattern carbine, the K9 Hush SMG, the KR-50 Nightjar (Marksman research) and a suppressed sidearm. |
| Hellpods (orbital drop with a fire trail) | **Stealth drop pods**: matte-black hex capsules with cyan edge light and a red IR strobe, a white vapour trail on the way down, NightWatch's ram-air canopy blooming as a drogue just before touchdown, and six carbon petals that fold open to let the team out. |
| Drone hive (attack drone swarm) | **Hex drones**: NightWatch's cargo hexacopter re-fitted with a gun pod and cyan / red strobes, delivered in a drone crate. |
| Hover tanks | **Blackout vans**: NightWatch's extraction van, up-armoured with a roof gun. |
| The Brood (bio swarm, burrows in) | **SENTINEL Garrison**: berserkers (juggernauts with energy blades), bulwark lines behind hard-light walls, titans, spotlight helicopters and patrol drones. They breach from the service tunnels. |
| The Ascendancy (tech zealots, teleport in) | **SENTINEL Augments**: officer packs (they panic and flee, like NightWatch's cowardly officers), juggernaut trios with recharging energy shells, strike UAVs and hunter drones. They phase in on hard light. |
| Firebase → Station → Citadel | **Command Post → Relay Station → Black Site**: an ops block with cyan-lit windows, a lattice comms mast with a red aviation beacon, a satellite dish, sandbagged positions and server cabinets, lit by its own sodium lights. |
| Supply Depot, Drop Bay, Reactor, Armory, Air Pad, Vehicle Bay | Supply Depot (shipping containers), **Staging Area** (pod cradles), **Uplink Array** (dishes and a sweeping radar), Armory, **Drone Bay**, **Motor Pool** (with a van in the shed). |
| Hive core / Sanctum (Skirmish) | **SENTINEL Core**: a data-center tower with storeys of lit office windows, power substations, barracks, a titan armory, a helipad, watchtowers with searchlights and flak nests. The Augments get a hard-light temple instead. |
| Spec Ops: Operation Deep Splinter (warship) | **Spec Ops: Operation Cold Archive**: a SENTINEL data center: dark raised floor, cable runs, server racks as cover, the archive server with its slow amber beacon, and an exfil bird at the loading dock. |
| Orbital lance | **Overwatch strike** |
| Frag volley | **Sticky volley** |

The game modes are the same as Hell Pods: **Onslaught** (endless waves, co-op and split screen),
**Skirmish** (find and destroy a SENTINEL compound, Garrison or Augments, three difficulties) and
**Spec Ops** (six operators, one pod each). All of Hell Pods' rules carry over: pod charges and reload,
squad health pips and regeneration, the counter triangle (infantry > air > armor > infantry), modules,
research, turrets, bunkers, outposts, map objectives, fog of war, veterancy, online co-op over WebRTC and
face-to-face split screen.

## Look

- **Night**: a cold moon, navy haze and a starfield over Kestrel Ridge; dark meadow grass, bare tracks and
  grey rock, stands of pines along the draws. The compounds light themselves: sodium poles round the
  command post (warm pools of light and light cones), cold floodlights on SENTINEL ground, red hazard
  beacons, fireflies and low mist drifting through the valley.
- **Inked**: Sniper Cell's comic ink lines are drawn from the depth buffer (wherever 1/z bends:
  silhouettes and creases), over three-tone cel shading on units and buildings. The staging-area panel on
  the menu switches between **Inked** and **OG** graphics, like NightWatch.
- **Interface**: NightWatch's palette and type: near-black glass panels with cyan lines, amber buttons and
  accents, red for SENTINEL, Rajdhani headings over JetBrains Mono, and the title in white, red and cyan.
- **IR marks**: each operator's armband and patch glow in their commander's colour (amber by default;
  pick another on the menu), like IR markers under night vision.

## Sound and radio

- **Night soundscape** (NightWatch's `ambient.js`): wind that gusts and settles, trees stirring, field
  crickets and katydids around the camera, a distant frog, and now and then an owl, a dog or a high
  aircraft, all positioned in 3D around the view.
- **The radio net** (NightWatch's `voice.js` and recorded lines in `audio/vo`): every call opens with a mic
  click and a burst of static, sits on a crackling static bed and ends on a squelch tail (Overwatch adds the
  talk-permit chirp), and is subtitled as a typed terminal entry. RTS events use the recorded lines:
  - Overwatch: "Sniper cell, Overwatch. ISR on station." at the start, "Green light. Jump." on your first
    drop, "Backup inbound on your position." as waves come in (and "Night shift's augmented. Watch the
    towers." the first time the Augments attack), "You're spotted. Fight it out." when the command post is
    hit, "You're clear." when a wave is cleared, "Intel's out. Get to the van." on victory.
  - Ra and Rōnin: order acknowledgements ("Copy.", "Moving to my mark.", "Weapons free.", "Hold
    position."), contact calls with a compass bearing and range when a SENTINEL squad is first seen
    ("Multiple contacts north east, long range", "Eyes on a juggernaut west"), kill confirms ("Tango
    down.", "X-ray down."), "Medevac inbound." on reinforcements, "Copy, drone overwatch inbound." and more.
  - Lines are rate-limited so the net stays readable. Anything without a recording falls back to the
    device's own voice.
- Battle sounds use Hell Pods' synth, mixed into the same engine.

## Controls

Same as Hell Pods:

| Key | Action |
| --- | --- |
| Q | Drop a fireteam (Shift: keep dropping) |
| Left click / drag | Select / box select (double-click: all of type) |
| Right click | Move / attack / garrison |
| A, S | Attack-move, stop |
| G | Sticky volley (after research) |
| R | Reinforce selected teams |
| E | Overwatch strike |
| B / U | Drop bunker / unload selected bunker |
| H | Select the command post |
| Z / V | Drone crate / Blackout vans |
| Ctrl+1–9 / 1–9 | Set / recall control group |
| Arrows, screen edges, middle drag | Pan · Wheel: zoom · [ ] / , . rotate / tilt |
| Space / Tab / P | Center on selection / select army / pause |

Touch works as in Hell Pods (tap, drag squads, hold to ring-select, pinch, twist, two-finger tilt).

## Code

- `src/template.html` + `src/js/*.js`: the game, concatenated in filename order into `index.html` by
  `node build.js`. This is Hell Pods' engine with the NightWatch layer on top.
  - `03_nwbake.js`: turns NightWatch's scene-graph models (operators, SENTINEL troops, drones, helicopters,
    UAV, van, canopy) into instanced rigs. Each model is built once, posed, and its meshes are merged per
    body part (torso, thighs, shins, gun, rotors) with the material colours (and NightWatch's camo
    pattern) written into vertex colours. Glowing parts go to an unlit part so they bloom. Hell Pods'
    procedural walk, aim and recoil skeleton then animates them, so hundreds stay cheap to draw.
  - `04_nwaudio.js`: the bridge to NightWatch's audio engine, night ambience and radio net, and the map from
    RTS events to radio calls.
  - `00_setup.js`: night lighting, sky, the ink-line + fog-of-war pass and the grade.
  - `20_terrain.js`, `50_structures.js`, `65_hive.js`, `67_level.js`, `68_specops.js`: the night valley,
    command post, SENTINEL compounds and the data center.
  - All tuning (units, weapons, damage table, modules, research, waves) is in `10_data.js`.
- `sc/`: Sniper Cell's modules, used as-is (avatar, SENTINEL units, drones, van, UAV, arms, ambience,
  radio, sfx). The only change is that `camoMaterial` records its camo colours so the baker can reprint them.
- `audio/vo/`: NightWatch's recorded radio lines and manifest.
- `vendor/`: three.js r170 (and the add-ons used) and PeerJS.

Online co-op uses the free PeerJS broker for the handshake only (`nwcmd-` peer IDs), then plays
peer-to-peer, exactly as Hell Pods does. Split screen (one tablet, two players) works as before.

## Credits

Built from two of the same author's projects: **Sniper Cell: NightWatch** (models, look, audio, voices)
and **Hell Pods** (RTS rules and engine). Radio voices were rendered with Kokoro (Apache-2.0).
three.js and PeerJS are MIT licensed (see `vendor/`).
