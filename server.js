const express = require('express');
const sharp = require('sharp');

const app = express();
const PORT = process.env.PORT || 3000;

const IMAGE_URL = 'https://i.ibb.co/q3dgdq5D/Gothic-Triple-Skull-Overlay-Emblem.png';
const UPSTASH_URL = process.env.UPSTASH_REDIS_REST_URL;
const UPSTASH_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN;

let cachedBase = null;

async function getResizedBase() {
  if (cachedBase) return cachedBase;

  const response = await fetch(IMAGE_URL, {
    headers: { 'User-Agent': 'Mozilla/5.0' }
  });
  if (!response.ok) {
    throw new Error(`Failed to fetch base image (${response.status})`);
  }

  const rawBuffer = Buffer.from(await response.arrayBuffer());
  const resizedBuffer = await sharp(rawBuffer)
    .resize({ width: 1000, withoutEnlargement: true })
    .toBuffer();

  const meta = await sharp(resizedBuffer).metadata();
  cachedBase = { buffer: resizedBuffer, width: meta.width, height: meta.height };
  return cachedBase;
}

async function incrementCount() {
  if (UPSTASH_URL && UPSTASH_TOKEN) {
    const res = await fetch(`${UPSTASH_URL}/incr/skull_visits`, {
      headers: { Authorization: `Bearer ${UPSTASH_TOKEN}` }
    });
    if (!res.ok) throw new Error(`Upstash error: ${res.status}`);
    const data = await res.json();
    return data.result;
  }
  return 1;
}

app.get('/', (req, res) => res.redirect('/skull-sig.png'));
app.get('/ping', (req, res) => res.status(200).send('OK'));

app.get('/skull-sig.png', async (req, res) => {
  try {
    const [base, newCount] = await Promise.all([
      getResizedBase(),
      incrementCount()
    ]);

    const digits = String(newCount).padStart(6, '0').slice(-6).split('');
    const { width, height } = base;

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
            fill="#990000" stroke="#ff0000" stroke-width="3" opacity="0.75">${digits[idx]}</text>
      <text x="${pos.x}" y="${pos.y}" text-anchor="middle" dominant-baseline="central"
            font-family="serif" font-weight="bold" font-size="${fontSize}px"
            fill="#ff4d4d">${digits[idx]}</text>
    `).join('');

    const svgOverlay = `
      <svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
        ${textElements}
      </svg>
    `;

    const outputBuffer = await sharp(base.buffer)
      .composite([{ input: Buffer.from(svgOverlay), top: 0, left: 0 }])
      .webp({ quality: 88 })
      .toBuffer();

    res.set({
      'Content-Type': 'image/webp',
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

getResizedBase()
  .then(() => console.log('Base skull image pre-warmed in RAM'))
  .catch(err => console.error('Pre-warm failed:', err));

app.listen(PORT, () => {
  console.log(`Skull counter running on port ${PORT}`);
});
