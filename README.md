<div align="center">
  <img src="app-icon.png" width="96" height="96" alt="HEX Color Picker logo" />

  # HEX Color Picker for Windows

  **Grab any color on your screen with one hotkey.**<br>
  A free, open-source eyedropper for Windows 10 and 11.

  [Download](https://github.com/hex-color-picker/hex-color-picker-windows/releases/latest) ·
  [Website](https://hex-color-picker.github.io) ·
  [Report a bug](https://github.com/hex-color-picker/hex-color-picker-windows/issues)
</div>

---

<p align="center">
  <img src="docs/app.png" width="320" alt="HEX Color Picker main window" />
  &nbsp;&nbsp;
  <img src="docs/magnifier.png" width="480" alt="Magnifier picking a pixel" />
</p>

## Why you'll like it

- **One hotkey, any app.** Press `Alt + Shift + C` in a browser, Figma, Photoshop, a game, anywhere. Change the keys whenever you like.
- **Pixel-perfect magnifier.** Zoom in with the mouse wheel and nudge by one pixel with the arrow keys. Works across all your monitors, including mixed DPI setups.
- **Copied before you let go.** The color goes straight to your clipboard as HEX, RGB, HSL, HSV or OKLCH.
- **Never lose a color.** Unlimited history and favorites, saved on your computer only.
- **Build palettes on the spot.** Complementary, analogous, triadic, split and tetradic harmonies, plus tints and shades.
- **Check accessibility.** WCAG contrast against white and black, with AA, AAA and AA Large badges.
- **Stays out of the way.** Lives in the system tray, can start with Windows, and the installer is only a few megabytes.

## Free. Really.

Other pickers lock history, harmonies or contrast checks behind a paid tier. Here everything is free,
there are no accounts, no ads and no tracking. The app never sends anything over the network.

## Install

Download the latest `.exe` installer from [Releases](https://github.com/hex-color-picker/hex-color-picker-windows/releases/latest)
and run it. No admin rights needed.

## Keyboard shortcuts

| Key | Action |
| --- | --- |
| `Alt + Shift + C` | Start picking (customizable) |
| Click or `Enter` | Pick the color under the cursor |
| Mouse wheel | Zoom the magnifier in or out |
| Arrow keys | Move one pixel (`Shift` + arrow moves ten) |
| `Esc` or right click | Cancel |
| `Ctrl + C` in the app | Copy the current color |

## More color tools

Need to convert, compare or share colors in the browser?
Visit **[hex-color-picker.github.io](https://hex-color-picker.github.io)**.

## Contributing

Bug reports and pull requests are welcome. To build from source you need Node 22+, Rust and the
[Tauri prerequisites for Windows](https://tauri.app/start/prerequisites/):

```sh
npm install
npm run tauri dev
```

## License

[MIT](LICENSE)
