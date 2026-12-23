/* TNhan Garden v1 - Ứng dụng điều phối giao diện chính (App Orchestrator) */
(function (window) {
  'use strict';

  // Biến trạng thái UI
  let currentCategory = 'Tất cả';
  let activeSearchQuery = '';
  let activeTagFilter = '';
  let sortMode = 'newest';
  let lastRenderedNotes = [];
  let pendingUndo = null; // { note, index, token } chờ Hoàn tác xóa thẻ
  const placeholderValues = {}; // key: `${noteId}:${VAR}` -> giá trị nhập tạm trong phiên
  const USAGE_KEY = 'tnhan_garden_v1_usage';
  let isSelectionMode = false; // Chế độ Chọn nhiều (chỉ Admin)
  const selectedNoteIds = new Set(); // id các thẻ đang chọn

  // Khởi tạo các phần tử DOM chính
  let categoryFilterListEl;
  let notesGridEl;
  let emptyStateEl;
  let statusInfoEl;
  let statusFilterBadgeWrapEl;
  let sortSelectEl;
  let sidebarSearchInput;
  let sidebarSearchClear;
  let toastContainerEl;

  // Dialogs
  let noteDialog;
  let backupDialog;
  let guideDialog;
  let confirmDialog;

  // Các nút bấm Header
  let btnHeaderSearch;
  let btnHeaderAdd;
  let btnHeaderBackup;
  let btnHeaderGuide;
  let btnToggleFontsize;
  let btnToggleTheme;
  let iconThemeMoon;
  let iconThemeSun;
  let fontsizeLabel;

  // Form Thêm / Sửa
  let noteForm;
  let formNoteId;
  let formNoteTitle;
  let formNoteCategory;
  let formNoteContent;
  let formNoteCode;
  let formNoteTags;
  let formNotePinned;
  let formNoteUrl;
  let noteDialogTitle;

  // Backup Elements
  let btnExportJson;
  let btnExportMd;
  let btnExportRepo;
  let btnCheckRepo;
  let repoExcludePrivate;
  let btnTriggerImport;
  let inputImportFile;
  let btnRestoreDefaults;
  let btnSyncDefaults;
  let exportPassword;
  let importPassword;
  let importPasswordGroup;

  // Bulk Actions (Chọn nhiều - chỉ Admin)
  let btnBulkToggle;
  let bulkBarEl;
  let bulkCountEl;
  let btnBulkAll;
  let bulkCategoryEl;
  let btnBulkPin;
  let btnBulkDelete;

  // Confirm Dialog Elements
  let confirmDialogTitle;
  let confirmDialogMessage;
  let btnConfirmCancel;
  let btnConfirmOk;
  let confirmCallback = null;

  // Chế độ Admin / Khách — mật khẩu CỐ ĐỊNH cho mọi trình duyệt/profile.
  // FIXED_ADMIN_HASH dạng "salt:hashSHA256" (hash của chuỗi "salt:mật-khẩu").
  // Đổi mật khẩu: chạy lệnh Node sau rồi dán kết quả vào đây —
  //   node -e "const c=require('crypto');const s=c.randomBytes(16).toString('hex');console.log(s+':'+c.createHash('sha256').update(s+':MAT_KHAU_MOI').digest('hex'))"
  const FIXED_ADMIN_HASH = 'a7f767d77664ead29996d1a21de04325:99fbf70c826aa9bbaae81b684f95749b99a031c5899ac7bf9cc46bf72008e262';
  const ADMIN_SESSION_KEY = 'tnhan_garden_v1_admin_session';
  const LEGACY_ADMIN_HASH_KEY = 'tnhan_garden_v1_admin_hash'; // key cũ, chỉ dọn 1 lần
  let isAdminMode = false;
  let isAuthSubmitting = false; // chống handleAuthSubmit chạy chồng khi giữ Enter
  let lastAdminLoginAt = 0;     // mốc đăng nhập gần nhất — chặn Enter/click "ma" đăng xuất ngay

  // Nút & Dialog Admin
  let btnHeaderAuth;
  let btnHeaderCategories;
  let authButtonLabel;
  let authDialog;
  let authDialogTitle;
  let authDialogNote;
  let authPassword;
  let authPasswordConfirm;
  let authConfirmGroup;
  let btnAuthCancel;
  let btnAuthSubmit;
  let categoryDialog;
  let newCategoryName;
  let btnAddCategory;
  let categoryListEl;
  let btnDoneCategories;

  /* ==========================================================================
     Theo dõi mức độ dùng (Sao chép) - tách riêng khỏi dữ liệu thẻ
     ========================================================================== */
  function getUsageMap() {
    try {
      const raw = localStorage.getItem(USAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (err) {
      return {};
    }
  }

  function recordUsage(noteId) {
    if (!noteId) return;
    try {
      const map = getUsageMap();
      const cur = map[noteId] || { useCount: 0, lastUsedAt: 0 };
      cur.useCount = (cur.useCount || 0) + 1;
      cur.lastUsedAt = Date.now();
      map[noteId] = cur;
      localStorage.setItem(USAGE_KEY, JSON.stringify(map));
    } catch (err) {
      // localStorage đầy/lỗi -> bỏ qua, không ảnh hưởng tính năng chính
    }
  }

  function getFrequentNotes() {
    const usage = getUsageMap();
    return window.GardenStore.getAll()
      .filter((n) => usage[n.id] && usage[n.id].useCount > 0)
      .sort((a, b) => {
        const ua = usage[a.id];
        const ub = usage[b.id];
        return (ub.useCount - ua.useCount) || (ub.lastUsedAt - ua.lastUsedAt);
      });
  }

  /* ==========================================================================
     Toast có nút hành động (Hoàn tác xóa thẻ)
     ========================================================================== */
  function showToastAction(message, actionLabel, onAction, duration = 6000) {
    if (!toastContainerEl) return;

    const toast = document.createElement('div');
    toast.className = 'toast toast-action-wrap';

    const textSpan = document.createElement('span');
    textSpan.textContent = message;

    const actionBtn = document.createElement('button');
    actionBtn.type = 'button';
    actionBtn.className = 'toast-action';
    actionBtn.textContent = actionLabel;

    let dismissed = false;
    const dismiss = () => {
      if (dismissed) return;
      dismissed = true;
      toast.classList.remove('show');
      setTimeout(() => {
        if (toast.parentNode) toast.parentNode.removeChild(toast);
      }, 250);
    };

    actionBtn.addEventListener('click', () => {
      dismiss();
      if (typeof onAction === 'function') onAction();
    });

    toast.appendChild(textSpan);
    toast.appendChild(actionBtn);
    toastContainerEl.appendChild(toast);

    requestAnimationFrame(() => {
      toast.classList.add('show');
    });

    setTimeout(dismiss, duration);
  }

  /* ==========================================================================
     Biến số động {{BIEN}} trong khối lệnh
     ========================================================================== */
  const PLACEHOLDER_RE = /\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g;

  function extractPlaceholders(code) {
    if (!code || typeof code !== 'string') return [];
    const found = new Set();
    let m;
    PLACEHOLDER_RE.lastIndex = 0;
    while ((m = PLACEHOLDER_RE.exec(code)) !== null) {
      found.add(m[1]);
    }
    return Array.from(found);
  }

  function resolveCodePlaceholders(code, noteId) {
    if (!code) return '';
    return code.replace(/\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g, (full, varName) => {
      const val = placeholderValues[`${noteId}:${varName}`];
      return val && val.trim() ? val.trim() : full;
    });
  }

  /* ==========================================================================
     Hệ thống thông báo Toast nổi
     ========================================================================== */
  function showToast(message, type = 'normal', duration = 2500) {
    if (!toastContainerEl) return;

    const toast = document.createElement('div');
    toast.className = 'toast';
    if (type === 'success') {
      toast.classList.add('toast-success');
    } else if (type === 'error') {
      toast.classList.add('toast-error');
    }
    toast.textContent = message;

    toastContainerEl.appendChild(toast);

    // Kích hoạt animation hiện
    requestAnimationFrame(() => {
      toast.classList.add('show');
    });

    setTimeout(() => {
      toast.classList.remove('show');
      setTimeout(() => {
        if (toast.parentNode) {
          toast.parentNode.removeChild(toast);
        }
      }, 250);
    }, duration);
  }

  /* ==========================================================================
     Hộp thoại xác nhận an toàn (In-App Confirm Dialog)
     ========================================================================== */
  function showConfirm({ title, message, okText, isDanger = true, onConfirm }) {
    if (!confirmDialog) return;

    confirmDialogTitle.textContent = title || 'Xác nhận thao tác';
    confirmDialogMessage.textContent = message || 'Bạn có chắc chắn muốn thực hiện hành động này?';
    btnConfirmOk.textContent = okText || 'Đồng ý';

    if (isDanger) {
      btnConfirmOk.className = 'btn-danger';
    } else {
      btnConfirmOk.className = 'btn-primary';
    }

    confirmCallback = onConfirm;

    if (typeof confirmDialog.showModal === 'function') {
      if (!confirmDialog.open) {
        confirmDialog.showModal();
      }
    } else {
      confirmDialog.setAttribute('open', '');
    }
  }

  function closeConfirm() {
    if (!confirmDialog) return;
    confirmCallback = null;
    if (typeof confirmDialog.close === 'function') {
      if (confirmDialog.open) {
        confirmDialog.close();
      }
    } else {
      confirmDialog.removeAttribute('open');
    }
  }

  /* ==========================================================================
     Quản lý Giao diện Sáng / Tối (Theme) & Cỡ chữ (Font Size)
     ========================================================================== */
  function initTheme() {
    const savedTheme = localStorage.getItem(window.GardenHelper.THEME_KEY);
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;

    if (savedTheme === 'light') {
      setTheme('light');
    } else if (savedTheme === 'dark') {
      setTheme('dark');
    } else {
      // Theo mặc định hệ thống
      setTheme(prefersDark ? 'dark' : 'light', false);
    }
  }

  function setTheme(theme, save = true) {
    const root = document.documentElement;
    if (theme === 'light') {
      root.classList.add('theme-light');
      root.classList.remove('theme-dark');
      iconThemeMoon.classList.add('hidden-file-input');
      iconThemeSun.classList.remove('hidden-file-input');
    } else {
      root.classList.add('theme-dark');
      root.classList.remove('theme-light');
      iconThemeMoon.classList.remove('hidden-file-input');
      iconThemeSun.classList.add('hidden-file-input');
    }

    if (save) {
      localStorage.setItem(window.GardenHelper.THEME_KEY, theme);
    }
  }

  function toggleTheme() {
    const root = document.documentElement;
    const isLight = root.classList.contains('theme-light');
    setTheme(isLight ? 'dark' : 'light', true);
    showToast(isLight ? 'Đã chuyển sang giao diện Tối' : 'Đã chuyển sang giao diện Sáng');
  }

  function initFontSize() {
    const savedFontSize = localStorage.getItem(window.GardenHelper.FONT_SIZE_KEY);
    if (savedFontSize === 'large') {
      document.documentElement.classList.add('font-large');
      fontsizeLabel.textContent = 'A+';
    } else {
      document.documentElement.classList.remove('font-large');
      fontsizeLabel.textContent = 'A';
    }
  }

  function toggleFontSize() {
    const root = document.documentElement;
    const isLarge = root.classList.contains('font-large');
    if (isLarge) {
      root.classList.remove('font-large');
      localStorage.setItem(window.GardenHelper.FONT_SIZE_KEY, 'normal');
      fontsizeLabel.textContent = 'A';
      showToast('Cỡ chữ chuẩn (A)');
    } else {
      root.classList.add('font-large');
      localStorage.setItem(window.GardenHelper.FONT_SIZE_KEY, 'large');
      fontsizeLabel.textContent = 'A+';
      showToast('Cỡ chữ lớn (A+)');
    }
  }

  /* ==========================================================================
     Bộ lọc từ khóa thống nhất (sidebar search + modal Ctrl+K + chip xóa)
     ========================================================================== */
  function setSearchQuery(query) {
    activeSearchQuery = query || '';
    if (sidebarSearchInput && sidebarSearchInput.value !== activeSearchQuery) {
      sidebarSearchInput.value = activeSearchQuery;
    }
    if (sidebarSearchClear) {
      sidebarSearchClear.classList.toggle('hidden', !activeSearchQuery);
    }
    renderNotes();
  }

  /* ==========================================================================
     Hiển thị thanh lọc chủ đề (Category Filter Bar / Sidebar)
     ========================================================================== */
  function renderFilterBar() {
    while (categoryFilterListEl.firstChild) {
      categoryFilterListEl.removeChild(categoryFilterListEl.firstChild);
    }

    const counts = window.GardenStore.getCategoryCounts();
    const categories = ['Tất cả', 'Đã ghim', 'Hay dùng', ...window.GardenStore.getCategories()];
    const frequentCount = getFrequentNotes().length;

    // Nếu chủ đề đang chọn bị xóa, quay về "Tất cả"
    if (!categories.includes(currentCategory)) {
      currentCategory = 'Tất cả';
    }

    const dynamicCats = window.GardenStore.getCategories();
    categories.forEach((cat) => {
      // v16: dấu phân cách trước nhóm chủ đề động đầu tiên (hiện trên Desktop sidebar)
      if (dynamicCats.length > 0 && cat === dynamicCats[0]) {
        const divider = document.createElement('div');
        divider.className = 'filter-divider';
        const dividerLabel = document.createElement('span');
        dividerLabel.textContent = 'Chủ đề';
        divider.appendChild(dividerLabel);
        categoryFilterListEl.appendChild(divider);
      }

      const pill = document.createElement('button');
      pill.type = 'button';
      pill.className = 'filter-pill' + (cat === currentCategory ? ' active' : '');

      const nameSpan = document.createElement('span');
      nameSpan.className = 'pill-name';
      nameSpan.textContent = cat;

      const countSpan = document.createElement('span');
      countSpan.className = 'pill-count';
      if (cat === 'Tất cả') {
        countSpan.textContent = counts.all;
      } else if (cat === 'Đã ghim') {
        countSpan.textContent = counts.pinned;
      } else if (cat === 'Hay dùng') {
        countSpan.textContent = frequentCount;
      } else {
        countSpan.textContent = counts[cat] || 0;
      }

      pill.appendChild(nameSpan);
      pill.appendChild(countSpan);

      pill.addEventListener('click', () => {
        currentCategory = cat;
        renderFilterBar();
        renderNotes();
      });

      categoryFilterListEl.appendChild(pill);
    });
  }

  /* ==========================================================================
     Hiển thị danh sách thẻ ghi chú (Notes Grid)
     ========================================================================== */
  function renderNotes() {
    while (notesGridEl.firstChild) {
      notesGridEl.removeChild(notesGridEl.firstChild);
    }

    let notes;
    if (currentCategory === 'Hay dùng') {
      // Lọc theo lượt sao chép: nhiều dùng trước, rồi thời gian gần nhất
      const usage = getUsageMap();
      notes = window.GardenStore.filterNotes('Tất cả', activeSearchQuery)
        .filter((n) => usage[n.id] && usage[n.id].useCount > 0)
        .sort((a, b) => {
          const ua = usage[a.id];
          const ub = usage[b.id];
          return (ub.useCount - ua.useCount) || (ub.lastUsedAt - ua.lastUsedAt);
        });
    } else {
      notes = window.GardenStore.filterNotes(currentCategory, activeSearchQuery);
    }

    // Lọc theo tag chính xác (bấm vào #tag trên thẻ)
    if (activeTagFilter) {
      const tagNeedle = activeTagFilter.toLowerCase();
      notes = notes.filter((n) =>
        (n.tags || []).some((t) => String(t).trim().toLowerCase() === tagNeedle)
      );
    }

    // "Hay dùng" đã sort theo usage — các chế độ khác sort thường (ghim lên đầu)
    if (currentCategory !== 'Hay dùng') {
      notes = applyNoteSort(notes);
    }
    lastRenderedNotes = notes;

    // Cập nhật thanh trạng thái
    if (activeTagFilter) {
      statusInfoEl.textContent = `Đang lọc tag #${activeTagFilter} (${notes.length} thẻ)`;
    } else if (activeSearchQuery) {
      statusInfoEl.textContent = `Tìm thấy ${notes.length} thẻ theo từ khóa: "${activeSearchQuery}"`;
    } else {
      statusInfoEl.textContent = `Đang hiển thị: ${currentCategory} (${notes.length} thẻ)`;
    }
    renderStatusBadges();
    if (isAdminMode && isSelectionMode) {
      populateBulkCategorySelect();
      updateBulkCount();
    }

    if (notes.length === 0) {
      emptyStateEl.classList.remove('hidden');
      return;
    } else {
      emptyStateEl.classList.add('hidden');
    }

    notes.forEach((note) => {
      const card = document.createElement('article');
      card.className = 'note-card' + (note.pinned ? ' pinned' : '');
      card.id = `note-${note.id}`;

      // 0. Checkbox chọn thẻ khi Admin bật Chế độ Chọn nhiều
      if (isAdminMode && isSelectionMode) {
        const selectLabel = document.createElement('label');
        selectLabel.className = 'card-select';

        const selectInput = document.createElement('input');
        selectInput.type = 'checkbox';
        selectInput.checked = selectedNoteIds.has(note.id);
        selectInput.setAttribute('aria-label', `Chọn thẻ ${note.title}`);
        selectInput.addEventListener('change', () => {
          if (selectInput.checked) {
            selectedNoteIds.add(note.id);
          } else {
            selectedNoteIds.delete(note.id);
          }
          updateBulkCount();
        });

        const selectText = document.createElement('span');
        selectText.textContent = 'Chọn thẻ này';
        selectLabel.appendChild(selectInput);
        selectLabel.appendChild(selectText);
        card.appendChild(selectLabel);
      }

      // 1. Phần đầu thẻ (Category Badge & Pin Action)
      const topRow = document.createElement('div');
      topRow.className = 'card-top';

      const catBadge = document.createElement('span');
      catBadge.className = 'badge-category';
      catBadge.textContent = note.category;

      if (note.category === 'Excel & Office') {
        catBadge.classList.add('badge-cat-excel');
      } else if (note.category === 'PowerShell & CMD') {
        catBadge.classList.add('badge-cat-powershell');
      } else if (note.category === 'Máy in & Mạng') {
        catBadge.classList.add('badge-cat-printer');
      } else if (note.category === 'Đời sống') {
        catBadge.classList.add('badge-cat-life');
      }

      const topActions = document.createElement('div');
      topActions.className = 'card-top-actions';

      if (isAdminMode) {
        const pinBtn = document.createElement('button');
        pinBtn.type = 'button';
        pinBtn.className = 'btn-pin' + (note.pinned ? ' is-pinned' : '');
        pinBtn.title = note.pinned ? 'Bỏ ghim thẻ này' : 'Ghim thẻ này lên đầu';
        pinBtn.setAttribute('aria-label', note.pinned ? 'Bỏ ghim' : 'Ghim thẻ');
        pinBtn.textContent = note.pinned ? '📌' : '📍';

        pinBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          window.GardenStore.togglePin(note.id);
          showToast(note.pinned ? 'Đã bỏ ghim' : 'Đã ghim thẻ lên đầu', 'success');
        });

        topActions.appendChild(pinBtn);
      }

      // Nút Đọc (Reader Mode) - dùng được cả Khách lẫn Admin
      const readBtn = document.createElement('button');
      readBtn.type = 'button';
      readBtn.className = 'btn-read';
      readBtn.textContent = 'Đọc';
      readBtn.title = 'Mở chế độ đọc chi tiết';
      readBtn.setAttribute('aria-label', 'Đọc chi tiết thẻ');
      readBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        openReaderModal(note);
      });
      topActions.appendChild(readBtn);

      topRow.appendChild(catBadge);
      topRow.appendChild(topActions);

      // 2. Tiêu đề
      const titleEl = document.createElement('h2');
      titleEl.className = 'card-title';
      titleEl.textContent = note.title;

      // 3. Nội dung tóm tắt (Markdown nhẹ: **đậm**, `code`, checklist, bullet)
      const contentEl = document.createElement('div');
      contentEl.className = 'card-content';
      if (note.content) {
        renderInlineMarkdown(contentEl, note.content, note.id);
      }

      card.appendChild(topRow);
      card.appendChild(titleEl);
      if (note.content) {
        card.appendChild(contentEl);
      }

      // 4. Khối lệnh / Mã (nếu có) kèm nút Sao chép 1 chạm
      if (note.code) {
        card.appendChild(createCodeBlockElement(note));
      }

      // 4b. Nút Mở liên kết khi thẻ có URL hợp lệ (và không có khối code —
      // nếu có code thì nút link đã nằm trong code-wrapper cạnh Sao chép)
      if (note.url && !note.code) {
        card.appendChild(createLinkRowElement(note));
      }

      // 5. Thẻ Tags
      if (Array.isArray(note.tags) && note.tags.length > 0) {
        const tagsWrapper = document.createElement('div');
        tagsWrapper.className = 'card-tags';

        note.tags.forEach((tagText) => {
          const tagSpan = document.createElement('button');
          tagSpan.type = 'button';
          tagSpan.className = 'tag-pill';
          tagSpan.textContent = '#' + tagText;
          tagSpan.title = `Lọc theo thẻ #${tagText}`;

          tagSpan.addEventListener('click', (e) => {
            e.stopPropagation();
            activeTagFilter = tagText;
            renderNotes();
          });

          tagsWrapper.appendChild(tagSpan);
        });

        card.appendChild(tagsWrapper);
      }

      // 6. Chân thẻ - Nút hành động Sửa & Xóa (chỉ chế độ Admin)
      if (isAdminMode) {
        const footerEl = document.createElement('div');
        footerEl.className = 'card-footer';

        const editBtn = document.createElement('button');
        editBtn.type = 'button';
        editBtn.className = 'btn-card-action';
        editBtn.textContent = 'Sửa';
        editBtn.title = 'Chỉnh sửa thẻ này';
        editBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          openEditNoteModal(note);
        });

        const duplicateBtn = document.createElement('button');
        duplicateBtn.type = 'button';
        duplicateBtn.className = 'btn-card-action';
        duplicateBtn.textContent = 'Nhân bản';
        duplicateBtn.title = 'Tạo bản sao của thẻ này';
        duplicateBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          const copy = window.GardenStore.duplicateNote(note.id);
          if (copy) {
            showToast('Đã tạo bản sao — đang mở để chỉnh sửa', 'success');
            openEditNoteModal(copy);
          } else {
            showToast('Không thể nhân bản thẻ này', 'error');
          }
        });

        const deleteBtn = document.createElement('button');
        deleteBtn.type = 'button';
        deleteBtn.className = 'btn-card-action btn-card-delete';
        deleteBtn.textContent = 'Xóa';
        deleteBtn.title = 'Xóa thẻ ghi chú này';
        deleteBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          showConfirm({
            title: 'Xóa thẻ ghi chú',
            message: `Bạn có chắc chắn muốn xóa thẻ "${note.title}" không?`,
            okText: 'Xóa ngay',
            isDanger: true,
            onConfirm: () => {
              const allNotes = window.GardenStore.getAll();
              const noteIndex = allNotes.findIndex((n) => n.id === note.id);
              const snapshot = JSON.parse(JSON.stringify(note));
              const token = {};

              window.GardenStore.deleteNote(note.id);
              pendingUndo = { note: snapshot, index: noteIndex, token };

              showToastAction(`Đã xóa "${note.title}"`, 'Hoàn tác', () => {
                if (pendingUndo && pendingUndo.token === token) {
                  const restored = window.GardenStore.restoreNote(pendingUndo.note, pendingUndo.index);
                  pendingUndo = null;
                  if (restored) {
                    showToast('Đã hoàn tác — khôi phục thẻ ghi chú', 'success');
                  }
                }
              }, 6000);
            }
          });
        });

        footerEl.appendChild(editBtn);
        footerEl.appendChild(duplicateBtn);
        footerEl.appendChild(deleteBtn);
        card.appendChild(footerEl);
      }

      notesGridEl.appendChild(card);
    });
  }

  /* ==========================================================================
     Hỗ trợ sao chép vào Clipboard an toàn
     ========================================================================== */
  function copyToClipboard(text, btnElement) {
    if (!text) return;

    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(text).then(() => {
        onCopySuccess(btnElement);
      }).catch(() => {
        fallbackCopy(text, btnElement);
      });
    } else {
      fallbackCopy(text, btnElement);
    }
  }

  function fallbackCopy(text, btnElement) {
    const textArea = document.createElement('textarea');
    textArea.value = text;
    textArea.style.position = 'fixed';
    textArea.style.opacity = '0';
    document.body.appendChild(textArea);
    textArea.focus();
    textArea.select();
    try {
      document.execCommand('copy');
      onCopySuccess(btnElement);
    } catch (err) {
      showToast('Không thể sao chép lệnh', 'error');
    }
    document.body.removeChild(textArea);
  }

  function onCopySuccess(btnElement) {
    showToast('Đã sao chép lệnh vào clipboard!', 'success');
    if (btnElement) {
      const originalText = btnElement.textContent;
      btnElement.textContent = 'Đã chép! ✓';
      btnElement.classList.add('copied');
      setTimeout(() => {
        btnElement.textContent = originalText;
        btnElement.classList.remove('copied');
      }, 1500);
    }
  }

  /* ==========================================================================
     Sắp xếp thẻ: Đã ghim luôn lên đầu, sau đó theo tiêu chí chọn
     ========================================================================== */
  function applyNoteSort(list) {
    const sorted = [...list];
    if (sortMode === 'oldest') {
      sorted.sort((a, b) => (a.updatedAt || a.createdAt || 0) - (b.updatedAt || b.createdAt || 0));
    } else if (sortMode === 'title') {
      sorted.sort((a, b) => String(a.title || '').localeCompare(String(b.title || ''), 'vi'));
    }
    // 'newest' giữ nguyên thứ tự từ store (mới cập nhật trước)

    const pinned = sorted.filter((n) => Boolean(n.pinned));
    const normal = sorted.filter((n) => !n.pinned);
    return pinned.concat(normal);
  }

  /* ==========================================================================
     Hiển thị / Hủy chip lọc trên thanh trạng thái (từ khóa & tag)
     ========================================================================== */
  function renderStatusBadges() {
    while (statusFilterBadgeWrapEl.firstChild) {
      statusFilterBadgeWrapEl.removeChild(statusFilterBadgeWrapEl.firstChild);
    }

    if (activeSearchQuery) {
      const badge = document.createElement('div');
      badge.className = 'status-search-badge';

      const textSpan = document.createElement('span');
      textSpan.textContent = `Lọc: ${activeSearchQuery}`;

      const clearBtn = document.createElement('button');
      clearBtn.type = 'button';
      clearBtn.className = 'status-clear-search';
      clearBtn.textContent = '✕';
      clearBtn.title = 'Hủy bộ lọc tìm kiếm';
      clearBtn.addEventListener('click', () => {
        setSearchQuery('');
      });

      badge.appendChild(textSpan);
      badge.appendChild(clearBtn);
      statusFilterBadgeWrapEl.appendChild(badge);
    }

    if (activeTagFilter) {
      const badge = document.createElement('div');
      badge.className = 'status-tag-badge';

      const textSpan = document.createElement('span');
      textSpan.textContent = `Đang lọc tag: #${activeTagFilter}`;

      const clearBtn = document.createElement('button');
      clearBtn.type = 'button';
      clearBtn.className = 'status-clear-tag';
      clearBtn.textContent = '×';
      clearBtn.title = 'Bỏ lọc theo tag';
      clearBtn.addEventListener('click', () => {
        activeTagFilter = '';
        renderNotes();
      });

      badge.appendChild(textSpan);
      badge.appendChild(clearBtn);
      statusFilterBadgeWrapEl.appendChild(badge);
    }
  }

  /* ==========================================================================
     Nút Mở liên kết (Bookmark/Link) - chỉ render khi URL đã qua sanitize
     ========================================================================== */
  function createLinkAnchor(note) {
    const a = document.createElement('a');
    a.className = 'note-link-open';
    a.href = note.url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.textContent = 'Mở liên kết ↗';
    a.title = note.url;
    return a;
  }

  function createLinkRowElement(note, insideCode) {
    const row = document.createElement('div');
    row.className = insideCode ? 'code-link-row' : 'note-link-row';
    row.appendChild(createLinkAnchor(note));
    return row;
  }

  /* ==========================================================================
     Khối lệnh dùng chung (card & Reader Mode): biến {{...}} + nút Sao chép
     ========================================================================== */
  function createCodeBlockElement(note) {
    const codeWrapper = document.createElement('div');
    codeWrapper.className = 'code-wrapper';

    const placeholders = extractPlaceholders(note.code);

    if (placeholders.length > 0) {
      const varsRow = document.createElement('div');
      varsRow.className = 'code-vars';

      placeholders.forEach((varName) => {
        const field = document.createElement('label');
        field.className = 'code-var-field';

        const varTag = document.createElement('span');
        varTag.className = 'code-var-tag';
        varTag.textContent = '{{' + varName + '}}';

        const input = document.createElement('input');
        input.type = 'text';
        input.className = 'code-var-input';
        input.placeholder = varName;
        input.autocomplete = 'off';
        input.spellcheck = false;
        input.value = placeholderValues[`${note.id}:${varName}`] || '';
        input.setAttribute('aria-label', `Giá trị cho biến ${varName}`);

        input.addEventListener('input', () => {
          const v = input.value;
          if (v) {
            placeholderValues[`${note.id}:${varName}`] = v;
          } else {
            delete placeholderValues[`${note.id}:${varName}`];
          }
          codeEl.textContent = resolveCodePlaceholders(note.code, note.id);
        });

        field.appendChild(varTag);
        field.appendChild(input);
        varsRow.appendChild(field);
      });

      codeWrapper.appendChild(varsRow);
    }

    const preEl = document.createElement('pre');
    const codeEl = document.createElement('code');
    codeEl.textContent = resolveCodePlaceholders(note.code, note.id);
    preEl.appendChild(codeEl);

    // v17: thanh công cụ riêng phía TRÊN <pre> — nút Sao chép/Mở link
    // không còn đè lên vùng cuộn dọc của pre
    const toolbar = document.createElement('div');
    toolbar.className = 'code-toolbar';

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'btn-copy';
    copyBtn.textContent = 'Sao chép';
    copyBtn.title = 'Sao chép vào bộ nhớ tạm';

    copyBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      recordUsage(note.id);
      copyToClipboard(resolveCodePlaceholders(note.code, note.id), copyBtn);
    });

    toolbar.appendChild(copyBtn);
    if (note.url) {
      toolbar.appendChild(createLinkAnchor(note));
    }

    codeWrapper.appendChild(toolbar);
    codeWrapper.appendChild(preEl);
    return codeWrapper;
  }

  /* ==========================================================================
     Render Markdown nhẹ AN TOÀN (chỉ **đậm**, `code`, checklist, bullet)
     - Không chèn HTML string: mọi text đi qua createElement/textContent
     ========================================================================== */
  const CHECKS_KEY = 'tnhan_garden_v1_checks';

  function getChecksMap() {
    try {
      const raw = localStorage.getItem(CHECKS_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (err) {
      return {};
    }
  }

  function saveChecksMap(map) {
    try {
      localStorage.setItem(CHECKS_KEY, JSON.stringify(map));
    } catch (err) {
      // bỏ qua khi storage lỗi
    }
  }

  function getCheckState(storageKey, fallbackChecked) {
    const map = getChecksMap();
    return storageKey in map ? Boolean(map[storageKey]) : Boolean(fallbackChecked);
  }

  function setCheckState(storageKey, checked) {
    const map = getChecksMap();
    map[storageKey] = Boolean(checked);
    saveChecksMap(map);
  }

  function clearChecksForNote(prefix) {
    const map = getChecksMap();
    Object.keys(map).forEach((k) => {
      if (k.startsWith(prefix)) delete map[k];
    });
    saveChecksMap(map);
  }

  function appendInlineFormatted(parent, rawText) {
    // Parse **đậm** và `code nội tuyến` — an toàn tuyệt đối
    const re = /(\*\*[^*\n]+\*\*|`[^`\n]+`)/g;
    let last = 0;
    let m;
    while ((m = re.exec(rawText)) !== null) {
      if (m.index > last) {
        parent.appendChild(document.createTextNode(rawText.slice(last, m.index)));
      }
      const token = m[0];
      if (token.startsWith('**')) {
        const strong = document.createElement('strong');
        strong.textContent = token.slice(2, -2);
        parent.appendChild(strong);
      } else {
        const code = document.createElement('code');
        code.className = 'inline-code';
        code.textContent = token.slice(1, -1);
        parent.appendChild(code);
      }
      last = m.index + token.length;
    }
    if (last < rawText.length) {
      parent.appendChild(document.createTextNode(rawText.slice(last)));
    }
  }

  function renderInlineMarkdown(container, text, noteId) {
    while (container.firstChild) {
      container.removeChild(container.firstChild);
    }
    if (!text) return;

    const lines = String(text).split('\n');
    let listEl = null;
    let checkedCount = 0;
    const checkPrefix = noteId ? `${noteId}:` : 'anon:';

    lines.forEach((line, lineIdx) => {
      const checkMatch = line.match(/^\s*[-*]\s+\[([ xX])\]\s+(.*)$/);
      const bulletMatch = !checkMatch && line.match(/^\s*[-*]\s+(.*)$/);

      if (checkMatch) {
        if (!listEl) {
          listEl = document.createElement('ul');
          listEl.className = 'md-list';
          container.appendChild(listEl);
        }
        const li = document.createElement('li');
        const label = document.createElement('label');
        label.className = 'check-item';

        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.className = 'check-box';
        const storageKey = checkPrefix + lineIdx;
        const defaultChecked = checkMatch[1].toLowerCase() === 'x';
        cb.checked = getCheckState(storageKey, defaultChecked);
        if (cb.checked) checkedCount++;

        cb.addEventListener('change', () => {
          setCheckState(storageKey, cb.checked);
          // Cập nhật lại để nút "Đặt lại" xuất hiện/ẩn đúng
          renderInlineMarkdown(container, text, noteId);
        });

        const span = document.createElement('span');
        appendInlineFormatted(span, checkMatch[2]);

        label.appendChild(cb);
        label.appendChild(span);
        li.appendChild(label);
        listEl.appendChild(li);
      } else if (bulletMatch) {
        if (!listEl) {
          listEl = document.createElement('ul');
          listEl.className = 'md-list';
          container.appendChild(listEl);
        }
        const li = document.createElement('li');
        appendInlineFormatted(li, bulletMatch[1]);
        listEl.appendChild(li);
      } else {
        listEl = null;
        if (line.trim() === '') return;
        const para = document.createElement('div');
        para.className = 'md-para';
        appendInlineFormatted(para, line);
        container.appendChild(para);
      }
    });

    if (checkedCount > 0 && noteId) {
      const resetBtn = document.createElement('button');
      resetBtn.type = 'button';
      resetBtn.className = 'check-reset';
      resetBtn.textContent = 'Đặt lại';
      resetBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        clearChecksForNote(checkPrefix);
        renderInlineMarkdown(container, text, noteId);
      });
      container.appendChild(resetBtn);
    }
  }

  /* ==========================================================================
     Reader Mode - Hộp thoại đọc chi tiết thẻ
     ========================================================================== */
  let readerDialog;
  let readerBody;
  let readerFontLevel = 0;
  const READER_FONT_CLASSES = ['reader-fs-small', 'reader-fs-normal', 'reader-fs-large', 'reader-fs-xl'];

  function openReaderModal(note) {
    if (!readerDialog || !note) return;

    while (readerBody.firstChild) {
      readerBody.removeChild(readerBody.firstChild);
    }
    readerBody.className = 'dialog-body reader-body ' + READER_FONT_CLASSES[readerFontLevel];

    // Meta: chủ đề + ngày cập nhật
    const metaEl = document.createElement('div');
    metaEl.className = 'reader-meta';

    const catBadge = document.createElement('span');
    catBadge.className = 'badge-category';
    catBadge.textContent = note.category;
    if (note.pinned) {
      const pinBadge = document.createElement('span');
      pinBadge.className = 'badge-pinned';
      pinBadge.textContent = '📌 Đã ghim';
      metaEl.appendChild(pinBadge);
    }
    metaEl.appendChild(catBadge);

    const dateEl = document.createElement('span');
    dateEl.className = 'reader-date';
    const ts = note.updatedAt || note.createdAt || Date.now();
    dateEl.textContent = 'Cập nhật: ' + new Date(ts).toLocaleString('vi-VN');
    metaEl.appendChild(dateEl);
    readerBody.appendChild(metaEl);

    // Tiêu đề
    const titleEl = document.createElement('h2');
    titleEl.className = 'reader-title';
    titleEl.textContent = note.title;
    readerBody.appendChild(titleEl);

    // Nội dung Markdown nhẹ
    if (note.content) {
      const contentWrap = document.createElement('div');
      contentWrap.className = 'reader-content';
      renderInlineMarkdown(contentWrap, note.content, note.id);
      readerBody.appendChild(contentWrap);
    }

    // Khối lệnh đầy đủ (biến động + sao chép)
    if (note.code) {
      readerBody.appendChild(createCodeBlockElement(note));
    }

    // Tags (bấm để lọc nhanh sau khi đóng)
    if (Array.isArray(note.tags) && note.tags.length > 0) {
      const tagsWrap = document.createElement('div');
      tagsWrap.className = 'card-tags reader-tags';
      note.tags.forEach((tagText) => {
        const tagSpan = document.createElement('button');
        tagSpan.type = 'button';
        tagSpan.className = 'tag-pill';
        tagSpan.textContent = '#' + tagText;
        tagSpan.addEventListener('click', () => {
          closeDialog(readerDialog);
          activeTagFilter = tagText;
          renderNotes();
        });
        tagsWrap.appendChild(tagSpan);
      });
      readerBody.appendChild(tagsWrap);
    }

    openDialog(readerDialog);
  }

  function setReaderFontSize(delta) {
    readerFontLevel = Math.max(0, Math.min(READER_FONT_CLASSES.length - 1, readerFontLevel + delta));
    if (readerDialog && readerDialog.open && readerBody) {
      readerBody.classList.remove(...READER_FONT_CLASSES);
      readerBody.classList.add(READER_FONT_CLASSES[readerFontLevel]);
    }
  }

  /* ==========================================================================
     Modal Thêm / Sửa ghi chú
     ========================================================================== */
  function openAddNoteModal() {
    noteForm.reset();
    formNoteId.value = '';
    formNoteUrl.value = '';
    noteDialogTitle.textContent = 'Thêm ghi chú mới';
    if (currentCategory !== 'Tất cả' && currentCategory !== 'Đã ghim' && currentCategory !== 'Hay dùng' &&
        window.GardenStore.getCategories().includes(currentCategory)) {
      formNoteCategory.value = currentCategory;
    } else {
      const cats = window.GardenStore.getCategories();
      formNoteCategory.value = cats.length > 0 ? cats[0] : '';
    }
    openDialog(noteDialog);
    setTimeout(() => {
      formNoteTitle.focus();
    }, 50);
  }

  function openEditNoteModal(note) {
    noteForm.reset();
    formNoteId.value = note.id;
    noteDialogTitle.textContent = 'Chỉnh sửa thẻ mẹo';
    formNoteTitle.value = note.title;
    formNoteCategory.value = note.category;
    formNoteContent.value = note.content || '';
    formNoteCode.value = note.code || '';
    formNoteUrl.value = note.url || '';
    formNoteTags.value = Array.isArray(note.tags) ? note.tags.join(', ') : '';
    formNotePinned.checked = Boolean(note.pinned);

    openDialog(noteDialog);
    setTimeout(() => {
      formNoteTitle.focus();
    }, 50);
  }

  function handleNoteFormSubmit(e) {
    e.preventDefault();

    const title = formNoteTitle.value.trim();
    if (!title) {
      showToast('Vui lòng nhập tiêu đề ghi chú!', 'error');
      formNoteTitle.focus();
      return;
    }

    const id = formNoteId.value;
    const category = formNoteCategory.value;
    const content = formNoteContent.value;
    const code = formNoteCode.value;
    const url = formNoteUrl.value;
    const tags = formNoteTags.value;
    const pinned = formNotePinned.checked;

    // Chặn URL không phải http/https ngay từ form (store cũng tự sanitize lại)
    const urlTrim = (url || '').trim();
    if (urlTrim) {
      let ok = false;
      try {
        const p = new URL(urlTrim);
        ok = p.protocol === 'http:' || p.protocol === 'https:';
      } catch (err) { ok = false; }
      if (!ok) {
        showToast('URL không hợp lệ — chỉ chấp nhận http:// hoặc https://', 'error');
        formNoteUrl.focus();
        return;
      }
    }

    if (id) {
      window.GardenStore.updateNote(id, {
        title,
        category,
        content,
        code,
        url,
        tags,
        pinned
      });
      showToast('Đã cập nhật ghi chú thành công!', 'success');
    } else {
      window.GardenStore.addNote({
        title,
        category,
        content,
        code,
        url,
        tags,
        pinned
      });
      showToast('Đã lưu thẻ mẹo mới!', 'success');
    }

    closeDialog(noteDialog);
  }

  /* ==========================================================================
     Modal Sao lưu & Khôi phục (JSON thường / mã hóa AES-GCM + Markdown)
     ========================================================================== */
  function bytesToHex(buf) {
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }

  function hexToBytes(hex) {
    const clean = String(hex || '').replace(/[^0-9a-fA-F]/g, '');
    const arr = new Uint8Array(clean.length / 2);
    for (let i = 0; i < arr.length; i++) {
      arr[i] = parseInt(clean.substr(i * 2, 2), 16);
    }
    return arr;
  }

  function bytesToBase64(buf) {
    const bytes = new Uint8Array(buf);
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(binary);
  }

  function base64ToBytes(b64) {
    const binary = atob(String(b64 || ''));
    const arr = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      arr[i] = binary.charCodeAt(i);
    }
    return arr;
  }

  async function deriveAesKey(password, saltBytes, usage) {
    if (!window.crypto || !window.crypto.subtle) {
      throw new Error('Trình duyệt không hỗ trợ WebCrypto (cần HTTPS hoặc localhost).');
    }
    const enc = new TextEncoder();
    const keyMaterial = await window.crypto.subtle.importKey(
      'raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']
    );
    return window.crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt: saltBytes, iterations: 100000, hash: 'SHA-256' },
      keyMaterial,
      { name: 'AES-GCM', length: 256 },
      false,
      [usage]
    );
  }

  async function encryptBackupPayload(jsonString, password) {
    const salt = window.crypto.getRandomValues(new Uint8Array(16));
    const iv = window.crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveAesKey(password, salt, ['encrypt']);
    const cipherBuf = await window.crypto.subtle.encrypt(
      { name: 'AES-GCM', iv }, key, new TextEncoder().encode(jsonString)
    );
    return {
      app: 'tnhan-garden',
      version: '1.1',
      encrypted: true,
      kdf: 'PBKDF2-SHA256',
      iterations: 100000,
      salt: bytesToHex(salt),
      iv: bytesToHex(iv),
      data: bytesToBase64(cipherBuf)
    };
  }

  async function decryptBackupPayload(obj, password) {
    try {
      const salt = hexToBytes(obj.salt);
      const iv = hexToBytes(obj.iv);
      const key = await deriveAesKey(password, salt, ['decrypt']);
      const plainBuf = await window.crypto.subtle.decrypt(
        { name: 'AES-GCM', iv }, key, base64ToBytes(obj.data)
      );
      return new TextDecoder().decode(plainBuf);
    } catch (err) {
      throw new Error('Mật khẩu không đúng hoặc tệp sao lưu bị lỗi.');
    }
  }

  function downloadBlob(content, filename, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  async function handleExportJson() {
    try {
      const password = exportPassword && exportPassword.value ? exportPassword.value : '';
      const now = new Date();
      const dateStr = now.toISOString().slice(0, 10);

      let payload = window.GardenStore.exportJSON();
      let filename = `tnhan-garden-backup-${dateStr}.json`;

      if (password) {
        const encrypted = await encryptBackupPayload(payload, password);
        payload = JSON.stringify(encrypted, null, 2);
        filename = `tnhan-garden-backup-${dateStr}.enc.json`;
        showToast('Đã xuất tệp sao lưu JSON đã mã hóa!', 'success');
      } else {
        showToast('Đã tải tệp sao lưu JSON về máy!', 'success');
      }

      downloadBlob(payload, filename, 'application/json;charset=utf-8');
      if (exportPassword) exportPassword.value = '';
    } catch (err) {
      showToast('Lỗi khi xuất tệp: ' + err.message, 'error');
    }
  }

  function handleExportMarkdown() {
    const notes = lastRenderedNotes.length > 0
      ? lastRenderedNotes
      : window.GardenStore.getAll();

    if (!notes.length) {
      showToast('Không có thẻ nào để xuất Markdown', 'error');
      return;
    }

    // Nhóm thẻ theo chủ đề theo thứ tự xuất hiện
    const groups = new Map();
    notes.forEach((n) => {
      if (!groups.has(n.category)) groups.set(n.category, []);
      groups.get(n.category).push(n);
    });

    const lines = ['# TNhan Garden - Kho mẹo', ''];
    groups.forEach((list, cat) => {
      lines.push(`## ${cat}`, '');
      list.forEach((n) => {
        lines.push(`### ${n.title}`, '');
        if (n.content) {
          lines.push(n.content, '');
        }
        if (n.code) {
          lines.push('```', n.code, '```', '');
        }
        if (Array.isArray(n.tags) && n.tags.length > 0) {
          lines.push(n.tags.map((t) => '#' + t).join(' '), '');
        }
      });
    });

    const dateStr = new Date().toISOString().slice(0, 10);
    downloadBlob(lines.join('\n'), `tnhan-garden-notes-${dateStr}.md`, 'text/markdown;charset=utf-8');
    showToast(`Đã xuất ${notes.length} thẻ ra Markdown`, 'success');
  }

  function handleImportFileChange(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async function (event) {
      try {
        const text = event.target.result;
        let parsedPreview;
        try {
          parsedPreview = JSON.parse(text);
        } catch (parseErr) {
          throw new Error('Cú pháp JSON không hợp lệ.');
        }

        let payloadText = text;
        if (parsedPreview && parsedPreview.encrypted === true) {
          const password = importPassword && importPassword.value ? importPassword.value : '';
          if (!password) {
            if (importPasswordGroup) importPasswordGroup.classList.remove('hidden');
            throw new Error('Tệp sao lưu được mã hóa — vui lòng nhập mật khẩu rồi chọn lại tệp.');
          }
          payloadText = await decryptBackupPayload(parsedPreview, password);
          if (importPasswordGroup) importPasswordGroup.classList.add('hidden');
          if (importPassword) importPassword.value = '';
        } else if (importPasswordGroup) {
          importPasswordGroup.classList.add('hidden');
        }

        const result = window.GardenStore.importJSON(payloadText);
        showToast(`Đã nhập thành công ${result.count} thẻ ghi chú!`, 'success');
        closeDialog(backupDialog);
      } catch (err) {
        showToast('Lỗi nhập dữ liệu: ' + err.message, 'error');
      } finally {
        inputImportFile.value = '';
      }
    };
    reader.readAsText(file);
  }

  /* ==========================================================================
     v17: Đồng bộ ghi chú qua ./data/garden-notes.json trong repo GitHub
     ========================================================================== */
  async function syncRepoNotesOnLoad(silent) {
    try {
      const res = await fetch('./data/garden-notes.json', { cache: 'no-store' });
      if (!res || !res.ok) return null; // 404/offline -> bỏ qua êm
      const payload = await res.json();
      const result = window.GardenStore.mergeRepoNotes(payload);
      const total = result.added + result.updated + result.removed;
      if (total > 0 && !silent) {
        showToast(
          `Đã đồng bộ từ repo: +${result.added} mới, ~${result.updated} cập nhật, -${result.removed} xóa`,
          'success'
        );
      }
      return result;
    } catch (err) {
      return null; // JSON lỗi/mạng -> không xóa dữ liệu, không xả lỗi đỏ
    }
  }

  function handleExportRepoNotes() {
    const excludePrivate = repoExcludePrivate ? repoExcludePrivate.checked : true;
    const payload = window.GardenStore.buildRepoNotesPayload({ excludePrivateTag: excludePrivate });
    if (!payload) {
      showToast('Chỉ chế độ Admin mới xuất được file đồng bộ', 'error');
      return;
    }
    downloadBlob(
      JSON.stringify(payload, null, 2),
      'garden-notes.json',
      'application/json;charset=utf-8'
    );
    showToast('Đã xuất garden-notes.json — chép đè vào data/ trong repo rồi git push', 'success');
  }

  async function handleCheckRepoUpdates() {
    const result = await syncRepoNotesOnLoad(true);
    if (result === null) {
      showToast('Không tải được data/garden-notes.json (offline hoặc file chưa có)', 'normal');
    } else {
      const total = result.added + result.updated + result.removed;
      showToast(
        total > 0
          ? `Đã đồng bộ: +${result.added} mới, ~${result.updated} cập nhật, -${result.removed} xóa`
          : 'Đã mới nhất — không có thay đổi từ repo',
        total > 0 ? 'success' : 'normal'
      );
    }
  }

  function handleSyncDefaults() {
    const added = window.GardenStore.syncNewDefaultTips();
    if (added > 0) {
      showToast(`Đã thêm ${added} thẻ mẫu mới vào kho của bạn!`, 'success');
    } else {
      showToast('Đã có đủ tất cả thẻ mẫu mới nhất', 'normal');
    }
  }

  function handleRestoreDefaults() {
    showConfirm({
      title: 'Khôi phục bộ mẹo mẫu mặc định',
      message: 'Hành động này sẽ đặt lại kho dữ liệu về bộ mẹo mẫu ban đầu. Bạn có chắc chắn không?',
      okText: 'Khôi phục',
      isDanger: true,
      onConfirm: () => {
        const count = window.GardenStore.restoreDefaults();
        showToast(`Đã khôi phục ${count} mẹo mẫu ban đầu!`, 'success');
        closeDialog(backupDialog);
      }
    });
  }

  /* ==========================================================================
     Chế độ Admin / Khách - Xác thực WebCrypto SHA-256 + salt
     ========================================================================== */
  async function sha256Hex(text) {
    if (!window.crypto || !window.crypto.subtle || typeof window.crypto.subtle.digest !== 'function') {
      throw new Error('Trình duyệt không hỗ trợ WebCrypto (cần HTTPS hoặc localhost).');
    }
    const data = new TextEncoder().encode(text);
    const digest = await window.crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }

  function openAuthDialog() {
    authDialogTitle.textContent = 'Đăng nhập Admin';
    authDialogNote.classList.remove('hidden');
    authConfirmGroup.classList.add('hidden');

    authPassword.value = '';
    authPasswordConfirm.value = '';
    btnAuthSubmit.textContent = 'Đăng nhập';

    openDialog(authDialog);
    setTimeout(() => authPassword.focus(), 50);
  }

  async function handleAuthSubmit() {
    if (isAuthSubmitting) return; // Enter bị giữ/nhấn lặp không gọi chồng
    isAuthSubmitting = true;
    try {
      const pw = authPassword.value;
      if (!pw) {
        showToast('Vui lòng nhập mật khẩu!', 'error');
        authPassword.focus();
        return;
      }
      if (pw.length < 4) {
        showToast('Mật khẩu tối thiểu 4 ký tự!', 'error');
        return;
      }

      // Đối chiếu với hash CỐ ĐỊNH — không còn luồng tự đặt mật khẩu
      const sep = FIXED_ADMIN_HASH.indexOf(':');
      const salt = sep > 0 ? FIXED_ADMIN_HASH.slice(0, sep) : '';
      const expected = sep > 0 ? FIXED_ADMIN_HASH.slice(sep + 1) : '';
      if (!salt || !expected) {
        showToast('Chưa cấu hình mật khẩu Admin (FIXED_ADMIN_HASH trống)', 'error');
        return;
      }
      const computed = await sha256Hex(salt + ':' + pw);
      if (computed !== expected) {
        showToast('Sai mật khẩu Admin!', 'error');
        authPassword.value = '';
        authPassword.focus();
        return;
      }
      isAdminMode = true;
      lastAdminLoginAt = Date.now();
      closeDialog(authDialog);
      applyAdminMode();
      // Tránh focus trả về #btn-header-auth (Enter/click "ma" sẽ đăng xuất ngay)
      if (btnHeaderAuth && typeof btnHeaderAuth.blur === 'function') {
        btnHeaderAuth.blur();
      }
      setTimeout(() => {
        if (btnHeaderAuth && document.activeElement === btnHeaderAuth) {
          btnHeaderAuth.blur();
        }
      }, 0);
      showToast('Đã đăng nhập chế độ Admin', 'success');
    } catch (err) {
      showToast('Lỗi xác thực: ' + err.message, 'error');
    } finally {
      isAuthSubmitting = false;
    }
  }

  function handleAuthButtonClick() {
    if (isAdminMode) {
      // Bỏ qua click/Enter phát sinh ngay sau khi đăng nhập (focus trả về nút)
      if (Date.now() - lastAdminLoginAt < 1200) return;
      showConfirm({
        title: 'Đăng xuất Admin',
        message: 'Bạn có chắc chắn muốn thoát chế độ Admin và quay về chế độ Khách (chỉ đọc)?',
        okText: 'Đăng xuất',
        isDanger: false,
        onConfirm: () => {
          isAdminMode = false;
          applyAdminMode();
          showToast('Đã chuyển về chế độ Khách (chỉ đọc)', 'normal');
        }
      });
      return;
    }
    openAuthDialog();
  }

  function refreshAdminUI() {
    const admin = isAdminMode;

    if (btnHeaderAdd) btnHeaderAdd.classList.toggle('hidden', !admin);
    if (btnHeaderBackup) btnHeaderBackup.classList.toggle('hidden', !admin);
    if (btnHeaderCategories) btnHeaderCategories.classList.toggle('hidden', !admin);
    if (btnBulkToggle) btnBulkToggle.classList.toggle('hidden', !admin);

    const btnEmptyAdd = document.getElementById('btn-empty-add');
    if (btnEmptyAdd) btnEmptyAdd.classList.toggle('hidden', !admin);

    if (authButtonLabel) {
      authButtonLabel.textContent = admin ? 'Admin · Thoát' : 'Đăng nhập';
    }
    if (btnHeaderAuth) {
      btnHeaderAuth.title = admin ? 'Đang ở chế độ Admin — bấm để đăng xuất' : 'Đăng nhập chế độ Admin';
      btnHeaderAuth.setAttribute('aria-label', admin ? 'Đăng xuất Admin' : 'Đăng nhập Admin');
    }
  }

  function applyAdminMode() {
    window.GardenStore.setAdminMode(isAdminMode);
    if (!isAdminMode) {
      // Đăng xuất → tắt ngay chế độ Chọn nhiều
      isSelectionMode = false;
      selectedNoteIds.clear();
      if (bulkBarEl) bulkBarEl.classList.add('hidden');
      if (btnBulkToggle) btnBulkToggle.textContent = 'Chọn nhiều';
    }
    refreshAdminUI();
    populateCategorySelect();
    renderFilterBar();
    renderNotes();
  }

  /* ==========================================================================
     Thao tác hàng loạt (Bulk Actions) - chỉ Admin
     ========================================================================== */
  function populateBulkCategorySelect() {
    if (!bulkCategoryEl) return;
    const current = bulkCategoryEl.value;
    while (bulkCategoryEl.firstChild) {
      bulkCategoryEl.removeChild(bulkCategoryEl.firstChild);
    }
    window.GardenStore.getCategories().forEach((cat) => {
      const opt = document.createElement('option');
      opt.value = cat;
      opt.textContent = cat;
      bulkCategoryEl.appendChild(opt);
    });
    if (window.GardenStore.getCategories().includes(current)) {
      bulkCategoryEl.value = current;
    }
  }

  function updateBulkCount() {
    if (!bulkCountEl) return;
    const n = selectedNoteIds.size;
    bulkCountEl.textContent = `${n} thẻ đã chọn`;
    if (btnBulkAll) {
      btnBulkAll.textContent =
        n > 0 && n >= lastRenderedNotes.length ? 'Bỏ chọn' : 'Chọn tất cả';
    }
  }

  function toggleSelectionMode() {
    if (!isAdminMode) return;
    isSelectionMode = !isSelectionMode;
    if (!isSelectionMode) {
      selectedNoteIds.clear();
    }
    if (bulkBarEl) bulkBarEl.classList.toggle('hidden', !isSelectionMode);
    if (btnBulkToggle) {
      btnBulkToggle.textContent = isSelectionMode ? 'Hủy chọn' : 'Chọn nhiều';
      btnBulkToggle.classList.toggle('is-active', isSelectionMode);
    }
    renderNotes();
  }

  function toggleSelectAllRendered() {
    const renderedIds = lastRenderedNotes.map((n) => n.id);
    const allSelected =
      renderedIds.length > 0 && renderedIds.every((id) => selectedNoteIds.has(id));
    if (allSelected) {
      renderedIds.forEach((id) => selectedNoteIds.delete(id));
    } else {
      renderedIds.forEach((id) => selectedNoteIds.add(id));
    }
    renderNotes();
  }

  function bulkApplyCategory() {
    const cat = bulkCategoryEl ? bulkCategoryEl.value : '';
    if (!cat) return;
    const changed = window.GardenStore.bulkSetCategory([...selectedNoteIds], cat);
    if (changed > 0) {
      showToast(`Đã chuyển ${changed} thẻ sang chủ đề "${cat}"`, 'success');
    }
  }

  function bulkTogglePin() {
    const ids = [...selectedNoteIds];
    if (ids.length === 0) return;
    const notes = window.GardenStore.getAll().filter((n) => selectedNoteIds.has(n.id));
    const allPinned = notes.length > 0 && notes.every((n) => Boolean(n.pinned));
    const changed = window.GardenStore.bulkSetPinned(ids, !allPinned);
    if (changed > 0) {
      showToast(allPinned ? `Đã bỏ ghim ${changed} thẻ` : `Đã ghim ${changed} thẻ`, 'success');
    }
  }

  function bulkDeleteSelected() {
    const count = selectedNoteIds.size;
    if (count === 0) return;
    showConfirm({
      title: 'Xóa các thẻ đã chọn',
      message: `Bạn có chắc chắn muốn xóa ${count} thẻ đã chọn không?`,
      okText: 'Xóa ngay',
      isDanger: true,
      onConfirm: () => {
        const ids = [...selectedNoteIds];
        selectedNoteIds.clear(); // clear trước để renderNotes sau notify đếm đúng
        const removed = window.GardenStore.bulkDelete(ids);
        if (removed > 0) {
          showToast(`Đã xóa ${removed} thẻ`, 'success');
        }
      }
    });
  }

  /* ==========================================================================
     Quản lý chủ đề động
     ========================================================================== */
  function populateCategorySelect() {
    if (!formNoteCategory) return;
    while (formNoteCategory.firstChild) {
      formNoteCategory.removeChild(formNoteCategory.firstChild);
    }
    window.GardenStore.getCategories().forEach((cat) => {
      const opt = document.createElement('option');
      opt.value = cat;
      opt.textContent = cat;
      formNoteCategory.appendChild(opt);
    });
  }

  function openCategoryDialog() {
    if (!isAdminMode) {
      showToast('Chỉ chế độ Admin mới quản lý được chủ đề', 'error');
      return;
    }
    renderCategoryList();
    openDialog(categoryDialog);
  }

  function renderCategoryList() {
    if (!categoryListEl) return;
    while (categoryListEl.firstChild) {
      categoryListEl.removeChild(categoryListEl.firstChild);
    }

    const categories = window.GardenStore.getCategories();
    const counts = window.GardenStore.getCategoryCounts();
    const canDelete = categories.length > 1;

    categories.forEach((cat) => {
      const row = document.createElement('div');
      row.className = 'category-row';

      const input = document.createElement('input');
      input.type = 'text';
      input.className = 'form-control';
      input.value = cat;
      input.maxLength = 40;
      input.setAttribute('aria-label', 'Tên chủ đề ' + cat);

      const renameBtn = document.createElement('button');
      renameBtn.type = 'button';
      renameBtn.className = 'btn-secondary';
      renameBtn.textContent = 'Đổi tên';
      renameBtn.addEventListener('click', () => {
        const newName = input.value;
        if (newName.trim() === cat) return;
        const ok = window.GardenStore.renameCategory(cat, newName);
        if (ok) {
          showToast(`Đã đổi tên "${cat}" → "${newName.trim()}"`, 'success');
          renderCategoryList();
        } else {
          showToast('Không thể đổi tên: tên trống hoặc đã tồn tại', 'error');
        }
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn-card-action btn-card-delete';
      delBtn.textContent = 'Xóa';
      delBtn.disabled = !canDelete;
      delBtn.title = canDelete ? 'Xóa chủ đề này' : 'Phải còn ít nhất 1 chủ đề';
      delBtn.addEventListener('click', () => {
        const noteCount = counts[cat] || 0;
        const fallback = categories.find((c) => c !== cat);
        const doDelete = () => {
          const ok = window.GardenStore.deleteCategory(cat);
          if (ok) {
            if (currentCategory === cat) currentCategory = 'Tất cả';
            showToast(`Đã xóa chủ đề "${cat}"`, 'success');
            renderCategoryList();
          } else {
            showToast('Không thể xóa chủ đề này', 'error');
          }
        };

        if (noteCount > 0) {
          showConfirm({
            title: 'Xóa chủ đề',
            message: `Chủ đề "${cat}" đang có ${noteCount} thẻ ghi chú. Các thẻ sẽ được chuyển về chủ đề "${fallback}" (không bị mất). Tiếp tục xóa?`,
            okText: 'Xóa chủ đề',
            isDanger: true,
            onConfirm: doDelete
          });
        } else {
          doDelete();
        }
      });

      row.appendChild(input);
      row.appendChild(renameBtn);
      row.appendChild(delBtn);
      categoryListEl.appendChild(row);
    });
  }

  function handleAddCategory() {
    const ok = window.GardenStore.addCategory(newCategoryName.value);
    if (ok) {
      newCategoryName.value = '';
      renderCategoryList();
      showToast('Đã thêm chủ đề mới', 'success');
    } else {
      showToast('Không thể thêm: tên trống hoặc đã tồn tại', 'error');
    }
  }

  /* ==========================================================================
     Tiện ích mở / đóng dialog an toàn
     ========================================================================== */
  function openDialog(dialogEl) {
    if (!dialogEl) return;
    if (typeof dialogEl.showModal === 'function') {
      if (!dialogEl.open) {
        dialogEl.showModal();
      }
    } else {
      dialogEl.setAttribute('open', '');
    }
  }

  function closeDialog(dialogEl) {
    if (!dialogEl) return;
    if (typeof dialogEl.close === 'function') {
      if (dialogEl.open) {
        dialogEl.close();
      }
    } else {
      dialogEl.removeAttribute('open');
    }
  }

  /* ==========================================================================
     Đăng ký Service Worker offline-first
     ========================================================================== */
  function registerServiceWorker() {
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./service-worker.js').catch((err) => {
          console.warn('Lỗi đăng ký Service Worker:', err);
        });
      });
    }
  }

  /* ==========================================================================
     Khởi chạy khi DOM tải xong
     ========================================================================== */
  document.addEventListener('DOMContentLoaded', () => {
    // v11: dọn key hash mật khẩu cũ (mỗi profile tự đặt) — không còn dùng nữa
    try { localStorage.removeItem(LEGACY_ADMIN_HASH_KEY); } catch (err) { /* bỏ qua */ }

    // 1. Gán phần tử DOM
    categoryFilterListEl = document.getElementById('category-filter-list');
    notesGridEl = document.getElementById('notes-grid');
    emptyStateEl = document.getElementById('empty-state');
    statusInfoEl = document.getElementById('status-info');
    statusFilterBadgeWrapEl = document.getElementById('status-filter-badge-wrap');
    sortSelectEl = document.getElementById('sort-select');
    sidebarSearchInput = document.getElementById('sidebar-search-input');
    sidebarSearchClear = document.getElementById('sidebar-search-clear');
    toastContainerEl = document.getElementById('toast-container');

    // Dialogs
    noteDialog = document.getElementById('note-dialog');
    backupDialog = document.getElementById('backup-dialog');
    guideDialog = document.getElementById('guide-dialog');
    confirmDialog = document.getElementById('confirm-dialog');

    // Header buttons
    btnHeaderSearch = document.getElementById('btn-header-search');
    btnHeaderAdd = document.getElementById('btn-header-add');
    btnHeaderBackup = document.getElementById('btn-header-backup');
    btnHeaderGuide = document.getElementById('btn-header-guide');
    btnToggleFontsize = document.getElementById('btn-toggle-fontsize');
    btnToggleTheme = document.getElementById('btn-toggle-theme');
    iconThemeMoon = document.getElementById('icon-theme-moon');
    iconThemeSun = document.getElementById('icon-theme-sun');
    fontsizeLabel = document.getElementById('fontsize-label');

    // Note form
    noteForm = document.getElementById('note-form');
    formNoteId = document.getElementById('form-note-id');
    formNoteTitle = document.getElementById('form-note-title');
    formNoteCategory = document.getElementById('form-note-category');
    formNoteContent = document.getElementById('form-note-content');
    formNoteCode = document.getElementById('form-note-code');
    formNoteTags = document.getElementById('form-note-tags');
    formNotePinned = document.getElementById('form-note-pinned');
    formNoteUrl = document.getElementById('form-note-url');
    noteDialogTitle = document.getElementById('note-dialog-title');

    // Bulk Actions elements
    btnBulkToggle = document.getElementById('btn-bulk-toggle');
    bulkBarEl = document.getElementById('bulk-bar');
    bulkCountEl = document.getElementById('bulk-count');
    btnBulkAll = document.getElementById('btn-bulk-all');
    bulkCategoryEl = document.getElementById('bulk-category');
    btnBulkPin = document.getElementById('btn-bulk-pin');
    btnBulkDelete = document.getElementById('btn-bulk-delete');

    // Backup elements
    btnExportJson = document.getElementById('btn-export-json');
    btnExportMd = document.getElementById('btn-export-md');
    btnExportRepo = document.getElementById('btn-export-repo');
    btnCheckRepo = document.getElementById('btn-check-repo');
    repoExcludePrivate = document.getElementById('repo-exclude-private');
    btnTriggerImport = document.getElementById('btn-trigger-import');
    inputImportFile = document.getElementById('input-import-file');
    btnRestoreDefaults = document.getElementById('btn-restore-defaults');
    btnSyncDefaults = document.getElementById('btn-sync-defaults');
    exportPassword = document.getElementById('export-password');
    importPassword = document.getElementById('import-password');
    importPasswordGroup = document.getElementById('import-password-group');

    // Confirm elements
    confirmDialogTitle = document.getElementById('confirm-dialog-title');
    confirmDialogMessage = document.getElementById('confirm-dialog-message');
    btnConfirmCancel = document.getElementById('btn-confirm-cancel');
    btnConfirmOk = document.getElementById('btn-confirm-ok');

    // Admin & Category elements
    btnHeaderAuth = document.getElementById('btn-header-auth');
    btnHeaderCategories = document.getElementById('btn-header-categories');
    authButtonLabel = document.getElementById('auth-button-label');
    authDialog = document.getElementById('auth-dialog');
    authDialogTitle = document.getElementById('auth-dialog-title');
    authDialogNote = document.getElementById('auth-dialog-note');
    authPassword = document.getElementById('auth-password');
    authPasswordConfirm = document.getElementById('auth-password-confirm');
    authConfirmGroup = document.getElementById('auth-confirm-group');
    btnAuthCancel = document.getElementById('btn-auth-cancel');
    btnAuthSubmit = document.getElementById('btn-auth-submit');
    categoryDialog = document.getElementById('category-dialog');
    newCategoryName = document.getElementById('new-category-name');
    btnAddCategory = document.getElementById('btn-add-category');
    categoryListEl = document.getElementById('category-list');
    btnDoneCategories = document.getElementById('btn-done-categories');

    // Reader dialog
    readerDialog = document.getElementById('reader-dialog');
    readerBody = document.getElementById('reader-body');

    // 2. Khởi tạo Theme & Font Size
    initTheme();
    initFontSize();

    // 3. Khởi tạo Search Modal (Ctrl + K)
    window.GardenSearch.init({
      onSelect: (note) => {
        // Đặt bộ lọc sao cho hiển thị được thẻ
        if (currentCategory !== 'Tất cả' && currentCategory !== 'Đã ghim' && currentCategory !== note.category) {
          currentCategory = note.category;
          renderFilterBar();
        }
        setSearchQuery('');
        activeTagFilter = '';
        renderNotes();

        setTimeout(() => {
          const cardEl = document.getElementById(`note-${note.id}`);
          if (cardEl) {
            cardEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
            cardEl.classList.add('card-highlight');
            setTimeout(() => {
              cardEl.classList.remove('card-highlight');
            }, 2100);
          }
        }, 100);
      }
    });

    // 4. Lắng nghe sự kiện Store để tự động render lại khi dữ liệu đổi
    window.GardenStore.subscribe(() => {
      renderFilterBar();
      renderNotes();
    });

    // Select sắp xếp (dùng chung cho Khách & Admin)
    if (sortSelectEl) {
      sortSelectEl.addEventListener('change', () => {
        sortMode = sortSelectEl.value || 'newest';
        renderNotes();
      });
    }

    // v16: Ô lọc nhanh sidebar — lọc tức thời, không phân biệt dấu (store lo)
    if (sidebarSearchInput) {
      sidebarSearchInput.addEventListener('input', () => {
        setSearchQuery(sidebarSearchInput.value);
      });
      sidebarSearchInput.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          setSearchQuery('');
          sidebarSearchInput.blur();
        }
      });
    }
    if (sidebarSearchClear) {
      sidebarSearchClear.addEventListener('click', () => {
        setSearchQuery('');
        sidebarSearchInput.focus();
      });
    }

    // 5. Gắn sự kiện các nút Header
    if (btnHeaderSearch) {
      btnHeaderSearch.addEventListener('click', () => window.GardenSearch.open());
    }

    if (btnHeaderAdd) {
      btnHeaderAdd.addEventListener('click', () => openAddNoteModal());
    }

    const btnEmptyAdd = document.getElementById('btn-empty-add');
    if (btnEmptyAdd) {
      btnEmptyAdd.addEventListener('click', () => openAddNoteModal());
    }

    if (btnHeaderBackup) {
      btnHeaderBackup.addEventListener('click', () => openDialog(backupDialog));
    }

    if (btnHeaderGuide) {
      btnHeaderGuide.addEventListener('click', () => openDialog(guideDialog));
    }

    // Bulk Actions listeners (chỉ Admin dùng được — store cũng chặn tầng hàm)
    if (btnBulkToggle) {
      btnBulkToggle.addEventListener('click', () => toggleSelectionMode());
    }
    if (btnBulkAll) {
      btnBulkAll.addEventListener('click', () => toggleSelectAllRendered());
    }
    if (bulkCategoryEl) {
      bulkCategoryEl.addEventListener('change', () => bulkApplyCategory());
    }
    if (btnBulkPin) {
      btnBulkPin.addEventListener('click', () => bulkTogglePin());
    }
    if (btnBulkDelete) {
      btnBulkDelete.addEventListener('click', () => bulkDeleteSelected());
    }

    if (btnToggleFontsize) {
      btnToggleFontsize.addEventListener('click', () => toggleFontSize());
    }

    if (btnToggleTheme) {
      btnToggleTheme.addEventListener('click', () => toggleTheme());
    }

    // Nút đóng các Dialog
    const btnCloseNote = document.getElementById('btn-close-note');
    const btnCancelNote = document.getElementById('btn-cancel-note');
    if (btnCloseNote) btnCloseNote.addEventListener('click', () => closeDialog(noteDialog));
    if (btnCancelNote) btnCancelNote.addEventListener('click', () => closeDialog(noteDialog));

    const btnCloseBackup = document.getElementById('btn-close-backup');
    const btnCancelBackup = document.getElementById('btn-cancel-backup');
    if (btnCloseBackup) btnCloseBackup.addEventListener('click', () => closeDialog(backupDialog));
    if (btnCancelBackup) btnCancelBackup.addEventListener('click', () => closeDialog(backupDialog));

    const btnCloseGuide = document.getElementById('btn-close-guide');
    const btnCancelGuide = document.getElementById('btn-cancel-guide');
    if (btnCloseGuide) btnCloseGuide.addEventListener('click', () => closeDialog(guideDialog));
    if (btnCancelGuide) btnCancelGuide.addEventListener('click', () => closeDialog(guideDialog));

    const btnSearchCancel = document.getElementById('btn-search-cancel');
    if (btnSearchCancel) btnSearchCancel.addEventListener('click', () => window.GardenSearch.close());

    // Nút xác nhận Dialog
    if (btnConfirmCancel) {
      btnConfirmCancel.addEventListener('click', () => closeConfirm());
    }
    if (btnConfirmOk) {
      btnConfirmOk.addEventListener('click', () => {
        const cb = confirmCallback;
        closeConfirm();
        if (typeof cb === 'function') {
          cb();
        }
      });
    }

    // Form submit
    if (noteForm) {
      noteForm.addEventListener('submit', handleNoteFormSubmit);
    }

    // Backup actions
    if (btnExportJson) {
      btnExportJson.addEventListener('click', handleExportJson);
    }
    if (btnExportMd) {
      btnExportMd.addEventListener('click', handleExportMarkdown);
      btnExportRepo.addEventListener('click', handleExportRepoNotes);
      btnCheckRepo.addEventListener('click', handleCheckRepoUpdates);
    }
    if (btnSyncDefaults) {
      btnSyncDefaults.addEventListener('click', handleSyncDefaults);
    }
    if (btnTriggerImport) {
      btnTriggerImport.addEventListener('click', () => {
        if (inputImportFile) inputImportFile.click();
      });
    }
    if (inputImportFile) {
      inputImportFile.addEventListener('change', handleImportFileChange);
    }
    if (btnRestoreDefaults) {
      btnRestoreDefaults.addEventListener('click', handleRestoreDefaults);
    }

    // Nút Đăng nhập / Đăng xuất Admin
    if (btnHeaderAuth) {
      btnHeaderAuth.addEventListener('click', handleAuthButtonClick);
    }

    const btnCloseAuth = document.getElementById('btn-close-auth');
    if (btnCloseAuth) btnCloseAuth.addEventListener('click', () => closeDialog(authDialog));
    if (btnAuthCancel) btnAuthCancel.addEventListener('click', () => closeDialog(authDialog));
    if (btnAuthSubmit) {
      btnAuthSubmit.addEventListener('click', handleAuthSubmit);
    }
    // v15: Enter trong ô mật khẩu — chặn IME composition, preventDefault,
    // chặn phím lặp (e.repeat) và chống submit chồng bằng isAuthSubmitting
    const handleAuthEnter = (e) => {
      if (e.key !== 'Enter') return;
      if (e.isComposing) return; // đang gõ bộ gõ tiếng Việt (IME) thì bỏ qua
      e.preventDefault();
      e.stopPropagation();
      if (e.repeat) return; // giữ phím Enter không gọi submit nhiều lần
      handleAuthSubmit();
    };
    if (authPassword) {
      authPassword.addEventListener('keydown', handleAuthEnter);
    }
    if (authPasswordConfirm) {
      authPasswordConfirm.addEventListener('keydown', handleAuthEnter);
    }

    // Nút Quản lý chủ đề (Admin)
    if (btnHeaderCategories) {
      btnHeaderCategories.addEventListener('click', openCategoryDialog);
    }
    const btnCloseCategories = document.getElementById('btn-close-categories');
    if (btnCloseCategories) btnCloseCategories.addEventListener('click', () => closeDialog(categoryDialog));
    if (btnDoneCategories) btnDoneCategories.addEventListener('click', () => closeDialog(categoryDialog));
    if (btnAddCategory) {
      btnAddCategory.addEventListener('click', handleAddCategory);
    }
    if (newCategoryName) {
      newCategoryName.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') handleAddCategory();
      });
    }
    // (v11) Đã bỏ nút "Đổi mật khẩu" — mật khẩu Admin là FIXED_ADMIN_HASH cố định

    // Reader Mode events
    const btnCloseReader = document.getElementById('btn-close-reader');
    const btnReaderFontDec = document.getElementById('btn-reader-font-dec');
    const btnReaderFontInc = document.getElementById('btn-reader-font-inc');
    if (btnCloseReader) btnCloseReader.addEventListener('click', () => closeDialog(readerDialog));
    if (btnReaderFontDec) btnReaderFontDec.addEventListener('click', () => setReaderFontSize(-1));
    if (btnReaderFontInc) btnReaderFontInc.addEventListener('click', () => setReaderFontSize(1));

    // Đóng dialog khi bấm ra ngoài phần backdrop
    [noteDialog, backupDialog, guideDialog, authDialog, categoryDialog, readerDialog].forEach((d) => {
      if (d) {
        d.addEventListener('click', (e) => {
          const rect = d.getBoundingClientRect();
          const isInDialog = (
            rect.top <= e.clientY &&
            e.clientY <= rect.top + rect.height &&
            rect.left <= e.clientX &&
            e.clientX <= rect.left + rect.width
          );
          if (!isInDialog) {
            closeDialog(d);
          }
        });
      }
    });

    // 6. Khôi phục phiên Admin (nếu còn) rồi render dữ liệu ban đầu
    isAdminMode = window.GardenStore.restoreAdminSession();
    applyAdminMode();

    // 7. v17: nạp notes từ file repo (./data/garden-notes.json) — 404/offline bỏ qua êm
    syncRepoNotesOnLoad(true).then((result) => {
      if (result && result.added + result.updated + result.removed > 0) {
        renderNotes();
        renderSidebarCounts();
        if (!isAdminMode) applyAdminMode();
        showToast(
          `Đã đồng bộ từ repo: +${result.added} mới, ~${result.updated} cập nhật, -${result.removed} xóa`,
          'success'
        );
      }
    });

    // 8. Đăng ký Service Worker
    registerServiceWorker();
  });
})(window);
