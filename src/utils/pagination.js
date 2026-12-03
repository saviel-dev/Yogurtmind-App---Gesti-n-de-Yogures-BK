export function getVisiblePageItems(totalPages, currentPage, maxVisiblePages = 5) {
  if (totalPages <= maxVisiblePages) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }

  const lastPage = totalPages;
  const firstPageCount = maxVisiblePages - 1;

  if (currentPage <= 3) {
    return [
      ...Array.from({ length: firstPageCount }, (_, index) => index + 1),
      'end-ellipsis',
      lastPage,
    ];
  }

  if (currentPage >= lastPage - 2) {
    return [
      1,
      'start-ellipsis',
      ...Array.from({ length: firstPageCount }, (_, index) => lastPage - firstPageCount + index + 1),
    ];
  }

  return [
    1,
    'start-ellipsis',
    currentPage - 1,
    currentPage,
    currentPage + 1,
    'end-ellipsis',
    lastPage,
  ];
}
