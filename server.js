const express = require('express');
const sharp = require('sharp');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

const IMAGE_URL = 'https://i.ibb.co/q3dgdq5D/Gothic-Triple-Skull-Overlay-Emblem.png';
const CACHED_IMAGE = path.join('/tmp', 'skull-base.png');

const UPSTASH_URL = process.env.UPSTASH_REDIS_REST_URL;
const UPSTASH_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN;

// Atomically increment count in Upstash Redis (survives all Render restarts)
async function incrementCount() {
  if (UPSTASH_URL && UPSTASH_TOKEN) {
    const res = await fetch(`${UPSTASH_URL}/incr/skull_visits`, {
      headers: { Authorization: `Bearer ${UPSTASH_TOKEN}` }
    });
    if (!res.ok) {
      throw new Error(`Upstash Redis error: ${res.status} ${res.statusText}`);
    }
    const data = await res.json();
    return data.result; // Returns the new incremented integer
  }

  // Local fallback if Upstash env vars are not set yet
  const fallbackFile = path.join('/tmp', 'count.json');
  const current = fs.existsSync(fallbackFile)
    ? JSON.parse(fs.readFileSync(fallbackFile, 'utf8')).count
    : 0;
  const next = current + 1;
  fs.writeFileSync(fallbackFile, JSON.stringify({ count: next }));
  return next;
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

// Health-check route for UptimeRobot (keeps Render awake without incrementing count)
app.get('/ping', (req, res) => {
  res.status(200).send('OK');
});

app.get('/skull-sig.png', async (req, res) => {
  try {
    const [baseImagePath, newCount] = await Promise.all([
      getBaseImage(),
      incrementCount()
    ]);

    // Pad to 6 digits (e.g., "000001") and split into 6 individual characters
    const digits = String(newCount).padStart(6, '0').slice(-6).split('');

    const metadata = await sharp(baseImagePath).metadata();
    const { width, height } = metadata;

    // Exact X/Y coordinates for all 6 eye sockets
    const sockets = [
      { x: Math.round(width * 0.273), y: Math.round(height * 0.488) },
      { x: Math.round(width * 0.355), y: Math.round(height * 0.488) },
      { x: Math.round(width * 0.448), y: Math.round(height * 0.485) },
      { x: Math.round(width * 0.552), y: Math.round(height * 0.485) },
      { x: Math.round(width * 0.645), y: Math.round(height * 0.488) },
      { x: Math.round(width * 0.727), y: Math.round(height * 0.488) }
    ];

    const fontSize = Math.round(width * 0.025);

    const textElements = sockets.map((pos, idx) => `
      <text x="${pos.x}" y="${pos.y}" text-anchor="middle" dominant-baseline="central"
            font-family="serif" font-weight="bold" font-size="${fontSize}px"
            fill="#990000" stroke="#ff0000" stroke-width="4" opacity="0.75">${digits[idx]}</text>
      <text x="${pos.x}" y="${pos.y}" text-anchor="middle" dominant-baseline="central"
            font-family="serif" font-weight="bold" font-size="${fontSize}px"
            fill="#ff4d4d">${digits[idx]}</text>
    `).join('');

    const svgOverlay = `
      <svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
        ${textElements}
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
