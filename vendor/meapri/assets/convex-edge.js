// Shared by Meapri's map worker and its main-thread fallback.
export async function convexEdgeMap({width, height, radius, thickness, pixelRatio, intensity, convexInterior}, specular = false) {
  const shortSide = Math.min(width, height);
  const band = Math.min(shortSide * 0.30, Math.max(2, thickness * 0.48), 24);
  // Liquid look (2026-12-11): the rim profile (1 - depth / band) ** 1.8 is steepest at the
  // contour, where its slope is 1.8 * peakShift / band. With the RGB spread (x1.35) that
  // stays below 1, so the sampling coordinates keep their order through the entire bevel.
  const peakShift = band * 0.36;
  const padding = specular ? 0 : Math.ceil(18 + peakShift * 1.35);
  const totalWidth = width + 2 * padding;
  const totalHeight = height + 2 * padding;
  const columns = Math.max(1, Math.round(totalWidth * pixelRatio));
  const rows = Math.max(1, Math.round(totalHeight * pixelRatio));
  const canvas = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(columns, rows) : document.createElement('canvas');
  canvas.width = columns;
  canvas.height = rows;
  const context = canvas.getContext('2d');
  const image = context.createImageData(columns, rows);
  const {data} = image;
  const corner = Math.min(shortSide / 2, radius);
  const flatX = width / 2 - corner;
  const flatY = height / 2 - corner;
  // Liquid look (2026-12-11): a wider rim that brightens towards grazing angles,
  // and a faint warm light gathered inside the lower half.
  const highlightWidth = Math.min(3.2, Math.max(1.6, band / 2));

  for (let y = 0; y < rows; y++) {
    const dy = (y + 0.5) * totalHeight / rows - totalHeight / 2;
    const qy = Math.abs(dy) - flatY;
    for (let x = 0; x < columns; x++) {
      const dx = (x + 0.5) * totalWidth / columns - totalWidth / 2;
      const qx = Math.abs(dx) - flatX;
      const index = (y * columns + x) * 4;
      if (!specular) {
        data[index] = data[index + 1] = data[index + 2] = 128;
        data[index + 3] = 255;
      }
      const ox = Math.max(qx, 0);
      const oy = Math.max(qy, 0);
      const length = ox && oy ? Math.hypot(ox, oy) : ox + oy;
      const depth = corner - length - Math.min(Math.max(qx, qy), 0);
      if (depth <= 0 || depth >= (specular ? Infinity : convexInterior ? Infinity : band)) continue;
      const nx = (length ? ox / length : Number(qx > qy)) * Math.sign(dx);
      const ny = (length ? oy / length : Number(qy >= qx)) * Math.sign(dy);
      if (specular) {
        const facingLight = Math.max(0, -0.36 * nx - 0.93 * ny);
        const underLight = Math.max(0, 0.3 * nx + 0.95 * ny);
        const falloff = depth < highlightWidth ? (1 - depth / highlightWidth) ** 2.2 : 0;
        const rim = 120 * intensity * falloff * (0.3 + 0.7 * facingLight ** 2 + 0.3 * underLight ** 2);
        const gx = dx / (width * 0.4), gy = (dy - height * 0.24) / (height * 0.32);
        const warm = convexInterior ? 0 : 30 * intensity * Math.exp(-(gx * gx + gy * gy));
        const alpha = Math.min(170, rim + warm);
        if (alpha < 0.5) continue;
        const share = warm / (rim + warm || 1);
        data[index] = 255;
        data[index + 1] = Math.round(255 - 26 * share);
        data[index + 2] = Math.round(255 - 60 * share);
        data[index + 3] = alpha;
      } else {
        // Sample inward along the surface normal. Liquid look (2026-12-11): a thick rounded rim,
        // strongest at the contour and easing to a neutral flat centre. The map steps from neutral
        // to the full shift right at the contour; the element is clipped at its border radius there,
        // so the step is never seen. Its slope stays below 1 (with the RGB spread), so the sampling never folds back.
        const curve = depth < band ? (1 - depth / band) ** 1.8 : 0;
        // On the result sheet the center has a shallow lens as well. Fade
        // it in through the bevel so both regions form one continuous map.
        const blend = convexInterior ? Math.min(1, depth / (band * 1.6)) : 0;
        const body = .72 * blend * blend * (3 - 2 * blend) * (1 - curve);
        data[index] = 128 - Math.round((nx * curve + 2 * dx / width * body) * 127);
        data[index + 1] = 128 - Math.round((ny * curve + 2 * dy / height * body) * 127);
      }
    }
  }
  context.putImageData(image, 0, 0);
  // Lossless encoding keeps the neutral value and thin bevel intact.
  const url = canvas.toDataURL ? canvas.toDataURL() : await blobDataUrl(await canvas.convertToBlob());
  return specular ? url : {url, padding, peakShift};
}

function blobDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}
