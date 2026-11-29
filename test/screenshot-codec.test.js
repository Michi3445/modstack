const test = require('node:test');
const assert = require('node:assert/strict');
const { validScreenshot, canonicalScreenshot } = require('../screenshot-codec');

// Kleinstes gültiges verlustfreies WebP (VP8L) mit gegebener Größe
function webp(width, height) {
  const chunk = Buffer.alloc(10);
  chunk[0] = 0x2f;
  chunk.writeUInt32LE(((width - 1) & 0x3fff) | (((height - 1) & 0x3fff) << 14), 1);
  const riff = Buffer.alloc(20);
  riff.write('RIFF', 0, 'ascii');
  riff.writeUInt32LE(12 + chunk.length, 4);
  riff.write('WEBP', 8, 'ascii');
  riff.write('VP8L', 12, 'ascii');
  riff.writeUInt32LE(chunk.length, 16);
  return 'data:image/webp;base64,' + Buffer.concat([riff, chunk]).toString('base64');
}

test('Gültige kleine WebP-Bilder werden angenommen', () => {
  assert.equal(validScreenshot(webp(800, 450)), true);
  assert.equal(canonicalScreenshot(webp(320, 180)), webp(320, 180));
});

test('Zu große, kaputte oder fremde Bilder werden abgelehnt', () => {
  assert.equal(validScreenshot(webp(801, 450)), false);
  assert.equal(validScreenshot('data:image/png;base64,AAAA'), false);
  assert.equal(validScreenshot('data:image/webp;base64,not-base64!'), false);
  assert.equal(validScreenshot(42), false);
  assert.equal(validScreenshot('data:image/webp;base64,' + 'A'.repeat(70000)), false);
});
