# Stop-board review status

This tracks station directions reworked for single- and coupled-unit stopping
boards, whether shared or length-specific. Estimated positions are not
verified real-world sign locations.

## Binding placement rule

1. Use the stopping-board location in the source data when available, and
   apply that position to the train's stop target.
2. Otherwise attach the board to the signal light at the far end of the
   platform, if there is one, and use that position for the train's stop target.
3. If there is no such signal light, place a separate board at the far end of
   the platform and use that position for the train's stop target.

Check each direction and document estimates; do not treat generated scenery
as evidence of a real-world sign.

### Mapped signs and stop positions

- Use the mapped positions of **DE-BOStrab:sh7** and **DE-ESO:ne5** boards
  and show their additional captions when available. Choose the appropriate
  stop target for each vehicle or unit length according to the markings below.
- A `public_transport=stop_position` node with `tram=yes` is a candidate
  low-floor stop; one with `light_rail=yes` is a candidate regional stop.
  At Marktplatz (Kaiserstraße U), `train=yes` with `tram=no` identifies
  the regional candidates, while `tram=yes` identifies low-floor candidates.
  This vehicle mapping is a game convention, not a general OSM definition.
  Check its track, direction and station association before using it. Nodes
  with both tags or without enough information require separate review.
- A stop-position node does not by itself prove a physical sign or that the
  point marks the train's nose. Where a track-centre ground marking is
  confirmed, place it at the corresponding position and incline it 45 degrees
  towards the approaching train. Its reverse is an opaque black rectangle.
  Otherwise document any illustrative marker and the uncertainty.
- That incline applies underground. At surface platforms, show a generic
  stop position without a mapped sign as a white marking flat on the track.

For later reviews, `scripts/build-stop-markers.py` exports candidate Sh 7
and Ne 5 boards and tram/light-rail/train stop-position nodes from the OSM
extracts. It retains mode tags, captions and attached track context, including
underground tracks. The export does not automatically alter the game.

### Board markings

- **H 1** or **H + GT 8** is for a single unit.
- **H 2** or **H + GT 8+8** is for a coupled unit.
- An H without an addition applies to the longest units. If a separate H 1
  or H + GT 8 is present, the unmarked H is also a coupled-unit stop.
  Without a separate shorter-unit mark, it can serve both lengths.
- A board with both 1 and 2 markings applies to both lengths.
- **NF** marks the stop for low-floor GT6, GT8 and NET 2012 vehicles;
  **2S** marks the stop for regional vehicles (currently ET 2010).
- **ST** is a shared stop for all vehicles.
- **1T** and **2T** distinguish one and two units respectively. A
  **1T/2xGT6** caption also permits a coupled GT6 at the shorter stop.
  A 1T board farther along the platform than any 2T board, or on its own at
  the front, also applies to coupled units.

Use the appropriate mapped position for each length. A missing caption in
the source does not prove that the real board is unmarked. Where a separate
longer-train board exists, show an inferred 1 on an uncaptioned single-unit
board to distinguish it; document that the marking is inferred. Never add
an inferred 2 to a longer-train board.

## Related game behaviour

The station diagram places the selected train and departure path at its stop
target, including length-specific targets. It does not show H-board symbols.
On reviewed platforms, waiting passengers are positioned for the planned
doors. Any remaining stopping error is adjusted during boarding rather than
making passengers slide instantly when the doors open.

## Durlacher Tor

All four surface platforms use mapped Sh 7 stopping boards, shared by all
vehicles. Platforms 4 and 6 have ST captions; the mapped boards on platforms
3 and 5 are uncaptioned. Platform 4's board is mounted on the mapped signal.
The surface platforms have no high-floor section.

