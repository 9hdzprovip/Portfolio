# Le Duc Chinh — Portfolio

Personal portfolio of **Le Duc Chinh**, Java Backend Developer and Computer Science student at HUST.

🌐 Live: **https://9hdzprovip.bbroot.com**

<a href="https://9hdzprovip.bbroot.com">
  <picture>
    <source media="(prefers-color-scheme: light)" srcset="design/home-light.webp" />
    <img src="design/home-dark.webp" width="100%" alt="Portfolio home page" />
  </picture>
</a>

## Features
- **Ask about Chinh:** pick a question and watch the answer go through an animated request trace, the same idea as the Datakit project.
- **3D scene in plain WebGL:** a flight over a data landscape that speeds up as you scroll and ripples when you click, plus a cube that scrambles, solves itself and bursts apart on click. Both respond to touch on phones. It falls back to canvas and CSS without WebGL, and stays still when reduced motion is on.
- **Projects:** each entry links to its repository, and expands to show its highlights.
- **Light and dark theme:** follows the system setting, with a manual toggle.
- **CV download** and one-click email copy.

## Stack
Single static page: hand-written HTML, CSS and vanilla JavaScript (no framework, no build step), IBM Plex fonts, deployed with GitHub Pages under a custom domain (`CNAME`). Two-column layout with a sticky sidebar, light/dark theme and an animated request trace of the Datakit project.

## Updating personal info
Open `index.html`, find `SITE_CONFIG` near the bottom and fill in:

| Key | Example | Used for |
|---|---|---|
| `email` | `chinh@example.com` | "Send an Email" button and copy-email box |
| `linkedin` | `https://www.linkedin.com/in/...` | LinkedIn buttons |
| `cv` | `cv/LeDucChinh_CV.pdf` | All "Download CV" buttons (upload the PDF to the repo) |

Any empty value hides the related button, so the page never shows broken links or placeholders.

## Structure
```
index.html   # the website
CNAME        # custom domain for GitHub Pages
assets/      # 3D scene (scene.js), project screenshots, favicon and technology icons
cv/          # CV (PDF)
design/      # README screenshots, original Stitch prompt, design tokens and reference screenshot
```
