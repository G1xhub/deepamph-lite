import sharp from 'sharp';
import toIco from 'to-ico';
import { writeFileSync, mkdirSync } from 'fs';
import { join } from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const iconsDir = join(__dirname, '..', 'src-tauri', 'icons');

// Ensure icons directory exists
mkdirSync(iconsDir, { recursive: true });

// Create a simple colored square as base icon
const createIcon = async (size, outputPath) => {
  const svg = `
    <svg width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg">
      <rect width="${size}" height="${size}" fill="#4F46E5"/>
      <text x="50%" y="50%" font-family="Arial" font-size="${size * 0.3}" fill="white" text-anchor="middle" dominant-baseline="middle">DA</text>
    </svg>
  `;
  
  const buffer = Buffer.from(svg);
  await sharp(buffer)
    .resize(size, size)
    .png()
    .toFile(outputPath);
};

// Generate all required icons
const generateIcons = async () => {
  console.log('Generating Tauri icons...');
  
  // Generate PNG icons for Linux
  await createIcon(32, join(iconsDir, '32x32.png'));
  await createIcon(128, join(iconsDir, '128x128.png'));
  await createIcon(256, join(iconsDir, '128x128@2x.png'));
  
  // Generate ICO for Windows (multi-size)
  const icoSizes = [16, 32, 48, 64, 128, 256];
  const icoBuffers = [];
  
  for (const size of icoSizes) {
    const svg = `
      <svg width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg">
        <rect width="${size}" height="${size}" fill="#4F46E5"/>
        <text x="50%" y="50%" font-family="Arial" font-size="${size * 0.3}" fill="white" text-anchor="middle" dominant-baseline="middle">DA</text>
      </svg>
    `;
    const buffer = Buffer.from(svg);
    const pngBuffer = await sharp(buffer)
      .resize(size, size)
      .png()
      .toBuffer();
    icoBuffers.push(pngBuffer);
  }
  
  // Create ICO file with multiple sizes
  const icoFile = await toIco(icoBuffers);
  writeFileSync(join(iconsDir, 'icon.ico'), icoFile);
  
  // Generate ICNS for macOS (using PNG as placeholder - proper ICNS requires additional tools)
  // For now, create a 512x512 PNG that can be converted to ICNS later
  await createIcon(512, join(iconsDir, 'icon.icns'));
  
  console.log('Icons generated successfully!');
  console.log('Note: icon.icns is a PNG placeholder. For production macOS builds, convert to proper ICNS format.');
};

generateIcons().catch(console.error);

