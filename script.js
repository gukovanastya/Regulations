// =========================================================
// 1. ЧЕК-ЛИСТЫ С СОХРАНЕНИЕМ В LOCALSTORAGE
// =========================================================
document.querySelectorAll('.checklist-box').forEach(box => {
  const listId = box.dataset.checklist;
  const checkboxes = box.querySelectorAll('input[type="checkbox"]');
  const saved = JSON.parse(localStorage.getItem('mm_reg_' + listId) || '[]');

  checkboxes.forEach((cb, idx) => {
    if (saved[idx]) {
      cb.checked = true;
      cb.closest('.check-item').classList.add('checked');
    }
    cb.addEventListener('change', () => {
      cb.closest('.check-item').classList.toggle('checked', cb.checked);
      saveChecklist(box, listId);
      updateProgress(box);
    });
  });

  updateProgress(box);
});

function saveChecklist(box, listId) {
  const states = Array.from(box.querySelectorAll('input[type="checkbox"]')).map(cb => cb.checked);
  localStorage.setItem('mm_reg_' + listId, JSON.stringify(states));
}

function updateProgress(box) {
  const checkboxes = box.querySelectorAll('input[type="checkbox"]');
  const checkedCount = Array.from(checkboxes).filter(cb => cb.checked).length;
  const total = checkboxes.length;
  const pct = total ? Math.round((checkedCount / total) * 100) : 0;
  box.querySelector('.progress-fill').style.width = pct + '%';
  box.querySelector('.progress-text').textContent = `${checkedCount}/${total}`;
}

function resetAllChecklists() {
  document.querySelectorAll('.checklist-box').forEach(box => {
    const listId = box.dataset.checklist;
    localStorage.removeItem('mm_reg_' + listId);
    box.querySelectorAll('input[type="checkbox"]').forEach(cb => {
      cb.checked = false;
      cb.closest('.check-item').classList.remove('checked');
    });
    updateProgress(box);
  });
  showToast('Все чек-листы сброшены');
}

// =========================================================
// 2. ЖИВОЙ ПОИСК И НАВИГАЦИЯ
// =========================================================
function handleSearch(query) {
  const q = query.trim().toLowerCase();
  const sections = document.querySelectorAll('.section-card');

  sections.forEach(sec => {
    const text = sec.innerText.toLowerCase();
    sec.style.display = (!q || text.includes(q)) ? '' : 'none';
  });
}

const navLinks = document.querySelectorAll('.nav-item a');
const sectionCards = document.querySelectorAll('.section-card');

window.addEventListener('scroll', () => {
  let current = '';
  sectionCards.forEach(sec => {
    const top = sec.offsetTop - 90;
    if (window.scrollY >= top) {
      current = sec.getAttribute('id');
    }
  });

  navLinks.forEach(link => {
    link.classList.remove('active');
    if (link.getAttribute('href') === '#' + current) {
      link.classList.add('active');
    }
  });
});

// =========================================================
// 3. УТИЛИТЫ
// =========================================================
function copyText(text) {
  navigator.clipboard.writeText(text).then(() => {
    showToast('Скопировано в буфер обмена');
  });
}

function showToast(msg) {
  const toast = document.getElementById('toast');
  toast.textContent = msg;
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), 2500);
}

function openModal(id) {
  document.getElementById(id).classList.add('open');
}

function closeModal(id) {
  document.getElementById(id).classList.remove('open');
}

function closeModalOnBackdrop(e, id) {
  if (e.target.id === id) closeModal(id);
}

function toggleSidebar() {
  document.getElementById('sidebar').classList.toggle('open');
}

navLinks.forEach(link => {
  link.addEventListener('click', () => {
    if (window.innerWidth <= 900) {
      document.getElementById('sidebar').classList.remove('open');
    }
  });
});

