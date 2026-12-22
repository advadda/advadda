(() => {
  'use strict';
  const track = document.querySelector('#client-track');
  const toggle = document.querySelector('#marquee-toggle');
  if (track && toggle) {
    toggle.hidden = false;
    toggle.addEventListener('click', () => {
      const paused = track.classList.toggle('is-paused');
      toggle.setAttribute('aria-pressed', String(paused));
      toggle.textContent = paused ? 'Продолжить' : 'Остановить';
    });
  }

  const form = document.querySelector('#lead-form');
  if (!form) return;
  const submit = document.querySelector('#lead-mail');
  const copy = document.querySelector('#lead-copy');
  const email = document.querySelector('#lead-email');
  const status = document.querySelector('#lead-status');
  const note = document.querySelector('#lead-note');
  const preview = document.querySelector('#lead-preview');
  const previewText = document.querySelector('#lead-text');
  let endpoint = '';
  try {
    const url = new URL(window.ADVADDA_LEAD_ENDPOINT);
    if (url.protocol === 'https:' && url.pathname === '/api/lead' &&
        !url.username && !url.password && !url.search && !url.hash) endpoint = url.href;
  } catch { /* No Worker configured: compose locally. */ }
  const labels = {
    identity: 'Айдентика', site: 'Сайт', motion: 'Моушн',
    print: 'Носители', subcontract: 'Субподряд для студии'
  };
  function payload() {
    const data = new FormData(form);
    return {
      name: String(data.get('name') || '').trim(),
      contact: String(data.get('contact') || '').trim(),
      need: data.getAll('need').filter(value => Object.hasOwn(labels, value)),
      budget: String(data.get('budget') || '').trim(),
      message: String(data.get('message') || '').trim(),
      website: String(data.get('website') || '')
    };
  }
  function valid() {
    for (const id of ['f-name', 'f-contact', 'f-msg']) {
      const field = document.getElementById(id);
      field.setCustomValidity(field.value.trim() ? '' : 'Заполните это поле.');
    }
    return form.reportValidity();
  }
  form.addEventListener('input', event => {
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) {
      event.target.setCustomValidity('');
    }
  });
  const body = data => [
    'Имя: ' + data.name, 'Контакт: ' + data.contact,
    'Что нужно: ' + (data.need.map(value => labels[value]).join(', ') || '—'),
    'Бюджет: ' + data.budget, '', data.message
  ].join('\n');
  function showPreview(data) {
    previewText.value = body(data);
    preview.hidden = false;
  }
  function openMail() {
    if (!valid()) return;
    const data = payload();
    showPreview(data);
    status.textContent = 'Черновик подготовлен. Отправьте письмо в почтовом приложении. Если оно не открылось, скопируйте текст.';
    window.location.href = 'mailto:anaosipovna@yandex.ru?subject=' +
      encodeURIComponent('Заявка с сайта advadda.ru') + '&body=' + encodeURIComponent(body(data));
  }
  submit.disabled = false;
  copy.hidden = false;
  if (endpoint) {
    submit.textContent = 'Отправить заявку в Telegram';
    email.hidden = false;
    note.textContent = 'Обязательные поля отмечены *. При автоматической отправке данные формы будут переданы через защищённый обработчик Cloudflare в Telegram. Можно также подготовить письмо или скопировать заявку.';
  }
  email.addEventListener('click', openMail);
  copy.addEventListener('click', async () => {
    if (!valid()) return;
    const data = payload();
    showPreview(data);
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(body(data));
      status.textContent = 'Текст скопирован. Откройте Telegram и отправьте его в сообщении.';
    } catch {
      previewText.focus();
      previewText.select();
      status.textContent = 'Автокопирование недоступно. Текст выделен — скопируйте его вручную.';
    }
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!valid()) return;
    if (!endpoint) { openMail(); return; }
    if (submit.disabled) return;
    const data = payload();
    submit.disabled = true;
    email.disabled = true;
    copy.disabled = true;
    status.textContent = 'Отправляем заявку…';
    try {
      const result = await fetch(endpoint, {
        method: 'POST', headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(data), credentials: 'omit',
        signal: AbortSignal.timeout(15000)
      });
      const response = await result.json();
      if (!result.ok || response.ok !== true) throw new Error('Delivery not confirmed');
      status.textContent = 'Заявка доставлена. Спасибо! Анна свяжется с вами по указанному контакту.';
      form.reset();
      preview.hidden = true;
      previewText.value = '';
      // Animation listens only to a confirmed Telegram delivery; no form data is shared.
      form.dispatchEvent(new Event('advadda:lead-delivered'));
    } catch {
      // Do not automatically retry: a timeout can follow successful delivery.
      showPreview(data);
      status.textContent = 'Не удалось подтвердить доставку. Повторите попытку или отправьте заявку письмом/через Telegram.';
    } finally {
      submit.disabled = false;
      email.disabled = false;
      copy.disabled = false;
    }
  });
})();