| Surface platform | Direction | OpenStreetMap board |
| --- | --- | --- |
| 3 | Towards Kronenplatz | [11255985334](https://www.openstreetmap.org/node/11255985334) |
| 4 | Towards Karl-Wilhelm-Platz | [31263270](https://www.openstreetmap.org/node/31263270) |
| 5 | Towards Kronenplatz | [8781009489](https://www.openstreetmap.org/node/8781009489) |
| 6 | Towards Gottesauer Platz | [13263981899](https://www.openstreetmap.org/node/13263981899) |

At Durlacher Tor (U), the fixed high-floor sections use the mapped
[westbound](https://www.openstreetmap.org/way/1122435482) and
[eastbound](https://www.openstreetmap.org/way/1122435486) outlines. Low-floor
and regional vehicles use separate mapped stop-position nodes, respectively:
[3234308897](https://www.openstreetmap.org/node/3234308897) and
[3234308899](https://www.openstreetmap.org/node/3234308899) westbound;
[402621777](https://www.openstreetmap.org/node/402621777) and
[10265764875](https://www.openstreetmap.org/node/10265764875) eastbound.
These nodes are stop-position references, not mapped H-board locations.
Both positions are shown as track-centre ground markings: NF for trams and
2S for regional vehicles, inclined 45 degrees towards approaching trains.
Their lettering follows the user's observation; the appearance is an estimate.

## Augartenstraße

Trams and light rail have separate stop positions in OpenStreetMap, checked
against live data on 26 December 2026. Low-floor trams stop at the 34 cm
platform, light rail at the 55 cm section beyond it. All doors open for trains
of every length. The NF and 2S ground markings are illustrative.

| Platform | Low-floor (NF) | Light rail (2S) |
| --- | --- | --- |
| 1, southbound | [12529534380](https://www.openstreetmap.org/node/12529534380) | [7683568908](https://www.openstreetmap.org/node/7683568908) |
| 2, northbound | [12529534379](https://www.openstreetmap.org/node/12529534379) | [7683568910](https://www.openstreetmap.org/node/7683568910) |

## Other underground stations

The Karlsruhe OSM extract dated 19 December 2026 provides separate low-floor
and regional stop-position nodes for both through tracks at each station below.
The game uses those positions for the respective train targets and plans waiting
passengers for those targets. NF and 2S ground markings are illustrative here:
the stop-position nodes alone do not prove their physical appearance.

| Station | Westbound/northbound: NF, 2S | Eastbound/southbound: NF, 2S |
| --- | --- | --- |
| Kronenplatz | [12529534374](https://www.openstreetmap.org/node/12529534374), [9332240335](https://www.openstreetmap.org/node/9332240335) | [9332240334](https://www.openstreetmap.org/node/9332240334), [12529534373](https://www.openstreetmap.org/node/12529534373) |
| Marktplatz Kaiserstraße | [9458813662](https://www.openstreetmap.org/node/9458813662), [3234308913](https://www.openstreetmap.org/node/3234308913) | [9458813716](https://www.openstreetmap.org/node/9458813716), [9332104960](https://www.openstreetmap.org/node/9332104960) |
| Europaplatz | [10075788813](https://www.openstreetmap.org/node/10075788813), [3234308919](https://www.openstreetmap.org/node/3234308919) | [9933781958](https://www.openstreetmap.org/node/9933781958), [5083348340](https://www.openstreetmap.org/node/5083348340) |
| Marktplatz Pyramide | [2640942878](https://www.openstreetmap.org/node/2640942878), [12529534370](https://www.openstreetmap.org/node/12529534370) | [12529534369](https://www.openstreetmap.org/node/12529534369), [9332104958](https://www.openstreetmap.org/node/9332104958) |
| Ettlinger Tor | [10309544062](https://www.openstreetmap.org/node/10309544062), [12529534366](https://www.openstreetmap.org/node/12529534366) | [12529534365](https://www.openstreetmap.org/node/12529534365), [10309544063](https://www.openstreetmap.org/node/10309544063) |
| Kongresszentrum | [9348363487](https://www.openstreetmap.org/node/9348363487), [12529534371](https://www.openstreetmap.org/node/12529534371) | [9348363488](https://www.openstreetmap.org/node/9348363488), [12529534372](https://www.openstreetmap.org/node/12529534372) |

At Marktplatz Kaiserstraße westbound, the two IFOPT descriptions conflict
with their vehicle tags and plain-language descriptions. The assignment above
uses `tram=yes` and the low-floor description for NF, and `tram=no`,
`train=yes` and the regional description for 2S.

The raised sections follow mapped platform outlines where available. At
Kronenplatz their extent is estimated from the two stopping positions.
At Europaplatz westbound, the regional front door is on the transition into
the mapped raised section in the model.

Bidirectional vehicles with doors on both sides that terminate at Marktplatz
Pyramide from the south use track 5, and their return trips start there.
Vehicles with doors on the right only (GT6-70D/N and GT8-70D/N) arrive on
track 4 and start again from track 3. Track 5 has a regional stop-position node
[9332104959](https://www.openstreetmap.org/node/9332104959); no separate
low-floor position was found. The game places a 2S marking there and uses it
for single units, including low-floor trams. Coupled trains, including coupled
low-floor NET 2012 units, do not use this position. They draw up to about two
metres before the buffer, so that the whole train stands at the platform and
stays there when it changes direction. An H board at the southern entrance marks where the leading
cab of a departing train may stand at most. Its existence follows local
observation; its exact position and appearance are estimated.

The hall of track 5 ends at the mapped northern edge of the platform, just
behind the buffer. The platform ends at its mapped southern edge, where the track
begins its curve towards track 4. The curve follows the mapped rails; the
portal around it is an estimate.

## Gottesauer Platz

Both directions use mapped BOStrab Sh 7 boards: NF for low-floor vehicles and
2S for regional vehicles, regardless of whether units are coupled. The
positions and captions are from OpenStreetMap nodes
[3547526591](https://www.openstreetmap.org/node/3547526591),
[3547526694](https://www.openstreetmap.org/node/3547526694),
[4109319608](https://www.openstreetmap.org/node/4109319608) and
[13263987748](https://www.openstreetmap.org/node/13263987748). These four
tram boards are included separately from the railway signal snapshot; their
lateral placement is adjusted to the simulated track. The decorative green
light at the platform end is left out here, because it hid the 2S board.

## Tullastraße/Alter Schlachthof

Every regular platform has a mapped Sh 7 board (OSM data retrieved on
23 December 2026). The platform section used by the service selects the board
on the Durlacher Allee platforms. No separate single-unit position is mapped
for platform 2a, so all trams use its 2T board. The depot tracks are not
covered. The decorative light is left out where it would hide a board.

| Platform | Board |
| --- | --- |
| 1a, westbound, 34 cm | [Uncaptioned](https://www.openstreetmap.org/node/11255774184) |
| 1b, westbound, 55 cm | [2S](https://www.openstreetmap.org/node/1135823845) |
| 2a, eastbound, 34 cm | [2T](https://www.openstreetmap.org/node/4210719696) |
| 2b, eastbound, 55 cm | [Uncaptioned](https://www.openstreetmap.org/node/11255778574) |
| 3, Tullastraße southbound | [Uncaptioned](https://www.openstreetmap.org/node/11255774183) |
| 4, Tullastraße northbound | [ST](https://www.openstreetmap.org/node/3665155931) |

## Karlstraße and Europaplatz (street level)

OSM data retrieved on 26 December 2026. Captions name Sh 7 boards. A
"Position" is a mapped stop position, shown as a flat white marking, as are
NF and 2S at Karlstor. The appearance of these markings is an estimate.

| Platform | Board or position |
| --- | --- |
| Kolpingplatz 1, northbound | [1T](https://www.openstreetmap.org/node/3526802128) |
| Kolpingplatz 2, southbound | [Position](https://www.openstreetmap.org/node/1600680321) |
| Mathystraße 3, northbound | [Position](https://www.openstreetmap.org/node/1587601553) |
| Mathystraße 4, southbound | [Position](https://www.openstreetmap.org/node/1587601550), coupled trams [2T](https://www.openstreetmap.org/node/4109294629) |
| Mathystraße 1, westbound | [Position](https://www.openstreetmap.org/node/1585160306), moved 3.6 m ahead, coupled trams [2T](https://www.openstreetmap.org/node/6070492285) |
| Mathystraße 2, eastbound | [Position](https://www.openstreetmap.org/node/1585160200) |
| Karlstor 3, northbound | [Position](https://www.openstreetmap.org/node/2552588542) |
| Karlstor 4, southbound | [Position](https://www.openstreetmap.org/node/2702674060) |
| Karlstor 1, westbound | [NF](https://www.openstreetmap.org/node/9332286108), [2S](https://www.openstreetmap.org/node/12529534375) |
| Karlstor 2, eastbound | [NF](https://www.openstreetmap.org/node/9332286107) |
| Europaplatz 3, northbound | [Position](https://www.openstreetmap.org/node/1787493456) |
| Europaplatz 4, southbound | [Position](https://www.openstreetmap.org/node/1124168178) |
| Europaplatz 5, westbound | [Position](https://www.openstreetmap.org/node/3181300893) |
| Europaplatz 6, eastbound | [Uncaptioned board](https://www.openstreetmap.org/node/13456677352) |

At the mapped position of Mathystraße 1 the last door of a single tram would
be on the ramp, so the game's point is 3.6 m farther on. The 1T board at
Kolpingplatz 1 is at the front of the platform and applies to coupled trams
as well.
Coupled trams run here on diversions only. They can be longer than the
platform, and doors outside it stay closed. Four nodes at Kolpingplatz tagged
only `railway:signal:stop=yes` (3781163467 to 3781163470) do not say what kind
of sign they are and are left out.

## Kronenplatz to Tivoli, Kriegsstraße (street level) and Philipp-Reis-Straße

OSM data retrieved on 26 December 2026, with the same terms as above.

| Platform | Board or position |
| --- | --- |
| Kronenplatz 3, southbound | [1T](https://www.openstreetmap.org/node/9335649093), moved 2.8 m ahead, coupled trams [2T](https://www.openstreetmap.org/node/9335649092) |
| Kronenplatz 4, northbound | [Uncaptioned board](https://www.openstreetmap.org/node/9335649094) |
| Rüppurrer Tor, Rüppurrer Straße southbound | [Position](https://www.openstreetmap.org/node/2509332322) |
| Rüppurrer Tor, Rüppurrer Straße northbound | [Position](https://www.openstreetmap.org/node/2509332326) |
| Rüppurrer Tor, Kriegsstraße westbound | [NF](https://www.openstreetmap.org/node/9332297059), [2S](https://www.openstreetmap.org/node/12529534377) |
| Rüppurrer Tor, Kriegsstraße eastbound | [NF](https://www.openstreetmap.org/node/6775697760), [2S](https://www.openstreetmap.org/node/12529534378) |
| Werderstraße, southbound | [Position](https://www.openstreetmap.org/node/1633043184) |
| Werderstraße, northbound | [Position](https://www.openstreetmap.org/node/2023224149) |
| Tivoli, line 6 (track 3) | [Uncaptioned board](https://www.openstreetmap.org/node/3625848415), left of the track |
| Tivoli, southbound | [1T](https://www.openstreetmap.org/node/3977833859), coupled trams [2T](https://www.openstreetmap.org/node/3977827952) |
| Tivoli, northbound | [Uncaptioned board](https://www.openstreetmap.org/node/14341958826) |
| Ettlinger Tor, eastbound | low-floor [uncaptioned board](https://www.openstreetmap.org/node/11288510992), 55 cm [uncaptioned board](https://www.openstreetmap.org/node/11288510995) |
| Ettlinger Tor, westbound | low-floor [uncaptioned board](https://www.openstreetmap.org/node/11288510993), 55 cm [uncaptioned board](https://www.openstreetmap.org/node/11288510994) |
| Ostendstraße, eastbound | [1T](https://www.openstreetmap.org/node/13343024421), coupled trams [2T](https://www.openstreetmap.org/node/3506705355) |
| Ostendstraße, westbound | [Uncaptioned board](https://www.openstreetmap.org/node/13343024433) |
| Wolfartsweierer Straße, eastbound | [Uncaptioned board](https://www.openstreetmap.org/node/3656667193) |
| Wolfartsweierer Straße, westbound | [1T](https://www.openstreetmap.org/node/13343024424), coupled trams [2T](https://www.openstreetmap.org/node/13343024426) |
| Philipp-Reis-Straße, eastbound | [1T](https://www.openstreetmap.org/node/6179799541), coupled trams [2T](https://www.openstreetmap.org/node/6179799551) |
| Philipp-Reis-Straße, westbound | [Uncaptioned board](https://www.openstreetmap.org/node/12695208457) |
| Schloss Gottesaue, eastbound | [ST](https://www.openstreetmap.org/node/5211213680) |
| Schloss Gottesaue, westbound | [ST](https://www.openstreetmap.org/node/13343024434) |

The two boards per direction at Ettlinger Tor are assigned by the mapped stop
positions beside them, which name the platform height.

At the mapped 1T board of Kronenplatz 3 the last door of a 40 m tram would be
behind the platform, so the game's board is 2.8 m farther on.

## Mühlburger Tor (Kaiserallee)

No Sh 7 or Ne 5 board is mapped on the east-west platforms, only stop
positions. Trains stop with the nose at the position of their platform
section, shown as a flat white marking. The captions are illustrative.

| Platform | Position |
| --- | --- |
| 1a, westbound, 34 cm | [NF](https://www.openstreetmap.org/node/3170124330) |
| 1b, westbound, 55 cm | [2S](https://www.openstreetmap.org/node/2287858756) |
| 2a, eastbound, 34 cm | [NF](https://www.openstreetmap.org/node/1637996711) |
| 2b, eastbound, 55 cm | [2S](https://www.openstreetmap.org/node/2287858751), moved 2.2 m ahead |

At the mapped 2b position the last door of a coupled regional train would be
about 2 m behind the raised platform, so the game's point is 2.2 m farther on.

## Poststraße–Hauptbahnhof (Vorplatz)–Ebertstraße/Albtalbahnhof

All platforms were checked against live OpenStreetMap data retrieved on
25 December 2026. No Ne 5 board was found on this stretch. Uncaptioned Sh 7
boards are shared by all units.

| Station | Platform | Position |
| --- | --- | --- |
| Poststraße | 1, westbound | [Stop position](https://www.openstreetmap.org/node/1633042846) |
| Poststraße | 2, eastbound | [Stop position](https://www.openstreetmap.org/node/1633042885) |
| Hauptbahnhof (Vorplatz) | 21, eastbound | [Stop position](https://www.openstreetmap.org/node/655291808) |
| Hauptbahnhof (Vorplatz) | 22, eastbound | [Stop position](https://www.openstreetmap.org/node/655291807) |
| Hauptbahnhof (Vorplatz) | 23, westbound | [Uncaptioned](https://www.openstreetmap.org/node/11256026271) |
| Hauptbahnhof (Vorplatz) | 24, westbound | [Bahn](https://www.openstreetmap.org/node/3506003053) |
| Ebertstraße | 1, westbound | [Stop position](https://www.openstreetmap.org/node/25033878) |
| Ebertstraße | 2, eastbound | [Stop position](https://www.openstreetmap.org/node/660327501) |
| Albtalbahnhof | 1, southbound | [1](https://www.openstreetmap.org/node/3476862570), [2](https://www.openstreetmap.org/node/3476862567) |
| Albtalbahnhof | 2, northbound | [Uncaptioned](https://www.openstreetmap.org/node/13026610780) |
| Albtalbahnhof | 3, southbound | [1](https://www.openstreetmap.org/node/4573739629), [2](https://www.openstreetmap.org/node/13026610778) |
| Albtalbahnhof | 4, northbound | [Uncaptioned](https://www.openstreetmap.org/node/13026610779) |

The two stop positions at Poststraße are confirmed by local observation and
apply to trams and light rail alike; their category was corrected in
OpenStreetMap on 25 December 2026. Trains of any length stop with the nose
there, shown as a flat white H marking whose appearance is illustrative. The
westbound position lies a few metres beyond the end of platform 1, but all
doors still open at the platform.

The stop positions at Ebertstraße were corrected in OpenStreetMap on
25 December 2026 to match the ground markings. Westbound trams stop about 45 m
before the far end of platform 1, eastbound trams about 7 m before the
pedestrian crossing. Buses have their own markings at platforms
[A](https://www.openstreetmap.org/node/3016662818) and
[B](https://www.openstreetmap.org/node/14521796401), east of the crossing. The
markings are shown flat on the track; their lettering is illustrative. The same
position is used for trains of any length. The bus platforms are shown 18 cm
high, which is an estimate, as no height is mapped.

Platform 2 at Poststraße is full width only along its fence. Its western part
is a kerb level with the adjoining street. It still counts as part of the
platform, so coupled trains open all their doors there.

No board is mapped on tracks 21 and 22 of the Vorplatz. Trains of any length
stop with the nose at the stop position, shown as a flat white H marking. Its
appearance is illustrative. On tracks 23 and 24, the corresponding stop
positions lie within five metres of the mapped boards. The raised sections on
tracks 22 and 23 are placed at the first two doors of a NET 2012 at these
targets; their exact real location is still unknown.

The boards at Albtalbahnhof are dwarf signs to the left of the track, between
the two rails of each pair. Only the board for two units on track 1 has a
mapped caption. The other numbers come from the `ref` tags of the boards and
their appearance is inferred. The southbound boards mapped on tracks 2 and 4
are not used, as no service runs south there.

The northern end of platform 1 follows its mapped outline. Its ramp is
shortened to about two metres, so all doors of a single regional unit open at
board 1. At board 2, the last door of a coupled ET 2010 is still beyond the
level part of the platform and stays closed. Doors at all other stopping
targets on this stretch open completely.

## Line 1: Mühlburger Tor (Grashofstraße)–Neureut-Heide

Both directions were checked against the Karlsruhe OSM extract dated
19 December 2026. The mapped Sh 7 positions and captions are used for
the stop targets. Uncaptioned boards are treated as shared. Mast offsets
are adjusted to the simulated tracks.

| Station | Towards Neureut-Heide | Towards the city |
| --- | --- | --- |
| Mühlburger Tor (Grashofstraße) | [1T](https://www.openstreetmap.org/node/12971882152), [2T](https://www.openstreetmap.org/node/1627140145) | [Uncaptioned](https://www.openstreetmap.org/node/4066395754) |
| Kunstakademie/Hochschule | [Uncaptioned](https://www.openstreetmap.org/node/12971882177) | [1T/2xGT6](https://www.openstreetmap.org/node/12971882179), [2T](https://www.openstreetmap.org/node/12971882178) |
| Synagoge | [Uncaptioned](https://www.openstreetmap.org/node/12972087003) | [Uncaptioned](https://www.openstreetmap.org/node/12972087002) |
| Lilienthalstraße | [Uncaptioned](https://www.openstreetmap.org/node/12972087004) | [1T](https://www.openstreetmap.org/node/12972087005), [2T](https://www.openstreetmap.org/node/12972087006) |
| Duale Hochschule | [Uncaptioned](https://www.openstreetmap.org/node/12972087008) | [Uncaptioned](https://www.openstreetmap.org/node/12972087007) |
| Heidehof | [Uncaptioned](https://www.openstreetmap.org/node/12972087010) | [Uncaptioned](https://www.openstreetmap.org/node/12972087009) |
| Neureut-Heide | Estimated | Estimated |

No Sh 7 or Ne 5 board was found at Neureut-Heide in the extract. Its
stop-position nodes do not establish physical board locations. The game
therefore uses the simulated platform-end signal or a separate board if
there is no signal, as specified by the placement rule.

At Mühlburger Tor the mapped 2T board towards Heide is beyond the mapped
platform outline. Both Grashofstraße platforms have been extended in the
game to approximately that board, as requested. At the mapped stop targets,
a coupled GT6 fits and all its doors can open in both directions. The
extended platform outlines are estimates, not verified OSM outlines.

## Line 2: Yorckstraße–Knielingen Nord

All platforms were checked against live OpenStreetMap data retrieved on
23 December 2026. Mapped Sh 7 boards stand beside the track. No Ne 5 board
was found on this stretch. Where only a generic tram or light-rail stop
position is mapped, the train stops with its nose at that position and the
game shows a white marking lying flat between the rails, without the
45-degree incline used underground. The nodes do not prove such markings
exist, and the captions are illustrative: NF and 2S for vehicle-specific
positions, H for shared ones and H 1 for an inferred single-unit position.

At Yorckstraße two of the three tracks have separate positions. The nearer
one is tagged for tram and light rail with a 34 cm platform and is used by
low-floor trams and by S1, S11 and S2. The farther one is tagged for light
rail only with a 55 cm platform and is used by the regional vehicles.

| Yorckstraße platform | NF | 2S |
| --- | --- | --- |
| 1, westbound | [position](https://www.openstreetmap.org/node/30030050) | [position](https://www.openstreetmap.org/node/12529534387) |
| 2, eastbound | [position](https://www.openstreetmap.org/node/1637997552) | [position](https://www.openstreetmap.org/node/12529534386) |
| 3, towards Moltkestraße | [shared position](https://www.openstreetmap.org/node/1637997565) | shared |

| Station | Outbound (Knielingen Nord/Hochstetten) | Towards the city |
| --- | --- | --- |
| Moltkestraße, Franz-Lust-Straße (platforms 1/2) | [Sh 7 on signal](https://www.openstreetmap.org/node/6301905053) | [Sh 7](https://www.openstreetmap.org/node/6301905052) |
| Moltkestraße, S1/S11 (platforms 3/4) | [position](https://www.openstreetmap.org/node/1744240422) single; [2T](https://www.openstreetmap.org/node/6302002979) | [Sh 7](https://www.openstreetmap.org/node/6302002981) |
| Kußmaulstraße | [Sh 7](https://www.openstreetmap.org/node/6301905057) | [Sh 7](https://www.openstreetmap.org/node/6301905056) |
| Hertzstraße | [Sh 7](https://www.openstreetmap.org/node/6301826865) | [Sh 7](https://www.openstreetmap.org/node/6301826864) |
| Feierabendweg | [Sh 7](https://www.openstreetmap.org/node/6301826867) | [Sh 7](https://www.openstreetmap.org/node/6301816244) |
| Neureuter Straße | [Sh 7](https://www.openstreetmap.org/node/6301816252) | [Sh 7](https://www.openstreetmap.org/node/6301816251) |
| Knielingen Siemensallee | [Sh 7](https://www.openstreetmap.org/node/6301816263) | [Sh 7](https://www.openstreetmap.org/node/6301816262) |
| Knielingen Sudetenstraße | [position](https://www.openstreetmap.org/node/8176988996) | [position](https://www.openstreetmap.org/node/8176988997) |
| Knielingen Pionierstraße | [position](https://www.openstreetmap.org/node/8176988998) | [position](https://www.openstreetmap.org/node/8176988999) |
| Knielingen Egon-Eiermann-Allee | [position](https://www.openstreetmap.org/node/8174262322) | [position](https://www.openstreetmap.org/node/8174262321) |
| Knielingen Nord (loop) | [position](https://www.openstreetmap.org/node/7600180592) | [position](https://www.openstreetmap.org/node/7600180592) |

At Moltkestraße platform 3 the board's 2T caption is entered in OSM's sign
height tag; it is read as a caption. The first board on platform 1 shares its
mast with a mapped signal.

The user corrected five of these nodes in OSM on 23 December 2026. The game
uses the corrected nodes for Kußmaulstraße towards the city (far edge of the
platform) and for the low-floor stops at Yorckstraße platforms 1 and 2 (start
of the ramp to the raised section). The two high-floor nodes at Yorckstraße
are mapped 2.3 m and 4.8 m past the 55 cm platform outlines
([platform 1](https://www.openstreetmap.org/way/1062049942),
[platform 2](https://www.openstreetmap.org/way/1062049943)). By local
observation that stop is at the platform edge, so the game stops there.

Platform 3 has no mapped raised section and keeps its OSM position. With
these corrections, all doors of the scheduled trains are released at every
stop in this section, including coupled S1/S11 trains.

## S1/S11: Knielinger Allee–Hochstetten

Both directions have been reviewed. Mapped H boards and platform-end light
signals use their OpenStreetMap positions from the bundled signal snapshot.
The estimated approaches were additionally checked against the Karlsruhe
OSM extract dated 19 December 2026 for Sh 7 and Ne 5 boards.
On 20 December, a second scan of explicitly in-track signals near simulated
S1/S11 stops found no additional Sh 7 or Ne 5 signs. The scan matched nodes
within 2.2 m of the simulated track and 85 m along it from a stop; unmapped
signs or signs outside that range still need separate verification.
Where separate marks are mapped, the single- and coupled-unit trains use
their respective targets. Boards labelled for level crossings (Bü) are not
treated as regular platform stopping marks.
GT 8+8 captions were found at Neureut Kirchfeld, Eggenstein Süd,
Eggenstein Spöcker Weg, Eggenstein Schweriner Straße, Leopoldshafen
Viermorgen, Linkenheim Friedrichstraße and Linkenheim Schulzentrum.
No GT 8-only caption was found in the bundled snapshot
on this stretch. Towards Hochstetten at Neureut Kirchfeld, the mapped
signal is used for single units and the GT 8+8 board for coupled units.

The final caption check found H 1 and H 2 pairs towards Karlsruhe at
Eggenstein Süd, Eggenstein and Linkenheim Süd, and towards Hochstetten at
Eggenstein Spöcker Weg. Linkenheim Friedrichstraße towards Karlsruhe has
a board captioned 1;2 and a separate GT 8+8 board. At Leopoldshafen
Viermorgen in both directions and Leopoldshafen Frankfurter Straße towards
Hochstetten, the nearer single-unit board has no caption in the snapshot.
Its single-unit assignment is provisional; the game keeps that target and
adds an inferred 1 to distinguish it from the longer-train board. The actual
marking needs checking.

Estimated boards are attached to simulated signals where these are rendered,
and otherwise placed separately at the platform end. Those signals and board
positions are not verified real-world infrastructure. Where only the
longer-unit board was found, an estimated single-unit board is labelled
with an inferred 1 to distinguish it.

Several modelled platforms do not contain the whole 75.3 m coupled train at
the selected target. In particular, doors are restricted at Haus Bethlehem
and Neureut Welschneureuter Straße towards Karlsruhe. At the newly mapped
targets, some doors are also restricted at Knielinger Allee and
August-Bebel-Straße towards Karlsruhe. At Leopoldshafen
Viermorgen, the GT 8+8 boards are used for coupled trains and all doors
are released in both directions. These are model results, not verified
real-world platform dimensions.

| Station | Towards Hochstetten | Towards Karlsruhe |
| --- | --- | --- |
| Knielinger Allee | Estimated | Estimated single; mapped [2T](https://www.openstreetmap.org/node/6302002975) |
| August-Bebel-Straße | Estimated | Mapped [Sh 7](https://www.openstreetmap.org/node/5200824950) |
| Kurt-Schumacher-Straße | Estimated | Mapped [Sh 7](https://www.openstreetmap.org/node/5200824951) |
| Haus Bethlehem | Estimated | Estimated |
| Neureut Welschneureuter Straße | Estimated | Mapped signal |
| Neureut Bärenweg | Mapped H board | Mapped H board |
| Neureut Adolf-Ehrmann-Bad | Mapped [Ne 5](https://www.openstreetmap.org/node/12922888994) | Mapped H board |
| Neureut Kirchfeld | Mapped H board and signal | Mapped H board |
| Eggenstein Süd | Estimated | Mapped length-specific H boards |
| Eggenstein | Mapped signal | Mapped length-specific H boards |
| Eggenstein Spöcker Weg | Mapped length-specific H boards | Mapped signal |
| Eggenstein Schweriner Straße | Mapped [1](https://www.openstreetmap.org/node/12974152621) and [2 GT 8+8](https://www.openstreetmap.org/node/12974152620) | Mapped signal |
| Leopoldshafen Viermorgen | Mapped H boards | Mapped H boards |
| Leopoldshafen Leopoldstraße | Mapped H board | Mapped H board |
| Leopoldshafen Frankfurter Straße | Mapped length-specific H boards | Mapped signal |
| Linkenheim Süd | Mapped H board | Mapped length-specific H boards |
| Linkenheim Friedrichstraße | Mapped H board | Mapped length-specific H boards |
| Linkenheim Rathaus | Estimated | Estimated |
| Linkenheim Schulzentrum | Mapped [1](https://www.openstreetmap.org/node/3516724890) and [2 GT 8+8](https://www.openstreetmap.org/node/2029712196) | Estimated |
| Hochstetten Grenzstraße | Mapped [1](https://www.openstreetmap.org/node/1656976639) and [2 GT 8+8](https://www.openstreetmap.org/node/12964773898) | Mapped [Sh 7](https://www.openstreetmap.org/node/12964773894) |
| Hochstetten Altenheim | Estimated | Estimated |
| Hochstetten | Mapped [Ne 5](https://www.openstreetmap.org/node/662432420) | Mapped [Ne 5](https://www.openstreetmap.org/node/662432420) |

## S2: Hagsfeld Süd–Spöck Richard-Hecht-Schule

The 19 December 2026 Karlsruhe OSM extract contains Sh 7 and Ne 5 boards on
some approaches. Mapped boards and captions determine the targets below;
other approaches retain the estimated platform-end signal and board.

At Geroldsäcker towards Spöck, the user reports a ground marking. OSM
has a [tram stop-position node](https://www.openstreetmap.org/node/1137311902)
on that track, but does not tag it as a physical sign. Its relationship
to the observed marking remains to be verified; the target is still estimated.
An in-track Sh 7 is shown as an inclined ground marking with its mapped
caption, without an added H, following the observed underground style.
For uncaptioned in-track signs an H remains an illustrative placeholder;
OSM does not specify their lettering or exact appearance. The
[Hagsfeld Süd citybound node](https://www.openstreetmap.org/node/3559404009)
is tagged both `right` and `in_track`; the game shows both, but the tags
do not establish whether these are two physical signs.

Several other signs are tagged `right` (or `left` relative to the OSM
way), rather than `in_track`; this alone does not establish their height
or appearance. The [Hagsfeld Bahnhof 1T Ne 5](https://www.openstreetmap.org/node/13081641644)
has a note saying it hangs from the shelter roof. The switch-signal nodes
below have no position tag. Missing physical details cannot establish
whether all other S2 signs are ground markings, and estimated approaches
do not establish where such markings would be.

The Sh 7/switch-signal nodes at Reitschulschlag towards Spöck, Blankenloch
Nord and Friedrichstal St-Riquier-Platz towards Spöck do not specify a
signal direction; the game uses the direction of their mapped track and
shows a simplified board. Their exact orientation needs confirmation.

| Station | Towards Spöck | Towards Karlsruhe |
| --- | --- | --- |
| Hagsfeld Süd | Mapped [in-track Sh 7](https://www.openstreetmap.org/node/4109319616) | Mapped [Sh 7](https://www.openstreetmap.org/node/3559404009) |
| Hagsfeld Bahnhof | Mapped [in-track 1T](https://www.openstreetmap.org/node/3220574468), [1T board](https://www.openstreetmap.org/node/13081641644) and [longer-unit Sh 7](https://www.openstreetmap.org/node/13194407404) | Mapped [ST](https://www.openstreetmap.org/node/13081636780) |
| Hagsfeld Geroldsäcker | Reworked (estimated) | Reworked (estimated) |
| Hagsfeld Jenaer Straße | Mapped [1T](https://www.openstreetmap.org/node/12656282643) and [2T](https://www.openstreetmap.org/node/12656282642) | Reworked (estimated) |
| Hagsfeld Reitschulschlag | Mapped [Sh 7](https://www.openstreetmap.org/node/11255627584) | Mapped [Sh 7](https://www.openstreetmap.org/node/5182171606) |
| Büchig | Mapped [Ne 5](https://www.openstreetmap.org/node/12974386476) | Mapped [Ne 5](https://www.openstreetmap.org/node/12974386477) |
| Blankenloch Süd | Reworked (estimated) | Reworked (estimated) |
| Blankenloch Tolna-Platz | Reworked (estimated) | Reworked (estimated) |
| Blankenloch Kirche | Reworked (estimated) | Reworked (estimated) |
| Blankenloch Mühlenweg | Reworked (estimated) | Reworked (estimated) |
| Blankenloch Nord | Mapped [Sh 7](https://www.openstreetmap.org/node/11255740839) | Reworked (estimated) |
| Friedrichstal St-Riquier-Platz | Mapped [Sh 7](https://www.openstreetmap.org/node/11255452891) | Estimated single; mapped [in-track 2T](https://www.openstreetmap.org/node/3522517945) |
| Friedrichstal Mitte | Reworked (estimated) | Reworked (estimated) |
| Friedrichstal Nord | Reworked (estimated) | Reworked (estimated) |
| Spöck Hochhaus | Reworked (estimated) | Reworked (estimated) |
| Spöck Richard-Hecht-Schule | Reworked (estimated) | Reworked (estimated) |

## S2: Sinsheimer Straße

OSM maps in-track Sh 7 signs towards the city
([1T](https://www.openstreetmap.org/node/3559343368),
[2T](https://www.openstreetmap.org/node/3559343362)) and
[towards Spöck](https://www.openstreetmap.org/node/4176889543).
These nodes were last changed in 2016, before the platforms modelled in
the game reopened on 23 November 2026. Their locations are inconsistent
with the relocated platforms, so they have not been used as stop targets
pending confirmation that they still exist.

## S2: Rheinhafenstraße–Mörsch Bach-West

The Karlsruhe OSM extract contains one mapped Sh 7 board on this stretch.
Other approaches retain shared estimated boards attached to simulated signals;
their positions are not verified against actual signs.
OSM also contains tram stop-position nodes along the stretch, but they do
not establish physical ground markings, and some positions may be misleading.
Further confirmation is needed before using them as board locations.
The 20 December scan described in the S1/S11 section found no additional
explicitly in-track Sh 7 or Ne 5 nodes on this stretch.

At Narzissenstraße the modelled platforms are shorter than the 60.7 m S2
coupled train in both directions. The train cannot fit completely; doors
outside the platform remain disabled.

| Station | Towards Mörsch Bach-West | Towards Karlsruhe |
| --- | --- | --- |
| Rheinhafenstraße | Reworked (estimated) | Reworked (estimated) |
| Daxlanden Thomas-Mann-Straße | Reworked (estimated) | Reworked (estimated) |
| Daxlanden Karl-Delisle-Straße | Reworked (estimated) | Reworked (estimated) |
| Daxlanden Dornröschenweg | Reworked (estimated) | Reworked (estimated) |
| Daxlanden Nussbaumweg | Reworked (estimated) | Reworked (estimated) |
| Forchheim Leichtsandstraße | Reworked (estimated) | Reworked (estimated) |
| Forchheim Hallenbad | Reworked (estimated) | Reworked (estimated) |
| Forchheim Hauptstraße | Reworked (estimated) | Reworked (estimated) |
| Forchheim Oberfeldstraße | Reworked (estimated) | Reworked (estimated) |
| Mörsch Rösselsbrünnle | Reworked (estimated) | Reworked (estimated) |
| Mörsch Narzissenstraße | Reworked (estimated) | Reworked (estimated) |
| Mörsch Römerstraße | Reworked (estimated) | Reworked (estimated) |
| Mörsch Rheinaustraße | Reworked (estimated) | Mapped [Sh 7](https://www.openstreetmap.org/node/14088302330) |
| Mörsch Merkurstraße | Reworked (estimated) | Reworked (estimated) |
| Mörsch Am Hang | Reworked (estimated) | Reworked (estimated) |
| Mörsch Bach-West | Reworked (estimated) | Reworked (estimated) |

## S1/S11/S12: Dammerstock–Ettlingen Stadt

OSM data retrieved on 26 December 2026. Without a prefix, the boards are
Ne 5. "Coupled" covers the 75 m trains of S1 and S11. These targets apply to
scheduled services, not to free driving on the rail network.

| Platform | Single unit | Coupled |
| --- | --- | --- |
| Dammerstock, southbound | [1](https://www.openstreetmap.org/node/3991814961) | Estimated at the platform end |
| Dammerstock, northbound | [Board](https://www.openstreetmap.org/node/3089036894) | Same board |
| Schloss Rüppurr, southbound | [Board](https://www.openstreetmap.org/node/1122039505) | Same board |
| Schloss Rüppurr, northbound | [1](https://www.openstreetmap.org/node/1835258108) | [2; GT 8+8](https://www.openstreetmap.org/node/12841617107) |
| Ostendorfplatz, southbound | [1](https://www.openstreetmap.org/node/1636970361) | [2](https://www.openstreetmap.org/node/9740180115) |
| Ostendorfplatz, northbound | [Board](https://www.openstreetmap.org/node/12837237494) | Same board |
| Tulpenstraße, southbound | [1](https://www.openstreetmap.org/node/3991814960) | [2 GT8+8](https://www.openstreetmap.org/node/3991814959) |
| Tulpenstraße, northbound | Estimated at the platform end | Estimated at the platform end |
| Battstraße, southbound | [1](https://www.openstreetmap.org/node/4538450454) | [2](https://www.openstreetmap.org/node/1636969600) |
| Battstraße, northbound | [Board](https://www.openstreetmap.org/node/5198651863) | Same board |
| Ettlingen Neuwiesenreben, southbound | [1](https://www.openstreetmap.org/node/12966318857) | [2](https://www.openstreetmap.org/node/12966318858) |
| Ettlingen Neuwiesenreben, northbound | [Board](https://www.openstreetmap.org/node/12966318856) | Same board |
| Ettlingen Wasen, southbound | Estimated at the platform end | Estimated at the platform end |
| Ettlingen Wasen, northbound | Estimated at the platform end | Sh 7 [2](https://www.openstreetmap.org/node/12989515199) |
| Ettlingen Erbprinz, southbound | [Board](https://www.openstreetmap.org/node/3991762768) | Same board |
| Ettlingen Erbprinz, northbound | [1](https://www.openstreetmap.org/node/3991762775) | [2 GT8+8](https://www.openstreetmap.org/node/3991762778) |
| Ettlingen Stadt 1, southbound | [Board](https://www.openstreetmap.org/node/12971453142) | Same board |
| Ettlingen Stadt 1, northbound | [1](https://www.openstreetmap.org/node/12971445753) | [2 GT8+8](https://www.openstreetmap.org/node/3991760538) |
| Ettlingen Stadt 2, both directions | Estimated, level with the board of track 1 | Estimated, level with the board of track 1 |
| Ettlingen Stadt 3 and 4, both directions | Estimated at the far platform end | Same position |

Where a separate board for coupled trains is known, a single-unit board
without a caption shows an inferred 1.

Northbound at Tulpenstraße there is no stop board or ground marking on site,
as confirmed by the project owner on 26 December 2026. The estimated board at
the platform end stays.

The platform at Schloss Rüppurr, southbound, and the position of the 2 board
at Battstraße, southbound, follow the OSM edits of 26 December 2026.

The boards at Neuwiesenreben and the southbound board at Erbprinz are mapped
to the left of the track. The game places them on the platform.
A level crossing sign on the same OSM node hangs below the board on its mast.

Both southbound boards at Ostendorfplatz are bolted to the wall behind the
platform, as reported by the project owner on 27 December 2026. Their positions
along the track still follow OSM.

At Ettlingen Stadt the board at the level crossing (12971453142) is for
southbound trains only. Trains can be shunted in both directions, so track 1
has boards for both. The project owner assumes that the boards of track 1 also
apply to track 2, and that all through trains on tracks 3 and 4 stop at the
far end without a separate H 1. Neither is verified on site, so tracks 2 to 4
keep the design of an estimated board. At track 4 the
last two doors of a coupled train stay closed at that position.

Some doors stay closed at the mapped position. Southbound at Ettlingen Wasen
the platform is shorter than a coupled train, so two doors stay closed. Northbound at Tulpenstraße the
platform outline has a short gap. Southbound at Battstraße the last door of a
coupled train stands behind the start of the platform. These are model
results, not verified platform dimensions.

## Karlsruhe and Heilbronn forum reports

The following stops were checked in both directions. The bundled signal data
has no H boards at these stops. The game places a shared board at the
simulated signal or near the platform end when there is no signal. All
positions are estimates.

- Karlsruhe Weststadt — Schillerstraße and Sophienstraße.
- Heilbronn — Theater, Technisches Schulzentrum, Industrieplatz,
  Hans-Rießer-Straße and Kaufland.

The two split-height Harmonie platforms are outside this review.

## Europäische Schule to Karl-Wilhelm-Platz

No Sh 7 board is mapped between Europäische Schule and Sinsheimer Straße. From Europäische Schule to Jägerhaus
trams stop at the unchanged OSM `stop_position` nodes of 1 January 2027.

The arrival platform at Europäische Schule (track 2, set-down only) uses node
14540070379 near its front end. It replaced node 1690153864 in OSM the same day.
After this stop the tram runs round the loop and calls at track 1 for boarding.

Trams that end at Jägerhaus do the same. The set-down stop on the loop uses
node 1690441763. Trams that end at Hirtenweg run round the loop and call at
the platform towards Hauptfriedhof.

Waldstadt Zentrum, Glogauer Straße, Im Eichbäumle and Fächerbad were rebuilt in
2026. OSM still has the former platforms and their stop positions, so the game
does not use them. The stop positions are estimates at the far end of the new
platforms. At Waldstadt Zentrum that is the end of the raised part. The bus bay beyond it has no signs.
The position at Sinsheimer Straße is an estimate at the end of the platform.

South of it all positions are unchanged OSM nodes of 1 January 2027. Sh 7
boards are mapped towards Waldstadt at Hirtenweg (1T 4158143059, 2T 4158143060)
and Hauptfriedhof (6129245923, one and two units). Without a board, trams stop
at the `stop_position` node: Hirtenweg (29947691) and Hauptfriedhof (1480008139)
towards the city, Karl-Wilhelm-Platz in both directions (1144940824, 31263712).

## Weinweg to Durlach Turmberg

All positions are unchanged OSM nodes of 30 December 2026. At Untermühlstraße both directions have separate markers for low-floor trams
and dual-system trains. At Friedrichschule the markers distinguish one and
two units towards Turmberg (1T 13723285687, 2T 13723285686).
Trams stop at the `stop_position` node where no Sh 7 board is mapped: Weinweg,
Auer Straße towards Turmberg, Friedrichschule towards the city, Schlossplatz
and Karl-Weysser-Straße. Friedrichschule is a kerbside stop. All doors of a
coupled unit open there. Its two boards towards Turmberg are bolted to the house
wall, as reported by the project owner on 30 December 2026. Their positions
along the track still follow OSM.