// =========================================================
// 4. РЕЖИМ РЕЦЕНЗИРОВАНИЯ (ПОДСВЕТКА И НАВИГАЦИЯ ПО ЦИТАТАМ)
// =========================================================
const COMMENTS_STORAGE_KEY = 'mm_reglament_comments_v3_1';
const AUTHOR_STORAGE_KEY = 'mm_reglament_author';

let commentsData = window.EMBEDDED_COMMENTS || JSON.parse(localStorage.getItem(COMMENTS_STORAGE_KEY) || '[]');
let pendingSelection = null;
let selectionTimer = null;

function initReviewSystem() {
  const floatBtn = document.createElement('button');
  floatBtn.id = 'floatingCommentBtn';
  floatBtn.className = 'floating-comment-btn';
  floatBtn.innerHTML = '💬 Комментировать';
  document.body.appendChild(floatBtn);

  const drawerToggle = document.createElement('button');
  drawerToggle.id = 'commentsDrawerToggle';
  drawerToggle.className = 'comments-drawer-toggle';
  drawerToggle.onclick = toggleCommentsDrawer;
  document.body.appendChild(drawerToggle);

  const drawer = document.createElement('aside');
  drawer.id = 'commentsDrawer';
  drawer.className = 'comments-drawer';
  drawer.innerHTML = `
    <div class="drawer-header">
      <div>
        <div style="font-weight: 700; font-size: 15px;">💬 Комментарии к регламенту</div>
        <div style="font-size: 12px; color: var(--text-muted);">Нажмите на комментарий, чтобы перейти к выделенному месту</div>
      </div>
      <button class="btn" onclick="toggleCommentsDrawer()">✕</button>
    </div>

    <div style="padding: 10px 20px; border-bottom: 1px solid var(--border); background: #fff;">
      <button class="btn btn-primary" style="width: 100%;" onclick="commentCurrentSelection()">+ Комментировать выделенный текст</button>
    </div>

    <div id="newCommentForm" class="new-comment-form" style="display: none;">
      <div class="quote-preview" id="selectedQuotePreview"></div>
      <input type="text" id="commentAuthorInput" class="drawer-input" placeholder="Ваше имя и фамилия (например, Настя С.)">
      <textarea id="commentTextInput" class="drawer-textarea" rows="3" placeholder="Напишите предложение или комментарий..."></textarea>
      <div style="display: flex; gap: 8px; justify-content: flex-end; margin-top: 8px;">
        <button class="btn" onclick="cancelNewComment()">Отмена</button>
        <button class="btn btn-primary" onclick="saveNewComment()">Добавить</button>
      </div>
    </div>

    <div class="drawer-actions">
      <button class="btn" style="flex: 1;" onclick="exportCommentsText()">📋 Скопировать правки</button>
      <button class="btn" style="flex: 1;" onclick="downloadHtmlWithComments()" title="Скачать HTML-файл с вшитыми комментариями">💾 Скачать файл</button>
    </div>

    <div id="commentsList" class="comments-list"></div>
  `;
  document.body.appendChild(drawer);

  const savedAuthor = localStorage.getItem(AUTHOR_STORAGE_KEY);
  if (savedAuthor) {
    document.getElementById('commentAuthorInput').value = savedAuthor;
  }

  document.addEventListener('selectionchange', () => {
    clearTimeout(selectionTimer);
    selectionTimer = setTimeout(handleTextSelection, 150);
  });

  floatBtn.addEventListener('mousedown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    openNewCommentForm();
  });

  // Восстанавливаем подсветку всех сохраненных комментариев на странице
  rebuildAllHighlights();
  renderComments();
}

function captureSelection() {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return null;

  const text = sel.toString().trim();
  if (text.length < 2) return null;

  const range = sel.getRangeAt(0);
  const container = range.commonAncestorContainer.nodeType === 1
    ? range.commonAncestorContainer
    : range.commonAncestorContainer.parentElement;

  const section = container.closest('.section-card');
  if (!section) return null;

  return {
    quote: text,
    sectionId: section.id,
    sectionTitle: section.querySelector('.section-title')?.innerText || 'Общий раздел',
    rect: range.getBoundingClientRect()
  };
}

