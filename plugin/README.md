# chi3d

Local 3D mannequin and lighting reference plugin for ReveriePaint.

## Features

- **3D Models & Import**: Built-in articulated mannequin, planar Loomis head, sculpted hand/foot, cloth workshop, and basic primitives, plus local `.glb` / `.vrm` / `.obj`, MMD `.pmx`, and unencrypted YSM / Bedrock `.geo.json` / `.zip` model import with multi-model management, persistent local library caching, scale/orientation tweaks, and bone posing.
- **Posing**: Multiple common drawing pose presets, joint fine-tuning, one-tap mirror, and custom pose slots.
- **Camera & Lighting**: Three built-in shading styles (plus original material/texture display for textured external models), adjustable focal length, and independent key, rim, and ambient light controls.
- **Dual-Mode Panel**: Once posed, switch with one tap to a minimal Reference Mini-Window with view lock; state is automatically remembered when collapsed.
- **Export**: Stamp the current 3D view with a transparent background directly onto a new layer, or export a standalone transparent PNG.

## Permissions & Privacy

Runs 100% offline with no network permission and does not collect or upload any artwork or file data.

- `document_meta`: Read canvas dimensions and automatically switch to the native Transform tool after stamping.
- `layer_write`: Create a reference layer and write the 3D rendered image onto it.
- `file_io`: Pick local 3D model files or save exported PNG images on user action only.
- `workspace`: Cache user-saved external 3D models in plugin-private local storage so they persist across sessions.
