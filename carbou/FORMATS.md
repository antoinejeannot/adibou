# CarBou data formats

CarBou is the 3D driving activity of *Adibou 2: Nature et Sciences* (Coktel Vision, 1998).
Its folder is `sciences/APPLI_05/CONDUITE/` (55 MB). This file documents every data
format in that folder. All of it comes from static analysis: hexdumps, parsers, and the
disassembly and decompilation of `CARBOU.EXE` with radare2 6.2 and Ghidra 12.2. No
binary was run.

The TypeScript parsers in `src/formats/` read **every file** of the folder without error:
923 files in `tools/parse-all.ts`, and the output is in `re/out/parse-all.txt`.

Confidence markers:
- **Sure**: the parser reads all the files, and a render or the decompiled code confirms the result.
- **Likely**: strong evidence, but no direct confirmation.
- **Guess**: an assumption.

Addresses are virtual addresses (VA) in `CARBOU.EXE`. To get the file offset, subtract
`0x401600` in `.data` and `0x400C00` in `.rdata`.

## Summary

| Folder / file | Count | Format | Role | Confidence |
|---|---|---|---|---|
| `MODELS/*.DDD` | 49 | binary, "DdD " | 3D scenes: world zones, ground, cars | Sure (parsed and rendered) |
| `TEXTURES/` `TEXNORM/` `TEXLIGHT/` `*.BMP` | 281+19+19 | Windows BMP, 8 bit, 256-colour palette | textures; index 0 = transparent | Sure |
| `MAP/*.BMP` (+1 TGA) | 107 | BMP 8/24 bit, some RLE8 | 2D interface: cockpit, map, cursors, zone map | Sure |
| `PATHES/*.PTH` | 21 | text `v x z` | race lines across the circuit (0%..100%) | Sure (rendered) |
| `PATHES/*.DPH` | 2 | text `v x z` | circuit borders (outer/inner pairs) | Likely |
| `PATHES/BOUZY.DOD` | 1 | text, 12 integers | race opponent tuning | Guess |
| `QUADS/*.QAD` + `*.VRT` | 8+6 | text `v`, `f a b c d`, `nf n nf …` | road corridor as quads, with adjacency | Sure (rendered) |
| `GROUND/ROAD.NFA` | 1 | text `#nf n# …` | neighbour faces of each `ROUTE.DDD` triangle | Sure (count matches) |
| `SCRIPTS/*.SMA` | 15 | text "SMA txt 1.00" | actor and behaviour scripts | Sure (parsed) |
| `SCRIPTS/*.POF` | 10 | text "POF txt 1.00" | collision and interaction descriptors | Sure (parsed) |
| `SOUNDS/*.S8B` | 187 | "S8B" + 8-bit companded PCM | sound effects, Adibou's voice, music | Sure (decoded and transcribed) |
| `SYNCHRO/*.S8B` + `*.TAC` | 94+94 | S8B + lip-sync track | the on-board computer's voice and mouth shapes | Sure (S8B), Likely (TAC values) |
| `VMD/*.VMD` | 237 | Coktel VMD v1, 8 bit, no Indeo | animated textures, 2D overlays, cut-scenes | Sure (ffmpeg and ScummVM decode it) |
| `DATA/*.INI` | 9 | Windows INI | start points, physics, volumes, textures, visibility | Sure |
| `CARBOU.INI`, `CCARBOU.INI` | 2 | INI | paths and the texts of the config tool | Sure |
| `COND3D.BMP` | 1 | BMP 400×240 | splash or config picture | Likely |

## MODELS/*.DDD: 3D scenes (Sure)

The DDD loader is the `TheDDDLoader` actor in `CARBOU.EXE`; its error message is "Not a
DDD file !!". It builds VX3D objects through the `VX3D.DLL` exports: `Vx3DCreateTriMesh`,
`SetFaceVertexIndex`, `Vx3DCreateMaterial`, `Vx3DCreateSprite3D`, and others.

### Header (0x48 bytes)

