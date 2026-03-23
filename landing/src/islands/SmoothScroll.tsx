import { useEffect, useRef } from 'react';
import Lenis from 'lenis';

export default function SmoothScroll() {
  const initialized = useRef(false);

  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;

    // Lenis smooth scroll
    const lenis = new Lenis({
      duration: 1.2,
      easing: (t: number) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      touchMultiplier: 2,
    });

    let rafId: number;
    function raf(time: number) {
      lenis.raf(time);
      rafId = requestAnimationFrame(raf);
    }
    rafId = requestAnimationFrame(raf);

    // Anchor links
    const clickHandlers: Array<[Element, (e: Event) => void]> = [];
    document.querySelectorAll('a[href^="#"]').forEach(a => {
      const handler = (e: Event) => {
        const href = a.getAttribute('href');
        if (href === '#') return;
        const target = document.querySelector(href!);
        if (target) {
          e.preventDefault();
          lenis.scrollTo(target as HTMLElement);
        }
      };
      a.addEventListener('click', handler);
      clickHandlers.push([a, handler]);
    });

    // Scroll reveal
    const reveals = document.querySelectorAll('.reveal');
    const observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    }, {
      threshold: 0.15,
      rootMargin: '0px 0px -40px 0px'
    });
    reveals.forEach(el => observer.observe(el));

    return () => {
      cancelAnimationFrame(rafId);
      lenis.destroy();
      observer.disconnect();
      clickHandlers.forEach(([el, handler]) => el.removeEventListener('click', handler));
    };
  }, []);

  return null;
}
