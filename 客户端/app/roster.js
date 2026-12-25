'use strict';

(() => {
  const root = document.getElementById('roster');
  const people = window.xiaPeople;
  const groups = ['全部', ...new Set(people.map(p => p.group))];
  const portrait = person => './assets/xia/' + person.id + '.png';
  const get = role => root.querySelector('[data-roster="' + role + '"]');
  let person = people.find(p => p.id === 'houyi') || people[0];
  let category = groups[0];

  root.setAttribute('aria-label', '夏代人物志');
  root.innerHTML = `
    <div class="rz-painting" aria-hidden="true"><img data-roster="portrait" alt=""></div>
    <nav class="rz-directory" aria-label="选择夏代人物">
      <button class="rz-back" data-cmd="home">返回主界面</button>
      <h2><span>夏</span>人物志</h2>
      <div class="rz-filter" role="group" aria-label="人物分类" data-roster="filters"></div>
      <div class="rz-list" data-roster="list"></div>
      <div class="rz-keys" aria-hidden="true"><span>↑ ↓</span> 选人　<span>← →</span> 分组</div>
    </nav>
    <section class="rz-details" aria-label="人物小传">
      <div class="rz-story" aria-live="polite" aria-atomic="true">
        <div class="rz-era"><span data-roster="era"></span><i></i><span data-roster="role"></span></div>
        <h2 data-roster="name"></h2>
        <h3 data-roster="byline"></h3>
        <p data-roster="bio"></p>
        <div class="rz-source">典籍 <span data-roster="origin"></span></div>
      </div>
      <div class="rz-feature">
        <h3>特长<span data-roster="ability"></span></h3>
        <p data-roster="effect"></p>
      </div>
      <div class="rz-buttons">
        <button data-roster="map">
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-width="1.5">
            <path d="M2 5l6-2 8 3 6-2v15l-6 2-8-3-6 2zM8 3v15m8-12v15"/>
          </svg><span data-roster="mapLabel"></span>
        </button>
        <button data-roster="model">三维模型</button>
      </div>
    </section>`;

  const filters = groups.map(group => {
    const button = document.createElement('button');
    button.textContent = group;
    button.addEventListener('click', () => setCategory(group));
    get('filters').append(button);
    return button;
  });
  const rows = people.map(p => {
    const button = document.createElement('button');
    button.dataset.person = p.id;
    const picture = document.createElement('img');
    picture.alt = '';
    picture.src = portrait(p);
    picture.draggable = false;
    const name = document.createElement('span');
    name.textContent = p.name;
    const type = document.createElement('small');
    type.textContent = p.group;
    button.append(picture, name, type);
    button.addEventListener('click', () => select(p));
    get('list').append(button);
    return button;
  });

  function matches(p) {
    return category === groups[0] || category === p.group;
  }
  function select(next) {
    person = next;
    if (!matches(person)) category = groups[0];
    rows.forEach((button, i) => {
      button.hidden = !matches(people[i]);
      button.setAttribute('aria-pressed', String(people[i] === person));
    });
    filters.forEach((button, i) => {
      button.setAttribute('aria-pressed', String(groups[i] === category));
    });
    for (const field of ['era', 'role', 'name', 'byline', 'bio', 'origin', 'ability', 'effect']) {
      get(field).textContent = person[field];
    }
    get('portrait').src = portrait(person);
    get('mapLabel').textContent = '地图 · ' + person.ability;
  }
  function setCategory(group) {
    category = group;
    select(matches(person) ? person : people.find(matches));
  }

  get('map').addEventListener('click', () => window.visitFeature(person.id));
  get('model').addEventListener('click', () => window.openDayu(person.id));
  window.openRoster = id => {
    const next = people.find(p => p.id === id);
    if (next) category = groups[0];
    select(next || person);
    root.hidden = false;
  };
  window.addEventListener('keydown', event => {
    if (root.hidden || !root.getClientRects().length || document.querySelector('dialog[open]') ||
        event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return;
    const direction = {ArrowUp: -1, ArrowDown: 1, ArrowLeft: -1, ArrowRight: 1}[event.key];
    if (!direction) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      const idx = (groups.indexOf(category) + direction + groups.length) % groups.length;
      setCategory(groups[idx]);
      filters[idx].focus({preventScroll:true});
    } else {
      const list = people.filter(matches);
      select(list[(list.indexOf(person) + direction + list.length) % list.length]);
      rows[people.indexOf(person)].focus({preventScroll:true});
    }
  }, true);
})();
