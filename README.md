# Tambola Event Manager (React + Vite + Firebase Hosting)

## Quick Start in GitHub Codespaces
1. Install dependencies:
   ```bash
   npm install
   ```
2. Run locally in Codespaces:
   ```bash
   npm run dev
   ```
3. Build & deploy to Google Firebase Hosting:
   ```bash
   npm install -g firebase-tools
   firebase login --no-localhost
   firebase init hosting
   npm run build
   firebase deploy
   ```
   *(When `firebase init hosting` asks for your public directory, type `dist` and answer `Yes` to single-page app rewrite, and `No` to overwriting `dist/index.html`.)*