```
00000000: 4464 4420 0000 0100 0100 0000 cdcd cdcd  DdD ............
00000010: 0300 0000 4800 0000 0a00 0000 7f00 0000  (3 textures @0x48) (10 materials @0x7f)
00000020: 0100 0000 a403 0000 0100 0000 7f4c 0000  (1 mesh @0x3a4)    (1 frame @0x4c7f)
00000030: 0000 0000 d74c 0000 0000 0000 d74c 0000  (0 sprites)        (0 unused)
00000040: 0000 0000 d74c 0000                      (0 hierarchies)            CARBOU.DDD
```

| Offset | Type | Value |
|---|---|---|
| 0 | char[4] | `"DdD "` |
| 4 | u32 | `0x00010000` (version) |
| 8 | u32 | 1 |
| 0xC | u32 | `0xCDCDCDCD`, uninitialised MSVC heap memory |
| 0x10 + 8·i | u32 count, u32 offset | 7 sections, for i = 0..6: textures, materials, meshes, frames, sprites, (unused, always 0), hierarchies |

### Record framing

Every record starts with the tag `u16 type, u16 0xDDD0` and ends with the tag `type+1`.

| Open/close tag | Record |
|---|---|
| 1 / 2 | texture: zero-terminated file name, for example `PHARE2.BMP` |
| 3 / 4 | material |
| 5 / 6 | mesh |
| 7 / 8 | frame (moveable) |
| 9 / 10 | sprite |
| 13 / 14 | hierarchy |

### Material (tag 3)

The material starts with a zero-terminated name (`x3ds_mat_*`), followed by 56 bytes:

| Offset | Type | Field |
|---|---|---|
| +0 | u32 | flags: `0x02` default; `0x22` on every `tr-*` material, so `0x20` = colour-keyed transparency; `0x12` on `df-chrome` and `df-roue` (Likely: a special shading mode) |
| +4 | f32[4] | diffuse RGBA |
| +20 | f32[3] | emissive RGB |
| +32 | f32 | specular power (15 or 20) |
| +36 | f32[3] | specular RGB |
| +48 | u32 | 0 (unknown) |
| +52 | i32 | texture index, −1 = none |

### Mesh (tag 5)

| Field | Type | Meaning |
|---|---|---|
| name | char[] | zero-terminated |
| a | u16 | always 1 |
| litMode | u16 | 1 = lit; 2 = unlit (normals are NaN). Matches the `VxMesh::SetLitMode` import. Only `pl-*` planes use 2 |
| nVerts | u32 | |
| nFaces | u32 | |
| vertices | nVerts × 32 bytes | position f32[3], normal f32[3], uv f32[2]; checked: normals have unit length |
| faces | nFaces × 32 bytes | u32 v0, u32 v1, u32 v2, u32 0, f32[3] face normal, u32 material index |

### Frame (tag 7)

A frame is a zero-terminated name (`x3ds_<object>`), then a 4×4 f32 matrix in Direct3D
row-vector layout (translation in elements 12..14), then a u32 mesh index.

Read as column-major, this array is exactly the matrix three.js expects. The renders in
`screenshots/` confirm it.

**Exception:** the frame of the car models has a degenerate matrix: the axes are
permuted and the scale is 1.82. The game overrides it with `VxMoveable::SetPosition` and
`SetRotation` in `FUN_0040f1a0`. The viewer uses identity for the cars.

### Sprite (tag 9)

A sprite is a name (`x3ds_s-*`), a 4×4 matrix and a u32 **material** index: `s-arbb*`
uses the material `tr-arbb`, and `s-fleu*` uses `tr-fleur0`.

These are `VxSprite3D` objects: textured, colour-keyed quads for trees, flowers, rocks
and pillars. Their geometry:
- width = |row 0| of the matrix
- height = |row 2|
- centre = the translation

The viewer draws them as billboards that turn about the Y axis. The original
orientation mode is a **Guess**. The renders look right.

### Hierarchy (tag 13)

`Hierarchy_x3ds_<frame>` is followed by u32 lists of child indices. The format is
decoded only in part, and the raw bytes are kept. Rendering does not need it: frame
matrices are already in world space.

### Detail levels and scenes

