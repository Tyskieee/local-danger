export function resizeDimensions(width, height, maxSize) {
  let w = width;
  let h = height;
  if (w > h) {
    if (w > maxSize) {
      h = Math.round((h * maxSize) / w);
      w = maxSize;
    }
  } else {
    if (h > maxSize) {
      w = Math.round((w * maxSize) / h);
      h = maxSize;
    }
  }
  return { w, h };
}

if (typeof window !== "undefined") {
  window.ImageResize = { resizeDimensions };
}