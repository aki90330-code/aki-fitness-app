// 整理自訂動作：按住拖到分類裡；也可以點一下動作、再點分類（給不方便拖曳的人）。
const $ = (id) => document.getElementById(id);
const START = 6; // 移動超過幾 px 才算拖曳，避免把點擊當成拖曳
const EDGE = 48;

let source = null; // { zones(), move(name, group) }
let picked = null;
let drag = null;
let justDragged = false;

const chipFor = (name) => [...document.querySelectorAll('.chip')].find((c) => c.dataset.name === name);
const zoneAt = (x, y) => document.elementFromPoint(x, y)?.closest('.zone') ?? null;

function pick(name) {
  picked = name;
  for (const c of document.querySelectorAll('.chip')) c.setAttribute('aria-pressed', c.dataset.name === name);
  $('organize-zones').classList.toggle('picking', name !== null);
}

function render() {
  $('organize-zones').replaceChildren(...source.zones().map(({ group, label, names }) => {
    const zone = document.createElement('div');
    zone.className = 'zone';
    zone.dataset.group = group;
    const title = document.createElement('button');
    title.type = 'button';
    title.className = 'zone-title';
    title.textContent = label;
    zone.append(title, ...names.map((name) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'chip';
      chip.dataset.name = name;
      chip.textContent = name;
      return chip;
    }));
    return zone;
  }));
  pick(null);
}

function moveTo(name, zone) {
  if (!zone || chipFor(name)?.closest('.zone') === zone) return pick(null);
  const { group } = zone.dataset;
  const label = zone.querySelector('.zone-title').textContent;
  const saved = source.move(name, group);
  render();
  $('organize-status').textContent = saved ? `已把「${name}」移到「${label}」` : '沒有存成功，請再試一次';
}

function hover(zone) {
  for (const z of document.querySelectorAll('.zone')) z.classList.toggle('over', z === zone);
}

function endDrag() {
  if (!drag) return;
  cancelAnimationFrame(drag.frame);
  drag.ghost?.remove();
  drag.chip.classList.remove('lifted');
  hover(null);
  drag = null;
}

/** 拖到視窗上下邊緣時自動捲動，分類比較多也拖得到 */
function autoScroll() {
  if (!drag?.ghost) return;
  const box = $('organize-dialog').getBoundingClientRect();
  const by = drag.y < box.top + EDGE ? -6 : drag.y > box.bottom - EDGE ? 6 : 0;
  if (by) {
    $('organize-dialog').scrollTop += by;
    hover(zoneAt(drag.x, drag.y));
  }
  drag.frame = requestAnimationFrame(autoScroll);
}

function onDown(e) {
  const chip = e.target.closest('.chip');
  justDragged = false;
  if (!chip || drag || !e.isPrimary || e.button !== 0) return;
  drag = { chip, id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY };
  chip.setPointerCapture(e.pointerId);
}

function onMove(e) {
  if (!drag || e.pointerId !== drag.id) return;
  drag.x = e.clientX;
  drag.y = e.clientY;
  if (!drag.ghost) {
    if (Math.hypot(drag.x - drag.x0, drag.y - drag.y0) < START) return;
    drag.ghost = drag.chip.cloneNode(true);
    drag.ghost.classList.add('ghost');
    drag.ghost.setAttribute('aria-hidden', 'true');
    $('organize-dialog').append(drag.ghost);
    drag.chip.classList.add('lifted');
    pick(null);
    drag.frame = requestAnimationFrame(autoScroll);
  }
  // 浮在手指上方，才看得到底下是哪個分類
  drag.ghost.style.transform = `translate(calc(${drag.x}px - 50%),calc(${drag.y}px - 100% - 10px))`;
  hover(zoneAt(drag.x, drag.y));
}

function onUp(e) {
  if (!drag || e.pointerId !== drag.id) return;
  const { ghost, chip } = drag;
  const zone = ghost ? zoneAt(e.clientX, e.clientY) : null;
  endDrag();
  if (!ghost) return;
  justDragged = true;
  if (zone) moveTo(chip.dataset.name, zone);
}

function onClick(e) {
  if (justDragged) { justDragged = false; return; }
  const chip = e.target.closest('.chip');
  const zone = e.target.closest('.zone');
  if (chip) pick(picked === chip.dataset.name ? null : chip.dataset.name);
  else if (zone && picked !== null) moveTo(picked, zone);
}

export function openOrganize() {
  $('organize-status').textContent = '';
  render();
  $('organize-dialog').showModal();
  $('organize-dialog').scrollTop = 0;
}

export function initOrganize(from) {
  source = from;
  const zones = $('organize-zones');
  zones.addEventListener('pointerdown', onDown);
  zones.addEventListener('pointermove', onMove);
  zones.addEventListener('pointerup', onUp);
  zones.addEventListener('pointercancel', endDrag);
  // 不攔下來的話，瀏覽器會當成在滑動頁面，拖完後的第一次點擊會被吃掉
  zones.addEventListener('touchmove', (e) => { if (drag) e.preventDefault(); }, { passive: false });
  zones.addEventListener('contextmenu', (e) => { if (e.target.closest('.chip')) e.preventDefault(); });
  zones.addEventListener('click', onClick);
  $('organize-close').addEventListener('click', () => $('organize-dialog').close());
  $('organize-dialog').addEventListener('close', endDrag);
}
