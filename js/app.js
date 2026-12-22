/* TNhan Garden v1 - Ứng dụng điều phối giao diện chính (App Orchestrator) */
(function (window) {
  'use strict';

  // Biến trạng thái UI
  let currentCategory = 'Tất cả';
  let activeSearchQuery = '';

  // Khởi tạo các phần tử DOM chính
  let categoryFilterListEl;
  let notesGridEl;
  let emptyStateEl;
  let statusInfoEl;
  let statusFilterBadgeWrapEl;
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
  let noteDialogTitle;

  // Backup Elements
  let btnExportJson;
  let btnTriggerImport;
  let inputImportFile;
  let btnRestoreDefaults;

  // Confirm Dialog Elements
  let confirmDialogTitle;
  let confirmDialogMessage;
  let btnConfirmCancel;
  let btnConfirmOk;
  let confirmCallback = null;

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
     Hiển thị thanh lọc chủ đề (Category Filter Bar)
     ========================================================================== */
  function renderFilterBar() {
    while (categoryFilterListEl.firstChild) {
      categoryFilterListEl.removeChild(categoryFilterListEl.firstChild);
    }

    const counts = window.GardenStore.getCategoryCounts();
    const categories = ['Tất cả', 'Đã ghim', ...window.GardenStore.getCategories()];

    categories.forEach((cat) => {
      const pill = document.createElement('button');
      pill.type = 'button';
      pill.className = 'filter-pill' + (cat === currentCategory ? ' active' : '');

      const nameSpan = document.createElement('span');
      nameSpan.textContent = cat;

      const countSpan = document.createElement('span');
      countSpan.className = 'pill-count';
      if (cat === 'Tất cả') {
        countSpan.textContent = counts.all;
      } else if (cat === 'Đã ghim') {
        countSpan.textContent = counts.pinned;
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

    const notes = window.GardenStore.filterNotes(currentCategory, activeSearchQuery);

    // Cập nhật thanh trạng thái
    if (activeSearchQuery) {
      statusInfoEl.textContent = `Tìm thấy ${notes.length} thẻ theo từ khóa: "${activeSearchQuery}"`;
      renderSearchClearBadge();
    } else {
      statusInfoEl.textContent = `Đang hiển thị: ${currentCategory} (${notes.length} thẻ)`;
      clearSearchBadge();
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
      topRow.appendChild(catBadge);
      topRow.appendChild(topActions);

      // 2. Tiêu đề
      const titleEl = document.createElement('h2');
      titleEl.className = 'card-title';
      titleEl.textContent = note.title;

      // 3. Nội dung tóm tắt
      const contentEl = document.createElement('p');
      contentEl.className = 'card-content';
      contentEl.textContent = note.content || '';

      card.appendChild(topRow);
      card.appendChild(titleEl);
      if (note.content) {
        card.appendChild(contentEl);
      }

      // 4. Khối lệnh / Mã (nếu có) kèm nút Sao chép 1 chạm
      if (note.code) {
        const codeWrapper = document.createElement('div');
        codeWrapper.className = 'code-wrapper';

        const preEl = document.createElement('pre');
        const codeEl = document.createElement('code');
        codeEl.textContent = note.code;
        preEl.appendChild(codeEl);

        const copyBtn = document.createElement('button');
        copyBtn.type = 'button';
        copyBtn.className = 'btn-copy';
        copyBtn.textContent = 'Sao chép';
        copyBtn.title = 'Sao chép vào bộ nhớ tạm';

        copyBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          copyToClipboard(note.code, copyBtn);
        });

        codeWrapper.appendChild(preEl);
        codeWrapper.appendChild(copyBtn);
        card.appendChild(codeWrapper);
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
            activeSearchQuery = tagText;
            renderNotes();
          });

          tagsWrapper.appendChild(tagSpan);
        });

        card.appendChild(tagsWrapper);
      }

      // 6. Chân thẻ - Nút hành động Sửa & Xóa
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

      const deleteBtn = document.createElement('button');
      deleteBtn.type = 'button';
      deleteBtn.className = 'btn-card-action btn-card-delete';
      deleteBtn.textContent = 'Xóa';
      deleteBtn.title = 'Xóa thẻ ghi chú này';
      deleteBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        showConfirm({
          title: 'Xóa thẻ ghi chú',
          message: `Bạn có chắc chắn muốn xóa thẻ "${note.title}" không? Thao tác này không thể hoàn tác.`,
          okText: 'Xóa ngay',
          isDanger: true,
          onConfirm: () => {
            window.GardenStore.deleteNote(note.id);
            showToast('Đã xóa thẻ ghi chú', 'success');
          }
        });
      });

      footerEl.appendChild(editBtn);
      footerEl.appendChild(deleteBtn);
      card.appendChild(footerEl);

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
     Hiển thị / Hủy thẻ xóa từ khóa tìm kiếm
     ========================================================================== */
  function renderSearchClearBadge() {
    while (statusFilterBadgeWrapEl.firstChild) {
      statusFilterBadgeWrapEl.removeChild(statusFilterBadgeWrapEl.firstChild);
    }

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
      activeSearchQuery = '';
      renderNotes();
    });

    badge.appendChild(textSpan);
    badge.appendChild(clearBtn);
    statusFilterBadgeWrapEl.appendChild(badge);
  }

  function clearSearchBadge() {
    while (statusFilterBadgeWrapEl.firstChild) {
      statusFilterBadgeWrapEl.removeChild(statusFilterBadgeWrapEl.firstChild);
    }
  }

  /* ==========================================================================
     Modal Thêm / Sửa ghi chú
     ========================================================================== */
  function openAddNoteModal() {
    noteForm.reset();
    formNoteId.value = '';
    noteDialogTitle.textContent = 'Thêm ghi chú mới';
    if (currentCategory !== 'Tất cả' && currentCategory !== 'Đã ghim') {
      formNoteCategory.value = currentCategory;
    } else {
      formNoteCategory.value = 'Excel & Office';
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
    const tags = formNoteTags.value;
    const pinned = formNotePinned.checked;

    if (id) {
      window.GardenStore.updateNote(id, {
        title,
        category,
        content,
        code,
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
        tags,
        pinned
      });
      showToast('Đã lưu thẻ mẹo mới!', 'success');
    }

    closeDialog(noteDialog);
  }

  /* ==========================================================================
     Modal Sao lưu & Khôi phục
     ========================================================================== */
  function handleExportJson() {
    try {
      const jsonStr = window.GardenStore.exportJSON();
      const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const now = new Date();
      const dateStr = now.toISOString().slice(0, 10);
      const a = document.createElement('a');
      a.href = url;
      a.download = `tnhan-garden-backup-${dateStr}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast('Đã tải tệp sao lưu JSON về máy!', 'success');
    } catch (err) {
      showToast('Lỗi khi xuất tệp: ' + err.message, 'error');
    }
  }

  function handleImportFileChange(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = function (event) {
      try {
        const text = event.target.result;
        const result = window.GardenStore.importJSON(text);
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

  function handleRestoreDefaults() {
    showConfirm({
      title: 'Khôi phục 10 mẹo mẫu mặc định',
      message: 'Hành động này sẽ đặt lại kho dữ liệu về 10 mẹo ban đầu. Bạn có chắc chắn không?',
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
    // 1. Gán phần tử DOM
    categoryFilterListEl = document.getElementById('category-filter-list');
    notesGridEl = document.getElementById('notes-grid');
    emptyStateEl = document.getElementById('empty-state');
    statusInfoEl = document.getElementById('status-info');
    statusFilterBadgeWrapEl = document.getElementById('status-filter-badge-wrap');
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
    noteDialogTitle = document.getElementById('note-dialog-title');

    // Backup elements
    btnExportJson = document.getElementById('btn-export-json');
    btnTriggerImport = document.getElementById('btn-trigger-import');
    inputImportFile = document.getElementById('input-import-file');
    btnRestoreDefaults = document.getElementById('btn-restore-defaults');

    // Confirm elements
    confirmDialogTitle = document.getElementById('confirm-dialog-title');
    confirmDialogMessage = document.getElementById('confirm-dialog-message');
    btnConfirmCancel = document.getElementById('btn-confirm-cancel');
    btnConfirmOk = document.getElementById('btn-confirm-ok');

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
        activeSearchQuery = '';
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

    // Đóng dialog khi bấm ra ngoài phần backdrop
    [noteDialog, backupDialog, guideDialog].forEach((d) => {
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

    // 6. Render dữ liệu ban đầu
    renderFilterBar();
    renderNotes();

    // 7. Đăng ký Service Worker
    registerServiceWorker();
  });
})(window);
