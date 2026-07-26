let todos = JSON.parse(localStorage.getItem('todo-todos') || '[]');
let dumps = JSON.parse(localStorage.getItem('todo-dumps') || '[]');
let pomoState = JSON.parse(localStorage.getItem('todo-pomo') || '{"count":0,"total":0}');
let pomoTaskIndex = null;
let pomoTimer = null;
let pomoDuration = 25;
let pomoSeconds = pomoDuration * 60;
let pomoRunning = false;
let isBreak = false;

function setPomoTime(mins) {
  if (pomoRunning) return;
  pomoDuration = mins;
  pomoSeconds = mins * 60;
  document.getElementById('pomo15').classList.toggle('active-pomo', mins === 15);
  document.getElementById('pomo25').classList.toggle('active-pomo', mins === 25);
  updatePomoDisplay();
}

// Pets
const petMessages = {
  cat: { idle: ["mrrp~","pet me?","*purr*","zzz...","*stretches*"], focus: ["you got this!","focus time~","shhh working","*quiet purr*"], done: ["yay!","nice work!","*happy purr*"] },
  bunny: { idle: ["*hop hop*","hi!","*wiggle*","*munch*","boop!"], focus: ["go go go!","almost there!","*cheers*","you can do it!"], done: ["woohoo!","*happy dance*","treat time!"] },
  frog: { idle: ["ribbit~","*splash*","croak!","*blink*","hop!"], focus: ["ribbit ribbit!","*watches*","you can do it!"], done: ["RIBBIT!","*happy splash*","croak croak!"] },
  bird: { idle: ["tweet!","*flap flap*","chirp~","*preen*","la la~"], focus: ["tweet tweet!","fly high!","*sings*"], done: ["tweeet!","*happy song*","chirp chirp!"] }
};

// Creature wandering — state machine: idle -> walk -> idle
const creatures = [];

function pickTarget(c, sceneW) {
  const margin = 20;
  return margin + Math.random() * (sceneW - c.w - margin * 2);
}

function initCreatures() {
  const scene = document.getElementById('scene');
  const sceneW = scene.offsetWidth;
  document.querySelectorAll('.creature').forEach(el => {
    const speed = parseFloat(el.dataset.speed) || 0.3;
    const w = el.offsetWidth;
    const startX = 20 + Math.random() * (sceneW - w - 40);
    el.style.left = startX + 'px';
    creatures.push({
      el, x: startX, w, speed,
      state: 'idle',
      target: startX,
      idleUntil: performance.now() + 1000 + Math.random() * 3000
    });
  });
  requestAnimationFrame(moveCreatures);
}

let lastTime = 0;
function moveCreatures(timestamp) {
  if (!lastTime) lastTime = timestamp;
  const dt = (timestamp - lastTime) / 1000;
  lastTime = timestamp;

  const scene = document.getElementById('scene');
  const sceneW = scene.offsetWidth;

  creatures.forEach(c => {
    // At night, creatures sleep — don't move
    if (currentMood === 'night') {
      if (c.state === 'walking') {
        c.state = 'idle';
        c.idleUntil = Infinity;
      }
      return;
    }

    if (c.state === 'idle') {
      if (timestamp > c.idleUntil) {
        c.target = pickTarget(c, sceneW);
        c.state = 'walking';
        if (c.target > c.x) {
          c.el.style.transform = 'scaleX(1)';
        } else {
          c.el.style.transform = 'scaleX(-1)';
        }
      }
    } else if (c.state === 'walking') {
      const dist = c.target - c.x;
      const moveAmount = c.speed * dt * 25;

      if (Math.abs(dist) < moveAmount + 1) {
        c.x = c.target;
        c.state = 'idle';
        c.idleUntil = timestamp + 2000 + Math.random() * 5000;
      } else {
        c.x += Math.sign(dist) * moveAmount;
      }
      c.el.style.left = c.x + 'px';
    }
  });

  requestAnimationFrame(moveCreatures);
}

setTimeout(initCreatures, 100);

function petClick(pet) {
  const el = document.getElementById(pet);
  const state = pomoRunning ? 'focus' : 'idle';
  const msgs = petMessages[pet][state];
  showBubble(msgs[Math.floor(Math.random() * msgs.length)]);
  // Little bounce on click
  el.style.transition = 'transform 0.15s';
  const curDir = el.style.transform.includes('scaleX(-1)') ? 'scaleX(-1)' : 'scaleX(1)';
  el.style.transform = curDir + ' translateY(-6px)';
  setTimeout(() => { el.style.transform = curDir; el.style.transition = 'none'; }, 300);
}

function showBubble(msg) {
  const b = document.getElementById('bubble');
  b.textContent = msg;
  b.classList.add('show');
  clearTimeout(b._t);
  b._t = setTimeout(() => b.classList.remove('show'), 2000);
}

function updatePetState() {}

