import { getVisiblePageItems } from '../utils/pagination.js';

export default function Pagination({ currentPage, totalPages, onPageChange, label }) {
  const pageItems = getVisiblePageItems(totalPages, currentPage);

  return (
    <nav className="pagination" aria-label={label}>
      <button type="button" disabled={currentPage === 1} onClick={() => onPageChange(currentPage - 1)}>
        ← Anterior
      </button>
      {pageItems.map((item) => (
        typeof item === 'number' ? (
          <button
            key={item}
            type="button"
            className={currentPage === item ? 'page-active' : ''}
            aria-label={`Página ${item}`}
            aria-current={currentPage === item ? 'page' : undefined}
            onClick={() => onPageChange(item)}
          >
            {item}
          </button>
        ) : (
          <span key={item} className="pagination-ellipsis" aria-label="Páginas omitidas">…</span>
        )
      ))}
      <button type="button" disabled={currentPage === totalPages} onClick={() => onPageChange(currentPage + 1)}>
        Siguiente →
      </button>
    </nav>
  );
}
