import { create } from 'zustand';
import type { BookMeta, BookFormat, Collection, ReadingStatsSummary } from '../../shared/types';

export type LibraryFormatFilter = BookFormat | 'all';

interface LibraryState {
  books: BookMeta[];
  collections: Collection[];
  stats: ReadingStatsSummary;
  searchQuery: string;
  sortBy: 'title' | 'author' | 'lastRead' | 'dateAdded';
  sortOrder: 'asc' | 'desc';
  filterFormat: LibraryFormatFilter;
  filterTag: string | 'all';
  filterCollectionId: string | 'all';
  viewMode: 'grid' | 'list';
  selectedBookId: string | null;
  isLoading: boolean;
  error: string | null;

  loadBooks: () => Promise<void>;
  loadCollections: () => Promise<void>;
  loadStats: () => Promise<void>;
  loadPreferences: () => Promise<void>;
  addBook: (book: Omit<BookMeta, 'id'>) => Promise<BookMeta>;
  updateBook: (id: string, updates: Partial<BookMeta>) => Promise<void>;
  deleteBook: (id: string) => Promise<void>;
  importFile: (filePath?: string) => Promise<BookMeta | null>;
  importFiles: () => Promise<BookMeta[]>;
  scanFolder: (folderPath?: string) => Promise<number>;
  addCollection: (name: string, color?: string) => Promise<Collection>;
  updateCollection: (id: string, updates: Partial<Collection>) => Promise<void>;
  deleteCollection: (id: string) => Promise<void>;
  toggleBookCollection: (bookId: string, collectionId: string) => Promise<void>;
  setSearch: (query: string) => void;
  setSort: (by: LibraryState['sortBy'], order?: 'asc' | 'desc') => void;
  setFilterFormat: (format: LibraryFormatFilter) => void;
  setFilterTag: (tag: string | 'all') => void;
  setFilterCollectionId: (collectionId: string | 'all') => void;
  setViewMode: (mode: 'grid' | 'list') => void;
  selectBook: (id: string | null) => void;
  getFilteredBooks: () => BookMeta[];
}

export function matchesFormatFilter(bookFormat: BookFormat, filter: LibraryFormatFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'mobi') return bookFormat === 'mobi' || bookFormat === 'azw3' || bookFormat === 'kf8';
  if (filter === 'cbz') return bookFormat === 'cbz' || bookFormat === 'cbr';
  if (filter === 'markdown') return bookFormat === 'markdown' || bookFormat === 'txt' || bookFormat === 'html';
  return bookFormat === filter;
}

