# CarBou gameplay

The sources for this file:
- the decompiled `CARBOU.EXE` (`re/out/carbou.c`, Ghidra 12.2, 2 MB)
- the scripts in `SCRIPTS/`
- the strings of the EXE and of the Adibou gob scripts (`sciences/INTRO_AP.STK`)
- a **local transcription of all 175 voice files** (whisper.cpp, model `small`; the audio
  stayed on this machine): `samples/transcripts.tsv`

Quotes in French are what Adibou or the on-board computer says. Confidence markers:
- **Sure**: the code or the data shows it.
- **Likely**: strong evidence.
- **Guess**: an assumption.

## In one paragraph

CarBou is a free-roaming, child-friendly driving game in a small 3D world, the "pays
des sciences". The child drives Adibou's cartoon car between the places of the CD: the
farm, the castle, the space base, the lab, Adibouville and Adibou's house. There is also
a garage and a race circuit. An on-board computer with a talking mouth gives directions
("Prochaine à droite, c'est la ferme") and road-safety advice: traffic lights, stop
signs, roundabouts, pedestrian crossings, slowing down in town. Characters and animals by
the road react to the horn. The car uses fuel and can break down. On the circuit the
child races Plop, Bouzigouloum and the ghost.

**Driving into a place's road ends CarBou.** Adibou then opens that activity. CarBou is
the 3D "hub" between the activities of *Nature et Sciences*.

## Launch and return: the Adibou ↔ CarBou contract (Sure)

The Adibou side is the gob scripts in `INTRO_AP.STK`, which ScummVM runs. The strings
there: `grp ReadCarBou`, `<ME>TEMP\carbou.pho`, `Conduite\carbou.exe`,
`DATA\retour.inf`.

1. Adibou writes `TEMP\CARBOU.PHO`, an INI-format text file. Section **`[DEV]`** holds
   `Lieu`, `FirstTime`, `Essence`, `EtatVoiture`, `Klaxon`, `CouleurVoiture` and
   `Niveau`. The values come from the child's profile, `DATA\CARBOUxx.pho`
   (`grp ReadChildCar`).
2. Adibou starts `APPLI_05\Conduite\carbou.exe`. The EXE takes a mutex `CarBouMutex`,
   finds Adibou's window (`MDOwindowClass`) and runs in its own window.
