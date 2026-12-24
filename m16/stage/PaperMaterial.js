import * as THREE from 'three';

let cachedTextures = null;

/**
 * Generates procedural archival cardstock fiber bump & roughness textures
 * so all origami surfaces read as dead-matte paper with zero plastic gloss.
 */
export function getPaperTextures() {
  if (cachedTextures) return cachedTextures;

  const size = 512;
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  // Neutral mid-grey cardstock base
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Deterministic pseudo-random generator for clean, repeatable grain
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Subtle fine paper tooth
  const imgData = bCtx.getImageData(0, 0, size, size);
  const data = imgData.data;
  for (let i = 0; i < data.length; i += 4) {
    const n = 128 + (rand() - 0.5) * 26;
    data[i] = n;
    data[i + 1] = n;
    data[i + 2] = n;
    data[i + 3] = 255;
  }
  bCtx.putImageData(imgData, 0, 0);

  // Quiet cotton/cellulose paper fibers
  bCtx.lineCap = 'round';
  for (let i = 0; i < 1600; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 4 + rand() * 14;
    const angle = rand() * Math.PI * 2;
    const shade = rand() > 0.5 ? 'rgba(255,255,255,0.09)' : 'rgba(40,35,30,0.08)';
    bCtx.strokeStyle = shade;
    bCtx.lineWidth = 0.7 + rand() * 0.8;
    bCtx.beginPath();
    bCtx.moveTo(x, y);
    bCtx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
    bCtx.stroke();
  }

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 2);

  cachedTextures = { bumpMap };
  return cachedTextures;
}

export function createPaperMaterial(hexColor = '#F5EFE4') {
  const { bumpMap } = getPaperTextures();
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(hexColor),
    roughness: 0.94,
    metalness: 0.0,
    flatShading: true,
    side: THREE.DoubleSide,
    bumpMap,
    bumpScale: 0.015,
  });
}

export function addCreaseEdges(mesh, opacity = 0.24, thresholdAngle = 18) {
  const edgesGeom = new THREE.EdgesGeometry(mesh.geometry, thresholdAngle);
  const lineMat = new THREE.LineBasicMaterial({
    color: 0x3a312a,
    transparent: true,
    opacity,
  });
  const lines = new THREE.LineSegments(edgesGeom, lineMat);
  lines.raycast = () => {};
  mesh.add(lines);
  return lines;
}

export function createPaperMesh(geometry, hexColor = '#F5EFE4', creaseOpacity = 0.24) {
  const mat = createPaperMaterial(hexColor);
  const mesh = new THREE.Mesh(geometry, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  addCreaseEdges(mesh, creaseOpacity);
  return mesh;
}
