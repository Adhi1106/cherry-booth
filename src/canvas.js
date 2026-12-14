// Canvases come from the document in the browser. Tests swap in another factory.
let factory = (width, height) => {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
};

export function setCanvasFactory(create) {
  factory = create;
}

export function newCanvas(width, height) {
  return factory(width, height);
}

export const canvasBlob = (canvas, type, quality) => new Promise(resolve => canvas.toBlob(resolve, type, quality));
