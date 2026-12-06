function postgresStatement(sql, source, parameters = []) {
  let count = 0;
  const text = source.replaceAll('?', () => '$' + (++count));
  return {
    bind(...values) { return postgresStatement(sql, source, values); },
    query() { return sql.query(text, parameters); },
    async first() { return (await this.query())[0] ?? null; },
    async all() { return { results: await this.query() }; },
    async run() { await this.query(); },
  };
}

export function createPostgresStorage(sql) {
  const DB = {
    prepare: source => postgresStatement(sql, source),
    batch: statements => sql.transaction(statements.map(statement => statement.query())),
  };

  return {
    DB,
    BUCKET: {
      async get(key) {
        const [row] = await sql.query('SELECT image FROM strip_images WHERE storage_key = $1', [key]);
        return row ? { body: Buffer.from(row.image, 'base64') } : null;
      },
    },
    async storeStrip(statement, key, bytes) {
      const encoded = Buffer.from(bytes).toString('base64');
      await DB.batch([
        statement,
        DB.prepare('INSERT INTO strip_images (storage_key, image) VALUES (?, ?)').bind(key, encoded),
      ]);
    },
  };
}