function handleTextSelection() {
  const floatBtn = document.getElementById('floatingCommentBtn');
  const captured = captureSelection();

  if (!captured) {
    floatBtn.style.display = 'none';
    return;
  }

  pendingSelection = captured;
  floatBtn.style.display = 'inline-flex';
  floatBtn.style.top = `${Math.max(10, window.scrollY + captured.rect.top - 44)}px`;
  floatBtn.style.left = `${Math.max(16, window.scrollX + captured.rect.left + captured.rect.width / 2 - 75)}px`;
}

function commentCurrentSelection() {
  const captured = captureSelection() || pendingSelection;
  if (!captured) {
    showToast('Сначала выделите мышкой любой фрагмент текста в регламенте');
    return;
  }
  pendingSelection = captured;
  openNewCommentForm();
}

function openNewCommentForm() {
  if (!pendingSelection) return;
  document.getElementById('floatingCommentBtn').style.display = 'none';

  const drawer = document.getElementById('commentsDrawer');
  drawer.classList.add('open');

  const form = document.getElementById('newCommentForm');
  form.style.display = 'block';
  document.getElementById('selectedQuotePreview').textContent = `«${pendingSelection.quote}»`;
  document.getElementById('commentTextInput').value = '';
  document.getElementById('commentTextInput').focus();
}

function cancelNewComment() {
  document.getElementById('newCommentForm').style.display = 'none';
  pendingSelection = null;
  window.getSelection().removeAllRanges();
}

function saveNewComment() {
  if (!pendingSelection) return;
  const author = document.getElementById('commentAuthorInput').value.trim() || 'Коллега';
  const text = document.getElementById('commentTextInput').value.trim();

  if (!text) {
    showToast('Введите текст комментария');
    return;
  }

  localStorage.setItem(AUTHOR_STORAGE_KEY, author);

  const commentObj = {
    id: 'cmt_' + Date.now(),
    author: author,
    text: text,
    quote: pendingSelection.quote,
    sectionId: pendingSelection.sectionId,
    sectionTitle: pendingSelection.sectionTitle,
    date: new Date().toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
  };

  commentsData.unshift(commentObj);
  persistComments();
  rebuildAllHighlights();
  cancelNewComment();
  renderComments();
  showToast('Комментарий добавлен');
}

// =========================================================
// УМНАЯ ПОДСВЕТКА ЛЮБОГО ВЫДЕЛЕННОГО ТЕКСТА (ДАЖЕ С <strong> И ПЕРЕНОСАМИ)
// =========================================================
function clearAllHighlights() {
  document.querySelectorAll('mark.review-highlight').forEach(mark => {
    const parent = mark.parentNode;
    while (mark.firstChild) {
      parent.insertBefore(mark.firstChild, mark);
    }
    parent.removeChild(mark);
    parent.normalize();
  });
}

function rebuildAllHighlights() {
  clearAllHighlights();
  // Подсвечиваем в хронологическом порядке создания
  commentsData.slice().reverse().forEach(c => {
    applyHighlightToSection(c.sectionId, c.quote, c.id);
  });
}

