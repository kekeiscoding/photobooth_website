const width = 600;
const height = 1800;

export const themes = [
  {
    id: 'classic', brand: true, name: 'Classic', title: 'Click & Keep', bg: '#eee0c6', ink: '#322623',
    accent: '#884634', line: '#b48c6d', font: '800 83px "Bricolage Grotesque"', footer: 'THE GOOD OLD DAYS',
  },
  {
    id: 'avengers', name: 'Avengers', title: 'Avengers', bg: '#111d19', ink: '#fff1d7',
    accent: '#7f9c74', line: '#778f80', font: '400 86px Bangers', footer: 'ASSEMBLE YOUR MEMORIES',
    photo: '/themes/doomsday.jpg', logo: '/themes/avengers-mark.svg', focusY: .19,
    backdrop: true,
  },
  {
    id: 'potter', name: 'Harry Potter', title: 'Harry Potter', bg: '#141e2c', ink: '#f4dc9d',
    accent: '#b38b49', line: '#68788a', font: '700 56px "Cinzel Decorative"', footer: 'A LITTLE EVERYDAY MAGIC',
    photo: '/themes/hogwarts.webp', logo: '/themes/potter-mark.svg', focusY: .25,
    backdrop: true, crest: '/themes/hogwarts-crest.webp',
  },
  {
    id: 'valentine', brand: true, name: 'Valentine’s', title: 'Love Notes', bg: '#f5ccd4', ink: '#7d233d',
    accent: '#d34469', line: '#ac4d66', font: 'italic 700 88px "Bodoni Moda"', footer: 'LOVE LOOKS GOOD ON YOU',
  },
  {
    id: 'christmas', brand: true, name: 'Christmas', title: 'Merry Little', bg: '#113d31', ink: '#fee7b9',
    accent: '#d96556', line: '#c9a771', font: '700 58px "Cinzel Decorative"', footer: 'MERRY LITTLE MEMORIES',
  },
  {
    id: 'midnight', brand: true, name: 'Midnight', title: 'After Hours', bg: '#18162e', ink: '#f1e8fe',
    accent: '#a879e6', line: '#8085d0', font: 'italic 700 84px "Bodoni Moda"', footer: 'AFTER HOURS, FOREVER',
  },
];

function imageFrom(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Could not load the strip artwork.'));
    image.src = url;
  });
}

const artCache = new Map();

export function loadThemeArt(theme) {
  if (!artCache.has(theme.id)) {
    const files = Promise.all([
      theme.photo ? imageFrom(theme.photo) : null,
      theme.logo ? imageFrom(theme.logo) : null,
      theme.crest ? imageFrom(theme.crest) : null,
      theme.brand ? imageFrom('/brand-logo.png') : null,
      document.fonts.load(theme.font),
      document.fonts.load('400 22px "Space Mono"'),
    ]).then(([photo, logo, crest, brand]) => {
      let wordmark;
      if (logo) {
        wordmark = document.createElement('canvas');
        wordmark.width = 550;
        wordmark.height = Math.round(550 * logo.naturalHeight / logo.naturalWidth);
        const context = wordmark.getContext('2d');
        context.drawImage(logo, 0, 0, wordmark.width, wordmark.height);
        context.globalCompositeOperation = 'source-in';
        context.fillStyle = theme.ink;
        context.fillRect(0, 0, wordmark.width, wordmark.height);
      }
      return { photo, wordmark, crest, brand };
    }).catch(error => {
      artCache.delete(theme.id);
      throw error;
    });
    artCache.set(theme.id, files);
  }
  return artCache.get(theme.id);
}

function cover(ctx, image, x, y, w, h, focusY = .5) {
  const iw = image.naturalWidth || image.width;
  const ih = image.naturalHeight || image.height;
  const scale = Math.max(w / iw, h / ih);
  const cropW = w / scale;
  const cropH = h / scale;
  ctx.drawImage(image, (iw - cropW) / 2, (ih - cropH) * focusY, cropW, cropH, x, y, w, h);
}

function type(ctx, text, x, y, font, color, limit) {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.fillText(text, x, y, limit);
}