function celebratePets() {
  const allMsgs = Object.values(petMessages).flatMap(p => p.done);
  showBubble(allMsgs[Math.floor(Math.random() * allMsgs.length)]);
  // All creatures do a little jump
  creatures.forEach(c => {
    c.el.style.transition = 'transform 0.2s';
    const curDir = c.el.style.transform.includes('scaleX(-1)') ? 'scaleX(-1)' : 'scaleX(1)';
    c.el.style.transform = curDir + ' translateY(-8px)';
    setTimeout(() => { c.el.style.transform = curDir; c.el.style.transition = 'none'; }, 400);
  });
}

// Todo
let editingIndex = null;
let newItemIndex = null;

// Ensure todos have section/depth fields (migration)
todos.forEach(t => {
  if (!t.section) t.section = t.done ? 'done' : 'priority';
  if (t.section === 'later' && t.done) t.section = 'done';
  if (t.depth === undefined) t.depth = 0;
});

function renderItem(todo, i) {
  return `<li class="todo-item ${todo.done ? 'done' : ''} ${todo.depth ? 'depth-1' : ''} ${pomoTaskIndex === i ? 'active-task' : ''} ${newItemIndex === i ? 'new-item' : ''}" draggable="${editingIndex !== i}" data-index="${i}">
    <div class="drag-handle"><span></span><span></span><span></span></div>
    <div class="checkbox" onclick="toggleTodo(${i})"></div>
    <span class="todo-text" contenteditable="${editingIndex === i}" ondblclick="startEdit(${i})" onkeydown="editKeydown(event, ${i})" onblur="finishEdit(${i})">${escapeHtml(todo.text)}</span>
    ${todo.pomos ? `<div class="pomodoro-dots">${'<span class="dot"></span>'.repeat(todo.pomos)}</div>` : ''}
    <div class="todo-actions">
      <button class="focus-btn" onclick="focusTask(${i})" title="Focus on this task">&#9201;</button>
      <button class="delete-btn" onclick="deleteTodo(${i})">&#10005;</button>
    </div>
  </li>`;
}

function render() {
  const total = todos.length;
  const done = todos.filter(t => t.done).length;
  document.getElementById('counter').textContent = `${total} task${total !== 1 ? 's' : ''}`;
  document.getElementById('doneCounter').textContent = `${done} done`;

  const priorityItems = todos.map((t, i) => ({ t, i })).filter(x => x.t.section === 'priority');
  const laterItems = todos.map((t, i) => ({ t, i })).filter(x => x.t.section === 'later');
  const doneItems = todos.map((t, i) => ({ t, i })).filter(x => x.t.section === 'done');

  const priorityList = document.getElementById('todoPriority');
  const laterList = document.getElementById('todoLater');
  const doneList = document.getElementById('todoDone');

  priorityList.innerHTML = priorityItems.length
    ? priorityItems.map(x => renderItem(x.t, x.i)).join('')
    : '<li class="empty-state" style="padding:16px;font-size:12px;">Drag tasks here</li>';

  laterList.innerHTML = laterItems.length
    ? laterItems.map(x => renderItem(x.t, x.i)).join('')
    : '<li class="empty-state" style="padding:16px;font-size:12px;">Drag tasks here</li>';

  doneList.innerHTML = doneItems.length
    ? doneItems.map(x => renderItem(x.t, x.i)).join('')
    : '';

  newItemIndex = null;

  document.querySelectorAll('.todo-item').forEach(item => {
    item.addEventListener('dragstart', onDragStart);
    item.addEventListener('dragend', onDragEnd);
    item.addEventListener('dragover', onDragOver);
    item.addEventListener('dragenter', onDragEnter);
    item.addEventListener('dragleave', onDragLeave);
    item.addEventListener('drop', onDrop);
  });

  [priorityList, laterList, doneList].forEach(ul => {
    ul.addEventListener('dragover', e => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; });
    ul.addEventListener('drop', e => {
      e.preventDefault();
      clearDropIndicators();
      if (dragIndex === null) return;
      const section = ul.dataset.section;
      todos[dragIndex].section = section;
      todos[dragIndex].done = section === 'done';
      todos[dragIndex].depth = 0;
      saveTodos(); render();
    });
  });
}

function addTodo() {
  const input = document.getElementById('todoInput');
  const text = input.value.trim();
  if (!text) return;
  todos.push({ text, done: false, pomos: 0, section: 'priority', depth: 0 });
  newItemIndex = todos.length - 1;
  input.value = '';
  saveTodos(); render();
}

function startEdit(i) {
  editingIndex = i;
  render();
  const el = document.querySelectorAll('.todo-text')[i];
  if (el) {
    el.focus();
    const range = document.createRange();
    range.selectNodeContents(el);
    range.collapse(false);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
  }
}

function finishEdit(i) {
  const el = document.querySelectorAll('.todo-text')[i];
  if (el) {
    const text = el.textContent.trim();
    if (text) todos[i].text = text;
  }
  editingIndex = null;
  saveTodos(); render();
}

function editKeydown(e, i) {
  if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); }
  if (e.key === 'Escape') { editingIndex = null; render(); }
}

