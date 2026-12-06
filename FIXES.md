# Scotland Yard: fix list

Status: ✅ done · 🔧 still to do · ⚠️ limit of the platform (cannot be fixed in the game)

## 1. Connecting and loading (phones, iPhone and Android)

| # | Issue | Status |
|---|---|---|
| 1.1 | QR code pointed at the laptop's own Windows hotspot address (192.168.137.1) instead of the phone hotspot, so phones could not load the page | ✅ Real Wi-Fi address now preferred |
| 1.2 | Windows Firewall blocks phones on "Public" networks (phone hotspots are usually Public) | ✅ `start.bat` adds a firewall rule for port 3001 (press Yes once) |
| 1.3 | Network picker listed VMware/WSL/Docker adapters and was confusing | ✅ Hidden behind "QR code still not opening?", with plain labels |
| 1.4 | No step-by-step connection help | ✅ 4-step tick-off checklist on the host screen |
| 1.5 | Page refresh on a phone (common on iPhone) lost the seat | ✅ Verified: refresh returns to the same seat mid-game |
| 1.6 | `start.bat` skipped straight to host setup | ✅ Opens the home screen |
| 1.7 | Brief "Connection lost" banner flashes on very short blips | ✅ Shows only after 2 seconds offline |
| 1.8 | Not tested on real iPhone Safari and Android Chrome hardware | 🔧 Needs you: play one full round on a real iPhone and Android (cannot be done from the laptop) |

## 2. Sound and vibration

| # | Issue | Status |
|---|---|---|
| 2.1 | iPhone audio could stay locked after the first tap or after a phone call | ✅ Unlocks on any tap, resumes after interruptions |
| 2.2 | iPhone haptic tap was fired from a timer, which Safari ignores | ✅ First tap now fires inside the touch |
| 2.3 | iPhones only allow a light tap, no real vibration | ⚠️ Apple limit |
| 2.4 | Silent switch can mute sound on older iPhones | ⚠️ Apple limit; tell players to flip the switch |
| 2.5 | Every important sound has no on-screen equivalent for hard-of-hearing players (turn start is visual already; Mr X reveal is visual already) | ✅ Audited. Added on-screen messages for the two that were sound-only: "Time is up, X gets N more seconds" (TV) and "Mr. X moved by taxi / with a secret ticket" (detective phones) |

## 3. Map

| # | Issue | Status |
|---|---|---|
| 3.1 | Hard to see which station number a player is on | ✅ Station number redrawn in the player's colour (Mr X: black and gold) |
| 3.2 | Player pins cover neighbouring station numbers | ✅ Pin goes half see-through when it covers a number (solid again when selected or active) |
| 3.3 | Two players on one station: badge uses the first detective's colour only | ✅ Second player shown as an outer ring |
| 3.4 | Colour is the only cue for whose pin is whose on the TV | ✅ Names always shown on TV pins |

## 4. Senior-friendly design (HCI principles)

