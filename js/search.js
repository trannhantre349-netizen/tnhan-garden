/* TNhan Garden v1 - Modal Tìm kiếm nhanh (Ctrl + K) */
(function (window) {
  'use strict';

  // Chuẩn hóa chuỗi: bỏ dấu tiếng Việt, chữ thường, trim — để gõ không dấu vẫn khớp
  function normalizeText(str) {
    if (!str || typeof str !== 'string') return '';
    return str
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
  }


  class GardenSearch {
    constructor() {
      this.dialog = null;
      this.input = null;
      this.resultsContainer = null;
      this.countBadge = null;
      this.selectedIndex = -1;
      this.currentResults = [];
      this.onSelectCallback = null;
    }

    init({ onSelect }) {
      this.onSelectCallback = onSelect;
      this.dialog = document.getElementById('search-dialog');
      this.input = document.getElementById('search-input');
      this.resultsContainer = document.getElementById('search-results');
      this.countBadge = document.getElementById('search-count');
      const closeBtn = document.getElementById('btn-close-search');

      if (!this.dialog || !this.input || !this.resultsContainer) {
        console.error('Không tìm thấy các phần tử của search-dialog.');
        return;
      }

      // Đóng modal khi bấm nút đóng
      if (closeBtn) {
        closeBtn.addEventListener('click', () => this.close());
      }

      // Đóng khi bấm ra ngoài phần backdrop
      this.dialog.addEventListener('click', (e) => {
        const rect = this.dialog.getBoundingClientRect();
        const isInDialog = (
          rect.top <= e.clientY &&
          e.clientY <= rect.top + rect.height &&
          rect.left <= e.clientX &&
          e.clientX <= rect.left + rect.width
        );
        if (!isInDialog) {
          this.close();
        }
      });

      // Lắng nghe gõ phím tìm kiếm
      this.input.addEventListener('input', () => {
        this.performSearch(this.input.value);
      });

      // Lắng nghe phím điều hướng (ArrowUp, ArrowDown, Enter)
      this.input.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          this.moveSelection(1);
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          this.moveSelection(-1);
        } else if (e.key === 'Enter') {
          e.preventDefault();
          this.selectCurrent();
        }
      });

      // Lắng nghe phím tắt toàn cục Ctrl + K / Cmd + K
      window.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
          e.preventDefault();
          this.open();
        }
      });
    }

    open() {
      if (!this.dialog) return;
      if (typeof this.dialog.showModal === 'function') {
        if (!this.dialog.open) {
          this.dialog.showModal();
        }
      } else {
        this.dialog.setAttribute('open', '');
      }

      this.input.value = '';
      this.selectedIndex = -1;
      this.performSearch('');
      setTimeout(() => {
        this.input.focus();
      }, 50);
    }

    close() {
      if (!this.dialog) return;
      if (typeof this.dialog.close === 'function') {
        if (this.dialog.open) {
          this.dialog.close();
        }
      } else {
        this.dialog.removeAttribute('open');
      }
    }

    performSearch(rawQuery) {
      const query = (rawQuery || '').trim();
      const allNotes = window.GardenStore.getAll();

      let results = [];
      if (!query) {
        // Nếu chưa nhập gì, hiển thị danh sách mới nhất hoặc ghim
        results = window.GardenStore.filterNotes('Tất cả', '');
      } else {
        const queryNorm = normalizeText(query);
        // So khớp theo token: mọi từ khóa phải xuất hiện trong tổng hợp các trường
        const tokens = queryNorm.split(' ').filter((t) => t.length > 0);
        results = allNotes.filter((note) => {
          const haystack = [
            normalizeText(note.title),
            normalizeText(note.content),
            normalizeText(note.code),
            (note.tags || []).map(normalizeText).join(' '),
            normalizeText(note.category)
          ].join(' ');

          return tokens.every((token) => haystack.includes(token));
        });
      }

      this.currentResults = results;
      this.selectedIndex = results.length > 0 ? 0 : -1;
      this.renderResults();
    }

    moveSelection(direction) {
      if (this.currentResults.length === 0) return;
      this.selectedIndex += direction;

      if (this.selectedIndex >= this.currentResults.length) {
        this.selectedIndex = 0;
      } else if (this.selectedIndex < 0) {
        this.selectedIndex = this.currentResults.length - 1;
      }

      this.updateActiveItem();
    }

    updateActiveItem() {
      const items = this.resultsContainer.querySelectorAll('.search-result-item');
      items.forEach((el, idx) => {
        if (idx === this.selectedIndex) {
          el.classList.add('active');
          el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        } else {
          el.classList.remove('active');
        }
      });
    }

    selectCurrent() {
      if (this.selectedIndex >= 0 && this.selectedIndex < this.currentResults.length) {
        const note = this.currentResults[this.selectedIndex];
        this.selectNote(note);
      }
    }

    selectNote(note) {
      this.close();
      if (typeof this.onSelectCallback === 'function') {
        this.onSelectCallback(note);
      }
    }

    renderResults() {
      // Dọn sạch kết quả cũ bằng DOM API an toàn (không chèn HTML string)
      while (this.resultsContainer.firstChild) {
        this.resultsContainer.removeChild(this.resultsContainer.firstChild);
      }

      if (this.countBadge) {
        this.countBadge.textContent = `${this.currentResults.length} kết quả`;
      }

      if (this.currentResults.length === 0) {
        const emptyDiv = document.createElement('div');
        emptyDiv.className = 'search-empty';

        const iconEl = document.createElement('div');
        iconEl.className = 'search-empty-icon';
        iconEl.textContent = '🔍';

        const textEl = document.createElement('p');
        textEl.textContent = 'Không tìm thấy thẻ ghi chú nào phù hợp.';

        emptyDiv.appendChild(iconEl);
        emptyDiv.appendChild(textEl);
        this.resultsContainer.appendChild(emptyDiv);
        return;
      }

      this.currentResults.forEach((note, index) => {
        const itemBtn = document.createElement('button');
        itemBtn.type = 'button';
        itemBtn.className = 'search-result-item' + (index === this.selectedIndex ? ' active' : '');
        itemBtn.setAttribute('data-id', note.id);

        // Header dòng kết quả: Thẻ danh mục & Ghim
        const topRow = document.createElement('div');
        topRow.className = 'search-item-top';

        const catBadge = document.createElement('span');
        catBadge.className = 'badge-category';
        catBadge.textContent = note.category;
        topRow.appendChild(catBadge);

        if (note.pinned) {
          const pinBadge = document.createElement('span');
          pinBadge.className = 'badge-pinned';
          pinBadge.textContent = '📌 Đã ghim';
          topRow.appendChild(pinBadge);
        }

        // Tiêu đề
        const titleEl = document.createElement('div');
        titleEl.className = 'search-item-title';
        titleEl.textContent = note.title;

        // Nội dung trích đoạn ngắn
        const descEl = document.createElement('div');
        descEl.className = 'search-item-desc';
        descEl.textContent = note.content || (note.code ? note.code : 'Không có mô tả');

        // Danh sách tag
        const tagsContainer = document.createElement('div');
        tagsContainer.className = 'search-item-tags';
        (note.tags || []).forEach((t) => {
          const tagSpan = document.createElement('span');
          tagSpan.className = 'tag-pill';
          tagSpan.textContent = '#' + t;
          tagsContainer.appendChild(tagSpan);
        });

        itemBtn.appendChild(topRow);
        itemBtn.appendChild(titleEl);
        itemBtn.appendChild(descEl);
        if (note.tags && note.tags.length > 0) {
          itemBtn.appendChild(tagsContainer);
        }

        itemBtn.addEventListener('mouseenter', () => {
          this.selectedIndex = index;
          this.updateActiveItem();
        });

        itemBtn.addEventListener('click', () => {
          this.selectNote(note);
        });

        this.resultsContainer.appendChild(itemBtn);
      });
    }
  }

  window.GardenSearch = new GardenSearch();
})(window);
