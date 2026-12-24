# chi3d

Local 3D mannequin and lighting reference plugin for ReveriePaint.

## Features

- **Presets**: Built-in realistic human, Loomis planar head, sculpted hand/foot, cloth simulation, and basic primitives.
- **Posing**: Built-in drawing pose presets with adjustable joints.
- **Lighting**: Multiple shading styles, adjustable key/rim/ambient light, and focal length control.
- **Mini-Window**: Switch to a reference mini-window and lock the view once posed.
- **Model Import**: Import local `.glb` / `.vrm` / `.obj` / `.pmx` / `.geo.json` model packs with rotation and scaling controls.
- **Export**: Stamp the current 3D view directly onto a new layer, or export a standalone transparent PNG.

## Permissions & Privacy

Runs 100% offline with no network permission and does not collect or upload any artwork or file data.

- `document_meta`: Read canvas dimensions and automatically switch to the Transform tool after stamping.
- `layer_write`: Create a new layer and write the 3D rendered image onto it.
- `file_io`: Pick local 3D model files or save exported PNG images on user action only.
- `workspace`: Cache user-saved external 3D models in plugin-private storage so they persist after closing and reopening.
