# Popeye Pool

E. C. Segar, Thimble Theatre (1929). Only the US public-domain early comic-strip sailor is used. Original logo, pirate rival, ship saloon and pool table. Trademark rights and copyright outside the US may vary. No endorsement implied.
An independent 8-ball billiards game; no code, artwork, sound or names from any other game are used.

Phaser 4.2.1 (MIT, lib/LICENSE.md). Lilita One from Google Fonts (assets/OFL.txt).
Platform modules and translation system adapted from JawkGames/popeyemole.

## Artwork
assets/src (hero, items) were generated with OpenAI image generation for JawkGames/popeyecube and reused here. The pool table, balls, cue, ship saloon and cover are drawn in code (js/art.js); the icon is composed by tools/ikon-art.py.

## Audio (assets/audio, .ogg + .mp3)
Effects from Wyzowl SFX Kit (https://github.com/wyzowl/sfx-kit), CC0 1.0. Ball click, cushion, pocket and cue-strike sounds are synthesized in code (js/audio.js).

|File|Source|Use|
|---|---|---|
| applause | celebration/celebration-applause-small| match won |
| pickup | notifications/notification-success-sparkle| own ball potted |
| die | notifications/notification-failure-fall| foul |
| clear | notifications/notification-success-fanfare| match won |
| gameover | notifications/notification-failure-low| match lost |
| click | interface/click-button-medium| buttons |

Music: Harbor Run (harbor) — original instrumental made for Popeye Tank, CC0 1.0.
