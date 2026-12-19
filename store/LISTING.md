# Microsoft Store listing (en-us)

Copy each block into Partner Center > your app > Store listings > English (United States).

## Product name
HEX Color Picker

## Short description (first 270 characters show)
Grab any color on your screen with one hotkey. A pixel-perfect magnifier, instant copy as HEX, RGB, HSL, HSV or OKLCH, unlimited history, palettes and WCAG contrast. Free, open source, no ads.

## Description
HEX Color Picker is a free, open-source eyedropper for Windows. Press Alt + Shift + C in any app, point at any pixel and click. The color is already on your clipboard in the format you use.

PICK ANY PIXEL
A magnifier sits right on your cursor and shows the exact pixel you will pick. Zoom with the mouse wheel and nudge one pixel at a time with the arrow keys. It works on every monitor, including setups with different display scaling.

COPY IN YOUR FORMAT
HEX, RGB, HSL, HSV or OKLCH, copied automatically when you pick. Prefer lowercase hex? One switch.

NEVER LOSE A COLOR
Unlimited history and favorites, stored only on your PC. Click any swatch to bring it back.

BUILD PALETTES ON THE SPOT
Complementary, analogous, triadic, split complementary and tetradic harmonies, plus tints and shades. Click any swatch to copy it.

CHECK ACCESSIBILITY
See the WCAG contrast ratio against white and black, with AA, AAA and AA Large results.

STAYS OUT OF YOUR WAY
Lives in the system tray, starts with Windows if you want, and uses almost no resources.

FREE. REALLY.
No accounts, no ads, no tracking and no paid tier. The app never sends anything over the network. Source code: https://github.com/HEX-Color-Picker/hex-color-picker-windows

More color tools in your browser: https://hex-color-picker.github.io

## Product features (one per line, no bullets)
Pick any color on screen with a global hotkey (Alt + Shift + C by default)
Pixel-perfect magnifier with zoom and one-pixel arrow-key nudging
Works across multiple monitors and mixed display scaling
Copies automatically as HEX, RGB, HSL, HSV or OKLCH
Unlimited color history and favorites, stored locally
Color harmonies: complementary, analogous, triadic, split, tetradic
Tints and shades for any color
WCAG contrast ratio with AA, AAA and AA Large checks
Custom hotkey, copy format and lowercase HEX option
Runs in the system tray and can start with Windows
Free and open source, no ads, no account, no tracking

## Keywords / search terms (up to 7)
color picker
eyedropper
hex color
screen color picker
color palette
contrast checker
rgb

## What's new in this version
Leave empty for the first submission.

## Additional system requirements
Microsoft Edge WebView2 Runtime (included with Windows 11 and current Windows 10)

## Copyright and trademark info
© 2026 HEX Color Picker contributors

## Developed by
HEX Color Picker

## Applicable license terms
MIT License. You may use, copy, modify and distribute this software free of charge. The software is provided "as is", without warranty of any kind. Full text: https://github.com/HEX-Color-Picker/hex-color-picker-windows/blob/main/LICENSE

## Images (store/images)
- Screenshots (1920x1080, in this order): screenshot-1-pick, 2-formats, 3-harmonies, 4-contrast, 5-settings
- 1:1 Box art: boxart-1x1-2160.png
- 2:3 Poster art: poster-2x3-1440x2160.png

---

# Properties page
- Category: Developer tools. Subcategory: Design tools. Secondary category: Utilities & tools
- Privacy policy URL: https://github.com/HEX-Color-Picker/hex-color-picker-windows/blob/main/PRIVACY.md
- Website: https://hex-color-picker.github.io
- Support contact: https://github.com/HEX-Color-Picker/hex-color-picker-windows/issues
- "Does this product access, collect or transmit personal information?": No

# Age ratings (IARC questionnaire)
Category: "Utility, productivity, communication or other". Answer No to every question:
no violence, sexual content, gambling, drugs, user-to-user communication, sharing location,
digital purchases or unrestricted web access. Expected result: 3+ / Everyone.

# Notes for certification
HEX Color Picker is a screen color picker (eyedropper). No account or test data is needed.
To test: open the app, press Alt + Shift + C (or click "Pick color"), move the magnifier and click.
The picked color is copied to the clipboard and appears in History. Esc cancels.
Closing the window keeps the app in the system tray (right-click the tray icon > Quit to exit).
runFullTrust: this is a desktop (Win32) app built with Tauri. It needs full trust to capture the
screen for the eyedropper, register a global hotkey and show a tray icon.
Start-up: declared as a StartupTask, disabled by default; users enable it in Settings > Apps > Startup.
