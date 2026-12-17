# Voltrift Royale – Material-Demo

Browser-Demo für prozedurale Materialien und Shader mit Three.js r160. Kein Build-Schritt erforderlich.

## Live ansehen (GitHub Pages)

1. Öffne **Settings → Pages**.
2. Wähle unter **Build and deployment → Source** die Option **GitHub Actions**.
3. Öffne danach **Actions → Deploy Voltrift Royale to GitHub Pages** und starte den Workflow über **Run workflow**, falls er nicht automatisch startet.
4. Nach einem erfolgreichen Deployment ist die Demo unter folgender Adresse erreichbar:
   https://w98009049-sudo.github.io/pls-no-copyright/

> Wichtig: Das Repository muss öffentlich sein oder dein GitHub-Tarif muss Pages für private Repositories unterstützen. Der Workflow kann Pages nicht selbst aktivieren, wenn GitHub die Pages-API für das Repository noch nicht freigeschaltet hat.

## Dateien

- `index.html` – Szene mit Gelände, Felsen, Wasser, Vegetation und Post-Processing
- `shaders.js` – GLSL-Definitionen und Shader-Patches
- `materials.js` – prozedurale Albedo-, Normal-, Roughness- und AO-Texturen
- `.github/workflows/pages.yml` – Syntaxprüfung und automatisches Pages-Deployment

## Qualität und Parameter

- Qualität: Auflösung, Schatten und Texturdetails
- Cel-Look: quantisierte Farben und Kanten
- Schärfe: Triplanar-Gewichtung
- Stufen: Quantisierung der Triplanar-Gewichte
- Farbbänder: Anzahl der Cel-Farbstufen
- Pixel: Pixelisierung des finalen Bildes

Die Demo benötigt WebGL und lädt Three.js r160 von jsDelivr. Eine Internetverbindung ist daher erforderlich.
