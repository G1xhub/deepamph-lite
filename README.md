<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://github.com/user-attachments/assets/0aa67016-6eaf-458a-adb2-6e31a0763ed6" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/drive/1ni2AoqD4fh9M6YHyg1nbnGoCLkfeWxvk

## Run Locally

### Web Version

**Prerequisites:** Node.js

1. Install dependencies:
   ```bash
   npm install
   ```
2. Set the `GEMINI_API_KEY` in [.env.local](.env.local) to your Gemini API key
3. Run the app:
   ```bash
   npm run dev
   ```

### Desktop Version

**Prerequisites:** 
- Node.js
- Rust (install from [rustup.rs](https://rustup.rs/))

1. Install dependencies:
   ```bash
   npm install
   ```
2. Set the `GEMINI_API_KEY` in [.env.local](.env.local) to your Gemini API key
3. Run the desktop app in development mode:
   ```bash
   npm run tauri:dev
   ```
4. Build the desktop app for production:
   ```bash
   npm run tauri:build
   ```

The build output will be in `src-tauri/target/release/bundle/` with installers for Windows, macOS, and Linux.
