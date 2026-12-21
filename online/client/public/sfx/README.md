# Caughtya sound effects

Every sound the online game plays, where it plays, what it was before and what it is now. All 43 files are in `online/client/public/sfx` as mp3. They were made from scratch for Caughtya by synthesis (no recordings or sample libraries), so the project owns them outright and they can be used anywhere, including a public or paid game.

To swap one, drop in your own file with the same name (mp3, ogg, wav or m4a). The game falls back to its built-in synth sound if a file is missing.

## Vehicles

| File | Plays when | Before | Now |
|---|---|---|---|
| `taxi.mp3` (2.3 s) | Every taxi move: on the TV, on phones, and in Practice | Recorded file taxi.wav (synthetic honks and engine) | Cab: meter flag clunks down, a short double toot, then a diesel cab pulls away and drives off to the right. |
| `bus.mp3` (2.6 s) | Every bus move | bus.wav (synthetic horn, hiss and diesel) | Bus: the conductor's bell rings twice, the doors close with an air hiss and a rubber thump, then a big diesel pulls out. |
| `underground.mp3` (4.23 s) | Every underground (metro) move | underground.wav (synthetic chime and rumble) | Metro train: two-tone door chime, doors slide shut, then the electric motors whine up, wheels clatter over the rail joints and the train rushes into the tunnel. |
| `ferry.mp3` (4.71 s) | Every ferry move (Mr. X, black ticket on the river) | ferry.wav (synthetic ship horn and wash) | Ferry: a deep ship's horn across the harbour, then the marine engine chugs and the bow wash laps against the hull. |

## Clock

| File | Plays when | Before | Now |
|---|---|---|---|
| `tick.mp3` (0.5 s) | Each of the last five seconds of a turn (alternates with tock) | tick.wav (a 50 ms square-wave click) | Last seconds: the tick of a brass mantel clock escapement (alternates with tock). |
| `tock.mp3` (0.52 s) | Same countdown, every other second | New: there was only one tick before | Last seconds: the lower tock of the same clock, so the countdown goes tick, tock, tick. |
| `warn.mp3` (0.96 s) | The turn clock reaches its warning time; time-up grace on the TV | warn.wav (two square beeps) | Time warning: a wind-up alarm clock rings briefly, hammer on twin bells. |

## Game moments

| File | Plays when | Before | Now |
|---|---|---|---|
| `hidden.mp3` (3.48 s) | Mr. X moves with a black ticket, or unseen on the TV | hidden.wav (low buzz) | Mr. X moves unseen: a breath of fog, a muffled footstep and a low swell that fades into nothing. |
| `turn.mp3` (2.81 s) | Your turn starts, and when the host starts the game | turn.wav (two-note beep) | Your turn: a three-note station announcement chime, warm and clear. |
| `reveal.mp3` (3.99 s) | Mr. X shows himself; the role wheel lands; a twist round appears | reveal.wav (rising synth chord) | Mr. X is seen: a reversed cymbal rush, a camera shutter and flash, then a deep hit with a tense string stab. |
| `role.mp3` (4.31 s) | Your secret role card is revealed | role.wav (two low pulses and a note) | Secret role card: a card slides out of an envelope and flips, a heartbeat, then a dark low note. |
| `win.mp3` (4.22 s) | Game over, your side won (TV, phones, Practice, end of a game night) | win.wav (four-note synth arpeggio) | Win: bright celesta and harp flourish over a swelling major chord, timpani and cymbal. |
| `lose.mp3` (4.45 s) | Game over, your side lost | lose.wav (four falling synth notes) | Lose: a falling minor line on low vibraphone over a dark string swell and a soft timpani. |
| `caught.mp3` (1.6 s) | The arrest, just before the win or lose music | No file: built-in synth siren and thud | Arrest: a police whistle blast, handcuffs ratchet shut with a metal clack and a low thud. |
| `join.mp3` (0.8 s) | A player joins (TV), quick join, signing in | join.wav (two-note beep) | A player joins: two soft knocks on a wooden office door. |
| `fanfare.mp3` (3.51 s) | Level-up or unlock, recap, start card drawn, cut-scene finale, game night champion, play again | Built-in five-note arpeggio | Celebration: rising glockenspiel and harp run onto a bright brass chord with a cymbal. |
| `magic.mp3` (2.59 s) | Start card drawn on your phone; role reveal tap; game resumed (TV) | Built-in sweep and notes | A reveal moment (start card drawn, game resumed): a harp glissando with wind chimes. |
| `bell.mp3` (2.72 s) | Everyone in the lobby is ready; a small reward is earned | Built-in random bell note | Everyone ready / small reward: a hotel reception desk bell. |

## Feedback

