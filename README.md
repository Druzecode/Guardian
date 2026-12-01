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

## Build and run: .NET port

Needs the .NET SDK (10 or later). If `dotnet` is not on your PATH, use `"C:\Program Files\dotnet\dotnet.exe"`. Run these from the repo root.

```
dotnet build Guardian.sln
dotnet test  Guardian.sln
dotnet run --project Guardian.Game
.\publish.ps1        # single-file Release build in bin\dotnet\
```

High scores (`scores.json`) and your last pilot name (`settings.json`) are saved next to the exe.

## Build and run: original C++ game

Needs Visual Studio with the "Desktop development with C++" workload. Run these from `Original/`.

```
build.bat            # x64 (or: build.bat x86)
cd bin\x64
Guardian.exe
```

Run it from inside `bin\x64`: it loads its sound, scores and help files from the current folder. The prebuilt copy is in `Original/Game/`.

## More

`CLAUDE.md` has the architecture of both versions. Design notes are in `docs/`. Art and audio generators are in `tools/`.