function toggleTodo(i) {
  todos[i].done = !todos[i].done;
  if (todos[i].done) {
    if (pomoTaskIndex === i) { resetPomo(); pomoTaskIndex = null; }
    todos[i].section = 'done';
    celebratePets();
  } else {
    todos[i].section = 'priority';
  }
  saveTodos(); render();
}

function deleteTodo(i) {
  if (pomoTaskIndex === i) { resetPomo(); pomoTaskIndex = null; }
  else if (pomoTaskIndex > i) pomoTaskIndex--;
  todos.splice(i, 1);
  saveTodos(); render();
}

function focusTask(i) {
  pomoTaskIndex = i;
  resetPomo();
  document.getElementById('pomoTaskLabel').innerHTML = `Focusing on: <strong>${escapeHtml(todos[i].text)}</strong>`;
  document.getElementById('pomoRing').scrollIntoView({ behavior: 'smooth', block: 'center' });
  render();
}

function saveTodos() { localStorage.setItem('todo-todos', JSON.stringify(todos)); autoSave(); }

// Drag
let dragIndex = null;
let dragStartX = 0;

function onDragStart(e) {
  dragIndex = +e.currentTarget.dataset.index;
  dragStartX = e.clientX;
  e.currentTarget.classList.add('dragging');
  e.dataTransfer.effectAllowed = 'move';
}

function clearDropIndicators() {
  document.querySelectorAll('.drag-over-above, .drag-over-below, .drag-over-nest').forEach(el => {
    el.classList.remove('drag-over-above', 'drag-over-below', 'drag-over-nest');
  });
}

function onDragEnd(e) { e.currentTarget.classList.remove('dragging'); clearDropIndicators(); dragIndex = null; }

function onDragOver(e) {
  e.preventDefault(); e.dataTransfer.dropEffect = 'move';
  const rect = e.currentTarget.getBoundingClientRect();
  const relY = (e.clientY - rect.top) / rect.height;
  clearDropIndicators();

  if (+e.currentTarget.dataset.index === dragIndex) return;

  // Top quarter = above, bottom quarter = below, middle = nest as subtask
  if (relY < 0.25) {
    e.currentTarget.classList.add('drag-over-above');
  } else if (relY > 0.75) {
    e.currentTarget.classList.add('drag-over-below');
  } else {
    e.currentTarget.classList.add('drag-over-nest');
  }
}

function onDragEnter(e) { e.preventDefault(); }
function onDragLeave(e) { e.currentTarget.classList.remove('drag-over-above', 'drag-over-below', 'drag-over-nest'); }

function onDrop(e) {
  e.preventDefault();
  const rect = e.currentTarget.getBoundingClientRect();
  const relY = (e.clientY - rect.top) / rect.height;
  const targetIndex = +e.currentTarget.dataset.index;
  clearDropIndicators();

  if (dragIndex === null || dragIndex === targetIndex) return;

  // Middle zone = nest as subtask
  if (relY >= 0.25 && relY <= 0.75) {
    todos[dragIndex].depth = 1;
    todos[dragIndex].section = todos[targetIndex].section;
    const [item] = todos.splice(dragIndex, 1);
    const newTarget = dragIndex < targetIndex ? targetIndex - 1 : targetIndex;
    todos.splice(newTarget + 1, 0, item);
    saveTodos(); render();
    return;
  }

  // Top/bottom = reorder
  let dropIndex = targetIndex;
  if (relY > 0.75) dropIndex++;

  if (dragIndex === dropIndex || dragIndex === dropIndex - 1) return;
  const [item] = todos.splice(dragIndex, 1);
  const insertAt = dropIndex > dragIndex ? dropIndex - 1 : dropIndex;
  item.section = todos[insertAt] ? todos[insertAt].section : todos[insertAt - 1] ? todos[insertAt - 1].section : 'priority';
  item.depth = 0;
  todos.splice(insertAt, 0, item);

  if (pomoTaskIndex === dragIndex) pomoTaskIndex = insertAt;
  else if (pomoTaskIndex !== null) {
    if (dragIndex < pomoTaskIndex && insertAt >= pomoTaskIndex) pomoTaskIndex--;
    else if (dragIndex > pomoTaskIndex && insertAt <= pomoTaskIndex) pomoTaskIndex++;
  }
  saveTodos(); render();
}

// Pomodoro
function togglePomo() { pomoRunning ? pausePomo() : startPomo(); }