| Principle | Where it stands | Status |
|---|---|---|
| Visibility of system status | "Your turn" banner, connection banner, connection dots on TV | ✅ |
| Error prevention | Move confirm has an undo countdown | ✅ |
| Confirm destructive actions | "Leave room" asked nothing | ✅ Now asks first |
| Readability | Some labels were 10–12 px | ✅ Raised to 12–13 px minimum |
| Readability (more) | Many secondary hints still use `text-xs` (12 px) on phone and TV | ✅ Hint text grows to 15–17 px in Large / Extra large |
| Large touch targets (Fitts's law) | Map controls 48 px; bottom tabs fine | ✅ |
| Small station targets on the map | Stations are small when zoomed out | ✅ Tap area around your move options raised to 44 px (recommended finger size); a pin on top of a move option no longer swallows the tap |
| Hick's law / fewer choices | Host setup has many options visible | ✅ One-tap Quick start on host; TV lobby settings folded under "Change settings" |
| Recognition over recall | Ticket counts shown; rules in "How to play" | ✅ |
| Match the real world | Plain words ("taxi", "bus", "underground") | ✅ |
| Help and documentation | Rules guide, coach, practice mode | ✅ |
| Colour-blind support | Transport colours also have icons | ✅ Station badges carry the detective number (or X), pins carry the number, TV pins carry names: colour is never the only cue |
| High contrast / text size options | Comfort menu (theme, size, contrast) | ✅ |
| Jargon | "Spectator", "Detective 1", "Reveal on round 3" | ✅ Clearer phone wording ("You are Detective 2. Catch Mr. X.", "Mr. X is shown on round 3"); "secret black ticket" used consistently; worth one read-through with a non-gamer |
| Feedback on every tap | Sound + haptic + visual on every button | ✅ |
| Reduce memory load | Mr X's ticket trail always visible | ✅ |

## 5. TV screen and animations

| # | Issue | Status |
|---|---|---|
| 5.1 | TV lobby did not fit a 1280×720 screen; settings repeated from setup | ✅ Start / Fill with computers at the top, settings folded, bigger QR |
| 5.2 | Animations felt stiff | ✅ One smooth easing curve, soft button presses, page and list fade-ins, smoother pin glides |
| 5.3 | Motion-sensitive players | ✅ Device "reduce motion" setting turns animations off |
| 5.4 | In-game TV: every move took over the whole screen (black bars, info hidden), so with fast turns the TV was stuck in camera mode | ✅ Only a Mr. X reveal uses the full-screen camera; other moves show a banner over the normal view |
| 5.5 | In-game TV: three info boxes top-left and 2×2 player cards bottom-left covered the map | ✅ One info box; one row of player chips (name + station); banner sits above them |
| 5.6 | Map buttons covered pins near the top-right on the TV | ✅ Buttons fade back on TV/laptop and return on hover |

## 6. Phone game screen, features and look (December 2026)

| # | Item | Status |
|---|---|---|
| 6.1 | Phone: the whole map always on screen, details tucked away like a map app | ✅ Floating case card at the top (status, clock, station, round; tap **More** for the round track, Mr. X's tickets and settings). Slide-up drawer at the bottom (pull up/down or tap a tab: Moves, Tickets, Team, More). The map fits the gap between them and never zooms in by itself |
| 6.2 | Landscape on phones | ✅ Map on the left; card and drawer on the right |
| 6.3 | Strong "your turn" alert | ✅ Full-screen yellow flash, long buzz and sound, reminder every 20 s; card turns red and shakes with "Hurry! N seconds left" |
| 6.4 | Add to Home Screen | ✅ Manifest and icons. iPhone works over the hotspot; Android only installs from https, so it opens as a bookmark |
| 6.5 | Screen going dark mid-game | ✅ Wake Lock where allowed, silent looping video otherwise (iPhone behaviour still to confirm on a real phone) |
| 6.6 | Outside font download blocked loading on hotspots with no internet | ✅ Removed; all fonts are bundled |
| 6.7 | Read aloud, Hint ("where could Mr. X be?"), Family game preset, ticket recap after a reveal, large text by default on phones, readable labels when zoomed out | ✅ |
| 6.8 | Menu screens looked cheap: old wine-red buttons, serif logo, italic text | ✅ One collage style everywhere: new logo, yellow/black buttons with a shine, plain bold text |
| 6.9 | Join page | ✅ Detective pass for returning players, big letter tiles for the room code, numbered steps that slide, an "On the case!" stamp when you join |
| 6.10 | Waiting room | ✅ Radar sweep around your badge, everyone in the room shown as hat chips |
| 6.11 | Fun details | ✅ Mr. X footprints walking across menu screens, paper sparks on tap, choices pop in one by one, springy drawer and tabs |
| 6.12 | Real-device test on an iPhone and an Android phone | ⏳ Needs you |

## 7. Ongoing checks

- Play one full game with a non-technical player and note every moment they hesitate.
- Keep the laptop plugged in and stop it from sleeping during play.
