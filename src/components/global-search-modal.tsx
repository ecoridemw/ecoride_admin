import { AdminSidePanel } from './admin-side-panel';
import { useId } from 'react';
import {
  useState,
  useEffect,
  useRef,
  useMemo,
  type KeyboardEvent,
} from 'react';
import { useNavigate } from 'react-router-dom';
import { isCorporatePortal } from '../config/portal-scope';
import {
  getSearchItems,
  highlightAndScrollToTable,
  type SearchItem,
} from '../utils/search-registry';
import { SearchInputControl } from './form-controls';
import TableChartOutlinedIcon from '@mui/icons-material/TableChartOutlined';
import InsertDriveFileOutlinedIcon from '@mui/icons-material/InsertDriveFileOutlined';

interface GlobalSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function GlobalSearchModal({
  isOpen,
  onClose,
}: GlobalSearchModalProps) {
  const panelTitleId = useId();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const searchItems = useMemo(
    () => getSearchItems(isCorporatePortal),
    [],
  );

  const filteredResults = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) {
      return searchItems;
    }

    return searchItems.filter((item) => {
      const titleMatch = item.title
        .toLowerCase()
        .includes(trimmed);
      const descMatch = item.description
        .toLowerCase()
        .includes(trimmed);
      const pathMatch = item.path
        .toLowerCase()
        .includes(trimmed);
      const keywordMatch = item.keywords.some((kw) =>
        kw.toLowerCase().includes(trimmed),
      );
      return (
        titleMatch || descMatch || pathMatch || keywordMatch
      );
    });
  }, [query, searchItems]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [isOpen]);

  useEffect(() => {
    const handleKeyDown = (e: globalThis.KeyboardEvent) => {
      if (
        (e.metaKey || e.ctrlKey) &&
        e.key.toLowerCase() === 'k'
      ) {
        e.preventDefault();
        if (isOpen) {
          onClose();
        } else {
          // Open signal handled in Layout
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () =>
      window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const handleSelectResult = (item: SearchItem) => {
    onClose();
    const currentPath = `${window.location.pathname}${window.location.search}`;

    if (
      currentPath === item.path ||
      window.location.pathname === item.path.split('?')[0]
    ) {
      if (
        item.category === 'table' &&
        item.targetElementId
      ) {
        highlightAndScrollToTable(item.targetElementId);
      }
    } else {
      navigate(item.path);
      if (
        item.category === 'table' &&
        item.targetElementId
      ) {
        setTimeout(() => {
          highlightAndScrollToTable(item.targetElementId!);
        }, 350);
      }
    }
  };

  const handleInputKeyDown = (
    e: KeyboardEvent<HTMLInputElement>,
  ) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) =>
        prev < filteredResults.length - 1 ? prev + 1 : 0,
      );
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) =>
        prev > 0 ? prev - 1 : filteredResults.length - 1,
      );
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (filteredResults[selectedIndex]) {
        handleSelectResult(filteredResults[selectedIndex]);
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    }
  };

  // Keep active index visible in view scroll
  useEffect(() => {
    if (
      listRef.current &&
      listRef.current.children[selectedIndex]
    ) {
      const activeEl = listRef.current.children[
        selectedIndex
      ] as HTMLElement;
      activeEl.scrollIntoView({ block: 'nearest' });
    }
  }, [selectedIndex]);

  if (!isOpen) return null;

  return (
    <AdminSidePanel
      labelledBy={panelTitleId + '-1'}
      onClose={onClose}
      size="md"
    >
      <h2
        id={panelTitleId + '-1'}
        className="sr-only"
      >
        Search pages and tables
      </h2>
      <div
        className="w-full overflow-hidden border border-border bg-card text-card-foreground space-y-0 min-h-full"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search Header Input using SearchInputControl primitive */}
        <div className="p-3 border-b border-border bg-muted/30">
          <SearchInputControl
            ref={inputRef}
            value={query}
            onValueChange={setQuery}
            onKeyDown={handleInputKeyDown}
            placeholder="Search pages and tables... (e.g. Finances Summary Table)"
            variant="pill"
            shortcutBadge={
              <kbd className="hidden sm:inline-flex items-center gap-1 rounded border border-border bg-muted-fg-bg-color px-2 py-0.5 text-xs font-mono font-semibold text-muted-foreground shadow-sm">
                ESC
              </kbd>
            }
          />
        </div>

        {/* Search Results List */}
        <div
          ref={listRef}
          className="max-h-[60vh] overflow-y-auto p-3"
        >
          {filteredResults.length === 0 ? (
            <div className="py-12 text-center text-sm text-muted-foreground space-y-1">
              <p className="font-semibold text-foreground">
                No pages or tables found
              </p>
              <p className="text-xs">
                No entries matching &quot;{query}&quot;
              </p>
            </div>
          ) : (
            filteredResults.map((item, index) => {
              const isSelected = index === selectedIndex;
              return (
                <div
                  key={item.id}
                  onClick={() => handleSelectResult(item)}
                  onMouseEnter={() =>
                    setSelectedIndex(index)
                  }
                  className={`group flex items-center justify-between gap-2 rounded-lg p-3 cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-primary/10 text-primary border'
                      : 'hover:bg-muted/60 text-foreground'
                  } ${
                    item.category === 'table'
                      ? 'border-blue-600 dark:border-blue-400'
                      : 'border-teal-600 dark:border-teal-400'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <div
                      className={`flex h-9 w-9 items-center justify-center rounded-lg flex-shrink-0 ${
                        item.category === 'table'
                          ? 'bg-blue-500/10 text-blue-600 dark:text-blue-400'
                          : 'bg-teal-500/10 text-teal-600 dark:text-teal-400'
                      }`}
                    >
                      {item.category === 'table' ? (
                        <TableChartOutlinedIcon
                          sx={{ fontSize: 20 }}
                        />
                      ) : (
                        <InsertDriveFileOutlinedIcon
                          sx={{ fontSize: 20 }}
                        />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm truncate">
                          {item.title}
                        </span>
                        <span
                          className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                            item.category === 'table'
                              ? 'bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300'
                              : 'bg-teal-100 text-teal-800 dark:bg-teal-900/40 dark:text-teal-300'
                          }`}
                        >
                          {item.category === 'table'
                            ? 'Table'
                            : 'Page'}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground truncate mt-0.5">
                        {item.description}
                      </p>
                    </div>
                  </div>
                  <span className="text-[11px] font-mono text-muted-foreground/70 hidden sm:inline">
                    {item.path}
                  </span>
                </div>
              );
            })
          )}
        </div>

        {/* Modal Footer Controls */}
        <div className="flex items-center justify-between border-t border-border p-3 bg-muted/20 text-xs text-muted-foreground">
          <div className="flex items-center gap-2">
            <span>
              <kbd className="rounded border bg-muted-fg-bg-color px-2 py-0.5 font-mono">
                ↑↓
              </kbd>{' '}
              Navigate
            </span>
            <span>
              <kbd className="rounded border bg-muted-fg-bg-color px-2 py-0.5 font-mono">
                ↵
              </kbd>{' '}
              Select
            </span>
            <span>
              <kbd className="rounded border bg-muted-fg-bg-color px-2 py-0.5 font-mono">
                ESC
              </kbd>{' '}
              Close
            </span>
          </div>
          <span className="font-semibold text-[11px]">
            Ecoride Command Search
          </span>
        </div>
      </div>
    </AdminSidePanel>
  );
}