function startPomo() {
  pomoRunning = true;
  document.getElementById('pomoStartBtn').textContent = 'Pause';
  document.getElementById('pomoStatus').textContent = isBreak ? 'Break time ~' : 'Focusing...';
  updatePetState();
  pomoTimer = setInterval(() => {
    pomoSeconds--;
    updatePomoDisplay();
    if (pomoSeconds <= 0) {
      clearInterval(pomoTimer);
      pomoRunning = false;
      playDing();
      if (!isBreak) {
        pomoState.count++; pomoState.total += pomoDuration;
        localStorage.setItem('todo-pomo', JSON.stringify(pomoState));
        if (pomoTaskIndex !== null && todos[pomoTaskIndex]) {
          todos[pomoTaskIndex].pomos = (todos[pomoTaskIndex].pomos || 0) + 1;
          saveTodos(); render();
        }
        celebratePets();
        isBreak = true; pomoSeconds = 5 * 60;
        document.getElementById('pomoStatus').textContent = 'Session done! Take a break';
        document.getElementById('pomoRing').classList.add('on-break');
      } else {
        isBreak = false; pomoSeconds = pomoDuration * 60;
        document.getElementById('pomoStatus').textContent = 'Ready for another round';
        document.getElementById('pomoRing').classList.remove('on-break');
      }
      document.getElementById('pomoStartBtn').textContent = 'Start';
      updatePomoDisplay(); updatePomoStats(); updatePetState();
    }
  }, 1000);
}

function pausePomo() {
  clearInterval(pomoTimer); pomoRunning = false;
  document.getElementById('pomoStartBtn').textContent = 'Resume';
  document.getElementById('pomoStatus').textContent = 'Paused';
  updatePetState();
}

function resetPomo() {
  clearInterval(pomoTimer); pomoRunning = false; isBreak = false; pomoSeconds = pomoDuration * 60;
  document.getElementById('pomoStartBtn').textContent = 'Start';
  document.getElementById('pomoStatus').textContent = 'Ready to focus';
  document.getElementById('pomoRing').classList.remove('on-break');
  updatePomoDisplay(); updatePetState();
}

function updatePomoDisplay() {
  const min = Math.floor(pomoSeconds / 60);
  const sec = pomoSeconds % 60;
  document.getElementById('pomoTime').textContent = `${min}:${sec.toString().padStart(2,'0')}`;
  const total = isBreak ? 5 * 60 : pomoDuration * 60;
  const pct = (total - pomoSeconds) / total;
  document.getElementById('pomoProgress').style.strokeDashoffset = 408 * (1 - pct);
}

function updatePomoStats() {
  document.getElementById('pomoCount').textContent = pomoState.count;
  document.getElementById('pomoTotal').textContent = pomoState.total;
}

// Brain Dump
function addDump() {
  const input = document.getElementById('dumpInput');
  const text = input.value.trim();
  if (!text) return;
  dumps.unshift({ text, time: Date.now() });
  input.value = '';
  saveDumps(); renderDumps();
}

function insertTodoAboveDone(text) {
  todos.push({ text, done: false, pomos: 0, section: 'priority', depth: 0 });
  newItemIndex = todos.length - 1;
}

function dumpToTodo() {
  const input = document.getElementById('dumpInput');
  const text = input.value.trim();
  if (!text) return;
  insertTodoAboveDone(text);
  input.value = '';
  saveTodos(); render();
  showBubble("Added to todos!");
}

function deleteDump(i) { dumps.splice(i, 1); saveDumps(); renderDumps(); }

function dumpNoteToTodo(i) {
  insertTodoAboveDone(dumps[i].text);
  dumps.splice(i, 1);
  saveTodos(); saveDumps(); render(); renderDumps();
  showBubble("Moved to todos!");
}

function renderDumps() {
  const list = document.getElementById('dumpList');
  if (dumps.length === 0) { list.innerHTML = '<li class="empty-state">Empty mind, peaceful mind ~</li>'; return; }
  list.innerHTML = dumps.map((d, i) => {
    const time = new Date(d.time).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'});
    return `<li class="dump-note">
      <span class="note-text">${escapeHtml(d.text)}</span>
      <span class="note-time">${time}</span>
      <button onclick="deleteDump(${i})" title="Delete">&#10005;</button>
    </li>`;
  }).join('');
}

function saveDumps() { localStorage.setItem('todo-dumps', JSON.stringify(dumps)); autoSave(); }

function escapeHtml(str) { return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }

document.getElementById('todoInput').addEventListener('keydown', e => { if (e.key === 'Enter') addTodo(); });
document.getElementById('dumpInput').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); addDump(); } });

// Backup / Restore
// Persistence — read/write to local JSON file via tiny server
const DATA_FILE = 'todo-data.json';
const SERVER = 'http://localhost:7777';

function getBackupData() {
  return { version: 1, savedAt: new Date().toISOString(), todos, dumps, pomodoro: pomoState, stickies };
}

async function saveToFile() {
  try {
    const data = getBackupData();
    await fetch(SERVER + '/save', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data, null, 2)
    });
    document.getElementById('backupStatus').textContent = `Saved ${new Date().toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})}`;
  } catch(e) {
    document.getElementById('backupStatus').textContent = 'Server offline — using localStorage';
  }
}

async function loadFromFile() {
  try {
    const res = await fetch(SERVER + '/load');
    if (res.ok) {
      const data = await res.json();
      if (data.todos) todos = data.todos;
      if (data.dumps) dumps = data.dumps;
      if (data.pomodoro) pomoState = data.pomodoro;
      if (data.stickies) { stickies = data.stickies; localStorage.setItem('todo-stickies', JSON.stringify(stickies)); }
      localStorage.setItem('todo-todos', JSON.stringify(todos));
      localStorage.setItem('todo-dumps', JSON.stringify(dumps));
      localStorage.setItem('todo-pomo', JSON.stringify(pomoState));
      render(); renderDumps(); updatePomoStats();
      document.getElementById('stickyContainer').innerHTML = '';
      stickies.forEach(renderSticky);
      document.getElementById('backupStatus').textContent = `Loaded from file`;
      return true;
    }
  } catch(e) {}
  return false;
}

