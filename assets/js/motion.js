(() => {
  'use strict';
  // Nothing is hidden before JS or if IntersectionObserver is unavailable.
  const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (!('IntersectionObserver' in window) || preference.matches) return;
  const targets = document.querySelectorAll([
    '[data-motion-reveal]',
    '.case .grid-12 > img',
    '.case .stack-17',
    '.case .text-p-13',
    '.case .stack-18',
    '.case .project-image-3',
    '.case .stack-19',
    '.case .grid-13 > .stack-20',
    '.case .grid-6 > .stack-22',
    '.case .stack-23',
    '.case .row-33'
  ].join(','));
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      if (!preference.matches) entry.target.classList.add('motion-revealed');
      observer.unobserve(entry.target);
    }
  }, { threshold: 0.06, rootMargin: '0px 0px -24px 0px' });
  targets.forEach(target => observer.observe(target));
})();