3. CarBou reads `[DEV]` in `FUN_0040f1a0`. The path is `[General] SharedDir` of
   `CARBOU.INI` (`..\..\Temp\`) + `CARBOU.PHO`. Defaults: `Essence` 10000,
   `EtatVoiture` 100, `Klaxon` 1, `CouleurVoiture` 4.
4. On exit, CarBou writes section **`[Conduite]`** of the same file (`FUN_0040f960`):

| Key | Value |
|---|---|
| `Temps` | total driving time in ms |
| `EtatVoiture` | `"50"` if the car's state < 100 **or** Temps > 300 000 ms (5 minutes), else `"100"`: the car needs repair after 5 minutes of driving |
| `Lieu` | the place reached: a module number from the table at `this+0xD5C + i·0x20` |
| `Essence` | remaining fuel; 0 becomes 100 |
| `QuitteVolontaire` | 1 if the child left with the door icon |
| `Niveau` | the driving level, which can change on the map |
| `Distance` | distance driven, `%10.2f` |

5. Adibou reads `[Conduite]`, keeps `Temps`, `Distance` and `NbFois` as statistics
   (`Statistic / Utilisation`), and saves the car state. It then opens the activity for
   `LIEU` (`BS_MODUL.TOT`), the garage (`BS_GARAG.TOT`) or the quit screen, through
   `DATA\retour.inf`. If CarBou did not run, Adibou shows "Conduite pas chargée".

**Car customisation is not in CarBou.** `CCARBOU.EXE` is only the DirectX 3D
configuration tool. The garage is an Adibou gob screen (`BS_GARAG.TOT`). Adibou says,
in `KADCA05`: *"Ça, c'est le garage. Tu peux y faire réparer ta voiture, la repeindre,
faire le plein d'essence ou encore changer de klaxon."*

The garage edits only four values, which CarBou then applies:

| Value | Effect in CarBou |
|---|---|
| `CouleurVoiture` | recolours `x3ds_mat_bcarros` |
| `Klaxon` | plays `Sounds\Klaxon%02ld.S8B`, 10 horns |
| `EtatVoiture` | the car's state |
| `Essence` | the fuel |

The garage stays in ScummVM, so no customisation screen needs porting. Only the PHO
contract does.

## The world (Sure)

The world is one connected map, about 400 × 400 units, split into 10 scene files. Start
points (`DATA/MODULES.INI`) depend on where the child comes from:

| Place | Start (x, y, z) | Heading | Activity behind it (transcription) |
|---|---|---|---|
| Envi | −80.8, 0.7, 155.9 | 202° | entrance of the ghost world ("pays des fantômes") |
| Ville | 60.6, 0.7, 180.7 | 147° | Adibouville: "le lieu de la vie quotidienne" |
| Chateau | 166.7, 0.7, 57.3 | 62° | "mon château fort pour voyager dans l'histoire" |
| Espace | 140.7, 1.25, −52.1 | 149° | "ma base spatiale pour découvrir la géographie de la Terre" |
| Labo | 152.8, 1.56, −136.9 | 41° | "mon laboratoire pour étudier les techniques" |
| Ferme | −152.0, 0.77, −26.8 | 293° | "la ferme pour découvrir la nature et les animaux" |
| Garage | −13.3, 2.13, −25.7 | 29° | repair, paint, fuel, horn |
| Circuit | 42.6, 1.34, 30.6 | 46° | race against Plop, Bouzigouloum and the ghost |

Adibou's house is also reachable, from the sounds `KORO*` ("la maison d'Adibou").

**Zones (Sure).** `MAP/PLANVIEW.BMP` paints every road with a zone number from 1 to 71.
The game reads the pixel under the car each frame. The zone drives three things:
- **Visibility**: `VIEWZON*.INI` hides frames per zone.
- **Road events**: the table below.
- **The ghost world**: the zone transitions 41↔42 and 36↔47 switch to it. It has its own
  ambience (`AMB_FANT`), storm textures (`STORM1-5`), thunder (`TONERRE`) and 2D ghost
  events (`CF-EVT01..`).

## Road events: the hard-coded zone table (Sure for the mechanism, Likely for the details)

`FUN_00420290` builds a table of 256 entries × 0x30 bytes, one entry per zone. Each entry
can hold:
- an "in" function and an "out" function
- a link to a neighbour zone, the zone the car comes from
- a 4-character sound code `XXnn`, which plays `Synchro\KORXXnn.S8B` with lip-sync

`re/zone_table.py` extracts the table from the decompiled code into
`re/out/zone_events.json`. It finds 75 zones with data and 26 sound codes. Every code
exists in `SYNCHRO/`.

| Function | Count | What it does (from the names and the voices) |
|---|---|---|
| `Fonction_Module` | 8 entries, zones 10–17 | the road into a place: **ends CarBou** and returns `Lieu` = 1..8 |
| `In_Panneau_Func` / `Out_Panneau_Func` | 28 / 54 | direction announcements at junctions: `KOR{C,E,G,L,M,N,O,V}{D,G}nn` = farm, space, castle, lab, garage, circuit, house, town × right or left, for example *"Si tu veux aller vers la ferme, tourne à droite"*; warnings `KORV101` *"Attention, virage en S !"*, `KORV201` *"virage serré"*, `KORLI01` *"Ralentis ! On arrive à la ville !"*; `KORFD/FG` *"Prends la prochaine à droite si tu veux traverser le pays des fantômes"* |
| `Out_Init_RP` / `Out_Test_RP` | 1 / 8 | roundabout: `KORRP01` *"Tu arrives à un rond-point"*, `KORRP02` *"Ne te trompe pas de sens !"*, `KORRP03` *"Tu es dans le mauvais sens."* |
| `Out_Check_Vitesse_Func`, `Over/Out_Test_Vitesse_Func` | 3 | speed checks; Likely the town limit |
| `Fonction_Out_Zone_no_conso` | 1 | a zone with no fuel use (`no conso`); Likely the circuit |
| `Reset_Panneaux_Func` | | resets the announcements |

**Other events** come from C++ code and the scripts:
- **Traffic lights** (`FEUX.SMA` + C++): `KORFE01` *"Si le feu est rouge, arrête-toi !"*,
  `KORFE02` *"C'est très bien !"*, `KORFE03` *"Hé ! Tu as grillé le feu rouge !"*,
  `KORFE04` *"Tu peux y aller. Le feu est vert."* The script cycles green 40 s, orange
  2 s, red 20 s. The C++ code reads the light's flag 0: 0 = red, 1 = green, 2 = orange.
- **Stop signs:** `KORST03` *"Il faut s'arrêter quand tu rencontres un stop"*, then
  `KORST01` *"Il n'arrive personne. Tu peux y aller."*
- **Animal on the road:** `KORS001` *"J'aperçois un animal qui traverse la route !"*,
  `KORS002` *"Klaxonne un coup pour le faire partir !"*, `KORS003` *"Ouf !"*. The horn
  sends stimulus 400.
- **Roadside characters** (`*_ALEA*.SMA`, `ALEA.DDD`): about 16 characters, such as
  Champi, Lapin, Plop, Kangourou, Vache, Grenouille, Tortue, Serpent, Dragon, Escargot,
  Éléphant, Monstre and Plante. Each is an animated `pl-*` plane or `s-*` sprite with
  VMD textures. Each idles in a loop and plays a random reaction when the car comes near
  or honks (the `POF` interaction radius). `AleaScr` (1..3) chooses one of three
  placements.
- **Advice and idle lines:** `KORC00x` road-safety advice, such as *"Quand on traverse
  la route, il faut toujours regarder à droite et à gauche"*. `KORNA0x` idle lines:
  *"Tu es toujours là ?"*, *"Si tu es perdu, va voir la carte."*
- **Fuel and breakdowns:**
  - Fuel goes down with the distance driven (`FUN_0040faf0`), except in "no conso"
    zones, in the circuit and in some modes.
  - When fuel is low: `KORET01` *"Tu devrais aller au garage faire le plein"*.
  - When it runs out: `KORET02` *"on n'a plus d'essence"*. The pump truck comes (VMD
    `CX-POM01/02`, sound `KORET03-05`).
  - A random puncture: `KORET20` *"Je crois qu'on a crevé"*. The tow truck comes (VMD
    `CX-GAR01/02`, `KORET21-22` *"J'avais dû rouler sur un clou"*). There is a `CLOU.BMP`
    texture.

## Levels (Sure that they exist, Likely for the effects)

`Niveau` 1 to 3. The child chooses it on the map (`Choix Niv1-3`, `WEXNI01-03`): *"Plus
tu choisis un niveau élevé, plus il t'arrivera d'aventure sur la route."* Effects:
- `REGLAGES.INI [NivN] MinSpd/MaxSpd`: the opponents' speed range on the circuit.
- The race length: *"Tu as deux / quatre / six tours à faire"* (`KADNX30-32`). Likely
  levels 1, 2 and 3.
- The number of road events. Guess: the chance of breakdowns and animals.

## Controls (Sure)

**Keyboard:**
- Up arrow: accelerate. Left and right arrows: steer. Down arrow: brake (`KADIC05-08`).
- Space: horn (`KADIC12`).
- `FUN_00421790` polls `GetAsyncKeyState` for A–Z, F1–F12, Space, Enter and the four
  arrows.

**Mouse, cockpit icons (`Cockpit *` zones):**
- the steering wheel (animated)
- the car radio, Adibou FM (`Radio1-7`), on and off
- the on-board computer, with the mouth
- the fuel gauge
- the horn
- the map
- help (`?`), which enters help mode: click an element to hear its description
- change view, inside or outside (`CamIn` and `CamOut`); *"dans les deux cas, tu peux
  conduire"*
- quit (the door), with a yes/no confirmation (`KADQU01`)

**The map** (`CARTE.BMP`): the car blinks where it is (`CLign*`) with an arrow for its
heading. The child can click a place to hear about it, and change the level.
`WMXQU01X`: *"Clique l'endroit où tu veux revenir !"*; Likely a teleport back to a
place after getting lost or quitting the circuit ("Retour Carte").

**Cheats:** typing `Valentin`, `Doryan` or `BouCheats` shows developer pictures
(`Map\Valentin.bmp`, `Doryan.bmp`, `RodPuma.TGA`).

## Driving physics (Sure, ported in `src/engine/car.ts`)

The player car runs the `AccelWheel` action (`FUN_00427ad0`, vtable `0x475EA8`), set up
by `FUN_004110b0` from `REGLAGES.INI VoitureUtil`:

```
MaxWheel 0.07  IncWheel 0.005  MaxSpeed 0.6  IncSpeed 0.04  DecMotor 0.01  DecBrake 0.04
```

The numbers are units, or radians, per tick. A tick is 66 ms: `dt = Δms × 0.0151515`,
capped at 1.5 (`FUN_00428230`).

**Speed** (a scalar, along the car's local +Z): `VxMoveable::Translate(0, 0, speed·dt)`.
- Accelerate: `speed += IncSpeed·dt`, up to MaxSpeed. The cap is 3 × MaxSpeed when the
  flag at `+0x84` is 1; Likely the race.
- Release: `speed −= DecMotor·dt`; reversing speed recovers at 2·DecMotor.
- Brake: `speed −= DecBrake·dt`, then a stop below 0.01.
- Top speed: 0.6 / 0.066 s ≈ **9.1 units/s**, crossing the 400-unit world in about 45 s.

**Steering:** a wheel angle `w` per tick, `VxMoveable::Rotate(0, 1, 0, w·dt)`.
- Pressing builds `w` with a decaying boost: the first step is
  `(dt·2·IncWheel + IncWheel)·dt`, and then the increment halves each step, up to
  MaxWheel. Max yaw rate: 0.07 / 0.066 ≈ 61°/s.
- Releasing returns `w` to 0 at `2·IncWheel·dt`.
- Counter-steering first reduces `w` by a third per step.
- **Yaw does not depend on speed**: the car turns in place. This is a deliberate
  simplification for children.

**Ground:** `ASeqGround` / `AGROUND` sets the height from the `ROUTE.DDD` triangles and
`ROAD.NFA`.

**Road edges:** the quad corridors (`Route65` and `Route85`) and `Bounce` (`BumpBack`,
`CrashSpeed`) keep the car near the road. `PneuCrev` and `Choc` are the sounds. Likely:
the car is pushed back onto the road rather than crashing.

## The circuit race (Sure for the flow, Likely for the details)

`CircuitManager`, `RACEMAN`, `RACE.POF`, `PATHES/*`:

1. *"Nous voilà sur le circuit… Je te présente les autres concurrents : mon ami Plop !
   Le vilain Bouzigouloum ! Le fantôme ! Toi !"* (`KADNX10-23`, pictures `PodPlo`,
   `PodMon`, `PodFan`).
2. *"Tu as deux/quatre/six tours à faire. Le gagnant est celui qui franchit la ligne
   d'arrivée en premier. Quand tu es prêt, clique !"*
3. Start lights: VMD `depar0-4` with *"Trois ! Deux ! Un ! Partez !"*.
4. **Opponents.** Three AI cars, `CARPLOP`, `CARGLOU` and `CARFAN`, follow one of the 21
   racing lines each (`ASeqFollowRace1-3`, `ASeqChoose1-3`). They choose a new line
   after a collision (`RACE.POF`). Their speed comes from `MinSpd/MaxSpd` per level, and
   their engine sound changes pitch (`ASeqPitchMoteur`).
5. **During the race:** a mini-map (`FondCirc`, red arrow = you, blue arrows = the
   others), the ranking panel (`Class1-6`) and the lap counter (`Laps`). Encouragement:
   *"Vas-y champion ! Prends tes virages à la corde !"*. Countdown: *"Plus qu'un tour !"*.
6. **End:** *"On est arrivés ! Allons voir le classement."* A podium with a photo
   (`PodFoto`). If the child wins: *"Bravo champion ! Tu as gagné !"*, then a song (VMD
   and sound `Danse15`). Then *"Veux-tu refaire une course ?"*.

**Scoring:** no points. The only result is the race rank. The time and the distance go
back to Adibou as statistics.

## How it ends (Sure)

- Driving into a place's entry zone (`Fonction_Module`) saves `[Conduite] Lieu = n`, and
  CarBou exits. Adibou then opens that activity.
- The quit door, after the yes/no box, sets `QuitteVolontaire = 1`.
- Either way, `FUN_0040f960` writes `[Conduite]` and the window closes. The
  `MDOwindowClass` window comes back to the front.