The detail levels come from the strings `Models\x*.ddd`, `s*.ddd` and `l*.ddd`, and from
CCARBOU's `Detail` option:
- prefix `X` = maximum detail
- prefix `S` = medium detail
- prefix `L` = light detail
- files without a prefix are not referenced by the EXE (Likely: the authoring versions)

| Scene file | Role |
|---|---|
| `ENVI` | Environment; entrance of the ghost world |
| `VILLE` | Adibouville |
| `CHATEAU` | the castle |
| `ESPACE` | the space base |
| `FERME` | the farm |
| `GARAGE` | the garage |
| `CIRCUIT` | the race track |
| `SAPIN` | the fir forest, ghost world (Likely) |
| `VERGER` | the orchard |
| `TROUTE0` | the roads and the terrain |
| `ALEA` | random roadside characters, placed by scripts |
| `ROUTE.DDD` | 1 mesh, 1 595 triangles, 21 materials: the drivable surface. It is used for ground following with `GROUND/ROAD.NFA` (1 595 entries). It is probably not drawn |
| `RCIRCUIT.DDD` | the same for the circuit |
| `CARBOU`, `CARPLOP`, `CARGLOU`, `CARFAN` | the player's car, and the cars of Plop, Bouzigouloum and the ghost. One mesh each, 302 to 322 triangles. The materials are named after the parts (`bcarros` = body, `toit` = roof, `aileron` = spoiler, `langue` = tongue, `feuav` and `bfeuar` = front and rear lights) |

The X world is 10 zone files, 8 804 triangles and about 1 100 sprites; all 49 DDD files
together hold 35 601 triangles. The viewer draws the X world at **5 000 to 11 000
triangles and 600 to 1 700 draw calls, at 60 fps** in Chromium and in WebKit.

## Textures (Sure)

The textures are plain Windows 3.x BMPs, 8 bit, with a 256-colour palette:
- `TEXTURES/` holds 32×32 to 128×128 images (power-of-two sizes).
- `TEXNORM/` (128 px) and `TEXLIGHT/` (64 px) hold two versions of the same 19 large
  textures. CCARBOU picks one set (the strings `TexNorm` and `TexLight`).
- Two textures are 1 bit.

**Colour key:** palette index 0 is black (0,0,0) in every palette. It fills the
background of every `tr-*` texture: 2 133 of the 4 096 pixels of `ARB64A.BMP`, and
14 851 of the 16 384 pixels of `WKANGOUX.BMP`. It is transparent when the material flag
`0x20` is set. Sure in practice: the trees render cleanly with `alphaTest`.

**Texture sets:** `DATA/TEXBASE{X,S,L}.INI` list the textures to preload:
- `[Permanent]` gives `NbTex` and `TexName=a.BMP;b.BMP;…`.
- One section per frame (`[x3ds_villbase]`) gives `LocalTex`.

These sets drive VRAM residency only. A WebGL port can ignore them.

**Animated textures:** the `PlayVMD` script action names a texture (`TexName :
BALANCE.BMP`). The VMD frames replace the pixels of that texture
(`VxTexture::LockSurfacePtr`), at 12 fps.

## MAP/: 2D interface (Sure)

