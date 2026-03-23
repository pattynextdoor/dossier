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
    const revealObserver = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          revealObserver.unobserve(entry.target);
        }
      });
    }, {
      threshold: 0.15,
      rootMargin: '0px 0px -40px 0px'
    });
    reveals.forEach(el => revealObserver.observe(el));

    // Active section highlighting — watches which section is in view
    // and adds .is-active to the corresponding nav link
    const navEl = document.querySelector('nav');
    const navLinks = document.querySelectorAll<HTMLAnchorElement>('.nav-links a[href^="#"]');
    const sectionIds = Array.from(navLinks)
      .map(a => a.getAttribute('href')!)
      .filter(href => href !== '#');
    const sections = sectionIds
      .map(id => document.querySelector(id))
      .filter((el): el is Element => el !== null);

    const sectionObserver = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        const id = '#' + entry.target.id;
        const link = document.querySelector<HTMLAnchorElement>(`.nav-links a[href="${id}"]`);
        if (link) {
          if (entry.isIntersecting) {
            navLinks.forEach(l => l.classList.remove('is-active'));
            link.classList.add('is-active');
          }
        }
      });
    }, {
      threshold: 0,
      rootMargin: '-20% 0px -60% 0px'
    });
    sections.forEach(el => sectionObserver.observe(el));

    // Scroll-triggered nav border — adds .nav-scrolled when past the hero
    const onScroll = () => {
      if (navEl) {
        navEl.classList.toggle('nav-scrolled', window.scrollY > 100);
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    return () => {
      cancelAnimationFrame(rafId);
      lenis.destroy();
      revealObserver.disconnect();
      sectionObserver.disconnect();
      window.removeEventListener('scroll', onScroll);
      clickHandlers.forEach(([el, handler]) => el.removeEventListener('click', handler));
    };
  }, []);

  return null;
}
