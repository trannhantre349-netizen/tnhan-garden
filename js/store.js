/* TNhan Garden v1 - Store quản lý ghi chú và dữ liệu cục bộ */
(function (window) {
  'use strict';

  const STORAGE_KEY = 'tnhan_garden_v1_notes';
  const THEME_KEY = 'tnhan_garden_v1_theme';
  const FONT_SIZE_KEY = 'tnhan_garden_v1_fontsize';
  const CATEGORIES_KEY = 'tnhan_garden_v1_categories';
  const ADMIN_SESSION_KEY = 'tnhan_garden_v1_admin_session';
  const DELETED_REPO_KEY = 'tnhan_garden_v1_deleted_repo_ids';

  const DEFAULT_CATEGORIES = [
    'Excel & Office',
    'PowerShell & CMD',
    'Máy in & Mạng',
    'Đời sống',
    'Windows & Sự cố'
  ];

  // Hàm chuyển đổi tiếng Việt có dấu sang không dấu để tìm kiếm thông minh
  function removeDiacritics(str) {
    if (!str || typeof str !== 'string') return '';
    return str
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .toLowerCase()
      .trim();
  }

  class GardenStore {
    constructor() {
      this.listeners = [];
      this._admin = false;
      this.notes = this._loadInitialNotes();
      this.categories = this._loadCategories();
      this._syncCategories();
    }

    /* ------------------------------------------------------------------
       Chế độ Admin / Khách (chỉ đọc)
       ------------------------------------------------------------------ */
    setAdminMode(enabled) {
      this._admin = Boolean(enabled);
      try {
        if (this._admin) {
          sessionStorage.setItem(ADMIN_SESSION_KEY, '1');
        } else {
          sessionStorage.removeItem(ADMIN_SESSION_KEY);
        }
      } catch (err) {
        // sessionStorage không khả dụng (chế độ riêng tư...) -> chỉ giữ trong bộ nhớ
      }
    }

    isAdminMode() {
      return this._admin;
    }

    restoreAdminSession() {
      try {
        this._admin = sessionStorage.getItem(ADMIN_SESSION_KEY) === '1';
      } catch (err) {
        this._admin = false;
      }
      return this._admin;
    }

    /* ------------------------------------------------------------------
       Quản lý danh sách chủ đề động
       ------------------------------------------------------------------ */
    _loadCategories() {
      try {
        const stored = localStorage.getItem(CATEGORIES_KEY);
        if (stored) {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed)) {
            const cleaned = parsed
              .filter((c) => typeof c === 'string')
              .map((c) => c.trim())
              .filter((c) => c.length > 0);
            if (cleaned.length > 0) {
              return cleaned;
            }
          }
        }
      } catch (err) {
        console.error('Lỗi khi đọc danh sách chủ đề:', err);
      }
      return [...DEFAULT_CATEGORIES];
    }

    _saveCategories() {
      try {
        localStorage.setItem(CATEGORIES_KEY, JSON.stringify(this.categories));
      } catch (err) {
        console.error('Lỗi khi ghi danh sách chủ đề:', err);
      }
    }

    _syncCategories() {
      // Đảm bảo mọi chủ đề đang được thẻ sử dụng đều nằm trong danh sách
      let changed = false;
      this.notes.forEach((note) => {
        if (note.category && !this.categories.includes(note.category)) {
          this.categories.push(note.category);
          changed = true;
        }
      });
      if (changed) {
        this._saveCategories();
        return;
      }
      try {
        if (!localStorage.getItem(CATEGORIES_KEY)) {
          this._saveCategories();
        }
      } catch (err) {
        // localStorage không khả dụng
      }
    }

    getCategories() {
      return [...this.categories];
    }

    _normalizeCategoryName(name) {
      return (name || '').trim().replace(/\s+/g, ' ');
    }

    addCategory(name) {
      if (!this._admin) return false;
      const clean = this._normalizeCategoryName(name);
      if (!clean) return false;
      const lower = clean.toLowerCase();
      if (this.categories.some((c) => c.toLowerCase() === lower)) return false;
      this.categories.push(clean);
      this._saveCategories();
      this._notify();
      return true;
    }

    renameCategory(oldName, newName) {
      if (!this._admin) return false;
      const clean = this._normalizeCategoryName(newName);
      if (!clean || clean === oldName) return false;
      const lower = clean.toLowerCase();
      if (this.categories.some((c) => c !== oldName && c.toLowerCase() === lower)) return false;

      const index = this.categories.indexOf(oldName);
      if (index === -1) return false;
      this.categories[index] = clean;

      this.notes.forEach((note) => {
        if (note.category === oldName) {
          note.category = clean;
          note.updatedAt = Date.now();
        }
      });

      this._saveCategories();
      this._saveToStorage(this.notes);
      this._notify();
      return true;
    }

    deleteCategory(name) {
      if (!this._admin) return false;
      if (this.categories.length <= 1) return false;
      if (!this.categories.includes(name)) return false;

      const fallback = this.categories.find((c) => c !== name);
      this.notes.forEach((note) => {
        if (note.category === name) {
          note.category = fallback;
          note.updatedAt = Date.now();
        }
      });

      this.categories = this.categories.filter((c) => c !== name);
      this._saveCategories();
      this._saveToStorage(this.notes);
      this._notify();
      return true;
    }

    _loadInitialNotes() {
      try {
        const stored = localStorage.getItem(STORAGE_KEY);
        if (stored) {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed) && parsed.length > 0) {
            return parsed;
          }
        }
      } catch (err) {
        console.error('Lỗi khi đọc localStorage:', err);
      }

      // Khởi tạo từ dữ liệu mẫu nếu chưa có (clone để không làm bẩn DEFAULT_TIPS)
      const defaults = Array.isArray(window.DEFAULT_TIPS)
        ? JSON.parse(JSON.stringify(window.DEFAULT_TIPS))
        : [];
      this._saveToStorage(defaults);
      return defaults;
    }

    _saveToStorage(notes) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(notes));
      } catch (err) {
        console.error('Lỗi khi ghi localStorage:', err);
      }
    }

    _notify() {
      const notesCopy = this.getAll();
      this.listeners.forEach((listener) => {
        try {
          listener(notesCopy);
        } catch (err) {
          console.error('Lỗi thực thi listener:', err);
        }
      });
    }

    subscribe(listener) {
      if (typeof listener === 'function') {
        this.listeners.push(listener);
      }
      return () => {
        this.listeners = this.listeners.filter((fn) => fn !== listener);
      };
    }

    getAll() {
      return JSON.parse(JSON.stringify(this.notes));
    }

    getById(id) {
      return this.notes.find((item) => item.id === id) || null;
    }

    getCategories() {
      return [...this.categories];
    }

    getCategoryCounts() {
      const counts = {
        all: this.notes.length,
        pinned: this.notes.filter((n) => Boolean(n.pinned)).length
      };

      this.categories.forEach((cat) => {
        counts[cat] = this.notes.filter((n) => n.category === cat).length;
      });

      return counts;
    }

    _resolveCategory(category) {
      return this.categories.includes(category) ? category : this.categories[0];
    }

    // Chỉ chấp nhận http:// hoặc https:// — chặn javascript:/data: chống XSS
    _sanitizeUrl(url) {
      const u = (url || '').trim();
      if (!u) return '';
      try {
        const parsed = new URL(u);
        if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
          return u;
        }
      } catch (err) {
        // URL không hợp lệ
      }
      return '';
    }

    addNote({ title, category, content, code, tags, pinned, url }) {
      if (!this._admin) return null;
      const now = Date.now();
      const newNote = {
        id: 'tip_' + now + '_' + Math.random().toString(36).substring(2, 7),
        title: (title || '').trim(),
        category: this._resolveCategory(category),
        content: (content || '').trim(),
        code: (code || '').trim(),
        url: this._sanitizeUrl(url),
        tags: Array.isArray(tags) ? tags : this._parseTags(tags),
        pinned: Boolean(pinned),
        createdAt: now,
        updatedAt: now
      };

      this.notes.unshift(newNote);
      this._saveToStorage(this.notes);
      this._notify();
      return newNote;
    }

    updateNote(id, fields) {
      if (!this._admin) return null;
      const index = this.notes.findIndex((n) => n.id === id);
      if (index === -1) {
        return null;
      }

      const current = this.notes[index];
      const updatedNote = {
        ...current,
        title: fields.title !== undefined ? fields.title.trim() : current.title,
        category: fields.category !== undefined
          ? this._resolveCategory(fields.category)
          : current.category,
        content: fields.content !== undefined ? fields.content.trim() : current.content,
        code: fields.code !== undefined ? fields.code.trim() : current.code,
        url: fields.url !== undefined ? this._sanitizeUrl(fields.url) : current.url,
        tags: fields.tags !== undefined
          ? (Array.isArray(fields.tags) ? fields.tags : this._parseTags(fields.tags))
          : current.tags,
        pinned: fields.pinned !== undefined ? Boolean(fields.pinned) : current.pinned,
        updatedAt: Date.now()
      };

      this.notes[index] = updatedNote;
      this._saveToStorage(this.notes);
      this._notify();
      return updatedNote;
    }

    /* ------------------------------------------------------------------
       Thao tác hàng loạt (Bulk Actions) - chỉ Admin
       ------------------------------------------------------------------ */
    _bulkUpdate(ids, applyFn) {
      if (!this._admin) return 0;
      const idSet = new Set(Array.isArray(ids) ? ids : []);
      if (idSet.size === 0) return 0;
      let changed = 0;
      this.notes.forEach((note) => {
        if (idSet.has(note.id)) {
          applyFn(note);
          changed++;
        }
      });
      if (changed > 0) {
        this._saveToStorage(this.notes);
        this._notify();
      }
      return changed;
    }

    bulkSetCategory(ids, category) {
      const resolved = this._resolveCategory(category);
      return this._bulkUpdate(ids, (note) => {
        note.category = resolved;
        note.updatedAt = Date.now();
      });
    }

    bulkSetPinned(ids, pinned) {
      const value = Boolean(pinned);
      return this._bulkUpdate(ids, (note) => {
        note.pinned = value;
        note.updatedAt = Date.now();
      });
    }

    bulkDelete(ids) {
      if (!this._admin) return 0;
      const idSet = new Set(Array.isArray(ids) ? ids : []);
      if (idSet.size === 0) return 0;
      const before = this.notes.length;
      const removedNotes = this.notes.filter((n) => idSet.has(n.id));
      this.notes = this.notes.filter((n) => !idSet.has(n.id));
      const removed = before - this.notes.length;
      if (removed > 0) {
        removedNotes.forEach((n) => this._markRepoDeleted(n.id));
        this._saveToStorage(this.notes);
        this._notify();
      }
      return removed;
    }

    deleteNote(id) {
      if (!this._admin) return false;
      const index = this.notes.findIndex((n) => n.id === id);
      if (index === -1) return false;

      this.notes.splice(index, 1);
      this._markRepoDeleted(id);
      this._saveToStorage(this.notes);
      this._notify();
      return true;
    }

    restoreNote(note, index) {
      if (!this._admin) return false;
      if (!note || this.notes.some((n) => n.id === note.id)) return false;

      const copy = JSON.parse(JSON.stringify(note));
      const pos = Number.isInteger(index)
        ? Math.max(0, Math.min(index, this.notes.length))
        : this.notes.length;
      this.notes.splice(pos, 0, copy);
      this._unmarkRepoDeleted(note.id); // Hoàn tác xóa -> gỡ tombstone repo
      this._saveToStorage(this.notes);
      this._notify();
      return true;
    }

    /* Chỉ THÊM các thẻ mẫu còn thiếu (so khớp theo id) — không ghi đè
       ghi chú cá nhân hay thẻ mẫu người dùng đã tự chỉnh sửa. */
    syncNewDefaultTips() {
      if (!this._admin) return 0;
      const defaults = Array.isArray(window.DEFAULT_TIPS) ? window.DEFAULT_TIPS : [];
      const existingIds = new Set(this.notes.map((n) => n.id));
      let added = 0;

      defaults.forEach((d) => {
        if (d && d.id && !existingIds.has(d.id)) {
          this.notes.push(JSON.parse(JSON.stringify(d)));
          added++;
        }
      });

      if (added > 0) {
        this._saveToStorage(this.notes);
        this._syncCategories();
        this._notify();
      }
      return added;
    }

    /* ------------------------------------------------------------------
       Tombstone: ghi nhớ id thẻ đã xóa để file repo không "hồi sinh" chúng
       ------------------------------------------------------------------ */
    _loadDeletedRepoIds() {
      try {
        const raw = localStorage.getItem(DELETED_REPO_KEY);
        const parsed = raw ? JSON.parse(raw) : {};
        return parsed && typeof parsed === 'object' ? parsed : {};
      } catch (err) {
        return {};
      }
    }

    _saveDeletedRepoIds(map) {
      try {
        localStorage.setItem(DELETED_REPO_KEY, JSON.stringify(map));
      } catch (err) {
        // localStorage không khả dụng
      }
    }

    _markRepoDeleted(id) {
      const map = this._loadDeletedRepoIds();
      map[id] = Date.now();
      this._saveDeletedRepoIds(map);
    }

    _unmarkRepoDeleted(id) {
      const map = this._loadDeletedRepoIds();
      if (id in map) {
        delete map[id];
        this._saveDeletedRepoIds(map);
      }
    }

    /* ------------------------------------------------------------------
       v17: Đồng bộ qua ./data/garden-notes.json trong repo GitHub
       ------------------------------------------------------------------ */
    _normalizeRepoNote(item) {
      if (!item || typeof item !== 'object') return null;
      const id = item.id !== undefined && item.id !== null ? String(item.id).trim() : '';
      const title = String(item.title || '').trim();
      if (!id || !title) return null;
      const num = (v) => (typeof v === 'number' && isFinite(v) ? v : 0);
      return {
        id,
        title,
        category: String(item.category || '').trim(),
        content: String(item.content || '').trim(),
        code: String(item.code || '').trim(),
        url: this._sanitizeUrl(item.url),
        tags: Array.isArray(item.tags)
          ? item.tags.map((t) => String(t).trim()).filter(Boolean)
          : this._parseTags(String(item.tags || '')),
        pinned: Boolean(item.pinned),
        createdAt: num(item.createdAt) || Date.now(),
        updatedAt: num(item.updatedAt)
      };
    }

    /* Gộp payload garden-notes.json vào dữ liệu cục bộ.
       Chạy được cả khi là Khách (chỉ đọc vẫn nhận ghi chú mới từ repo).
       Trả về { added, updated, removed }. */
    mergeRepoNotes(payload) {
      const result = { added: 0, updated: 0, removed: 0 };
      if (!payload || typeof payload !== 'object') return result;

      const repoUpdatedAt = typeof payload.updatedAt === 'number' ? payload.updatedAt : 0;
      let changed = false;
      let catsChanged = false;
      const tombstones = this._loadDeletedRepoIds();
      let tombstonesChanged = false;

      // 1) Chủ đề mới từ repo — không bao giờ xóa chủ đề cục bộ
      if (Array.isArray(payload.categories)) {
        payload.categories.forEach((c) => {
          const clean = this._normalizeCategoryName(String(c || ''));
          if (!clean) return;
          const lower = clean.toLowerCase();
          if (!this.categories.some((x) => x.toLowerCase() === lower)) {
            this.categories.push(clean);
            catsChanged = true;
            changed = true;
          }
        });
      }

      // 2) Xóa theo deletedNoteIds của repo (xử lý trước để chặn hồi sinh ở bước 3)
      const deletedIds = Array.isArray(payload.deletedNoteIds) ? payload.deletedNoteIds : [];
      deletedIds.forEach((entry) => {
        const id = typeof entry === 'string' ? entry : (entry && entry.id ? String(entry.id) : '');
        if (!id) return;
        const idx = this.notes.findIndex((n) => n.id === id);
        if (idx !== -1 && (this.notes[idx].updatedAt || 0) <= repoUpdatedAt) {
          this.notes.splice(idx, 1);
          result.removed++;
          changed = true;
        }
        if (!(id in tombstones)) {
          tombstones[id] = repoUpdatedAt || Date.now();
          tombstonesChanged = true;
        }
      });
      if (tombstonesChanged) {
        this._saveDeletedRepoIds(tombstones);
      }

      // 3) Gộp notes: thêm id mới, chỉ ghi đè khi repo mới hơn local
      if (Array.isArray(payload.notes)) {
        payload.notes.forEach((item) => {
          const repo = this._normalizeRepoNote(item);
          if (!repo) return;
          const localIdx = this.notes.findIndex((n) => n.id === repo.id);
          if (localIdx === -1) {
            // Local đã xóa id này sau phiên bản repo -> không cho hồi sinh
            const ts = tombstones[repo.id];
            if (typeof ts === 'number' && ts >= repo.updatedAt) return;
            repo.category = this._resolveCategory(repo.category);
            this.notes.push(repo);
            result.added++;
            changed = true;
          } else {
            const local = this.notes[localIdx];
            if (repo.updatedAt > (local.updatedAt || 0)) {
              repo.category = this._resolveCategory(repo.category);
              if (!repo.createdAt) repo.createdAt = local.createdAt;
              this.notes[localIdx] = repo;
              result.updated++;
              changed = true;
            }
          }
        });
      }

      if (changed) {
        if (catsChanged) this._saveCategories();
        this._saveToStorage(this.notes);
        this._syncCategories();
        this._notify();
      }
      return result;
    }

    /* Xuất payload garden-notes.json chuẩn để chép đè vào repo.
       Chỉ Admin. excludePrivateTag=true (mặc định) loại thẻ #private/#riengtu. */
    buildRepoNotesPayload(options) {
      if (!this._admin) return null;
      const opts = options || {};
      const excludePrivate = opts.excludePrivateTag !== false;
      const PRIVATE_TAGS = ['private', '#private', 'riengtu', '#riengtu'];
      const isPrivate = (n) =>
        Array.isArray(n.tags) &&
        n.tags.some((t) => PRIVATE_TAGS.includes(String(t).trim().toLowerCase()));

      const notes = this.notes
        .filter((n) => !(excludePrivate && isPrivate(n)))
        .map((n) => JSON.parse(JSON.stringify(n)))
        .sort((a, b) => String(a.id).localeCompare(String(b.id)));

      const tombstones = this._loadDeletedRepoIds();
      const deletedNoteIds = Object.keys(tombstones)
        .map((id) => ({ id, deletedAt: tombstones[id] }))
        .sort((a, b) => String(a.id).localeCompare(String(b.id)));

      return {
        version: 1,
        app: 'tnhan-garden',
        updatedAt: Date.now(),
        categories: [...this.categories].sort((a, b) => a.localeCompare(b)),
        notes,
        deletedNoteIds
      };
    }

    duplicateNote(id) {
      if (!this._admin) return null;
      const source = this.getById(id);
      if (!source) return null;

      const now = Date.now();
      const copy = {
        ...JSON.parse(JSON.stringify(source)),
        id: 'tip_' + now + '_' + Math.random().toString(36).substring(2, 7),
        title: (source.title || '') + ' (bản sao)',
        pinned: false,
        createdAt: now,
        updatedAt: now
      };

      this.notes.unshift(copy);
      this._saveToStorage(this.notes);
      this._notify();
      return copy;
    }

    togglePin(id) {
      const note = this.getById(id);
      if (!note) return false;
      return this.updateNote(id, { pinned: !note.pinned });
    }

    _parseTags(tagsInput) {
      if (!tagsInput || typeof tagsInput !== 'string') return [];
      return tagsInput
        .split(',')
        .map((t) => t.trim())
        .filter((t) => t.length > 0);
    }

    filterNotes(categoryFilter, searchQuery) {
      let result = [...this.notes];

      if (categoryFilter === 'Đã ghim') {
        result = result.filter((n) => Boolean(n.pinned));
      } else if (categoryFilter && categoryFilter !== 'Tất cả') {
        result = result.filter((n) => n.category === categoryFilter);
      }

      if (searchQuery && typeof searchQuery === 'string') {
        const queryNorm = removeDiacritics(searchQuery);
        if (queryNorm.length > 0) {
          result = result.filter((n) => {
            const titleNorm = removeDiacritics(n.title);
            const contentNorm = removeDiacritics(n.content);
            const codeNorm = removeDiacritics(n.code);
            const tagsNorm = (n.tags || []).map(removeDiacritics).join(' ');
            const catNorm = removeDiacritics(n.category);

            return (
              titleNorm.includes(queryNorm) ||
              contentNorm.includes(queryNorm) ||
              codeNorm.includes(queryNorm) ||
              tagsNorm.includes(queryNorm) ||
              catNorm.includes(queryNorm)
            );
          });
        }
      }

      // Sắp xếp: Đã ghim lên trước, sau đó theo thời gian cập nhật mới nhất
      result.sort((a, b) => {
        const aPinned = a.pinned ? 1 : 0;
        const bPinned = b.pinned ? 1 : 0;
        if (aPinned !== bPinned) {
          return bPinned - aPinned;
        }
        return (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0);
      });

      return result;
    }

    exportJSON() {
      const exportData = {
        app: 'tnhan-garden',
        version: '1.0',
        exportedAt: new Date().toISOString(),
        count: this.notes.length,
        notes: this.notes
      };
      return JSON.stringify(exportData, null, 2);
    }

    importJSON(jsonString) {
      if (!this._admin) {
        return { success: false, count: 0, error: 'Chế độ Khách chỉ cho phép xem.' };
      }
      if (!jsonString || typeof jsonString !== 'string') {
        throw new Error('Dữ liệu JSON không hợp lệ hoặc rỗng.');
      }

      let parsed;
      try {
        parsed = JSON.parse(jsonString);
      } catch (err) {
        throw new Error('Cú pháp JSON không hợp lệ: ' + err.message);
      }

      let rawNotes = [];
      if (Array.isArray(parsed)) {
        rawNotes = parsed;
      } else if (parsed && Array.isArray(parsed.notes)) {
        rawNotes = parsed.notes;
      } else {
        throw new Error('Tệp sao lưu không chứa danh sách ghi chú hợp lệ.');
      }

      if (rawNotes.length === 0) {
        throw new Error('Danh sách ghi chú trong tệp rỗng.');
      }

      // Kiểm tra và chuẩn hóa từng ghi chú
      const validated = rawNotes.map((item, index) => {
        if (!item || typeof item !== 'object' || !item.title) {
          throw new Error(`Ghi chú tại vị trí ${index + 1} thiếu tiêu đề.`);
        }
        return {
          id: item.id || ('tip_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7)),
          title: String(item.title).trim(),
          category: this._resolveCategory(item.category),
          content: String(item.content || '').trim(),
          code: String(item.code || '').trim(),
          url: this._sanitizeUrl(item.url),
          tags: Array.isArray(item.tags)
            ? item.tags.map((t) => String(t).trim()).filter(Boolean)
            : this._parseTags(String(item.tags || '')),
          pinned: Boolean(item.pinned),
          createdAt: typeof item.createdAt === 'number' ? item.createdAt : Date.now(),
          updatedAt: typeof item.updatedAt === 'number' ? item.updatedAt : Date.now()
        };
      });

      this.notes = validated;
      this._saveToStorage(this.notes);
      this._notify();

      return {
        success: true,
        count: validated.length
      };
    }

    restoreDefaults() {
      if (!this._admin) return 0;
      const defaults = Array.isArray(window.DEFAULT_TIPS)
        ? JSON.parse(JSON.stringify(window.DEFAULT_TIPS))
        : [];
      this.notes = defaults;
      this._saveToStorage(this.notes);
      this._notify();
      return defaults.length;
    }
  }

  window.GardenStore = new GardenStore();
  window.GardenHelper = {
    removeDiacritics: removeDiacritics,
    THEME_KEY: THEME_KEY,
    FONT_SIZE_KEY: FONT_SIZE_KEY
  };
})(window);