| File | Plays when | Before | Now |
|---|---|---|---|
| `confirm.mp3` (0.25 s) | Every main (yellow) button | confirm.wav (synth arpeggio) | Main buttons: a conductor's ticket punch clips the ticket, with a spring snap. |
| `select.mp3` (0.26 s) | Tapping a station you can move to on the map | select.wav (synth pluck) | Station tapped on the map: a map pin pressed into a cork board. |
| `error.mp3` (0.47 s) | A move or action is refused | error.wav (falling buzz) | Move refused: a station turnstile arm locks with a dull clunk and a low two-note buzz. |

## Buttons and interface

| File | Plays when | Before | Now |
|---|---|---|---|
| `click1.mp3` (0.23 s) | Ordinary buttons, links and chips (one of four taps at random) | Built-in: random pop, bloop, bell, blip or pluck | Buttons: soft tap on a card table (one of four, picked at random). |
| `click2.mp3` (0.25 s) | Ordinary buttons (second tap) | Built-in random synth | Buttons: soft tap, a little lower. |
| `click3.mp3` (0.26 s) | Ordinary buttons (third tap) | Built-in random synth | Buttons: soft tap, a little higher. |
| `click4.mp3` (0.2 s) | Ordinary buttons; Ready in the lobby; invite copied; team chat sent | Built-in "pop" sweep | Buttons: soft tap, card edge. |
| `hover.mp3` (0.05 s) | Mouse over a button (computers only, very quiet) | Built-in tiny sine blip | Mouse over a button: the faintest brush of paper. |
| `zoom.mp3` (0.16 s) | Zooming the board with a mouse wheel or trackpad | Built-in noise puff | Zooming the board: a quick slide of a paper map on the table. |
| `whoosh.mp3` (0.55 s) | Opening the More menu; the role card flipping | Built-in noise sweep | Menus and the role card: a coat-swish whoosh. |
| `toggle-on.mp3` (0.23 s) | Turning a switch on | Built-in two rising notes | Switch on: a brass light switch clicks up. |
| `toggle-off.mp3` (0.26 s) | Turning a switch off | Built-in two falling notes | Switch off: the same switch clicks down, a little duller. |
| `reel.mp3` (0.03 s) | Start-card draw spinning (plays rapidly) | Built-in square-wave blips | Start-card draw spinning: one playing-card flick (plays rapidly). |
| `peg.mp3` (0.23 s) | Each peg passing the pointer on the role wheel; wearing a cosmetic; any move without its own sound | Built-in triangle beep (sfx.move) | Wheel peg passing the pointer: a leather flapper flicking a wooden peg (plays rapidly). |
| `lock.mp3` (0.72 s) | Your role is locked in; the start card is locked | Built-in chord | Role locked in: a heavy key turns and the bolt shoots home. |
| `pause.mp3` (0.37 s) | The host pauses the game (TV) | Built-in "bloop" | Game paused: a stopwatch crown pressed, the ticking stops. |
| `blip.mp3` (0.25 s) | A lobby setting changes | Built-in square blip | A lobby setting changed: one typewriter key strike. |

## Table-talk stickers

| File | Plays when | Before | Now |
|---|---|---|---|
| `react-cheer.mp3` (2.57 s) | Cheer sticker | Built-in arpeggio and noise | Cheer sticker: a burst of applause with a whistle and sparkle. |
| `react-gasp.mp3` (3.0 s) | Gasp sticker | Built-in noise burst | Gasp sticker: a sudden tense string swell and a soft timpani. |
| `react-laugh.mp3` (1.06 s) | Laugh sticker | Built-in four square notes | Laugh sticker: a giggling xylophone run, tumbling down. |
| `react-clap.mp3` (1.37 s) | Clap sticker | Built-in noise bursts | Clap sticker: a small group applauding. |
| `react-oops.mp3` (0.9 s) | Oops sticker | Built-in falling sweep | Oops sticker: a slide whistle falls and lands on a woodblock bonk. |
| `react-nice.mp3` (2.48 s) | Nice sticker | Built-in three notes | Nice sticker: three rising vibraphone notes. |
| `react-gotcha.mp3` (3.46 s) | Gotcha sticker; cut-scene when the detectives win | Built-in saw chord | Gotcha (detectives catch him in the cut-scene): an orchestral brass stab with timpani and cymbal. |
| `react-taunt.mp3` (1.19 s) | Mr. X's taunt sticker; cut-scene when Mr. X escapes | Built-in up-and-down sweeps | Taunt (Mr. X escapes in the cut-scene): a cheeky muted-trumpet "na-na na-na". |

## Levels

Vehicles, moments and stickers are mastered to about -17 LUFS, the clock to -19, feedback to -21 and quiet interface sounds lower; every file peaks at -1 dBFS or below. Recordings play through their own gentle limiter rather than the synth boost, so they keep their dynamics.

## Making changes

The generator is in `online/tools/sfx` (Python with numpy and scipy). `python3 build.py out` renders every sound to 24-bit wav masters and game mp3s; `sounds.py` holds one function per sound.
