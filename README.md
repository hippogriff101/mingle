<img src="src/brand/icon.svg" width="72" alt="">

# Mingle

An unofficial mod for Signal Desktop, with themes and custom CSS. Inspired by [Slick](https://github.com/3kh0/slick), 3kh0's mod for Slack.

Mingle runs the Signal you already have installed inside its own app, and never changes Signal's files. It isn't made, endorsed or supported by Signal.

> [!WARNING]
> This is an early version. Signal could restrict accounts that use modified clients, so use a spare number if you can.

## Install

1. Install the official [Signal Desktop](https://signal.org/download/) and open it once. Mingle uses it, so keep it installed.
2. Run the command for your computer:

   **Windows**, in PowerShell:
   ```powershell
   irm https://raw.githubusercontent.com/hippogriff101/mingle/main/install.ps1 | iex
   ```

   **Mac with Apple silicon**, in Terminal:
   ```sh
   curl -fsSL https://raw.githubusercontent.com/hippogriff101/mingle/main/install.sh | sh
   ```
3. Mingle opens. Scan the code with your phone to link it as a new device. Your chats in the official app stay separate.

The commands don't need admin rights. They download the [latest release](https://github.com/hippogriff101/mingle/releases/latest), check it and install it. You can also download it from there yourself. If your computer warns about an unknown publisher, the build isn't signed or notarised yet.

## Updates

Mingle checks for a new version every few hours. On Windows it can update itself. On Mac, quit Mingle and run the install command again. Your chats are kept either way.

Keep the official Signal app updated too. If a Signal update doesn't work with Mingle yet, Mingle uses its saved copy of the last version that did.

## Uninstall

Quit Mingle, then run the command for your computer. It asks whether to delete Mingle's chats too, and never touches the official app.

**Windows**, in PowerShell:
```powershell
irm https://raw.githubusercontent.com/hippogriff101/mingle/main/uninstall.ps1 | iex
```

**Mac**, in Terminal:
```sh
curl -fsSL https://raw.githubusercontent.com/hippogriff101/mingle/main/uninstall.sh | sh
```

On Windows, you can also uninstall it from **Settings > Apps > Installed apps**. Afterwards, remove Mingle on your phone in Signal's **Settings > Linked devices**.

## Themes

Open **Settings > Mingle**, or press `Ctrl+Alt+,` (`Cmd+Option+,` on Mac). Pick a theme, import one, or write your own CSS and see it as you type.

A theme is a JSON file. Only `name` is required:

```json
{
  "name": "Midnight",
  "mode": "dark",
  "vars": { "--axo-color-surface-primary": "#0d1020" },
  "css": ".NavTabs { opacity: 0.9; }"
}
```

`mode` limits a theme to Signal's `dark` or `light` mode. Themes can't load anything from the internet, so they can't leak your messages.

## Known issues

- Linking and messaging have only been tested on Windows. Mingle starts and passes its checks on Mac, and Linux is untested.

## Help

- **Mingle won't start properly:** after two failed launches in a row, it starts in safe mode with themes and CSS turned off, so you can fix them.
- **"Signal has been updated":** get the latest Mingle, or check back soon if there isn't a new one yet. You'll only see this if Mingle has no saved copy of Signal it can use.
- **Mingle can't find Signal:** set `MINGLE_SIGNAL_ASAR` to the path of Signal's `app.asar`.

Found a bug? [Report it here](https://github.com/hippogriff101/mingle/issues/new/choose), or email [mingle@yershon.dev](mailto:mingle@yershon.dev). Please email security problems instead of posting them publicly.

## Development

To run Mingle from source, you need Signal Desktop, [Git](https://git-scm.com) and [Node 24](https://nodejs.org):

```sh
git clone https://github.com/hippogriff101/mingle
cd mingle
npm install
npm start
```

| Command | What it does |
| --- | --- |
| `npm start -- --safe-mode` | Starts without themes, CSS or most of Mingle's changes |
| `npm test` | Runs the unit tests |
| `npm run check` | Starts Mingle with a throwaway profile and tests it |
| `npm run check:signal` | Checks that Mingle still fits your version of Signal |
| `npm run installer` | Makes an installer in `out-release` (needs [NSIS](https://nsis.sourceforge.io) on Windows) |
| `npx electron scripts/make-icons.cjs` | Redraws the logo files |

On Windows, Mingle also adds a Start menu shortcut and two registry entries under `HKCU\Software\Classes`: `AppUserModelId\dev.mingle.app` for its name and icon, and `mingle` so that clicking a notification opens Mingle.

### Code signing (macOS)

Mac builds are signed with a Developer ID and notarised when the signing secrets are set. Otherwise they are signed ad hoc.

| Secret | What it is |
| --- | --- |
| `MACOS_SIGNING_CERTIFICATE` | Base64 of a Developer ID Application certificate and private key exported as a `.p12` (`base64 -i cert.p12`) |
| `MACOS_SIGNING_CERTIFICATE_PASSWORD` | The password for that `.p12` |
| `MACOS_NOTARY_KEY_ID`, `MACOS_NOTARY_ISSUER_ID`, `MACOS_NOTARY_KEY` | App Store Connect API key ID, issuer ID and the `.p8` key contents for `notarytool` |
| `MACOS_NOTARY_APPLE_ID`, `MACOS_NOTARY_APPLE_ID_PASSWORD`, `MACOS_NOTARY_TEAM_ID` | Alternatively, an Apple ID, app-specific password and team ID for `notarytool` |

To sign a local build, unlock a keychain with a Developer ID Application certificate in it and set `MINGLE_CODESIGN_IDENTITY` to the identity's name (`security find-identity -v -p codesigning`), plus `MINGLE_NOTARY_KEY_PATH`/`MINGLE_NOTARY_KEY_ID`/`MINGLE_NOTARY_ISSUER` or `MINGLE_NOTARY_APPLE_ID`/`MINGLE_NOTARY_PASSWORD`/`MINGLE_NOTARY_TEAM_ID` to notarise. `npm run build` signs without notarising; `npm run installer` signs, notarises and staples the app and the DMG.

## Credits

- **[Slick](https://github.com/3kh0/slick)** by [3kh0](https://github.com/3kh0) is the inspiration for Mingle.
- **[Jacob Navaratne](https://github.com/JacobNavaratne)** helped with development and tested Mingle on Mac.
- **[Signal Desktop](https://github.com/signalapp/Signal-Desktop)** is made by Signal.

Mingle is made by [Freddie Yershon](https://github.com/hippogriff101) and licensed under [AGPL-3.0](LICENSE).