// Auto-save debounced
let saveTimeout = null;
function autoSave() {
  clearTimeout(saveTimeout);
  saveTimeout = setTimeout(saveToFile, 1000);
}

// On load — try to restore from file first
(async function init() {
  const loaded = await loadFromFile();
  if (!loaded && todos.length === 0 && dumps.length === 0) {
    document.getElementById('backupStatus').textContent = 'Start the server: node ~/todo-server.js';
  }
})();

render(); renderDumps(); updatePomoDisplay(); updatePomoStats();

// Sticky Notes
const stickyColor = '#f7e06b';
let stickies = JSON.parse(localStorage.getItem('todo-stickies') || '[]');

function saveStickies() {
  localStorage.setItem('todo-stickies', JSON.stringify(stickies));
  autoSave();
}

// Peel sticky by dragging from notepad
const pad = document.getElementById('notepad');
let peelEl = null;
let peelData = null;

pad.addEventListener('mousedown', e => {
  e.preventDefault();
  pad.classList.add('pulling');

  // Create a new sticky immediately, attached to cursor
  peelData = {
    id: Date.now(),
    text: '',
    color: stickyColor,
    x: e.pageX - 80,
    y: e.pageY - 50
  };
  peelEl = renderSticky(peelData);
  peelEl.style.left = peelData.x + 'px';
  peelEl.style.top = peelData.y + 'px';
  peelEl.style.zIndex = 210;
  peelEl.style.transform = 'rotate(-3deg) scale(0.95)';
  peelEl.style.transition = 'transform 0.15s';

  function onMove(ev) {
    peelEl.style.left = (ev.pageX - 80) + 'px';
    peelEl.style.top = (ev.pageY - 50) + 'px';
    peelEl.style.transform = 'rotate(-1deg) scale(1)';
  }

  function onUp(ev) {
    document.removeEventListener('mousemove', onMove);
    document.removeEventListener('mouseup', onUp);
    pad.classList.remove('pulling');
    peelEl.style.transform = '';
    peelEl.style.transition = '';
    peelEl.style.zIndex = 200;

    // If dropped back on the pad area, cancel
    const padRect = pad.getBoundingClientRect();
    if (ev.clientX >= padRect.left && ev.clientX <= padRect.right &&
        ev.clientY >= padRect.top && ev.clientY <= padRect.bottom) {
      peelEl.remove();
      peelEl = null;
      peelData = null;
      return;
    }

    // Save final position
    peelData.x = peelEl.offsetLeft;
    peelData.y = peelEl.offsetTop;
    stickies.push(peelData);
    saveStickies();
    peelEl = null;
    peelData = null;
  }

  document.addEventListener('mousemove', onMove);
  document.addEventListener('mouseup', onUp);
});

function renderSticky(s) {
  const container = document.getElementById('stickyContainer');
  const el = document.createElement('div');
  el.className = 'sticky';
  el.dataset.id = s.id;
  el.style.left = s.x + 'px';
  el.style.top = s.y + 'px';
  el.style.background = s.color;
  el.innerHTML = `<div class="sticky-text">${escapeHtml(s.text)}</div>`;

  const textEl = el.querySelector('.sticky-text');

  // Double-click to edit, click/drag to move
  textEl.addEventListener('dblclick', () => {
    textEl.contentEditable = 'true';
    textEl.focus();
    const range = document.createRange();
    range.selectNodeContents(textEl);
    range.collapse(false);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
  });
  textEl.addEventListener('blur', () => {
    textEl.contentEditable = 'false';
    const st = stickies.find(st => st.id == s.id);
    if (st) { st.text = textEl.textContent; saveStickies(); }
  });
  textEl.addEventListener('keydown', e => {
    if (e.key === 'Escape') textEl.blur();
  });

  // Drag logic
  let dragging = false, offsetX, offsetY;
  el.addEventListener('mousedown', e => {
    if (textEl.contentEditable === 'true') return;
    dragging = true;
    offsetX = e.pageX - el.offsetLeft;
    offsetY = e.pageY - el.offsetTop;
    el.style.zIndex = 210;
  });

  document.addEventListener('mousemove', e => {
    if (!dragging) return;
    el.style.left = (e.pageX - offsetX) + 'px';
    el.style.top = (e.pageY - offsetY) + 'px';
    const trash = document.getElementById('trashZone');
    const tr = trash.getBoundingClientRect();
    if (e.clientX > tr.left && e.clientX < tr.right && e.clientY > tr.top && e.clientY < tr.bottom) {
      trash.classList.add('hover');
    } else {
      trash.classList.remove('hover');
    }
  });

  document.addEventListener('mouseup', e => {
    if (!dragging) return;
    dragging = false;
    el.style.zIndex = 200;
    const trash = document.getElementById('trashZone');
    trash.classList.remove('hover');
    const tr = trash.getBoundingClientRect();
    if (e.clientX > tr.left && e.clientX < tr.right && e.clientY > tr.top && e.clientY < tr.bottom) {
      // Move to trash position, crumple, then drop in
      const trashCenter = trash.offsetLeft + trash.offsetWidth / 2;
      const trashTop = trash.offsetTop + trash.offsetHeight / 2;
      el.style.left = (trashCenter - 20) + 'px';
      el.style.top = (trashTop - 30) + 'px';
      el.classList.add('crumpling');
      el.addEventListener('animationend', () => {
        el.remove();
      }, { once: true });
      stickies = stickies.filter(st => st.id != s.id);
      saveStickies();
      return;
    }
    const st = stickies.find(st => st.id == s.id);
    if (st) { st.x = el.offsetLeft; st.y = el.offsetTop; saveStickies(); }
  });


  container.appendChild(el);
  return el;
}


