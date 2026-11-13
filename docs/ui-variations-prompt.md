# Scotland Yard: 3 x 3 UI variation prompt

Use this with an image or UI design generator (Midjourney, Stitch, Figma AI, Galileo, Imagen and similar).
Fill the two `[INSPIRATION]` slots with your reference images or notes, attach the snapshots from `docs/ui-snapshots`
as "current state" references, then paste the MASTER PROMPT. If the tool cannot make a grid in one go, use the NINE CELL
PROMPTS at the end, one at a time, always pasting the SHARED BRIEF first.

---

## MASTER PROMPT (paste this whole block)

Create a single presentation sheet containing a 3 x 3 grid of high-fidelity UI mockups for a digital version of the
board game Scotland Yard (a hidden-traveller deduction game set in London). Columns are three different visual
directions. Rows are three different screens. Every cell must show the same content in the same layout so the three
directions can be compared side by side. Label each column header and each row label in small clean type above the
grid. Flat, front-on screenshots only, no device frames, no perspective, no mockup scenery, 3:2 sheet, generous gutters,
neutral light grey sheet background.

### THE PRODUCT, SO THE DESIGN MAKES SENSE
One laptop is plugged into a television and is the shared screen. Each player joins on their own phone by scanning a QR
code. Up to 12 people. One player is Mr. X, who hides and only shows himself on certain rounds. The rest are detectives
who try to land on his station before round 24. Players travel between 199 numbered stations by taxi (yellow), bus (red
or green, dashed) and underground (blue or dark red), and Mr. X may also use black tickets and the river ferry. The
people playing include parents and grandparents who are not gamers, so clarity beats cleverness everywhere. Computer
players can fill empty seats. No emoji anywhere. All icons are custom single-weight line icons. No sparkles, no glitter,
no neon bloom unless a direction explicitly asks for it. Photographic or illustrated London map artwork is the hero of
every screen and must never be hidden behind large panels.

### THE THREE DIRECTIONS (columns, left to right)
1. **Night Atlas, refined.** Dark green-black cartographic interface. Deep forest-black surfaces, warm ivory text,
   brass accents, thin hairline borders, subtle inner highlights, serif display type (a high-contrast serif such as DM
   Serif Display) with a clean grotesque for UI (Inter). Quiet, premium, like a museum map room at night.
2. **Brutalist paper.** Same colour palette inverted onto printed-paper cream. Thick black ink borders, hard offset
   shadows with no blur, zero or minimal corner radius, heavy uppercase display type (Arial Black or Archivo Black),
   monospace labels, visible grid paper background. Bold, confident, poster-like, still extremely legible.
3. **[INSPIRATION 1]** A new direction taken from my reference images. Extract and apply: colour palette, type
   pairing, corner radius, border and shadow treatment, icon style, spacing density, and the mood of the references.
   Keep every piece of content and layout from the brief below.

### THE THREE SCREENS (rows, top to bottom)

**Row 1: TV shared board, live game, 1920 x 1080.**
- Top bar: logo wordmark "Scotland Yard", room name "Friday night chase", a round strip of 24 numbered squares where
  rounds 3, 8, 13, 18 and 24 are outlined as reveal rounds and round 4 is highlighted, then three icon buttons (settings,
  sound, full screen).
- Left, about 70 percent of the width: the London board artwork filling the area edge to edge, with numbered station
  discs, taxi, bus and underground routes clearly distinct (colour and line style, not colour alone), soft district
  names (Westminster, Hyde Park, The City, Lambeth). Four numbered detective map pins in four distinct colours with name
  tags, plus a dashed "last seen" ghost pin for Mr. X.
- Top-left over the map: a status card "Round 4 of 24, Detectives. Watson to move" and, beside it, a plain antique
  wall clock (brass bezel, ivory dial, Roman numerals, black hands, no glow) showing 01:27.
- Bottom-left over the map: a compact transport key (Taxi, Bus, Underground, Ferry for Mr. X only).
- Right rail of 6 icons (Status, Players, Moves, Display, Timer, Host) and the open Status panel: a "Mr. X travel log" of
  24 slots in a 6 x 4 grid showing ticket icons (taxi, bus, underground, black) and question marks for hidden stations,
  reveal slots outlined; below it "Reveal history" with "Round 3, left station 107"; below that a Transport legend.

**Row 2: Phone, your turn to move, 390 x 844.**
- Header: round avatar with name "Ashwarya" and "Detective 4", then station "53" and round "2 / 24", plus ONE settings gear.
- A prominent status banner "Your turn to move" with the same vintage clock at the right.
- The map fills the screen, zoomed so three glowing reachable stations (40, 54, 69) are large and readable, the player's
  own pin is labelled "YOU". On the map, bare floating icons with tiny labels and NO background boxes on the left edge:
  Map, Tickets, Team, Log, Plan, React, Help. On the right edge: Zoom in, Zoom out, Find me, Key.
