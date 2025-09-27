/**
 * notes.js — логика заметок с категориями, поиском, сортировкой, inline-редактированием.
 * Заметки хранятся в localStorage под ключом `notes_${user}` как массив объектов:
 * { id, text, category, createdAt, updatedAt }
 * Категории хранятся под `categories_${user}` (массив строк).
 * Сортировка хранится под `sortOrder_${user}` ("new" или "old").
 */

(function () {
  // utility
  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }
  function q(id) { return document.getElementById(id); }
  function formatDate(ts) {
    try { return new Date(ts).toLocaleString(); } catch(e){ return ''; }
  }

  // элемент refs
  const notesSection = q('notesSection');
  const lockedSection = q('lockedSection');
  const notesTitle = q('notesTitle');

  const noteInput = q('noteInput');
  const saveBtn = q('saveBtn');
  const notesList = q('notesList');
  const searchInput = q('searchInput');

  const categorySelect = q('categorySelect');
  const categoryInput = q('categoryInput');
  const addCategoryBtn = q('addCategoryBtn');
  const filterSelect = q('filterSelect');

  const sortNewBtn = q('sortNew');
  const sortOldBtn = q('sortOld');

  const clearAllBtn = q('clearAllBtn');
  const logoutBtn = q('logoutBtn');

  // текущий пользователь
  const user = localStorage.getItem('loggedInUser');

  if (!user) {
    lockedSection.style.display = 'block';
    notesSection.style.display = 'none';
    return;
  }

  notesTitle.textContent = `Ваши заметки, ${user} ✍️`;
  lockedSection.style.display = 'none';
  notesSection.style.display = 'block';

  // keys
  const NOTES_KEY = `notes_${user}`;
  const CATS_KEY = `categories_${user}`;
  const SORT_KEY = `sortOrder_${user}`;

  // state
  let notes = [];
  let categories = [];
  let sortOrder = localStorage.getItem(SORT_KEY) || 'new'; // 'new' | 'old'
  let editingId = null; // при inline-редактировании

  // --------- загрузка + миграция старых форматов ----------
  function loadCategories() {
    try {
      const raw = localStorage.getItem(CATS_KEY);
      categories = raw ? JSON.parse(raw) : null;
    } catch (e) {
      categories = null;
    }
    if (!categories || !Array.isArray(categories) || !categories.length) {
      categories = ['Без категории'];
      saveCategories();
    }
  }
  function saveCategories() {
    localStorage.setItem(CATS_KEY, JSON.stringify(categories));
  }

  function loadNotes() {
    // primary source
    let raw = localStorage.getItem(NOTES_KEY);
    if (!raw) {
      // попытка миграции: старый формат notes_<user> может быть не задан,
      // но могли быть сохранены простые массивы строк под тем же ключом или другой legacy ключ.
      // Также проверим глобальную старую переменную my_notes_v1 (если есть) и мигрируем.
      const legacy = localStorage.getItem('my_notes_v1');
      if (legacy) {
        try {
          const parsed = JSON.parse(legacy);
          if (Array.isArray(parsed)) {
            // преобразуем legacy-массив в структурированный массив
            notes = parsed.map(item => {
              if (typeof item === 'string') {
                return { id: uid(), text: item, category: 'Без категории', createdAt: Date.now(), updatedAt: Date.now() };
              } else if (item && item.title !== undefined) {
                // старый формат с {title, body, ...}
                const combined = (item.title ? item.title + '\n' : '') + (item.body || '');
                return { id: item.id || uid(), text: combined, category: 'Без категории', createdAt: item.createdAt || Date.now(), updatedAt: item.updatedAt || Date.now() };
              } else if (item && item.text) {
                return { id: item.id || uid(), text: item.text, category: item.category || 'Без категории', createdAt: item.createdAt || Date.now(), updatedAt: item.updatedAt || Date.now() };
              } else {
                return { id: uid(), text: String(item), category: 'Без категории', createdAt: Date.now(), updatedAt: Date.now() };
              }
            });
            saveNotes();
            return;
          }
        } catch (e) {
          // ignore
        }
      }
      // если нет и legacy — оставляем пустой список
      notes = [];
      return;
    }

    try {
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        notes = [];
        return;
      }
      // если элементы — строки (старый простой формат), мигрируем
      if (parsed.length && typeof parsed[0] === 'string') {
        notes = parsed.map(s => ({ id: uid(), text: s, category: 'Без категории', createdAt: Date.now(), updatedAt: Date.now() }));
        saveNotes(); // перезапишем в новом формате
      } else {
        // возможно уже структурированные объекты: убедимся, что есть нужные поля
        notes = parsed.map(item => {
          if (!item.id) item.id = uid();
          if (!item.text && (item.title || item.body)) item.text = ((item.title || '') + '\n' + (item.body || '')).trim();
          if (!item.category) item.category = 'Без категории';
          if (!item.createdAt) item.createdAt = Date.now();
          if (!item.updatedAt) item.updatedAt = item.createdAt;
          return item;
        });
        // сохранение на случай, если мы добавили id/поля
        saveNotes();
      }
    } catch (e) {
      console.error('Ошибка парсинга заметок:', e);
      notes = [];
    }
  }

  function saveNotes() {
    localStorage.setItem(NOTES_KEY, JSON.stringify(notes));
  }

  // --------- рендер категорий в селектах ----------
  function renderCategoryOptions() {
    // основной select для создания заметки
    categorySelect.innerHTML = '';
    categories.forEach(cat => {
      const o = document.createElement('option');
      o.value = cat;
      o.textContent = cat;
      categorySelect.appendChild(o);
    });

    // фильтр
    filterSelect.innerHTML = '';
    const allOpt = document.createElement('option');
    allOpt.value = 'Все';
    allOpt.textContent = 'Все категории';
    filterSelect.appendChild(allOpt);

    categories.forEach(cat => {
      const o = document.createElement('option');
      o.value = cat;
      o.textContent = cat;
      filterSelect.appendChild(o);
    });
  }

  // --------- рендер списка заметок ----------
  function renderNotes() {
    notesList.innerHTML = '';
    const searchQuery = (searchInput.value || '').toLowerCase().trim();
    const filter = filterSelect.value || 'Все';

    // display order
    let display = sortOrder === 'new' ? [...notes].slice().reverse() : [...notes];

    // фильтрация по категории
    if (filter !== 'Все') display = display.filter(n => n.category === filter);

    // поиск по тексту
    if (searchQuery) display = display.filter(n => n.text.toLowerCase().includes(searchQuery));

    if (!display.length) {
      const empty = document.createElement('div');
      empty.textContent = 'Заметок не найдено.';
      empty.style.color = '#6b7280';
      notesList.appendChild(empty);
      return;
    }

    display.forEach(note => {
      const li = document.createElement('li');

      const main = document.createElement('div');
      main.className = 'note-main';

      const top = document.createElement('div');
      top.className = 'note-top';

      const title = document.createElement('div');
      title.className = 'note-title';
      // отобразим первые 60 символов как заголовок, если есть переносы — используем первую строку
      const firstLine = note.text.split('\n')[0] || '';
      title.textContent = firstLine.length > 60 ? firstLine.slice(0,60) + '…' : (firstLine || 'Без заголовка');

      const rightTop = document.createElement('div');
      rightTop.style.display = 'flex';
      rightTop.style.gap = '8px';
      rightTop.style.alignItems = 'center';

      const badge = document.createElement('span');
      badge.className = 'badge';
      badge.textContent = note.category || 'Без категории';

      const date = document.createElement('div');
      date.className = 'note-date';
      date.textContent = formatDate(note.updatedAt || note.createdAt);

      rightTop.appendChild(badge);
      rightTop.appendChild(date);

      top.appendChild(title);
      top.appendChild(rightTop);

      const textDiv = document.createElement('div');
      textDiv.className = 'note-text';
      textDiv.textContent = note.text;

      main.appendChild(top);
      main.appendChild(textDiv);

      const actions = document.createElement('div');
      actions.className = 'note-actions';

      const editBtn = document.createElement('button');
      editBtn.className = 'small-btn';
      editBtn.textContent = '✏️';
      editBtn.title = 'Редактировать';
      editBtn.onclick = () => startEditInline(note.id);

      const delBtn = document.createElement('button');
      delBtn.className = 'small-btn';
      delBtn.textContent = '🗑';
      delBtn.title = 'Удалить';
      delBtn.onclick = () => deleteNote(note.id, li);

      actions.appendChild(editBtn);
      actions.appendChild(delBtn);

      li.appendChild(main);
      li.appendChild(actions);

      notesList.appendChild(li);
    });
  }

  // --------- операции: добавить, редактировать, удалить ----------
  function addNote(text, category) {
    const obj = {
      id: uid(),
      text: text,
      category: category || 'Без категории',
      createdAt: Date.now(),
      updatedAt: Date.now()
    };
    notes.push(obj);
    saveNotes();
    renderNotes();
  }

  function startEditInline(noteId) {
    // найдём li и заменим его содержимое редактором
    const index = notes.findIndex(n => n.id === noteId);
    if (index === -1) return;
    editingId = noteId;

    // создаём редактирование: textarea + select категорий + сохранить/отмена
    const targetLi = [...notesList.children].find(li => {
      // find li by note id matching text content - better find by matching title+date or using data-attr; 
      // safer: we will search notesList children by comparing innerText trimmed with note text start.
      return li.querySelector('.note-text') && li.querySelector('.note-text').textContent === notes[index].text;
    });

    // If not found (search/filter may change order) - re-render and return
    if (!targetLi) {
      renderNotes();
      return;
    }

    targetLi.innerHTML = ''; // очистим

    const editWrapper = document.createElement('div');
    editWrapper.style.display = 'flex';
    editWrapper.style.flexDirection = 'column';
    editWrapper.style.gap = '8px';
    editWrapper.style.flex = '1';

    const ta = document.createElement('textarea');
    ta.value = notes[index].text;
    ta.style.minHeight = '80px';
    ta.style.padding = '8px';
    ta.style.borderRadius = '6px';
    ta.style.border = '1px solid #e6e9f0';

    const select = document.createElement('select');
    categories.forEach(cat => {
      const o = document.createElement('option');
      o.value = cat;
      o.textContent = cat;
      if (cat === notes[index].category) o.selected = true;
      select.appendChild(o);
    });

    const buttonsRow = document.createElement('div');
    buttonsRow.style.display = 'flex';
    buttonsRow.style.gap = '8px';
    buttonsRow.style.justifyContent = 'flex-end';

    const saveBtnLocal = document.createElement('button');
    saveBtnLocal.className = 'small-btn';
    saveBtnLocal.textContent = '💾 Сохранить';
    saveBtnLocal.onclick = () => finishEdit(noteId, ta.value.trim(), select.value);

    const cancelBtnLocal = document.createElement('button');
    cancelBtnLocal.className = 'small-btn';
    cancelBtnLocal.textContent = '❌ Отмена';
    cancelBtnLocal.onclick = () => { editingId = null; renderNotes(); };

    buttonsRow.appendChild(saveBtnLocal);
    buttonsRow.appendChild(cancelBtnLocal);

    editWrapper.appendChild(ta);
    editWrapper.appendChild(select);
    editWrapper.appendChild(buttonsRow);

    targetLi.appendChild(editWrapper);
    ta.focus();
  }

  function finishEdit(noteId, newText, newCategory) {
    if (!newText) return alert('Текст заметки не должен быть пустым.');
    const idx = notes.findIndex(n => n.id === noteId);
    if (idx === -1) return;
    notes[idx].text = newText;
    notes[idx].category = newCategory || 'Без категории';
    notes[idx].updatedAt = Date.now();
    saveNotes();
    editingId = null;
    renderNotes();
  }

  function deleteNote(noteId, element) {
    if (!confirm('Удалить эту заметку?')) return;
    // анимация
    if (element) {
      element.style.transition = 'opacity 0.25s';
      element.style.opacity = '0';
      setTimeout(() => {
        notes = notes.filter(n => n.id !== noteId);
        saveNotes();
        renderNotes();
      }, 250);
    } else {
      notes = notes.filter(n => n.id !== noteId);
      saveNotes();
      renderNotes();
    }
  }

  function clearAll() {
    if (!confirm('Удалить все заметки? Это действие нельзя отменить.')) return;
    notes = [];
    saveNotes();
    renderNotes();
  }

  // --------- категории ----------
  function addCategory(name) {
    const n = (name || '').trim();
    if (!n) return alert('Напишите имя категории');
    if (categories.includes(n)) {
      alert('Такая категория уже есть');
      return;
    }
    categories.push(n);
    saveCategories();
    renderCategoryOptions();
  }

  // --------- сортировка ----------
  function setSortOrder(order) {
    sortOrder = order === 'old' ? 'old' : 'new';
    localStorage.setItem(SORT_KEY, sortOrder);
    // при смене сортировки перерисуем (включая порядок)
    renderNotes();
  }

  // --------- событийные привязки ----------
  // загрузка начальных данных
  loadCategories();
  loadNotes();
  renderCategoryOptions();
  renderNotes();

  // добавление новой заметки
  saveBtn.addEventListener('click', () => {
    const text = noteInput.value.trim();
    const category = categorySelect.value || 'Без категории';
    if (!text) return alert('Напишите текст заметки');
    addNote(text, category);
    noteInput.value = '';
  });

  // добавление категории
  addCategoryBtn.addEventListener('click', () => {
    addCategory(categoryInput.value);
    categoryInput.value = '';
  });
  categoryInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); addCategory(categoryInput.value); categoryInput.value = ''; }
  });

  // фильтр / поиск / сорт
  filterSelect.addEventListener('change', renderNotes);
  searchInput.addEventListener('input', renderNotes);

  sortNewBtn.addEventListener('click', () => setSortOrder('new'));
  sortOldBtn.addEventListener('click', () => setSortOrder('old'));

  // удалить все
  clearAllBtn.addEventListener('click', clearAll);

  // выход
  logoutBtn.addEventListener('click', () => {
    localStorage.removeItem('loggedInUser');
    // можно при желании сохранять sortOrder / categories — оставляем их
    window.location.href = 'login.html';
  });

})();