function applyHighlightToSection(sectionId, quote, commentId) {
  const section = document.getElementById(sectionId);
  if (!section || !quote) return;

  // Собираем карту текстовых узлов внутри раздела (игнорируя UI-элементы вроде прогресс-баров)
  const walker = document.createTreeWalker(section, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
      if (node.parentElement.closest('.section-tag, .progress-wrap')) return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT;
    }
  });

  const nodes = [];
  let currentNode;
  while ((currentNode = walker.nextNode())) {
    nodes.push(currentNode);
  }

  // Строим нормализованную строку текста раздела с привязкой каждого символа к исходному текстовому узлу
  let normalizedText = '';
  const charMap = [];
  let prevWasSpace = true;

  nodes.forEach(node => {
    const raw = node.nodeValue;
    for (let i = 0; i < raw.length; i++) {
      const ch = raw[i];
      if (/\s/.test(ch)) {
        if (!prevWasSpace) {
          normalizedText += ' ';
          charMap.push({ node, offset: i });
          prevWasSpace = true;
        }
      } else {
        normalizedText += ch;
        charMap.push({ node, offset: i });
        prevWasSpace = false;
      }
    }
    if (!prevWasSpace) {
      normalizedText += ' ';
      charMap.push({ node, offset: raw.length });
      prevWasSpace = true;
    }
  });

  const normalizedQuote = quote.replace(/\s+/g, ' ').trim();
  const matchIdx = normalizedText.indexOf(normalizedQuote);
  if (matchIdx === -1) return;

  const endIdx = matchIdx + normalizedQuote.length - 1;
  if (!charMap[matchIdx] || !charMap[endIdx]) return;

  // Группируем совпавшие символы по текстовым узлам и оборачиваем каждый кусок в <mark>
  const segments = new Map();
  for (let k = matchIdx; k <= endIdx; k++) {
    const entry = charMap[k];
    if (!entry || entry.offset >= entry.node.nodeValue.length) continue;
    if (!segments.has(entry.node)) {
      segments.set(entry.node, { start: entry.offset, end: entry.offset + 1 });
    } else {
      segments.get(entry.node).end = entry.offset + 1;
    }
  }

  segments.forEach((span, textNode) => {
    try {
      const r = document.createRange();
      r.setStart(textNode, span.start);
      r.setEnd(textNode, span.end);

      const mark = document.createElement('mark');
      mark.className = 'review-highlight';
      mark.dataset.commentId = commentId;
      mark.title = 'Нажмите, чтобы открыть комментарий';
      mark.onclick = (e) => {
        e.stopPropagation();
        focusComment(commentId);
      };
      r.surroundContents(mark);
    } catch (e) {
      // Безопасный пропуск на случай нестандартного узла
    }
  });
}

// =========================================================
// ПЕРЕХОД К ВЫДЕЛЕННОМУ МЕСТУ И КАРТОЧКЕ КОММЕНТАРИЯ
// =========================================================
function focusComment(commentId) {
  const drawer = document.getElementById('commentsDrawer');
  drawer.classList.add('open');

  // Подсвечиваем карточку в боковой панели
  const card = document.getElementById('card_' + commentId);
  if (card) {
    card.scrollIntoView({ behavior: 'smooth', block: 'center' });
    card.classList.add('pulse');
    setTimeout(() => card.classList.remove('pulse'), 1600);
  }

  // Также плавно прокручиваем сам документ к подсвеченному месту
  jumpToCommentTarget(commentId, null);
}