- Bottom sheet: a three-step progress "1 Destination, 2 Ticket, 3 Confirm", the sentence "Step 1. Tap a glowing station on
  the map, or pick one below. Nothing is sent yet.", and large chips for stations 40, 54 and 69, each with a taxi ticket icon.
- Also show, as a small inset overlapping the lower-right corner of the cell, the Step 3 confirm card: From 53, To 54,
  taxi icon, "uses 1 · 10 to 9 left", a big primary "Confirm: go to station 54" button, then "Back" and "Cancel move".

**Row 3: TV cinematic reveal, 1920 x 1080.**
- The board artwork dimmed to a spotlight with thick letterbox bars top and bottom.
- Across the middle a solid, highly legible title plate: a small spaced label "Round 3 · Reveal", the headline
  "Mr. X was at" beside a large circular badge containing the station number "107", and a red callout "Close call:
  Watson is one step away". The text must be perfectly readable against the busiest map area.

### ALL CELLS MUST
- Use identical copy, identical element positions and identical data across the three columns. Only the visual language
  changes.
- Keep text high contrast (WCAG AA or better), with body text at least 16 px equivalent on phone and 24 px on TV.
- Respect parents and grandparents: large tap targets (48 px minimum), plain words, icons always paired with a label
  on key actions.
- Show real, believable content, not lorem ipsum.
- Avoid: emoji, stock photo people, 3D renders, glassmorphism, neon glow, sparkles, gradients that reduce legibility,
  tiny type, decorative clutter, drop shadows with large blur, rainbow palettes, device bezels.

### OUTPUT
One 3 x 3 sheet, labelled. Then, if possible, the nine cells as separate images at their native sizes.

---

## SHARED BRIEF (paste before each cell prompt if generating one at a time)

Digital Scotland Yard: a London hidden-traveller board game played with one TV screen and one phone per player. The
London board illustration is the hero. Plain, readable, family-friendly UI for non-gamers. Custom line icons, no emoji, no
sparkles, no neon bloom. Station discs are numbered 1 to 200. Transport is shown by colour and by line style: taxi solid
yellow, bus dashed red or green, underground solid blue or dark red, ferry dotted cyan. Players: four coloured numbered
detective pins and a hidden Mr. X. Direction palette and type are set by the cell prompt.

## THE NINE CELL PROMPTS

Replace `{SHARED BRIEF}` with the text above.

1. **A1 Night Atlas, TV board.** {SHARED BRIEF} 1920 x 1080 live board screen exactly as the Row 1 description, in the Night
   Atlas direction: forest-black surfaces, ivory text, brass accents, hairline borders, DM Serif Display headings.
2. **A2 Night Atlas, phone move.** {SHARED BRIEF} 390 x 844 phone "Your turn to move" screen exactly as the Row 2
   description, in the Night Atlas direction, plus the Step 3 confirm card as an inset.
3. **A3 Night Atlas, reveal.** {SHARED BRIEF} 1920 x 1080 reveal cinematic exactly as the Row 3 description, in the Night
   Atlas direction, with a gold-rimmed title plate.
4. **B1 Brutalist, TV board.** {SHARED BRIEF} Row 1 screen in the Brutalist paper direction: cream paper, 3 px black borders,
   hard offset shadows, uppercase heavy type, grid paper background.
5. **B2 Brutalist, phone move.** {SHARED BRIEF} Row 2 screen in the Brutalist paper direction, with bare floating map icons
   in ink with a paper halo, and chunky step buttons.
6. **B3 Brutalist, reveal.** {SHARED BRIEF} Row 3 cinematic in the Brutalist paper direction: black bars, a cream plate with
   a thick black border and a hard shadow, huge heavy type, the station number in a bold yellow block.
7. **C1 New direction, TV board.** {SHARED BRIEF} Row 1 screen in my new direction. [INSPIRATION 1]
8. **C2 New direction, phone move.** {SHARED BRIEF} Row 2 screen in my new direction. [INSPIRATION 1]
9. **C3 New direction, reveal.** {SHARED BRIEF} Row 3 cinematic in my new direction. [INSPIRATION 1]

## HOW TO USE THE RESULT
Pick the cell you like in each row, then send me the images and tell me which parts to keep (colours, type, buttons, the
plate style). I will rebuild them in the real game, keeping every screen, button and rule that already works.
