# Guardian 2.0.0

**Guardian** started in 2001 as a student project (CST 238): steer a ship along the bottom of the screen and shoot the falling rocks, comets and aliens before they reach the big ship you are defending. Version 2.0.0 is the same game, rebuilt in C# with MonoGame and polished up, and it now runs on Windows, macOS and Linux.

## What's new

- **New look.** Redrawn sprites with transparency and smooth shading, a parallax starfield, a new player ship, and a large capital ship to defend. Everything keeps the silhouettes you remember.
- **Effects.** Particle explosions, a ship-hit flash and screen shake, floating score text and a level-up banner.
- **Sound.** The original shot, hit and music, plus new sounds for level-ups, extra lives and game over.
- **Smoother movement.** Hold a direction and the ship eases into a faster speed.
- **Menus and high scores.** A title menu, name entry, a top-5 high-score table (your 2001 `scores.xml` is imported once), pause, game over and a How to Play screen.
- **F2 switches to the classic 2001 sprites** (and back) while you play.

The rules are unchanged: 10 points for a small rock, 15 for a big rock (it splits in two), 30 for a comet (from level 2) and 25 for an alien (from level 4). You start with 3 lives, three rocks getting past you cost a life, and the level rises every 500 points. Every fourth level gives an extra life.

## Controls

| Key | Action |
|---|---|
| Left / Right | Move |
| Space | Fire (hold to keep firing) |
| P or Esc | Pause |
| F2 | Classic / modern sprites |
| Up / Down, Enter | Menus |

## How to run it

Download the archive for your system, unzip it, and keep the `Content` folder next to the program. Nothing else needs to be installed.

- **Windows** (`.zip`): run `Guardian.Game.exe`. Windows SmartScreen may say "Windows protected your PC" because the game is not code-signed. Click **More info**, then **Run anyway**.
- **macOS** (`.tar.gz`, Apple silicon or Intel): macOS quarantines downloads. Open Terminal and run `xattr -dr com.apple.quarantine <folder>` once, or right-click `Guardian.Game` and choose **Open**.
- **Linux** (`.tar.gz`): run `./Guardian.Game` in the folder. If it does not start, run `chmod +x Guardian.Game` first.

High scores and your last pilot name are saved per user: `%AppData%\Guardian` on Windows, `~/.config/Guardian` on macOS and Linux.

## Credits

Made by **Druzecode**: <https://github.com/Druzecode/Guardian>. Fonts: Orbitron and Share Tech Mono (SIL Open Font License 1.1).
