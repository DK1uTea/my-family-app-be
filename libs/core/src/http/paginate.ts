export function paginate<T>({ items, total, page, limit }: { items: T[]; total: number; page: number; limit: number }) {
  const totalPages = Math.ceil(total / limit);
  return {
    items,
    pagination: {
      total, limit, page, totalPages,
      hasNextPage: page < totalPages,
      hasPrevPage: page > 1,
    },
  };
}
