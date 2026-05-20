export async function getCarsWithoutImages(pool, filters = {}) {
  const conditions = ['c.imagem_url IS NULL'];
  const params = [];

  if (filters.brand) {
    params.push(filters.brand.toLowerCase());
    conditions.push(`LOWER(b.nome) = $${params.length}`);
  }
  if (filters.modelo) {
    params.push(`%${filters.modelo.toLowerCase()}%`);
    conditions.push(`LOWER(c.modelo) LIKE $${params.length}`);
  }
  if (filters.ano) {
    params.push(filters.ano);
    conditions.push(`c.ano = $${params.length}`);
  }
  if (filters.combustivel) {
    params.push(filters.combustivel.toLowerCase());
    conditions.push(`c.combustivel = $${params.length}`);
  }

  const where = conditions.join(' AND ');
  const { rows } = await pool.query(
    `SELECT c.id, b.nome AS brand, c.modelo, c.ano, c.combustivel
     FROM cars c
     JOIN brands b ON b.id = c.brand_id
     WHERE ${where}
     ORDER BY b.nome, c.modelo, c.ano`,
    params,
  );
  return rows;
}

export async function updateImageUrl(pool, carId, url) {
  await pool.query('UPDATE cars SET imagem_url = $1 WHERE id = $2', [url, carId]);
}
