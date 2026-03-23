import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { vertexShader, fragmentShader } from '../shaders/pricingGradient';

export default function PricingGradient() {
  const initialized = useRef(false);

  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;

    const canvas = document.getElementById('pricing-gradient-canvas') as HTMLCanvasElement;
    if (!canvas) return;

    const container = canvas.parentElement!;

    // Respect reduced motion
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Renderer
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: false,
        powerPreference: 'low-power',
      });
    } catch {
      canvas.style.display = 'none';
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(0x000000, 0);

    // Scene + Camera
    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-0.5, 0.5, 0.5, -0.5, 0.1, 10);
    camera.position.z = 1;

    // Mesh
    const geometry = new THREE.PlaneGeometry(1, 1, 32, 32);
    const material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: {
        uTime: { value: 0 },
        uResolution: { value: new THREE.Vector2() },
      },
      transparent: true,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geometry, material);
    scene.add(mesh);

    // Sizing
    function resize() {
      const { width, height } = container.getBoundingClientRect();
      renderer.setSize(width, height);
      material.uniforms.uResolution.value.set(width, height);
    }
    resize();

    // Animation
    const clock = new THREE.Clock();
    let animId: number | null = null;

    function animate() {
      animId = requestAnimationFrame(animate);
      material.uniforms.uTime.value = clock.getElapsedTime() * 0.3;
      renderer.render(scene, camera);
    }

    if (prefersReducedMotion) {
      // Render single frame
      material.uniforms.uTime.value = 0;
      renderer.render(scene, camera);
    } else {
      animate();
    }

    // Observers
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    const io = new IntersectionObserver(
      ([entry]) => {
        if (prefersReducedMotion) return;
        if (entry.isIntersecting) {
          if (!animId) animate();
        } else {
          if (animId) {
            cancelAnimationFrame(animId);
            animId = null;
          }
        }
      },
      { threshold: 0 }
    );
    io.observe(container);

    // Cleanup
    return () => {
      if (animId) cancelAnimationFrame(animId);
      ro.disconnect();
      io.disconnect();
      geometry.dispose();
      material.dispose();
      renderer.dispose();
    };
  }, []);

  return null;
}
