# Voltrift Royale – Material-Demo

Browser-Demo für Texturen und Shader (Three.js, ohne Build-Schritt).

## Live ansehen (GitHub Pages)
1. Repository auf GitHub anlegen (z. B. `voltrift-royale`) und alle Dateien hochladen.
2. Settings → Pages → Source: „Deploy from a branch“, Branch `main`, Ordner `/ (root)`.
3. Nach ca. einer Minute ist die Seite unter `https://<dein-name>.github.io/voltrift-royale/` erreichbar.

## Dateien
- `index.html` – Demo-Szene mit Gelände, Fels, Wasser, Vegetation, Post-Processing
- `shaders.js` – GLSL-Definitionen und onBeforeCompile-Patches (`VR.U` für Parameter)
- `materials.js` – prozedurale PBR-Sätze und Material-Fabrik (`VR.quality` für Stufen)

## Parameter
- `VR.U.uSharp` – Schärfe der Triplanar-Übergänge (höher = härter)
- `VR.U.uStep` – Stufen der Gewichte (niedriger = gröbere Treppen)
- `VR.U.uBands` – Farbstufen im Cel-Look
- `VR.U.uTile` – Texturdichte
- `VR.U.uNrmAmt` – Stärke der triplanaren Normal-Map