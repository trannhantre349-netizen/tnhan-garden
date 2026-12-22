/* TNhan Garden v1 - Store quản lý ghi chú và dữ liệu cục bộ */
(function (window) {
  'use strict';

  const STORAGE_KEY = 'tnhan_garden_v1_notes';
  const THEME_KEY = 'tnhan_garden_v1_theme';
  const FONT_SIZE_KEY = 'tnhan_garden_v1_fontsize';

  const CATEGORIES = [
    'Excel & Office',
    'PowerShell & CMD',
    'Máy in & Mạng',
    'Đời sống'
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
      this.notes = this._loadInitialNotes();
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

      // Khởi tạo từ dữ liệu mẫu nếu chưa có
      const defaults = Array.isArray(window.DEFAULT_TIPS) ? window.DEFAULT_TIPS : [];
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
      return [...CATEGORIES];
    }

    getCategoryCounts() {
      const counts = {
        all: this.notes.length,
        pinned: this.notes.filter((n) => Boolean(n.pinned)).length
      };

      CATEGORIES.forEach((cat) => {
        counts[cat] = this.notes.filter((n) => n.category === cat).length;
      });

      return counts;
    }

    addNote({ title, category, content, code, tags, pinned }) {
      const now = Date.now();
      const newNote = {
        id: 'tip_' + now + '_' + Math.random().toString(36).substring(2, 7),
        title: (title || '').trim(),
        category: CATEGORIES.includes(category) ? category : CATEGORIES[0],
        content: (content || '').trim(),
        code: (code || '').trim(),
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
      const index = this.notes.findIndex((n) => n.id === id);
      if (index === -1) {
        return null;
      }

      const current = this.notes[index];
      const updatedNote = {
        ...current,
        title: fields.title !== undefined ? fields.title.trim() : current.title,
        category: CATEGORIES.includes(fields.category) ? fields.category : current.category,
        content: fields.content !== undefined ? fields.content.trim() : current.content,
        code: fields.code !== undefined ? fields.code.trim() : current.code,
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

    deleteNote(id) {
      const index = this.notes.findIndex((n) => n.id === id);
      if (index === -1) return false;

      this.notes.splice(index, 1);
      this._saveToStorage(this.notes);
      this._notify();
      return true;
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
          category: CATEGORIES.includes(item.category) ? item.category : CATEGORIES[0],
          content: String(item.content || '').trim(),
          code: String(item.code || '').trim(),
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