export const useLibraryStore = create<LibraryState>((set, get) => ({
  books: [],
  collections: [],
  stats: {
    totalBooks: 0,
    totalTime: 0,
    booksRead: 0,
    todayTime: 0,
    streakDays: 0,
  },
  searchQuery: '',
  sortBy: 'dateAdded',
  sortOrder: 'desc',
  filterFormat: 'all',
  filterTag: 'all',
  filterCollectionId: 'all',
  viewMode: 'grid',
  selectedBookId: null,
  isLoading: false,
  error: null,

  loadBooks: async () => {
    set({ isLoading: true, error: null });
    try {
      const books = await window.api.invoke('db:get-books');
      set({ books: books || [] });
    } catch (err: any) {
      set({ error: err?.message || 'Failed to load books' });
    } finally {
      set({ isLoading: false });
    }
  },

  loadCollections: async () => {
    try {
      const collections = await window.api.invoke('db:get-collections');
      set({ collections: collections || [] });
    } catch (err) {
      console.error('Failed to load collections:', err);
    }
  },

  loadStats: async () => {
    try {
      const stats = await window.api.invoke('db:get-stats');
      if (stats) set({ stats });
    } catch (err) {
      console.error('Failed to load stats:', err);
    }
  },

  loadPreferences: async () => {
    try {
      const appSettings = await window.api.invoke('settings:get');
      if (appSettings) {
        set({
          viewMode: appSettings.libraryView || 'grid',
          sortBy: appSettings.librarySortBy || 'dateAdded',
          sortOrder: appSettings.librarySortOrder || 'desc',
        });
      }
    } catch (err) {
      console.warn('Failed to load library preferences:', err);
    }
  },

  addBook: async (bookData) => {
    const newBook = await window.api.invoke('db:add-book', bookData);
    set((state) => ({ books: [newBook, ...state.books] }));
    void get().loadStats();
    return newBook;
  },

  updateBook: async (id, updates) => {
    await window.api.invoke('db:update-book', id, updates);
    set((state) => ({
      books: state.books.map((b) => (b.id === id ? { ...b, ...updates } : b)),
    }));
  },

  deleteBook: async (id) => {
    await window.api.invoke('db:delete-book', id);
    set((state) => ({
      books: state.books.filter((b) => b.id !== id),
      selectedBookId: state.selectedBookId === id ? null : state.selectedBookId,
    }));
    void get().loadStats();
  },

  importFile: async (filePath) => {
    try {
      let targetPath = filePath;
      if (!targetPath) {
        const picked = await window.api.invoke('file:open-dialog');
        targetPath = picked?.[0];
      }
      if (!targetPath) return null;

      const imported = await window.api.invoke('db:import-file', targetPath);
      set((state) => {
        const exists = state.books.some((b) => b.id === imported.id);
        return {
          books: exists
            ? state.books.map((b) => (b.id === imported.id ? imported : b))
            : [imported, ...state.books],
        };
      });
      void get().loadStats();
      return imported;
    } catch (err: any) {
      set({ error: err?.message || 'Failed to import file' });
      throw err;
    }
  },

  importFiles: async () => {
    const filePaths = await window.api.invoke('file:open-dialog');
    if (!filePaths || filePaths.length === 0) return [];

    const importedList: BookMeta[] = [];
    let lastError: Error | null = null;

    for (const fp of filePaths) {
      try {
        const imported = await window.api.invoke('db:import-file', fp);
        importedList.push(imported);
        set((state) => {
          const exists = state.books.some((b) => b.id === imported.id);
          return {
            books: exists
              ? state.books.map((b) => (b.id === imported.id ? imported : b))
              : [imported, ...state.books],
          };
        });
      } catch (err: any) {
        lastError = err instanceof Error ? err : new Error(err?.message || 'Failed to import file');
      }
    }

    if (importedList.length > 0) {
      void get().loadStats();
    }
    if (importedList.length === 0 && lastError) {
      set({ error: lastError.message });
      throw lastError;
    }
    return importedList;
  },

  scanFolder: async (folderPath) => {
    try {
      const files = await window.api.invoke('file:scan-folder', folderPath || '');
      let count = 0;
      for (const fp of files) {
        try {
          const existing = get().books.some((b) => b.filePath === fp);
          const imported = await window.api.invoke('db:import-file', fp);
          set((state) => {
            const exists = state.books.some((b) => b.id === imported.id);
            return {
              books: exists
                ? state.books.map((b) => (b.id === imported.id ? imported : b))
                : [imported, ...state.books],
            };
          });
          if (!existing) count++;
        } catch (e) {
          console.warn('Failed to import file during scan:', fp, e);
        }
      }
      void get().loadStats();
      return count;
    } catch (err: any) {
      set({ error: err?.message || 'Failed to scan folder' });
      return 0;
    }
  },

  addCollection: async (name, color) => {
    const col = await window.api.invoke('db:add-collection', name, color);
    set((state) => ({ collections: [col, ...state.collections] }));
    return col;
  },

  updateCollection: async (id, updates) => {
    await window.api.invoke('db:update-collection', id, updates);
    set((state) => ({
      collections: state.collections.map((c) => (c.id === id ? { ...c, ...updates } : c)),
    }));
  },

  deleteCollection: async (id) => {
    await window.api.invoke('db:delete-collection', id);
    set((state) => ({
      collections: state.collections.filter((c) => c.id !== id),
      books: state.books.map((b) => ({
        ...b,
        collectionIds: (b.collectionIds || []).filter((cid) => cid !== id),
      })),
      filterCollectionId: state.filterCollectionId === id ? 'all' : state.filterCollectionId,
    }));
  },

  toggleBookCollection: async (bookId, collectionId) => {
    const book = get().books.find((b) => b.id === bookId);
    if (!book) return;
    const current = book.collectionIds || [];
    const next = current.includes(collectionId)
      ? current.filter((cid) => cid !== collectionId)
      : [...current, collectionId];
    await get().updateBook(bookId, { collectionIds: next });
  },

  setSearch: (query) => set({ searchQuery: query }),
  setSort: (by, order) => {
    const nextOrder =
      order || (get().sortBy === by && get().sortOrder === 'asc' ? 'desc' : 'asc');
    set({ sortBy: by, sortOrder: nextOrder });
    void window.api.invoke('settings:set', {
      librarySortBy: by,
      librarySortOrder: nextOrder,
    });
  },
  setFilterFormat: (format) => set({ filterFormat: format }),
  setFilterTag: (tag) => set({ filterTag: tag }),
  setFilterCollectionId: (id) => set({ filterCollectionId: id }),
  setViewMode: (mode) => {
    set({ viewMode: mode });
    void window.api.invoke('settings:set', { libraryView: mode });
  },
  selectBook: (id) => set({ selectedBookId: id }),

  getFilteredBooks: () => {
    const { books, searchQuery, sortBy, sortOrder, filterFormat, filterTag, filterCollectionId } =
      get();

    return books
      .filter((b) => {
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          const matchTitle = b.title.toLowerCase().includes(q);
          const matchAuthor = b.author.toLowerCase().includes(q);
          const matchTags = b.tags?.some((t) => t.toLowerCase().includes(q));
          if (!matchTitle && !matchAuthor && !matchTags) return false;
        }

        if (!matchesFormatFilter(b.format, filterFormat)) {
          return false;
        }

        if (filterTag !== 'all' && !b.tags?.includes(filterTag)) {
          return false;
        }

        if (filterCollectionId !== 'all' && !b.collectionIds?.includes(filterCollectionId)) {
          return false;
        }

        return true;
      })
      .sort((a, b) => {
        let cmp = 0;
        if (sortBy === 'title') {
          cmp = a.title.localeCompare(b.title);
        } else if (sortBy === 'author') {
          cmp = a.author.localeCompare(b.author);
        } else if (sortBy === 'lastRead') {
          cmp = (a.lastRead || 0) - (b.lastRead || 0);
        } else if (sortBy === 'dateAdded') {
          cmp = a.dateAdded - b.dateAdded;
        }
        return sortOrder === 'asc' ? cmp : -cmp;
      });
  },
}));
