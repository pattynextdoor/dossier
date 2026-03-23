import { useEffect, useRef } from 'react';
import * as THREE from 'three';

export default function TrailCanvas() {
  const initialized = useRef(false);

  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;

    const trailCanvas = document.getElementById('trail-canvas') as HTMLCanvasElement;
    if (!trailCanvas) return;
    const stepsEl = trailCanvas.parentElement!;

    let tRenderer: THREE.WebGLRenderer;
    try {
      tRenderer = new THREE.WebGLRenderer({ canvas: trailCanvas, alpha: true, antialias: true });
    } catch (e) {
      trailCanvas.style.display = 'none';
      return;
    }

    const w = 80;
    const h = stepsEl.clientHeight;
    tRenderer.setSize(w, h);
    tRenderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    tRenderer.setClearColor(0x000000, 0);

    const tScene = new THREE.Scene();
    // Ortho camera: x=0-80px mapped to view, y=0 at top, y=h at bottom
    const tCamera = new THREE.OrthographicCamera(0, w, 0, -h, 0.1, 10);
    tCamera.position.z = 1;

    // Particle trail
    const TRAIL_COUNT = 40;
    const tPos = new Float32Array(TRAIL_COUNT * 3);
    const tCol = new Float32Array(TRAIL_COUNT * 3);
    const tSpd = new Float32Array(TRAIL_COUNT);
    const tSz  = new Float32Array(TRAIL_COUNT);

    const COLORS = [
      new THREE.Color(0x4c9aff), new THREE.Color(0xE01E5A),
      new THREE.Color(0x1868DB), new THREE.Color(0xb0b0b0),
      new THREE.Color(0xF59E0B)
    ];

    // Spine X position (matches CSS left: 28px)
    const SPINE_X = 29;

    for (let i = 0; i < TRAIL_COUNT; i++) {
      tPos[i * 3]     = SPINE_X + (Math.random() - 0.5) * 8;
      tPos[i * 3 + 1] = -Math.random() * h; // spread across height (negative = downward in ortho)
      tPos[i * 3 + 2] = 0;
      tSpd[i] = 30 + Math.random() * 40; // pixels per second
      tSz[i] = 2 + Math.random() * 3;

      const c = COLORS[i % 5];
      tCol[i * 3] = c.r; tCol[i * 3 + 1] = c.g; tCol[i * 3 + 2] = c.b;
    }

    const tGeo = new THREE.BufferGeometry();
    tGeo.setAttribute('position', new THREE.BufferAttribute(tPos, 3));
    tGeo.setAttribute('aColor', new THREE.BufferAttribute(tCol, 3));
    tGeo.setAttribute('aSize', new THREE.BufferAttribute(tSz, 1));

    const tMat = new THREE.ShaderMaterial({
      uniforms: {
        uPixelRatio: { value: tRenderer.getPixelRatio() }
      },
      vertexShader: `
        attribute vec3 aColor;
        attribute float aSize;
        uniform float uPixelRatio;
        varying vec3 vColor;
        varying float vAlpha;

        void main() {
          vColor = aColor;
          // Fade at top and bottom edges
          float normY = -position.y / ${h.toFixed(1)};
          vAlpha = smoothstep(0.0, 0.05, normY) * smoothstep(1.0, 0.95, normY) * 0.7;

          gl_PointSize = aSize * uPixelRatio;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          if (d > 0.5) discard;
          float soft = 1.0 - smoothstep(0.0, 0.5, d);
          gl_FragColor = vec4(vColor, soft * vAlpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });

    tScene.add(new THREE.Points(tGeo, tMat));

    // Animation
    const tClock = new THREE.Clock();
    let tAnimId: number | null = null;

    function trailAnimate() {
      tAnimId = requestAnimationFrame(trailAnimate);
      const delta = Math.min(tClock.getDelta(), 0.05);

      // Move particles downward, wrap at bottom
      for (let i = 0; i < TRAIL_COUNT; i++) {
        tPos[i * 3 + 1] -= tSpd[i] * delta;

        // Gentle horizontal drift
        tPos[i * 3] += Math.sin(tClock.getElapsedTime() * 0.8 + i * 2.0) * 0.15;

        // Wrap when past bottom
        if (tPos[i * 3 + 1] < -h) {
          tPos[i * 3 + 1] = 10;
          tPos[i * 3] = SPINE_X + (Math.random() - 0.5) * 8;
        }
      }
      tGeo.attributes.position.needsUpdate = true;

      tRenderer.render(tScene, tCamera);
    }

    // Only animate when visible
    const trailObserver = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { if (!tAnimId) trailAnimate(); }
      else { cancelAnimationFrame(tAnimId!); tAnimId = null; }
    }, { threshold: 0 });
    trailObserver.observe(stepsEl);

    // Resize
    const tRo = new ResizeObserver(() => {
      const newH = stepsEl.clientHeight;
      tCamera.bottom = -newH;
      tCamera.updateProjectionMatrix();
      tRenderer.setSize(80, newH);
    });
    tRo.observe(stepsEl);

    return () => {
      if (tAnimId) cancelAnimationFrame(tAnimId);
      trailObserver.disconnect();
      tRo.disconnect();
      tGeo.dispose();
      tMat.dispose();
      tRenderer.dispose();
    };
  }, []);

  return null;
}
