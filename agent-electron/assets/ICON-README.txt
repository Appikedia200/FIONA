ICON SETUP
==========

Place your app icon here as "icon.ico"

Requirements:
- Format: Windows ICO file
- Recommended size: 256x256 pixels
- Include multiple sizes in the ICO (16, 32, 48, 128, 256)

How to create:
1. Create a 256x256 PNG image of your logo
2. Convert to ICO using:
   - Online tools: https://convertico.com/
   - ImageMagick: convert icon.png -define icon:auto-resize=256,128,48,32,16 icon.ico
   - GIMP: Export as .ico with multiple sizes

The icon is used for:
- Application window icon
- System tray icon
- Installer icon
- Desktop shortcut icon

If no icon is provided, the build will use Electron's default icon.
