(() => {
  'use strict';
  // Nothing is hidden before JS or if IntersectionObserver is unavailable.
  const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (!('IntersectionObserver' in window) || preference.matches) return;
  const targets = document.querySelectorAll([
    '[data-motion-reveal]',
    '#process > .stack-5',
    '#process .card-8',
    '#process .row-16',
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

/* FAQ: animate the measured native accordion height, including reversals.
   If motion is reduced or WAAPI is unavailable, mouse/keyboard use native details. */
(() => {
  'use strict';
  if (!Element.prototype.animate) return;
  const items = document.querySelectorAll('.section-layout-9 details');
  if (!items.length) return;
  const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
  const settle = [];
  const timing = 'cubic-bezier(.22, 1, .36, 1)';

  for (const item of items) {
    const summary = item.querySelector('summary');
    if (!summary) continue;
    let animation = null;
    let intendedOpen = item.open;

    function finish(open) {
      // Cancel only our animation and return the natural height to the browser.
      const current = animation;
      animation = null;
      if (current) { current.onfinish = null; current.cancel(); }
      item.open = open;
      item.classList.remove('faq-is-animating', 'faq-is-closing');
    }
    function closedHeight() {
      const styles = getComputedStyle(item);
      return summary.getBoundingClientRect().height +
        ['paddingTop', 'paddingBottom', 'borderTopWidth', 'borderBottomWidth']
          .reduce((sum, key) => sum + (parseFloat(styles[key]) || 0), 0);
    }
    summary.addEventListener('click', event => {
      if (event.defaultPrevented || event.button !== 0) return;
      if (preference.matches) {
        if (animation) finish(intendedOpen);
        return;
      }
      event.preventDefault();
      const opening = animation ? !intendedOpen : !item.open;
      intendedOpen = opening;
      const from = item.getBoundingClientRect().height;
      if (animation) {
        animation.onfinish = null;
        animation.cancel();
        animation = null;
      }
      // Preserve the answer during closing and measure its full natural height.
      item.open = true;
      item.classList.toggle('faq-is-closing', !opening);
      const to = opening ? item.getBoundingClientRect().height : closedHeight();
      if (Math.abs(from - to) < 1) { finish(opening); return; }
      item.classList.add('faq-is-animating');
      try {
        const current = item.animate(
          [{ height: from + 'px' }, { height: to + 'px' }],
          { duration: opening ? 340 : 260, easing: timing, fill: 'both' }
        );
        animation = current;
        current.onfinish = () => {
          if (animation === current) finish(opening);
        };
      } catch {
        finish(opening);
      }
    });
    settle.push(() => { if (animation) finish(intendedOpen); });
  }

  // Settle active animations when viewport size or the motion preference changes.
  const settleAll = () => settle.forEach(fn => fn());
  window.addEventListener('resize', settleAll, { passive: true });
  preference.addEventListener?.('change', settleAll);
})();

/* Living brief: checkbox selections only, never contact/message values. */
(() => {
  'use strict';
  const form = document.getElementById('lead-form');
  const panel = document.getElementById('brief-visual');
  if (!form || !panel) return;
  const label = panel.querySelector('#brief-visual-label');
  const hint = panel.querySelector('#brief-visual-hint');
  const scenes = Array.from(panel.querySelectorAll('[data-brief-scene]'));
  const desktopHome = panel.parentElement;
  const serviceFieldset = form.querySelector('fieldset');
  if (!label || !hint || !scenes.length || !desktopHome || !serviceFieldset) return;

  const labels = {
    identity: 'Айдентика', site: 'Сайт', motion: 'Моушен',
    print: 'Носители', subcontract: 'Субподряд для студии',
    success: 'Заявка доставлена'
  };
  const services = Array.from(form.querySelectorAll('input[name="need"]'));
  let order = services.filter(input => input.checked).map(input => input.value);
  let delivered = false;
  function show(state, title, description) {
    panel.dataset.state = state;
    label.textContent = title;
    hint.textContent = description;
    for (const scene of scenes) scene.classList.toggle('is-active', scene.dataset.briefScene === state);
  }
  function showSelection() {
    order = order.filter(value => services.some(input => input.value === value && input.checked));
    for (const input of services) {
      if (input.checked && !order.includes(input.value)) order.push(input.value);
    }
    const value = order[order.length - 1];
    if (value && Object.hasOwn(labels, value) && value !== 'success') {
      panel.dataset.interacted = 'true';
      show(value, labels[value], 'Можно выбрать несколько услуг.');
    } else {
      delete panel.dataset.interacted;
      show('identity', 'Живой бриф', 'Выберите услугу — композиция изменится.');
    }
  }
  function clearDelivery() {
    delivered = false;
    form.classList.remove('lead-delivered');
  }
  form.addEventListener('change', event => {
    const input = event.target;
    if (!services.includes(input)) return;
    clearDelivery();
    order = order.filter(value => value !== input.value);
    if (input.checked) order.push(input.value);
    showSelection();
  });
  form.addEventListener('input', () => {
    if (delivered) { clearDelivery(); showSelection(); }
  });
  form.addEventListener('reset', () => {
    // Successful delivery resets the form first, then emits its explicit event.
    queueMicrotask(() => { if (!delivered) showSelection(); });
  });
  form.addEventListener('advadda:lead-delivered', () => {
    delivered = true;
    order = [];
    form.classList.add('lead-delivered');
    show('success', labels.success, 'Спасибо! Скоро свяжусь с вами.');
  });

  // On narrow layouts put feedback immediately after the service selection.
  const stacked = window.matchMedia('(max-width: 990px)');
  function placePanel() {
    if (stacked.matches) serviceFieldset.after(panel);
    else desktopHome.append(panel);
  }
  placePanel();
  stacked.addEventListener?.('change', placePanel);
  showSelection();
  panel.hidden = false;
})();
