import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { noise3D } from '../shaders/noise3d.glsl';

export default function HeroCanvas() {
  const initialized = useRef(false);

  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const canvas = document.getElementById('hero-canvas') as HTMLCanvasElement;
    if (!canvas) return;
    const hero = canvas.parentElement!;
    const heroWrapper = document.getElementById('hero-wrapper');
    const heroContent = hero.querySelector('.container') as HTMLElement | null;
    const progressBar = document.getElementById('hero-progress-fill') as HTMLElement | null;
    const progressLabel = document.getElementById('hero-progress-label') as HTMLElement | null;
    const progressWrap = document.getElementById('hero-progress');
    const morphText = document.getElementById('hero-morph-text') as HTMLElement | null;
    const morphText2 = document.getElementById('hero-morph-text-2') as HTMLElement | null;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    } catch (e) {
      console.warn('WebGL not available, skipping hero animation');
      canvas.style.display = 'none';
      return;
    }

    renderer.setSize(hero.clientWidth, hero.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(0x020617, 1);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(50, hero.clientWidth / hero.clientHeight, 0.1, 100);
    camera.position.set(0, 0, 6);

    // =========================================================
    //  PARTICLE ANIMATION — 2-STAGE PIPELINE
    //  4500 particles grouped by 5 source colors.
    //  Stage 1: Sphere -> 5 defined layers (sources examined)
    //  Stage 2: Layers -> Black hole funnel (synthesis collapse)
    // =========================================================
    const COUNT = 4500;
    const stateA = new Float32Array(COUNT * 3);
    const stateB = new Float32Array(COUNT * 3);
    const pColor = new Float32Array(COUNT * 3);
    const pSize  = new Float32Array(COUNT);

    const CX = 2.4, CY = 0, CZ = 0;
    const SPHERE_R = 1.6;
    const golden = Math.PI * (3 - Math.sqrt(5));

    const SRC_COLORS = [
      new THREE.Color(0x4c9aff), // Jira
      new THREE.Color(0xF59E0B), // Meetings
      new THREE.Color(0x1868DB), // Confluence
      new THREE.Color(0xb0b0b0), // GitHub
      new THREE.Color(0xE01E5A)  // Slack
    ];

    // Tighter vertical spacing, shifted right to give text clear left half
    const LAYER_Y = [-1.1, -0.55, 0, 0.55, 1.1];
    const DISC_R  = 0.7;

    for (let i = 0; i < COUNT; i++) {
      const srcIdx = Math.floor(i * 5 / COUNT);

      // State A: Fibonacci sphere
      const y = 1 - (i / (COUNT - 1)) * 2;
      const rad = Math.sqrt(1 - y * y);
      const theta = golden * i;
      const r = SPHERE_R * (0.92 + Math.random() * 0.08);
      stateA[i*3]   = CX + Math.cos(theta) * rad * r;
      stateA[i*3+1] = CY + y * r;
      stateA[i*3+2] = CZ + Math.sin(theta) * rad * r;

      // State B: 5 flat disc layers by source
      const dAngle = Math.random() * Math.PI * 2;
      const dR = Math.sqrt(Math.random()) * DISC_R;
      stateB[i*3]   = CX + Math.cos(dAngle) * dR;
      stateB[i*3+1] = CY + LAYER_Y[srcIdx];
      stateB[i*3+2] = CZ + Math.sin(dAngle) * dR;

      // Color (grouped by source)
      const c = SRC_COLORS[srcIdx];
      pColor[i*3] = c.r; pColor[i*3+1] = c.g; pColor[i*3+2] = c.b;

      pSize[i] = 0.7 + Math.random() * 1.5;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(stateA.slice(), 3));
    geo.setAttribute('posB', new THREE.BufferAttribute(stateB, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(pColor, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(pSize, 1));

    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uProgress:   { value: 0 },
        uTime:       { value: 0 },
        uPixelRatio: { value: renderer.getPixelRatio() }
      },
      vertexShader: `
        ${noise3D}
        attribute vec3 posB;
        attribute vec3 aColor;
        attribute float aSize;
        uniform float uProgress;
        uniform float uTime;
        uniform float uPixelRatio;
        varying vec3 vColor;
        varying float vAlpha;

        float ease(float t) { return t * t * (3.0 - 2.0 * t); }

        void main() {
          float p = uProgress;
          vec3 pos;
          vec3 ctr = vec3(${CX}, ${CY}, ${CZ});

          if (p < 0.5) {
            // --- Stage 1: Sphere -> Layers ---
            float t = ease(p / 0.5);

            // Rotate sphere slowly, fading as layers form
            float angle = uTime * 0.1 * (1.0 - t);
            float ca = cos(angle), sa = sin(angle);
            vec3 local = position - ctr;
            vec3 rotA = vec3(local.x*ca + local.z*sa, local.y, -local.x*sa + local.z*ca) + ctr;

            pos = mix(rotA, posB, t);
          } else {
            // --- Stage 2: Layers flow into wormhole throat ---
            // Particles spiral inward from their disc positions,
            // converging and mixing at the wormhole center.
            float t = ease((p - 0.5) / 0.5);

            vec3 rel = posB - ctr;
            float dist = length(rel.xz);
            float baseAngle = atan(rel.z, rel.x);
            float yOff = posB.y - ctr.y;

            // Per-particle hashes for scrambling onto wormhole surface
            float hash1 = fract(sin(dot(posB.xy, vec2(12.9898, 78.233))) * 43758.5453);
            float hash2 = fract(sin(dot(posB.yz, vec2(63.7264, 10.873))) * 43758.5453);

            // Target Y: random position across full wormhole height (colors mix)
            float wormHeight = 1.8;
            float targetY = ctr.y + (hash1 - 0.5) * 2.0 * wormHeight;
            float newY = mix(posB.y, targetY, t * t);

            // Wormhole radius profile at the current Y
            float yNorm = clamp(abs(newY - ctr.y) / wormHeight, 0.0, 1.0);
            float throat = 0.2;
            float mouth = 1.2;
            float wormR = throat + (mouth - throat) * yNorm * yNorm;

            // Blend from disc radius to wormhole surface radius
            float targetR = wormR * (0.85 + hash2 * 0.3);
            float newR = mix(dist, targetR, t * t);

            // Accelerating spin — slow start, fast vortex
            float spin = t * t * t * 10.0 + uTime * 0.4 * t;
            float newAngle = baseAngle + spin;

            pos = vec3(
              ctr.x + cos(newAngle) * newR,
              newY,
              ctr.z + sin(newAngle) * newR
            );
          }

          // Noise — organic breathing, fades as pipeline progresses
          float noiseStr = 0.1 * (1.0 - smoothstep(0.0, 0.7, p));
          float slow = uTime * 0.15;
          pos.x += snoise(vec3(pos.xy * 1.5, slow)) * noiseStr;
          pos.y += snoise(vec3(pos.yz * 1.5, slow + 50.0)) * noiseStr;
          pos.z += snoise(vec3(pos.zx * 1.5, slow + 100.0)) * noiseStr;

          // Subtle glow increase as wormhole forms
          float wormT = smoothstep(0.5, 1.0, p);

          vColor = aColor;
          vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
          float depth = -mvPos.z;
          vAlpha = smoothstep(18.0, 3.0, depth) * (0.85 + wormT * 0.3);
          gl_PointSize = aSize * uPixelRatio * (1.0 + wormT * 0.2) * (5.0 / depth);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          if (d > 0.5) discard;
          float soft = 1.0 - smoothstep(0.05, 0.5, d);
          gl_FragColor = vec4(vColor, soft * vAlpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexColors: true
    });

    scene.add(new THREE.Points(geo, mat));


    // =========================================================
    //  GRAVITY WELL DISCS — radial grid (concentric rings +
    //  radial spokes) that warps toward throat late in scroll
    // =========================================================
    const WORM_H = 1.8;
    const DISC_RADIUS = 8;
    const DISC_RINGS = 36;
    const DISC_SPOKES = 48;

    // LatheGeometry of a flat radial line = concentric rings + radial spokes
    const discProfile: THREE.Vector2[] = [];
    for (let i = 0; i <= DISC_RINGS; i++) {
      discProfile.push(new THREE.Vector2((i / DISC_RINGS) * DISC_RADIUS, 0));
    }
    const discGeo = new THREE.LatheGeometry(discProfile, DISC_SPOKES);

    function createDiscMat(direction: number) {
      return new THREE.ShaderMaterial({
        uniforms: {
          uWarp:    { value: 0 },
          uDir:     { value: direction },
          uColor:   { value: new THREE.Color(0x888888) },
          uOpacity: { value: 0 },
          uTime:    { value: 0 }
        },
        vertexShader: `
          uniform float uWarp;
          uniform float uDir;
          uniform float uTime;
          uniform float uOpacity;
          varying float vDist;

          void main() {
            vec3 pos = position;
            float dist = length(pos.xz);
            vDist = dist / ${DISC_RADIUS.toFixed(1)};
            float normDist = clamp(vDist, 0.0, 1.0);

            // --- Pre-warp animation ---
            // Slow rotation
            float rotSpeed = uTime * 0.08;
            float ca = cos(rotSpeed), sa = sin(rotSpeed);
            pos = vec3(pos.x * ca - pos.z * sa, pos.y, pos.x * sa + pos.z * ca);

            // Pulse rings — concentric waves rippling outward
            float pulse = sin(dist * 3.0 - uTime * 1.5) * 0.015 * uOpacity;
            pos.y += pulse;

            // Subtle breathing — scale oscillation
            float breath = 1.0 + sin(uTime * 0.4) * 0.02;
            pos.xz *= breath;


            gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
          }
        `,
        fragmentShader: `
          uniform vec3 uColor;
          uniform float uOpacity;
          varying float vDist;

          void main() {
            if (vDist > 1.0) discard;
            float fade = 1.0 - smoothstep(0.5, 1.0, vDist);
            gl_FragColor = vec4(uColor, fade * uOpacity);
          }
        `,
        wireframe: true,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide
      });
    }

    const topDiscMat = createDiscMat(-1.0);
    const botDiscMat = createDiscMat(1.0);

    const topDisc = new THREE.Mesh(discGeo, topDiscMat);
    topDisc.position.set(CX, CY + WORM_H, CZ);
    scene.add(topDisc);

    const botDisc = new THREE.Mesh(discGeo, botDiscMat);
    botDisc.position.set(CX, CY - WORM_H, CZ);
    scene.add(botDisc);

    // =========================================================
    //  ATMOSPHERIC DUST
    // =========================================================
    const DUST = 100;
    const dustPos = new Float32Array(DUST * 3);
    const dustSz  = new Float32Array(DUST);
    for (let i = 0; i < DUST; i++) {
      dustPos[i*3]   = (Math.random() - 0.5) * 16;
      dustPos[i*3+1] = (Math.random() - 0.5) * 10;
      dustPos[i*3+2] = (Math.random() - 0.5) * 8 - 2;
      dustSz[i] = Math.random() * 0.8 + 0.2;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    dustGeo.setAttribute('aSize', new THREE.BufferAttribute(dustSz, 1));
    const dustMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime:       { value: 0 },
        uPixelRatio: { value: renderer.getPixelRatio() },
        uColor:      { value: new THREE.Color(0x888888) }
      },
      vertexShader: `
        attribute float aSize;
        uniform float uTime;
        uniform float uPixelRatio;
        varying float vAlpha;
        void main() {
          vec3 pos = position;
          pos.x += sin(uTime * 0.1 + position.y * 0.4) * 0.15;
          pos.y += cos(uTime * 0.08 + position.x * 0.25) * 0.1;
          vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
          float depth = -mvPos.z;
          vAlpha = smoothstep(14.0, 2.0, depth) * 0.15;
          gl_PointSize = aSize * uPixelRatio * (3.0 / depth);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          if (d > 0.5) discard;
          float soft = 1.0 - smoothstep(0.1, 0.5, d);
          gl_FragColor = vec4(uColor, soft * vAlpha);
        }
      `,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
    });
    scene.add(new THREE.Points(dustGeo, dustMat));

    // =========================================================
    //  BLOOM
    // =========================================================
    const composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(hero.clientWidth, hero.clientHeight),
      0.5, 0.4, 0.3
    );
    composer.addPass(bloomPass);

    // =========================================================
    //  MOUSE & SCROLL
    // =========================================================
    const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
    let progressTarget = 0;
    let currentProgress = 0;

    function onMouseMove(e: MouseEvent) {
      mouse.tx = (e.clientX / window.innerWidth - 0.5) * 2;
      mouse.ty = -(e.clientY / window.innerHeight - 0.5) * 2;
    }
    document.addEventListener('mousemove', onMouseMove);

    // 3-stage morph across the 200vh scroll zone
    function onScroll() {
      const rect = heroWrapper!.getBoundingClientRect();
      const morphZone = rect.height - window.innerHeight;
      const scrolled = -rect.top;
      progressTarget = Math.max(0, Math.min(1, scrolled / morphZone));

      // Fade hero text quickly in first 15% of scroll
      const fadeOut = Math.max(0, 1 - progressTarget * 6.5);
      if (heroContent) heroContent.style.opacity = String(fadeOut);

      // Update progress bar — gradient shifts through source colors as it fills
      if (progressBar) {
        progressBar.style.width = (progressTarget * 100) + '%';
        progressBar.style.backgroundPosition = ((1 - progressTarget) * 100) + '% 0';
        progressBar.classList.toggle('complete', progressTarget >= 0.98);
      }

      // Morph overlay text — fades in during separation, out before wormhole
      if (morphText) {
        let textOpacity = 0;
        if (progressTarget > 0.25 && progressTarget < 0.52) {
          // Fade in from 25-33% (layers formed), hold, fade out 44-52%
          const fadeIn = Math.min(1, (progressTarget - 0.25) / 0.08);
          const fadeOutText = 1 - Math.max(0, (progressTarget - 0.44) / 0.08);
          textOpacity = Math.min(fadeIn, fadeOutText);
        }
        morphText.style.opacity = String(textOpacity);
      }

      // Second morph text — appears during wormhole stage
      if (morphText2) {
        let text2Opacity = 0;
        if (progressTarget > 0.6) {
          text2Opacity = Math.min(1, (progressTarget - 0.6) / 0.1);
        }
        morphText2.style.opacity = String(text2Opacity);
      }

      // Stage labels
      if (progressLabel) {
        const scrolling = progressTarget > 0.01;
        progressLabel.classList.toggle('active', scrolling);
        if (!scrolling) progressLabel.textContent = 'Scroll';
        else if (progressTarget >= 0.98) progressLabel.textContent = 'Complete';
        else if (progressTarget < 0.5) progressLabel.textContent = 'Separating';
        else progressLabel.textContent = 'Synthesizing';
      }
    }
    window.addEventListener('scroll', onScroll, { passive: true });

    // =========================================================
    //  ANIMATION LOOP
    // =========================================================
    const clock = new THREE.Clock();
    let animId: number | null = null;

    function animate() {
      animId = requestAnimationFrame(animate);
      const elapsed = clock.getElapsedTime();

      mouse.x += (mouse.tx - mouse.x) * 0.04;
      mouse.y += (mouse.ty - mouse.y) * 0.04;

      camera.position.x = mouse.x * 1.0;
      camera.position.y = mouse.y * 0.6;
      camera.lookAt(CX * 0.45, 0, 0);

      if (!prefersReducedMotion) {
        currentProgress += (progressTarget - currentProgress) * 0.05;
      }

      // Radial discs + bloom during synthesis
      const wormT = Math.max(0, (currentProgress - 0.5) / 0.5);
      // Discs fade in with particles
      topDiscMat.uniforms.uOpacity.value = wormT * 0.07;
      botDiscMat.uniforms.uOpacity.value = wormT * 0.07;
      topDiscMat.uniforms.uTime.value = elapsed;
      botDiscMat.uniforms.uTime.value = elapsed;
      bloomPass.strength = 0.5 + wormT * 0.4;

      mat.uniforms.uProgress.value = currentProgress;
      mat.uniforms.uTime.value = elapsed;
      dustMat.uniforms.uTime.value = elapsed;

      composer.render();
    }

    animate();

    // =========================================================
    //  RESIZE & VISIBILITY
    // =========================================================
    const ro = new ResizeObserver(() => {
      const w = hero.clientWidth;
      const h = hero.clientHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      composer.setSize(w, h);
      bloomPass.resolution.set(w, h);
    });
    ro.observe(hero);

    const io = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { if (!animId) animate(); }
      else { cancelAnimationFrame(animId!); animId = null; }
    }, { threshold: 0 });
    io.observe(hero);

    // =========================================================
    //  WHY DOSSIER — Typographic countdown (scroll-driven)
    // =========================================================
    let whyScrollHandler: (() => void) | null = null;

    (() => {
      const whySection = document.getElementById('why-scroll');
      if (!whySection) return;

      const whyLabel = document.getElementById('why-label');
      const noiseLines = document.querySelectorAll('.why-noise-line');
      const whyDivider = document.getElementById('why-divider');
      const resolution = document.getElementById('why-resolution');
      const whyFeatures = document.getElementById('why-features');
      const whyProgress = document.getElementById('why-progress');
      const whyProgressFill = document.getElementById('why-progress-fill');
      const frag1 = document.getElementById('why-frag-1');
      const frag2 = document.getElementById('why-frag-2');
      const frag3 = document.getElementById('why-frag-3');
      const briefCard = document.getElementById('why-brief-card');
      const callout = document.getElementById('why-callout');
      let calloutPulsed = false;
      let calloutTimer: ReturnType<typeof setTimeout> | null = null;

      // --- Scroll tracking ---
      function getProgress() {
        const rect = whySection.getBoundingClientRect();
        const total = whySection.offsetHeight - window.innerHeight;
        return Math.max(0, Math.min(1, -rect.top / total));
      }

      // --- Scroll-driven state machine ---
      // 5 noise lines appear one by one, then fade out, then resolution + features appear

      function update() {
        const p = getProgress();

        // Label visible throughout
        whyLabel!.classList.toggle('is-visible', p > 0.02);

        // Each noise line appears at a scroll threshold and stays
        const lineCount = noiseLines.length;
        for (let i = 0; i < lineCount; i++) {
          const showAt = 0.05 + i * 0.10;
          noiseLines[i].classList.toggle('is-visible', p >= showAt);
        }

        // Divider and resolution appear after all noise lines are visible
        whyDivider!.classList.toggle('is-visible', p >= 0.55);
        resolution!.classList.toggle('is-visible', p >= 0.60);
        whyFeatures!.classList.toggle('is-visible', p >= 0.72);

        // Right column: fragments appear with noise lines, collapse at divider
        if (frag1) {
          frag1.classList.toggle('is-visible', p >= 0.05 && p < 0.55);
          frag1.classList.toggle('is-collapsed', p >= 0.55);
        }
        if (frag2) {
          frag2.classList.toggle('is-visible', p >= 0.25 && p < 0.55);
          frag2.classList.toggle('is-collapsed', p >= 0.55);
        }
        if (frag3) {
          frag3.classList.toggle('is-visible', p >= 0.35 && p < 0.55);
          frag3.classList.toggle('is-collapsed', p >= 0.55);
        }

        // Brief card appears with resolution
        if (briefCard) {
          briefCard.classList.toggle('is-visible', p >= 0.60);
        }

        // Contradiction callout highlight pulse at feature reveal
        if (callout && p >= 0.72 && !calloutPulsed) {
          calloutPulsed = true;
          callout.classList.add('is-highlighted');
          calloutTimer = setTimeout(() => callout.classList.remove('is-highlighted'), 1200);
        }
        if (p < 0.72) {
          calloutPulsed = false;
          if (calloutTimer) { clearTimeout(calloutTimer); calloutTimer = null; }
          if (callout) callout.classList.remove('is-highlighted');
        }

        // Progress bar
        whyProgress!.classList.toggle('is-visible', p > 0.01 && p < 0.95);
        whyProgressFill!.style.width = (p * 100) + '%';
      }

      whyScrollHandler = update;
      window.addEventListener('scroll', update, { passive: true });
      update();

      // --- Reduced motion fallback ---
      if (prefersReducedMotion) {
        whyLabel!.classList.add('is-visible');
        noiseLines.forEach(l => l.classList.add('is-visible'));
        whyDivider!.classList.add('is-visible');
        resolution!.classList.add('is-visible');
        whyFeatures!.classList.add('is-visible');
        if (frag1) frag1.classList.add('is-collapsed');
        if (frag2) frag2.classList.add('is-collapsed');
        if (frag3) frag3.classList.add('is-collapsed');
        if (briefCard) briefCard.classList.add('is-visible');
      }
    })();

    // =========================================================
    //  CLEANUP
    // =========================================================
    return () => {
      // Cancel animation frame
      if (animId) cancelAnimationFrame(animId);

      // Disconnect observers
      ro.disconnect();
      io.disconnect();

      // Remove event listeners
      document.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('scroll', onScroll);
      if (whyScrollHandler) {
        window.removeEventListener('scroll', whyScrollHandler);
      }

      // Dispose Three.js resources
      geo.dispose();
      mat.dispose();
      discGeo.dispose();
      topDiscMat.dispose();
      botDiscMat.dispose();
      dustGeo.dispose();
      dustMat.dispose();
      bloomPass.dispose();
      composer.dispose();
      renderer.dispose();
    };
  }, []);

  return null;
}