// Render existing stickies on load
stickies.forEach(renderSticky);

// Audio Engine — mood-based
let audioCtx = null;
let currentMood = null;
let masterGain;
let moodCleanup = null;

function playDing() {
  ensureAudio();
  const now = audioCtx.currentTime;
  // Three-note chime: ascending bell tones
  [523.25, 659.25, 783.99].forEach((freq, i) => {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, now + i * 0.15);
    gain.gain.linearRampToValueAtTime(0.3, now + i * 0.15 + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.15 + 1.2);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now + i * 0.15);
    osc.stop(now + i * 0.15 + 1.2);
  });
}

function ensureAudio() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = 0.6;
    masterGain.connect(audioCtx.destination);
  } else {
    audioCtx.resume();
  }
}
// Mood system
function setMood(mood) {
  ensureAudio();
  if (moodCleanup) { moodCleanup(); moodCleanup = null; }

  const scene = document.getElementById('scene');
  scene.className = 'scene';
  document.querySelectorAll('.mood-btn').forEach(b => {
    b.className = 'mood-btn';
  });

  // Remove zzz from all creatures
  document.querySelectorAll('.creature .zzz').forEach(z => z.remove());

  if (mood === 'off' || mood === currentMood) {
    currentMood = null;
    // Wake creatures up
    creatures.forEach(c => { c.idleUntil = performance.now() + 500 + Math.random() * 1500; });
    audioCtx.suspend();
    return;
  }

  currentMood = mood;
  scene.classList.add('mood-' + mood);

  // Highlight active button
  const btns = document.querySelectorAll('.mood-btn');
  const idx = { sunny: 0, rain: 1, night: 2 }[mood];
  if (idx !== undefined) btns[idx].classList.add('active-' + mood);

  // Night: add zzz to creatures and stop them
  if (mood === 'night') {
    creatures.forEach(c => {
      c.state = 'idle';
      c.idleUntil = Infinity;
      const zzz = document.createElement('span');
      zzz.className = 'zzz';
      zzz.textContent = 'z';
      c.el.appendChild(zzz);
    });
  } else {
    // Wake creatures for non-night moods
    creatures.forEach(c => { c.idleUntil = performance.now() + 500 + Math.random() * 1500; });
  }

  // Start mood audio
  if (mood === 'rain') moodCleanup = startRainMood();
  else if (mood === 'night') moodCleanup = startNightMood();
  else if (mood === 'sunny') moodCleanup = startSunnyMood();
}

function setVolume(v) { if (masterGain) masterGain.gain.value = v / 100; }

