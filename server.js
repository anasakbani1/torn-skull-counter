const express = require('express');
const sharp = require('sharp');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

const IMAGE_URL = 'https://i.ibb.co/q3dgdq5D/Gothic-Triple-Skull-Overlay-Emblem.png';
const CACHED_IMAGE = path.join('/tmp', 'skull-base.png');
const COUNT_FILE = path.join(__dirname, 'count.json');

// Initialize counter file if missing
if (!fs.existsSync(COUNT_FILE)) {
  fs.writeFileSync(COUNT_FILE, JSON.stringify({ count: 1000 }));
}

// Atomic synchronous read + increment
function incrementCount() {
  const data = JSON.parse(fs.readFileSync(COUNT_FILE, 'utf8'));
  data.count += 1;
  fs.writeFileSync(COUNT_FILE, JSON.stringify(data));
  return data.count;
}

// Download and cache the base skull PNG once into /tmp
async function getBaseImage() {
  if (fs.existsSync(CACHED_IMAGE) && fs.statSync(CACHED_IMAGE).size > 1000) {
    return CACHED_IMAGE;
  }

  const response = await fetch(IMAGE_URL, {
    headers: { 'User-Agent': 'Mozilla/5.0' }
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch base image (${response.status} ${response.statusText})`);
  }

  const buffer = Buffer.from(await response.arrayBuffer());
  fs.writeFileSync(CACHED_IMAGE, buffer);
  return CACHED_IMAGE;
}

app.get('/', (req, res) => res.redirect('/skull-sig.png'));

app.get('/skull-sig.png', async (req, res) => {
  try {
    const baseImagePath = await getBaseImage();
    const newCount = incrementCount();

    // Pad to 6 digits (e.g., 001001) and split 3 digits per center eye socket
    const padded = String(newCount).padStart(6, '0').slice(-6);
    const leftDigits = padded.slice(0, 3);
    const rightDigits = padded.slice(3, 6);

    const metadata = await sharp(baseImagePath).metadata();
    const { width, height } = metadata;

    // Eye socket coordinates (Center skull left & right eye sockets)
    const leftEyeX = Math.round(width * 0.448);
    const rightEyeX = Math.round(width * 0.552);
    const eyeY = Math.round(height * 0.485);
    const fontSize = Math.round(width * 0.017);

    // Pure SVG double-layer crimson glow (works without system fonts)
    const svgOverlay = `
      <svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
        <text x="${leftEyeX}" y="${eyeY}" text-anchor="middle" dominant-baseline="central"
              font-family="serif" font-weight="bold" font-size="${fontSize}px"
              fill="#990000" stroke="#ff0000" stroke-width="3" opacity="0.75">${leftDigits}</text>
        <text x="${leftEyeX}" y="${eyeY}" text-anchor="middle" dominant-baseline="central"
              font-family="serif" font-weight="bold" font-size="${fontSize}px"
              fill="#ff4d4d">${leftDigits}</text>

        <text x="${rightEyeX}" y="${eyeY}" text-anchor="middle" dominant-baseline="central"
              font-family="serif" font-weight="bold" font-size="${fontSize}px"
              fill="#990000" stroke="#ff0000" stroke-width="3" opacity="0.75">${rightDigits}</text>
        <text x="${rightEyeX}" y="${eyeY}" text-anchor="middle" dominant-baseline="central"
              font-family="serif" font-weight="bold" font-size="${fontSize}px"
              fill="#ff4d4d">${rightDigits}</text>
      </svg>
    `;

    const outputBuffer = await sharp(baseImagePath)
      .composite([{ input: Buffer.from(svgOverlay), top: 0, left: 0 }])
      .png()
      .toBuffer();

    res.set({
      'Content-Type': 'image/png',
      'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0',
      'Pragma': 'no-cache',
      'Expires': '0',
      'Surrogate-Control': 'no-store'
    });

    res.send(outputBuffer);
  } catch (err) {
    console.error('Error generating skull counter:', err);
    res.status(500).send(`Image generation error: ${err.message}`);
  }
});

app.listen(PORT, () => {
  console.log(`Skull counter running on port ${PORT}`);
});