function sparkle(ctx, x, y, radius) {
  ctx.beginPath();
  ctx.moveTo(x - radius, y);
  ctx.quadraticCurveTo(x, y, x, y - radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.quadraticCurveTo(x, y, x, y + radius);
  ctx.quadraticCurveTo(x, y, x - radius, y);
  ctx.fill();
}

function heart(ctx, x, y, size) {
  ctx.beginPath();
  ctx.moveTo(x, y + size);
  ctx.bezierCurveTo(x - size * 2, y - size * .4, x - size * .8, y - size * 1.5, x, y - size * .45);
  ctx.bezierCurveTo(x + size * .8, y - size * 1.5, x + size * 2, y - size * .4, x, y + size);
  ctx.fill();
}

function addBorder(ctx, theme) {
  ctx.strokeStyle = theme.line;
  ctx.lineWidth = 2;
  ctx.strokeRect(16, 16, width - 32, height - 32);
  ctx.strokeStyle = theme.accent + '88';
  ctx.strokeRect(25, 25, width - 50, height - 50);
  ctx.save();
  ctx.fillStyle = theme.accent;
  if (theme.id === 'avengers') {
    for (const side of [9, 591]) {
      for (let y = 290; y < 1570; y += 45) {
        ctx.beginPath();
        ctx.moveTo(side - 8, y - 9);
        ctx.lineTo(side + 8, y - 22);
        ctx.lineTo(side + 8, y - 12);
        ctx.lineTo(side - 8, y + 1);
        ctx.fill();
      }
    }
  } else {
    for (let y = 300; y < 1570; y += 65) {
      for (const side of [16, 584]) {
        if (theme.id === 'valentine') heart(ctx, side, y, 8);
        else if (theme.id === 'christmas' || theme.id === 'midnight' || theme.id === 'potter') sparkle(ctx, side, y, 10);
        else {
          ctx.beginPath();
          ctx.arc(side, y, 4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }
  ctx.restore();
}

function drawTitle(ctx, theme, art) {
  if (art.photo) {
    cover(ctx, art.photo, 0, 0, width, 254, theme.focusY);
    const shade = ctx.createLinearGradient(0, 0, 0, 258);
    shade.addColorStop(0, 'transparent');
    shade.addColorStop(.41, 'transparent');
    shade.addColorStop(.71, theme.bg + 'a8');
    shade.addColorStop(1, theme.bg);
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, width, 258);
  } else {
    ctx.fillStyle = theme.line + '2e';
    ctx.fillRect(25, 25, 550, 204);
    ctx.fillStyle = theme.accent;
    for (const x of [67, 533]) {
      for (const y of [68, 181]) {
        if (theme.id === 'valentine') heart(ctx, x, y, 16);
        else sparkle(ctx, x, y, 18);
      }
    }
    if (art.brand) {
      const size = theme.id === 'classic' ? 174 : 70;
      ctx.drawImage(art.brand, (width - size) / 2, theme.id === 'classic' ? 40 : 34, size, size);
    } else {
      type(ctx, 'C L I C K   &   K E E P', 300, 75, '18px "Space Mono"', theme.ink, 320);
    }
  }

  if (art.crest) {
    ctx.save();
    // The black background of the supplied crest blends into the castle art.
    ctx.globalCompositeOperation = 'screen';
    ctx.drawImage(art.crest, 459, 25, 111, 111);
    ctx.restore();
  }

  if (art.wordmark) {
    const wordmarkWidth = theme.id === 'potter' ? 285 : 303;
    const wordmarkHeight = wordmarkWidth * art.wordmark.height / art.wordmark.width;
    ctx.save();
    ctx.shadowColor = '#060610df';
    ctx.shadowBlur = 16;
    ctx.drawImage(art.wordmark, 300 - wordmarkWidth / 2, 249 - wordmarkHeight, wordmarkWidth, wordmarkHeight);
    ctx.restore();
  } else if (theme.id !== 'classic' || !art.brand) {
    const baseline = art.photo ? 228 : art.brand ? 174 : 159;
    type(ctx, theme.title, 300, baseline, theme.font, theme.ink, 465);
  }
}

function drawFrames(ctx, theme, photos) {
  const x = 41;
  const w = 518;
  const h = 309;
  photos.forEach((photo, index) => {
    const y = 270 + index * 330;
    ctx.fillStyle = theme.line;
    ctx.fillRect(x - 3, y - 3, w + 6, h + 6);
    if (photo) {
      cover(ctx, photo, x, y, w, h);
    } else {
      ctx.fillStyle = theme.bg;
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = theme.line + '29';
      ctx.fillRect(x + 5, y + 5, w - 10, h - 10);
      type(ctx, String(index + 1).padStart(2, '0'), 300, y + 174, theme.font, theme.ink + '7d', 200);
    }
  });
}

export function drawStrip(canvas, { photos, theme, art, caption, date = new Date() }) {
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, width, height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  if (theme.backdrop && art.photo) {
    ctx.save();
    ctx.globalAlpha = .16;
    cover(ctx, art.photo, 0, 0, width, height, theme.focusY);
    ctx.globalAlpha = .12;
    cover(ctx, art.photo, 0, 1576, width, height - 1576, theme.focusY);
    ctx.restore();
  }
  drawTitle(ctx, theme, art);
  addBorder(ctx, theme);
  drawFrames(ctx, theme, photos);
  ctx.fillStyle = theme.accent;
  ctx.fillRect(86, 1600, 428, 3);
  type(ctx, caption || theme.footer, 300, 1663, theme.font.replace(/\d+px/, '47px'), theme.ink, 496);
  type(ctx, date.toLocaleDateString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric',
  }).toUpperCase(), 300, 1705, '22px "Space Mono"', theme.ink, 445);
  const credit = theme.credit
    ? theme.credit.author + ' · ' + theme.credit.license + ' · WIKIMEDIA COMMONS'
    : 'C L I C K   &   K E E P';
  type(ctx, credit, 300, 1750, '17px "Space Mono", sans-serif', theme.ink, 492);
}