// === RAIN MOOD — real rain via YouTube-quality filtered noise + drops ===
function startRainMood() {
  let active = true;
  const gain = audioCtx.createGain();
  gain.gain.value = 0.7;
  gain.connect(masterGain);

  // Steady rain bed — pink noise, bandpassed to sound like rain on roof
  const sr = audioCtx.sampleRate;
  const len = sr * 3;
  const buf = audioCtx.createBuffer(2, len, sr);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let b0=0,b1=0,b2=0,b3=0,b4=0,b5=0,b6=0;
    for (let i = 0; i < len; i++) {
      const w = Math.random()*2-1;
      b0=0.99886*b0+w*0.0555179; b1=0.99332*b1+w*0.0750759;
      b2=0.96900*b2+w*0.1538520; b3=0.86650*b3+w*0.3104856;
      b4=0.55000*b4+w*0.5329522; b5=-0.7616*b5-w*0.0168980;
      d[i]=(b0+b1+b2+b3+b4+b5+b6+w*0.5362)*0.08;
      b6=w*0.115926;
    }
  }
  const noise = audioCtx.createBufferSource();
  noise.buffer = buf; noise.loop = true;
  const bp = audioCtx.createBiquadFilter();
  bp.type = 'bandpass'; bp.frequency.value = 1000; bp.Q.value = 0.3;
  const lp = audioCtx.createBiquadFilter();
  lp.type = 'lowpass'; lp.frequency.value = 3000;
  noise.connect(bp); bp.connect(lp); lp.connect(gain);
  noise.start();

  // Occasional distinct drops on top
  function drop() {
    if (!active) return;
    const now = audioCtx.currentTime;
    const dur = 0.015 + Math.random() * 0.025;
    const samples = Math.ceil(sr * dur);
    const dbuf = audioCtx.createBuffer(1, samples, sr);
    const dd = dbuf.getChannelData(0);
    for (let i = 0; i < samples; i++) {
      const env = Math.exp(-(i/sr) * (150 + Math.random() * 200));
      dd[i] = (Math.random()*2-1) * env;
    }
    const src = audioCtx.createBufferSource(); src.buffer = dbuf;
    const f = audioCtx.createBiquadFilter();
    f.type = 'bandpass'; f.frequency.value = 1500 + Math.random()*3000; f.Q.value = 1+Math.random()*3;
    const g = audioCtx.createGain(); g.gain.value = 0.3 + Math.random()*0.4;
    const pan = audioCtx.createStereoPanner(); pan.pan.value = (Math.random()*2-1)*0.7;
    src.connect(f); f.connect(g); g.connect(pan); pan.connect(gain);
    src.start(now);
    setTimeout(drop, 100 + Math.random() * 600);
  }
  drop(); setTimeout(drop, 200); setTimeout(drop, 450);

  return () => { active = false; noise.stop(); gain.disconnect(); };
}

// === NIGHT MOOD — deep house beat, dark atmosphere ===
function startNightMood() {
  let active = true;
  const gain = audioCtx.createGain();
  gain.gain.value = 0.5;
  const comp = audioCtx.createDynamicsCompressor();
  comp.threshold.value = -10; comp.ratio.value = 4;
  gain.connect(comp); comp.connect(masterGain);

  const bpm = 120; const stepTime = 60/bpm/4;
  let step = 0, bar = 0;
  const chords = [[110,130.81,164.81,196],[87.31,110,130.81,164.81],[73.42,87.31,110,138.59],[82.41,98,123.47,155.56]];
  const hatPats = [[0,0,1,0,0,0,1,0,0,0,1,0,0,0,1,1],[0,1,1,0,0,1,1,0,0,1,1,0,0,1,1,0],[0,0,1,1,0,0,1,0,0,1,1,0,0,0,1,1],[0,1,0,1,0,1,1,0,0,1,0,1,0,1,1,1]];
  const kickPats = [[1,0,0,0,1,0,0,0,1,0,0,0,1,0,0,0],[1,0,0,0,1,0,0,0,1,0,0,1,1,0,0,0],[1,0,0,0,0,0,0,0,1,0,0,0,1,0,0,0],[1,0,0,0,1,0,1,0,1,0,0,0,1,0,0,0]];

  const interval = setInterval(() => {
    if (!active) return;
    const now = audioCtx.currentTime;
    const t = now + (step%2===1 ? 0.015 : 0);
    const hp = hatPats[bar%4]; const kp = kickPats[bar%4];

    if (kp[step]) {
      const k = audioCtx.createOscillator(); const kg = audioCtx.createGain();
      k.type='sine'; k.frequency.setValueAtTime(110,t); k.frequency.exponentialRampToValueAtTime(35,t+0.1);
      kg.gain.setValueAtTime(0.5+Math.random()*0.1,t); kg.gain.exponentialRampToValueAtTime(0.01,t+0.25);
      k.connect(kg); kg.connect(gain); k.start(t); k.stop(t+0.25);
    }
    if (hp[step]) {
      const dur=step%4===2?0.07:0.025;
      const hb=audioCtx.createBuffer(1,Math.ceil(audioCtx.sampleRate*dur),audioCtx.sampleRate);
      const hd=hb.getChannelData(0); for(let i=0;i<hd.length;i++) hd[i]=Math.random()*2-1;
      const hs=audioCtx.createBufferSource(); hs.buffer=hb;
      const hf=audioCtx.createBiquadFilter(); hf.type='highpass'; hf.frequency.value=8000+Math.random()*2000;
      const hg=audioCtx.createGain(); hg.gain.setValueAtTime(0.04+Math.random()*0.06,t); hg.gain.exponentialRampToValueAtTime(0.001,t+dur);
      hs.connect(hf); hf.connect(hg); hg.connect(gain); hs.start(t); hs.stop(t+dur);
    }
    if (step%16===0) {
      const ci=bar%4; const bf=chords[ci][0];
      const b=audioCtx.createOscillator(); const bg=audioCtx.createGain();
      b.type='triangle'; b.frequency.value=bf;
      const blp=audioCtx.createBiquadFilter(); blp.type='lowpass'; blp.frequency.value=180;
      bg.gain.setValueAtTime(0.2,t); bg.gain.exponentialRampToValueAtTime(0.01,t+stepTime*15);
      b.connect(blp); blp.connect(bg); bg.connect(gain); b.start(t); b.stop(t+stepTime*16);
    }
    if (step===0) {
      const ci=bar%4; const notes=chords[ci]; const cut=500+(bar%8)*60;
      notes.forEach((freq,ni) => {
        const o=audioCtx.createOscillator(); const og=audioCtx.createGain(); const of=audioCtx.createBiquadFilter();
        o.type='sawtooth'; o.frequency.value=freq*(1+(ni-1.5)*0.002);
        of.type='lowpass'; of.frequency.setValueAtTime(cut,t); of.frequency.linearRampToValueAtTime(cut*0.4,t+stepTime*14);
        og.gain.setValueAtTime(0,t); og.gain.linearRampToValueAtTime(0.025,t+stepTime*2);
        og.gain.setValueAtTime(0.025,t+stepTime*12); og.gain.linearRampToValueAtTime(0,t+stepTime*16);
        o.connect(of); of.connect(og); og.connect(gain); o.start(t); o.stop(t+stepTime*16+0.1);
      });
    }
    step++; if(step>=16){step=0;bar++;}
  }, stepTime * 1000);

  return () => { active = false; clearInterval(interval); gain.disconnect(); };
}