- `CARTE.BMP` and `CARTEOTO.BMP` are the map of the "pays des sciences", 640×400, 24 bit.
- The other images are the cockpit and the interface: `CockUp/Dn/Lf/Rg`, `CokVolan`
  (steering wheel), `OrdiA/E/I/O/U/Rien` (the computer's mouth), cursors `C*.bmp` and
  `LC*.bmp`, the race interface (`Laps`, `Class*`, `FondCirc`, `MapArrow`), the podium
  (`Pod*`), the yes/no box (`OuiNon320/512/640`) and the level icons.
- Four are RLE8, which the decoder supports.
- `RODPUMA.TGA`, `VALENTIN.BMP` and `DORYAN.BMP` are developer credits, shown by the
  cheat codes `Valentin`, `Doryan` and `BouCheats`.

### MAP/PLANVIEW.BMP: the zone map (Sure)

`PLANVIEW.BMP` is 512×512 pixels, 8 bit. Each pixel is a palette index from 0 to 71 that
encodes a **zone number**. The roads are painted in zones; see
`screenshots/08-planview-zones.png`.

`FUN_0041fd90` reads the pixel under the car at `(x + 256, 256 − z)`, with 1 pixel = 1
world unit, through `mcBitmap08::GetPixel`. The zone number then indexes three things:
- `DATA/VIEWZON{X,S,L}.INI`: in `[ZoneNNN]`, `Hide=` lists the frames to hide while the
  car is in that zone (manual occlusion culling). The viewer applies it with `?viewzones`.
- The hard-coded zone event table; see GAMEPLAY.md.
- The ghost-world transitions: when the zone changes between 41 and 42, or between 36
  and 47, the car enters or leaves the ghost world.

## PATHES/ (Sure for PTH, Likely for DPH)

**`CIRCUITnn.PTH`** files are text:

```
# Circuit0.pth / # 158  Vertice / v  -21.681765   52.958649 … / # 1  CIRCULAR
```

Each file is a closed loop of 158 (x, z) points. There are 21 files, for nn = 0, 5, …,
100. They are the racing lines from one border of the track (0%) to the other (100%).
They match the 3D track exactly (`screenshots/02-overview-paths.png`). The AI opponents
pick a line (`CHOOSEPATH`, `ASeqChoose1..3`, `ASeqFollowRace1..3`).

**`CIRCUIT.DPH`** and **`CIRCUIT90.DPH`** hold 316 points = 158 pairs. Each pair is about
9.9 units apart, which is the width of the track, so they are the outer and inner borders.

**`BOUZY.DOD`** holds the integers `11 1 1 1 1 1 1 1 1 1 4 4`. The EXE loads it near the
race code (`Pathes\bouzy.dod`). Bouzigouloum is the villain opponent. Meaning: **Guess**,
a list of path choices or per-lap behaviour.

## QUADS/ and GROUND/ (Sure)

**`ROUTEnn.QAD`** files (nn = 50, 65, 70, 75, 80, 85) are text:
- `v x z` gives 990 vertices.
- `f a b c d` gives one of 498 quads.
- `nf n nf i j k` gives the neighbour quads of the last quad.

They describe the road network as a strip of quads, and they match the 3D roads
(`screenshots/02-overview-paths.png`, cyan). nn is the percentage of the road width:
the mean width of a vertex pair is 3.0 at nn = 50, 3.9 at 65 and 5.1 at 85.

`ROUTEnn.VRT` holds the same vertices without the faces. `RCARBOU.QAD` and
`RCARBOU3.QAD` hold the faces only, with 3 extra neighbour links: a shortcut. The EXE
loads `Quads\Route65.vrt`, `Route85.vrt` and `Rcarbou.qad`. Likely: two corridors, one
to detect "on the road" (65%) and one to push the car back (85%).

**`GROUND/ROAD.NFA`** has 1 595 lines `#nf n# i j k …`, one per triangle of `ROUTE.DDD`:
the triangles that share a vertex with it (`mcMeshInfo::ReadNearFaces`). The ground
following actor (`AGROUND`) uses it to walk from triangle to triangle and find the
ground height.

## SCRIPTS/: SMA and POF (Sure)

Both are text, Latin-1, CRLF. The header is `SMA txt 1.00` or `POF txt 1.00`. `//`
starts a comment, and the comments are in French.

### SMA

The grammar:

```
Actor <name> { Moveable : x3ds_<frame>   InitPosition : x,y,z
  ActionSequence <name> { ImmediateStart : 1  Mode : Loop  LaunchStims : 400  ResetStims : 9
    Action <name> { EndCounter : 0  Mode : Loop
      ActionType <Type> { <Key> : <value> … } } } }
ActiveActors { name … }
```

| ActionType | Uses | Parameters |
|---|---|---|
| ActorSetFlag / ActorTestFlag | 992 / 453 | NumFlag, Value (a test blocks until the flag equals the value) |
| PlayVMD | 687 | VMDName, TexName, Fps (12), Cache (FullCache), Distance |
| StartSeq / ResetSeq / ListeningSeq / WaitSeq / PlaySeq / PauseSeq | 541 / 535 / 532 / 156 / 25 / 15 | SeqName |
| RandomStartSeq | 311 | `Sequences : A,B,C` |
| RandomWait / Wait | 262 / 29 | MinDelay, MaxDelay / Delay (ms) |
| Goto | 178 | InitPosition, EndPosition, InitRotation, Step |
| SendStimulusSolo / SendStimulus | 96 / 12 | ActorReceptor(s), StimulusValue |
| SetMaterialColors | 75 | MaterialName, Diffuse r,g,b,a (traffic lights) |
| Bump | 48 | |
| PlaySound3D / StopSound | 9 / 4 | Sound, Volume, Distance |

The EXE knows more action types than the scripts use: Towards, Strafe, PlaySound,
PitchSound, Passivate, Bounce, Aground, AccelWheel and Activate. Most of them are
created in C++ for the player car and the race (`ASeqAccelWheel`, `ASeqGround`,
`ASeqAutoDrive1..3`, `ASeqBump`).

**Stimuli are integers.** Examples: 400 = horn or approach, which triggers a character's
"coucou"; 300 to 303 = traffic light states; 9 and 10 = race crowd off and on.

**Files:**
- `FEUX.SMA`: the traffic lights. Light 2 is the master: green for 40 s, orange for 2 s,
  red for 20 s.
- `{X,S,L}_VIE.SMA`: ambient animations (VMD textures and 3D sounds).
- `{X,S,L}_ALEA{1,2,3}.SMA`: the random roadside characters. The `AleaScr` setting
  chooses the variant.
- `{X,L}_RACE.SMA`: the crowd in the stands.

### POF

```
Descriptor "<text>" { Actor A ( 0.7 - 1.5 ) Actor B ( 0.7 - 1.5 )
  Collision { A ASeqBump Launch  B ASeqBump1 Launch }  InterAction { B ASeqChoose1 Launch } }
```

Each descriptor pairs two actors, each with a collision radius range in parentheses
(Likely: an inner and an outer radius). It lists the sequences to launch on contact
(`Collision`) and on approach (`InterAction`).

## Sounds: SOUNDS/ and SYNCHRO/*.S8B (Sure)

The S8B loader is `mcSound::LoadS8B` (`FUN_00460cf0`).

**Header (60 bytes):**

| Offset | Type | Value |
|---|---|---|
| 0 | char[4] | `"S8B\0"` |
| 4 | u32 | `0x00010000` |
| 8 | u32 | 60 (header size) |
| 0x14 | u32 | rate: 22050 |
| 0x18 | u32 | bits: 16 |
| 0x1C | u32 | channels: 1 |
| 0x20 | u32 | 2 |
| 0x24 | u32 | 1 |
| 0x28 | u32 | decoded size in bytes |
| 0x2C | u32 | **compression**: 0 = none, 2 = "MC", 4 = ADPCM, 8 = unknown. All 281 files use 2 |
| 0x30 | u32 | `0x10000` |
| 0x34 | u32 | table selector: 1 or 2 |
| 0x38 | u32 | payload size |
| 0x3C | bytes | payload |

**MC decoding** (`FUN_00463c50`): each payload byte is one sample. The output is
`int16 = table[byte]`, with no accumulation. The 256-entry int16 table is in the EXE:
selector 2 uses VA `0x48B918`, selector 1 uses VA `0x48BB18`. The table is a
logarithmic companding law, of the form ±m·2^e.

Evidence: the decoded audio is smooth, with a mean |Δ|/RMS of 0.06 to 0.2; an IMA ADPCM
decoder gave clipped noise. The 175 voice files were transcribed with whisper.cpp,
locally (`samples/transcripts.tsv`). In total: 281 files, 21.1 minutes of audio.

**Sound families:**

| Prefix | Content |
|---|---|
| `KAD*` | Adibou's voice: `IT` intro, `IC` cockpit help, `CA` map, `AI` help mode, `NX`/`NY` race, `QU` quit |
| `KOR*` | the on-board computer, with lip-sync |
| `?_EFF*` | per-zone ambient effects |
| `AMB_*` | ambiences: country, ghost world, race |
| `Radio1-7` | "Adibou FM" |
| `Klaxon01-10` | the selectable horns |
| others | `Moteur`, `Frein`, `Derape`, `PneuCrev`, `Choc`, `Tonerre` |

### SYNCHRO/*.TAC: lip-sync (Sure for the layout, Likely for the values)

```
0100 2256 2006 4780 1f00 0000 | 0500 0200 0300 …
u16 1, u16 22050, u16 1568 (samples per step), u16 0x8047 (?), u32 n, then n × u16 shape.
```

Each step lasts 1 568 samples, 71 ms, so there are 14 steps per second. Check:
`KORC001.S8B` has 48 700 samples, and 48 700 / 1 568 ≈ 31 = n.

The values are 0 to 5. They select the mouth images `OrdiRien`, `OrdiA`, `OrdiE`,
`OrdiI`, `OrdiO` and `OrdiU`; the "Synchro Ordi" interface element. The order of the
mapping is a **Guess**.

## VMD/*.VMD (Sure)

All 237 files are Coktel VMD with header length 0x32E, handle 2 and version 1. So they
use 1 byte per pixel, a palette, and the built-in Coktel codecs; no Indeo 3, no external
codec. Flags are 0x4080, 0x4081, 0x4083, 0x283 or 0x80. There is no audio track in the
files checked.

Both ScummVM's `video/coktel_decoder.cpp` and **ffmpeg's `vmdvideo` decoder** decode
them. ffmpeg read `BALANCE`, `CAMIN` and `CF-EVT01` without error; see
`screenshots/vmd-*.png`.

| Size | Count | Content |
|---|---|---|
| 32×32, 64×64, 128×128 | 160 | animated textures: animals, characters, windmill, fountain, flags |
| 640×340, 640×208, 640×480 | 36 | 2D overlays over the 3D view: `CF-EVT*` ghost-world events (black = transparent), `CX-EVT*`, `CX-GAR*` (tow truck), `CX-POM*` (fuel pump), `Danse15` (the podium song), `ChargOto` (loading) |
| other sizes | 41 | cockpit animations: `Clavier1-6` (keyboard help), `Cok*` (eyes, door, help), `Ico*`, `CLign*` (map blinkers), `CamIn` and `CamOut`, `depar0-4` (race start lights) |

## DATA/*.INI and the configuration files (Sure)

| File | Content |
|---|---|
| `MODULES.INI` | `[Envi]` `[Ville]` `[Chateau]` `[Espace]` `[Labo]` `[Ferme]` `[Garage]` `[Circuit]`, each with `InPosition = x,y,z` and `InHeading = degrees`: where the car appears when it comes from that place |
| `REGLAGES.INI` | `[General] VoitureUtil = 0.07, 0.005, 0.6, 0.04, 0.01, 0.04` = MaxWheel, IncWheel, MaxSpeed, IncSpeed, DecMotor, DecBrake (order proven by the decompilation; see GAMEPLAY.md). `[Niv1..3] MinSpd / MaxSpd`: the opponents' speeds per level (300 to 610) |
| `VOLUMES.INI` | mixer levels: Moteur, Klaxon, Radio, Adibou, Campagne, MondeFantome, Circuit, EvtSons |
| `TEXBASE{X,S,L}.INI`, `VIEWZON{X,S,L}.INI` | see above |
| `CARBOU.INI` | `IniDir=..\..\`, `SharedDir=..\..\Temp\`, `AleaScr=3`, `ModulesDesc`, `ViewZone`, `TexBases`, `Sound` |
| `CCARBOU.INI` | the French texts of `CCARBOU.EXE`, the **3D configuration tool**: graphics card, resolution, detail level; "Vous devez obligatoirement installer Direct X 6.0" |

`CCARBOU.EXE` writes `IniDir\CARBOU.C3D` with the keys `[Config] 3DCard`, `3DHALSizeX/Y`,
`3DHALBpp`, `3DHALTex`, `3DHEL…`, `Models=x|s|l` and `Detail`. CARBOU then reads
`Models` to choose the `x.ini`, `s.ini` or `l.ini` sets. **It is not a car customisation
screen**: car customisation lives in the Adibou gob scripts; see GAMEPLAY.md.