function jumpToCommentTarget(commentId, fallbackSectionId) {
  const marks = document.querySelectorAll(`mark.review-highlight[data-comment-id="${commentId}"]`);
  if (marks.length > 0) {
    marks[0].scrollIntoView({ behavior: 'smooth', block: 'center' });
    marks.forEach(m => {
      m.classList.add('active-flash');
      setTimeout(() => m.classList.remove('active-flash'), 1800);
    });
  } else if (fallbackSectionId) {
    const sec = document.getElementById(fallbackSectionId);
    if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

function deleteComment(id) {
  commentsData = commentsData.filter(c => c.id !== id);
  persistComments();
  rebuildAllHighlights();
  renderComments();
  showToast('Комментарий удален');
}

function persistComments() {
  localStorage.setItem(COMMENTS_STORAGE_KEY, JSON.stringify(commentsData));
}

function renderComments() {
  const list = document.getElementById('commentsList');
  const toggleBtn = document.getElementById('commentsDrawerToggle');
  toggleBtn.innerHTML = `💬 Комментарии (${commentsData.length})`;

  if (commentsData.length === 0) {
    list.innerHTML = `
      <div style="text-align: center; padding: 28px 16px; color: var(--text-muted); font-size: 13px;">
        Пока нет комментариев.<br><br>
        Выделите мышкой любой фрагмент текста в регламенте — появится кнопка <strong>«💬 Комментировать»</strong>.
      </div>
    `;
    return;
  }

  list.innerHTML = commentsData.map(c => `
    <div class="comment-card" id="card_${c.id}" onclick="jumpToCommentTarget('${c.id}', '${c.sectionId}')" style="cursor: pointer;" title="Нажмите, чтобы перейти к этому фрагменту в тексте">
      <div class="comment-card-top">
        <span class="comment-author">👤 ${escapeHtml(c.author)}</span>
        <span class="comment-date">${c.date} <button class="comment-del" onclick="event.stopPropagation(); deleteComment('${c.id}')" title="Удалить">✕</button></span>
      </div>
      <div class="comment-section-badge">📍 ${escapeHtml(c.sectionTitle)}</div>
      <div class="comment-quote">«${escapeHtml(c.quote)}»</div>
      <div class="comment-body">${escapeHtml(c.text)}</div>
    </div>
  `).join('');
}

function toggleCommentsDrawer() {
  document.getElementById('commentsDrawer').classList.toggle('open');
}

function exportCommentsText() {
  if (commentsData.length === 0) {
    showToast('Нет комментариев для копирования');
    return;
  }

  const lines = ['📝 ПРАВКИ К РЕГЛАМЕНТУ MOBILE DEPARTMENT (v3.1)', ''];
  commentsData.slice().reverse().forEach((c, idx) => {
    lines.push(`${idx + 1}. [${c.sectionTitle}] — ${c.author} (${c.date})`);
    lines.push(`   Фрагмент: «${c.quote}»`);
    lines.push(`   Комментарий: ${c.text}`);
    lines.push('');
  });

  navigator.clipboard.writeText(lines.join('\n')).then(() => {
    showToast(`Скопировано комментариев: ${commentsData.length}. Вставьте их в чат!`);
  });
}

function downloadHtmlWithComments() {
  if (commentsData.length === 0) {
    showToast('Сначала добавьте хотя бы один комментарий');
    return;
  }

  const author = (localStorage.getItem(AUTHOR_STORAGE_KEY) || 'review').replace(/[^a-zA-Zа-яА-Я0-9_-]/g, '_');
  const cloneDoc = document.documentElement.cloneNode(true);

  ['floatingCommentBtn', 'commentsDrawerToggle', 'commentsDrawer'].forEach(id => {
    const el = cloneDoc.querySelector('#' + id);
    if (el) el.remove();
  });

  // Очищаем временные теги <mark> в клоне — скрипт сам восстановит их из EMBEDDED_COMMENTS при открытии
  cloneDoc.querySelectorAll('mark.review-highlight').forEach(mark => {
    const parent = mark.parentNode;
    while (mark.firstChild) parent.insertBefore(mark.firstChild, mark);
    parent.removeChild(mark);
  });

  const oldEmbed = cloneDoc.querySelector('#embeddedCommentsScript');
  if (oldEmbed) oldEmbed.remove();

  const embedScript = document.createElement('script');
  embedScript.id = 'embeddedCommentsScript';
  embedScript.textContent = `window.EMBEDDED_COMMENTS = ${JSON.stringify(commentsData)};`;
  cloneDoc.querySelector('head').appendChild(embedScript);

  const htmlString = '<!DOCTYPE html>\n' + cloneDoc.outerHTML;
  const blob = new Blob([htmlString], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  const a = document.createElement('a');
  a.href = url;
  a.download = `Reglament_Mobile_v3.1_comments_${author}.html`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('Файл с комментариями скачан');
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

document.addEventListener('DOMContentLoaded', initReviewSystem);