// === SUNNY MOOD — bright, upbeat, cheerful lofi ===
function startSunnyMood() {
  let active = true;
  const gain = audioCtx.createGain();
  gain.gain.value = 0.4;
  gain.connect(masterGain);

  const bpm = 95; const stepTime = 60/bpm/4;
  let step = 0, bar = 0;
  const chords = [[261.63,329.63,392,493.88],[220,277.18,329.63,415.30],[246.94,311.13,369.99,466.16],[293.66,369.99,440,554.37]];

  const interval = setInterval(() => {
    if (!active) return;
    const now = audioCtx.currentTime;

    // Soft kick on 1 and 3
    if (step%8===0) {
      const k=audioCtx.createOscillator(); const kg=audioCtx.createGain();
      k.type='sine'; k.frequency.setValueAtTime(80,now); k.frequency.exponentialRampToValueAtTime(40,now+0.08);
      kg.gain.setValueAtTime(0.3,now); kg.gain.exponentialRampToValueAtTime(0.01,now+0.15);
      k.connect(kg); kg.connect(gain); k.start(now); k.stop(now+0.15);
    }
    // Shaker on every 16th
    if (step%2===0) {
      const dur=0.02; const sb=audioCtx.createBuffer(1,Math.ceil(audioCtx.sampleRate*dur),audioCtx.sampleRate);
      const sd=sb.getChannelData(0); for(let i=0;i<sd.length;i++) sd[i]=Math.random()*2-1;
      const ss=audioCtx.createBufferSource(); ss.buffer=sb;
      const sf=audioCtx.createBiquadFilter(); sf.type='highpass'; sf.frequency.value=10000;
      const sg=audioCtx.createGain(); sg.gain.setValueAtTime(0.02+Math.random()*0.02,now); sg.gain.exponentialRampToValueAtTime(0.001,now+dur);
      ss.connect(sf); sf.connect(sg); sg.connect(gain); ss.start(now); ss.stop(now+dur);
    }
    // Bright keys
    if (step===0) {
      const ci=bar%4; const notes=chords[ci];
      notes.forEach(freq => {
        const o=audioCtx.createOscillator(); const og=audioCtx.createGain();
        o.type='sine'; o.frequency.value=freq;
        og.gain.setValueAtTime(0.04,now); og.gain.exponentialRampToValueAtTime(0.001,now+stepTime*12);
        o.connect(og); og.connect(gain); o.start(now); o.stop(now+stepTime*12);
      });
    }
    // Plucky melody note
    if ((step===4||step===10||step===14) && Math.random()>0.3) {
      const ci=bar%4; const note=chords[ci][Math.floor(Math.random()*4)]*2;
      const o=audioCtx.createOscillator(); const og=audioCtx.createGain();
      o.type='triangle'; o.frequency.value=note;
      og.gain.setValueAtTime(0.03,now); og.gain.exponentialRampToValueAtTime(0.001,now+0.15);
      o.connect(og); og.connect(gain); o.start(now); o.stop(now+0.15);
    }
    step++; if(step>=16){step=0;bar++;}
  }, stepTime * 1000);

  // Birds chirp occasionally
  function chirp() {
    if (!active) return;
    const now=audioCtx.currentTime;
    const o=audioCtx.createOscillator(); const og=audioCtx.createGain();
    o.type='sine';
    const baseF=2000+Math.random()*2000;
    o.frequency.setValueAtTime(baseF,now);
    o.frequency.linearRampToValueAtTime(baseF*1.3,now+0.05);
    o.frequency.linearRampToValueAtTime(baseF*0.9,now+0.1);
    og.gain.setValueAtTime(0.02,now); og.gain.exponentialRampToValueAtTime(0.001,now+0.12);
    o.connect(og); og.connect(gain); o.start(now); o.stop(now+0.12);
    setTimeout(chirp, 2000+Math.random()*5000);
  }
  setTimeout(chirp, 1000);

  return () => { active = false; clearInterval(interval); gain.disconnect(); };
}
