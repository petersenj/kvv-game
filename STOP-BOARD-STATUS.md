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

### Board markings

- **H 1** or **H + GT 8** is for a single unit.
- **H 2** or **H + GT 8+8** is for a coupled unit.
- An H without an addition applies to the longest units. If a separate H 1
  or H + GT 8 is present, the unmarked H is also a coupled-unit stop.
  Without a separate shorter-unit mark, it can serve both lengths.
- A board with both 1 and 2 markings applies to both lengths.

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

## S1/S11: Knielinger Allee–Hochstetten

Both directions have been reviewed. Mapped H boards and platform-end light
signals use their OpenStreetMap positions from the bundled signal snapshot.
Where separate marks are mapped, the single- and coupled-unit trains use
their respective targets. Boards labelled for level crossings (Bü) are not
treated as regular platform stopping marks.
GT 8+8 captions were found at Neureut Kirchfeld, Eggenstein Süd,
Eggenstein Spöcker Weg, Leopoldshafen Viermorgen and Linkenheim
Friedrichstraße. No GT 8-only caption was found in the bundled snapshot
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
positions are not verified real-world infrastructure. At Eggenstein Schweriner
Straße towards Hochstetten the single-unit board is mapped; the coupled-unit
mark is estimated.

Several modelled platforms do not contain the whole 75.3 m coupled train at
the selected target. In particular, doors are restricted at Haus Bethlehem
and Neureut Welschneureuter Straße towards Karlsruhe. At Leopoldshafen
Viermorgen, the GT 8+8 boards are used for coupled trains and all doors
are released in both directions. These are model results, not verified
real-world platform dimensions.

| Station | Towards Hochstetten | Towards Karlsruhe |
| --- | --- | --- |
| Knielinger Allee | Estimated | Estimated |
| August-Bebel-Straße | Estimated | Estimated |
| Kurt-Schumacher-Straße | Estimated | Estimated |
| Haus Bethlehem | Estimated | Estimated |
| Neureut Welschneureuter Straße | Estimated | Mapped signal |
| Neureut Bärenweg | Mapped H board | Mapped H board |
| Neureut Adolf-Ehrmann-Bad | Estimated | Mapped H board |
| Neureut Kirchfeld | Mapped H board and signal | Mapped H board |
| Eggenstein Süd | Estimated | Mapped length-specific H boards |
| Eggenstein | Mapped signal | Mapped length-specific H boards |
| Eggenstein Spöcker Weg | Mapped length-specific H boards | Mapped signal |
| Eggenstein Schweriner Straße | Mapped H board and estimated board | Mapped signal |
| Leopoldshafen Viermorgen | Mapped H boards | Mapped H boards |
| Leopoldshafen Leopoldstraße | Mapped H board | Mapped H board |
| Leopoldshafen Frankfurter Straße | Mapped length-specific H boards | Mapped signal |
| Linkenheim Süd | Mapped H board | Mapped length-specific H boards |
| Linkenheim Friedrichstraße | Mapped H board | Mapped length-specific H boards |
| Linkenheim Rathaus | Estimated | Estimated |
| Linkenheim Schulzentrum | Estimated | Estimated |
| Hochstetten Grenzstraße | Estimated | Estimated |
| Hochstetten Altenheim | Estimated | Estimated |
| Hochstetten | Estimated | Estimated |

## S2: Hagsfeld Süd–Spöck Richard-Hecht-Schule

The bundled OpenStreetMap signal snapshot has no mapped stop boards on this
stretch. Each direction has one shared, unnumbered H board attached to the
existing simulated platform signal. Both vehicle lengths use that stop target.
These signal and board positions are estimates, not verified real-world signs.

| Station | Towards Spöck | Towards Karlsruhe |
| --- | --- | --- |
| Hagsfeld Süd | Reworked (estimated) | Reworked (estimated) |
| Hagsfeld Bahnhof | Reworked (estimated) | Reworked (estimated) |
| Hagsfeld Geroldsäcker | Reworked (estimated) | Reworked (estimated) |
| Hagsfeld Jenaer Straße | Reworked (estimated) | Reworked (estimated) |
| Hagsfeld Reitschulschlag | Reworked (estimated) | Reworked (estimated) |
| Büchig | Reworked (estimated) | Reworked (estimated) |
| Blankenloch Süd | Reworked (estimated) | Reworked (estimated) |
| Blankenloch Tolna-Platz | Reworked (estimated) | Reworked (estimated) |
| Blankenloch Kirche | Reworked (estimated) | Reworked (estimated) |
| Blankenloch Mühlenweg | Reworked (estimated) | Reworked (estimated) |
| Blankenloch Nord | Reworked (estimated) | Reworked (estimated) |
| Friedrichstal St-Riquier-Platz | Reworked (estimated) | Reworked (estimated) |
| Friedrichstal Mitte | Reworked (estimated) | Reworked (estimated) |
| Friedrichstal Nord | Reworked (estimated) | Reworked (estimated) |
| Spöck Hochhaus | Reworked (estimated) | Reworked (estimated) |
| Spöck Richard-Hecht-Schule | Reworked (estimated) | Reworked (estimated) |

## S2: Rheinhafenstraße–Mörsch Bach-West

The bundled OpenStreetMap signal snapshot has no mapped stop boards on this
stretch. Each direction now has one shared, unnumbered H board attached to the
existing simulated platform signal. The game uses the same stop target for
single and coupled units. The signal and platform geometry are estimates; the
boards and their positions are not verified against actual signs.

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
| Mörsch Rheinaustraße | Reworked (estimated) | Reworked (estimated) |
| Mörsch Merkurstraße | Reworked (estimated) | Reworked (estimated) |
| Mörsch Am Hang | Reworked (estimated) | Reworked (estimated) |
| Mörsch Bach-West | Reworked (estimated) | Reworked (estimated) |

## Karlsruhe and Heilbronn forum reports

The following stops were checked in both directions. The bundled signal data
has no H boards at these stops. The game places a shared board at the
simulated signal or near the platform end when there is no signal. All
positions are estimates.

- Karlsruhe Nordstadt branch — Kunstakademie, Synagoge, Lilienthalstraße,
  Duale Hochschule and Heidehof.
- Karlsruhe Weststadt — Schillerstraße and Sophienstraße.
- Heilbronn — Theater, Technisches Schulzentrum, Industrieplatz,
  Hans-Rießer-Straße and Kaufland.

The model now fits all eight doors of the coupled line 1 train at Duale
Hochschule in both directions and at Synagoge towards the city. The two
split-height Harmonie platforms are outside this review.
