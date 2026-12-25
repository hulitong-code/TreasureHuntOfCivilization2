'use strict';

(() => {
  const $ = id => document.getElementById(id);
  const people = window.xiaPeople;
  const person = id => people.find(p => p.id === id);
  const menu = [...document.querySelectorAll('#menu button')];
  const pages = ['home', 'roster', 'gallery', 'world'];
  const dialogs = ['pause', 'settings', 'about', 'exit'].map($);
  const modal = () => dialogs.findLast(dialog => dialog.open);
  const defaults = {quality:2, display:'window', fps:60};
  const levels = [
    {dpr:.85, shadow:0, aniso:2},
    {dpr:1, shadow:1024, aniso:4},
    {dpr:1.5, shadow:2048, aniso:8},
    {dpr:2, shadow:4096, aniso:16}
  ];
  let selected = 0, current = 'home', navigation = 0, toastID;
  let hero = person('yu'), featureID, suspended = false;
  let prefs = restore();

  function restore() {
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem('graphics-v1')) || {}; } catch {}
    return {
      quality:[0,1,2,3].includes(saved.quality) ? saved.quality : defaults.quality,
      display:saved.display === 'full' ? 'full' : 'window',
      fps:[0,30,60].includes(saved.fps) ? saved.fps : defaults.fps
    };
  }
  function store() {
    try { localStorage.setItem('graphics-v1', JSON.stringify(prefs)); }
    catch { toast('无法保存画面设置'); }
  }
  function config() {
    return {...levels[prefs.quality], quality:prefs.quality, fps:prefs.fps};
  }
  function toast(msg) {
    clearTimeout(toastID);
    $('toast').textContent = msg;
    $('toast').hidden = false;
    toastID = setTimeout(() => $('toast').hidden = true, 2200);
  }
  function mark(n, focus = false) {
    selected = (n + menu.length) % menu.length;
    menu.forEach((el,i) => el.classList.toggle('selected', i === selected));
    if (focus) menu[selected].focus({preventScroll:true});
  }
  menu.forEach((el,i) => { el.onmouseenter = el.onfocus = () => mark(i); });

  // A nested settings dialog should never unpause the simulation under the pause menu.
  function syncPause() {
    const next = current === 'world' && !!modal();
    if (next === suspended) return;
    suspended = next;
    window.suspendWorld?.(suspended);
  }
  function showDialog(id) {
    if (id === 'settings') form(prefs);
    if (!$(id).open) $(id).showModal();
    syncPause();
  }
  function dismiss() {
    modal()?.close();
    syncPause();
  }
  for (const dialog of dialogs) {
    dialog.addEventListener('cancel', event => {
      event.preventDefault();
      dismiss();
    });
  }
  function display(page) {
    for (const dialog of dialogs) if (dialog.open) dialog.close();
    syncPause();
    if (current === 'world' && page !== 'world') window.leaveWorld?.();
    for (const id of pages) $(id).hidden = id !== page;
    current = page;
    return ++navigation;
  }

  function hint() {
    const level = levels[Number($('quality').value)];
    const shadows = level.shadow ? level.shadow + ' 像素阴影' : '关闭动态阴影';
    $('hint').textContent = '模型渲染倍率 ' + level.dpr + '×　·　' + shadows + '　·　' + level.aniso + '× 纹理过滤';
  }
  function form(settings) {
    for (const id of ['quality','display','fps']) $(id).value = String(settings[id]);
    hint();
  }
  $('defaults').onclick = () => form(defaults);
  $('quality').onchange = hint;
  function onScreen(enabled) {
    prefs.display = enabled ? 'full' : 'window';
    if ($('settings').open) $('display').value = prefs.display;
    store();
  }
  async function setScreen(full) {
    if (window.client) await window.client.fullscreen(full);
    else if (full && !document.fullscreenElement) await document.documentElement.requestFullscreen();
    else if (!full && document.fullscreenElement) await document.exitFullscreen();
  }
  if (window.client) {
    window.client.onFullscreen(onScreen);
    if (prefs.display === 'full') setScreen(true).catch(() => onScreen(false));
  } else {
    document.addEventListener('fullscreenchange', () => onScreen(!!document.fullscreenElement));
  }
  $('settings').querySelector('form').onsubmit = async event => {
    event.preventDefault();
    const displayMode = $('display').value;
    prefs.quality = +$('quality').value;
    prefs.fps = +$('fps').value;
    store();
    window.setRenderSettings?.(config());
    window.applyWorldSettings?.(config());
    dismiss();
    try {
      if (prefs.display !== displayMode) await setScreen(displayMode === 'full');
      toast('画面设置已应用');
    } catch { toast('显示模式切换失败'); }
  };
  $('quit').onclick = () => window.client ? window.client.quit() : window.close();

  function enableControls(enabled) {
    for (const button of document.querySelectorAll('#angles button, #clay')) button.disabled = !enabled;
  }
  function describe(tool = false) {
    const name = tool ? '木耒' : hero.name;
    $('name').textContent = name;
    $('name').classList.toggle('long-name', name.length > 3);
    $('model').setAttribute('aria-label', name + '三维模型');
    $('identity').textContent = tool ? '治水器具' : hero.era + ' · ' + hero.role;
    $('bio').hidden = tool;
    $('artifact').hidden = !tool;
    $('byline').textContent = hero.byline;
    $('description').textContent = hero.bio;
    $('origin').textContent = hero.origin;
    $('heroPage').textContent = String(people.indexOf(hero) + 1).padStart(2,'0') + ' / ' + String(people.length).padStart(2,'0');
  }
  window.openDayu = async (id = 'yu') => {
    hero = person(id) || person('yu');
    const ticket = display('gallery');
    describe();
    enableControls(false);
    try {
      const shown = window.switchHero
        ? await window.switchHero(hero.id)
        : await window.showDayu(config(), hero.id);
      if (ticket !== navigation || shown === false) return;
      enableControls(true);
      window.refreshModel?.();
    } catch (error) {
      if (ticket !== navigation) return;
      console.error(error);
      $('msg').hidden = false;
      $('msg').textContent = '模型载入失败，请检查本地文件与显卡驱动。';
    }
  };
  function stepHero(direction) {
    const index = (people.indexOf(hero) + direction + people.length) % people.length;
    window.openDayu(people[index].id);
  }
  for (const button of document.querySelectorAll('#angles [data-view]')) {
    button.addEventListener('click', () => describe(hero.id === 'yu' && button.dataset.view === 'tool'));
  }
  function showRoster(id) {
    const selectedID = document.querySelector('#roster [data-person][aria-pressed=true]')?.dataset.person;
    display('roster');
    window.openRoster(id === selectedID ? undefined : id);
  }
  window.visitFeature = async id => {
    featureID = person(id)?.id;
    const ticket = display('world');
    try {
      await window.startWorld(config(), featureID);
    } catch (error) {
      if (ticket !== navigation) return;
      console.error(error);
      display('home');
      toast('河谷载入失败，请检查本地文件与显卡驱动。');
    }
  };
  function command(cmd, id) {
    switch (cmd) {
      case 'home': display('home'); mark(selected); break;
      case 'world': window.visitFeature(id); break;
      case 'roster': showRoster(id || (current === 'gallery' ? hero.id : current === 'world' ? featureID : undefined)); break;
      case 'gallery': window.openDayu(id); break;
      case 'prevHero': stepHero(-1); break;
      case 'nextHero': stepHero(1); break;
      case 'close': dismiss(); break;
      case 'pause': if (current === 'world') showDialog('pause'); break;
      case 'settings': case 'about': case 'exit': showDialog(cmd); break;
    }
  }
  // World controls are inserted by the map renderer after startup.
  document.addEventListener('click', event => {
    const button = event.target.closest('[data-cmd]');
    if (button && !button.disabled) command(button.dataset.cmd, button.dataset.person);
  });

  window.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
    const key = event.key;
    if (key === 'F11') {
      event.preventDefault();
      if (!event.repeat) setScreen(prefs.display !== 'full').catch(() => toast('显示模式切换失败'));
      return;
    }
    if (modal()) return; // Native dialog cancellation closes the topmost panel on Esc.
    if (key === 'Escape') {
      event.preventDefault();
      if (current==='world' && window.closeVista?.()) return;
      if (!event.repeat) command({home:'exit', roster:'home', gallery:'roster', world:'pause'}[current]);
      return;
    }
    if (current === 'home') {
      if (key === 'ArrowDown' || key === 'ArrowUp') {
        event.preventDefault();
        mark(selected + (key === 'ArrowDown' ? 1 : -1), true);
      } else if (key === 'Enter') {
        event.preventDefault();
        if (!event.repeat) menu[selected].click();
      }
    } else if (current === 'gallery') {
      if (key === 'ArrowDown' || key === 'ArrowUp') {
        event.preventDefault();
        if (!event.repeat) stepHero(key === 'ArrowDown' ? 1 : -1);
      } else if (key === 'ArrowRight' || key === 'ArrowLeft') {
        const list = [...document.querySelectorAll('#angles [data-view]:not([hidden]):enabled')];
        if (!list.length) return;
        const index = list.findIndex(b => b.getAttribute('aria-pressed') === 'true');
        list[(index + (key === 'ArrowRight' ? 1 : -1) + list.length) % list.length].click();
        event.preventDefault();
      }
    }
  });
})();
