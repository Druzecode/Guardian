# Guardian

A 2001 student project (CST 238 final project): move a ship along the bottom of the screen and shoot the falling rocks, comets and aliens before they reach your cargo ship. Big rocks split in two, three misses cost a life, and the pace picks up every 500 points.

This repo has two versions:

- **The original** Win32 / C++ game (`Original/`), built for Visual C++ 6.0 and now building on modern MSVC.
- **The .NET port** (repo root: `Guardian.sln`, `Guardian.Game/`, `Guardian.Core/`): the same game in C# with MonoGame, with new art, a starfield, effects, sound and menus. F2 switches between the new and the original 2001 sprites.

Screenshots and mockups are in `docs/art-preview/` (`contact_sheet.png`, `ui/`).

## Controls

| Key | Action |
|---|---|
| Left / Right | Move the ship |
| Space | Fire (hold to keep firing) |
| P or Esc | Pause |
| F2 | Classic / modern sprites (.NET port) |
| Enter | Choose a menu item or play again |

## Download and play

Download the archive for your system from the GitHub Releases page and unzip it (Windows: `.zip`; Linux and macOS: `.tar.gz`). Then run the game:

- **Windows:** run `Guardian.Game.exe`. SmartScreen will say "Windows protected your PC" because the build is unsigned. Click **More info**, then **Run anyway**.
- **macOS:** the download is quarantined. Either run `xattr -dr com.apple.quarantine <folder>` once, or right-click `Guardian.Game` and choose **Open**.
- **Linux:** run `./Guardian.Game` from the folder. If it will not start, make it executable with `chmod +x Guardian.Game`.

Keep the `Content` folder next to the executable. Scores and your last pilot name are saved per user: `%AppData%\Guardian` on Windows, and `~/.config/Guardian` on Linux and macOS (.NET resolves the ApplicationData folder to `~/.config` on macOS too).

## Build and run: .NET port

Needs the .NET SDK (10 or later). If `dotnet` is not on your PATH, use `"C:\Program Files\dotnet\dotnet.exe"`. Run these from the repo root.

```
dotnet build Guardian.sln
dotnet test  Guardian.sln
dotnet run --project Guardian.Game
.\publish.ps1 -Runtime win-x64   # self-contained folder in bin\publish\win-x64\ (also linux-x64, osx-x64, osx-arm64)
```

High scores (`scores.json`) and your last pilot name (`settings.json`) are saved in `%AppData%\Guardian` (Windows) or `~/.config/Guardian` (Linux and macOS).

## Build and run: original C++ game

Needs Visual Studio with the "Desktop development with C++" workload. Run these from `Original/`.

```
build.bat            # x64 (or: build.bat x86)
cd bin\x64
Guardian.exe
```

Run it from inside `bin\x64`: it loads its sound, scores and help files from the current folder. The prebuilt copy is in `Original/Game/`.

## Making a release

Releases are built by GitHub Actions (`.github/workflows/release.yml`) when a version tag is pushed.

1. Make sure `main` has everything you want to ship and the tests pass (`dotnet test Guardian.sln`).
2. Optionally update `docs/release-notes.md`; it becomes the release description.
3. Tag `main` and push the tag:

   ```
   git checkout main
   git pull
   git tag -a v2.0.0 -m "Guardian 2.0.0"
   git push origin v2.0.0
   ```

The workflow runs the tests, publishes self-contained builds for `win-x64`, `linux-x64`, `osx-x64` and `osx-arm64`, packages them (zip for Windows, tar.gz for the rest), adds `SHA256SUMS.txt`, and creates the GitHub Release. Watch it in the repo's **Actions** tab. Builds are not code-signed yet (see `docs/code-signing.md`).

If a release fails, delete the tag (`git tag -d v2.0.0` and `git push origin :refs/tags/v2.0.0`), fix the problem on `main`, and tag again.

## More

`CLAUDE.md` has the architecture of both versions. Design notes are in `docs/`. Art and audio generators are in `tools/`.
