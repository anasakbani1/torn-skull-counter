const express = require('express');
const sharp = require('sharp');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = 3000;

const BASE_IMAGE = path.join(__dirname, 'skull-base.png');
const COUNT_FILE = path.join(__dirname, 'count.json');

// Initialize counter file if missing
if (!fs.existsSync(COUNT_FILE)) {
  fs.writeFileSync(COUNT_FILE, JSON.stringify({ count: 1000 }));
}

// Atomic synchronous read + increment (prevents lost counts)
function incrementCount() {
  const data = JSON.parse(fs.readFileSync(COUNT_FILE, 'utf8'));
  data.count += 1;
  fs.writeFileSync(COUNT_FILE, JSON.stringify(data));
  return data.count;
}

app.get('/skull-sig.png', async (req, res) => {
  try {
    const newCount = incrementCount();

    // Pad to 6 digits (e.g., 001001) and split 3 digits per center eye socket
    const padded = String(newCount).padStart(6, '0').slice(-6);
    const leftDigits = padded.slice(0, 3);
    const rightDigits = padded.slice(3, 6);

    // Get exact dimensions of your skull PNG dynamically
    const metadata = await sharp(BASE_IMAGE).metadata();
    const { width, height } = metadata;

    // Eye socket coordinates (Center skull left & right eye sockets)
    const leftEyeX = Math.round(width * 0.448);
    const rightEyeX = Math.round(width * 0.552);
    const eyeY = Math.round(height * 0.485);
    const fontSize = Math.round(width * 0.017);

    // Build transparent SVG overlay with glowing crimson gothic digits
    const svgOverlay = `
      <svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <filter id="crimsonGlow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        <style>
          .digits {
            font-family: "Georgia", "Times New Roman", serif;
            font-weight: bold;
            font-size: ${fontSize}px;
            fill: #ff3b3b;
            letter-spacing: 2px;
            filter: url(#crimsonGlow);
          }
        </style>
        <text x="${leftEyeX}" y="${eyeY}" text-anchor="middle" dominant-baseline="middle" class="digits">${leftDigits}</text>
        <text x="${rightEyeX}" y="${eyeY}" text-anchor="middle" dominant-baseline="middle" class="digits">${rightDigits}</text>
      </svg>
    `;

    const outputBuffer = await sharp(BASE_IMAGE)
      .composite([{ input: Buffer.from(svgOverlay), top: 0, left: 0 }])
      .png({ quality: 90 })
      .toBuffer();

    // Strict anti-cache headers so Torn's proxy re-fetches fresh counts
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
    res.status(500).send('Image generation error');
  }
});

app.listen(PORT, () => {
  console.log(`Skull counter running at http://localhost:${PORT}/skull-sig.png`);
});
