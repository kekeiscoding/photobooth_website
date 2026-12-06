import { handleApi } from '../worker/api.js';
import { neon } from '@neondatabase/serverless';
import { createPostgresStorage } from '../deploy/postgres.mjs';

let storage;

export default {
  async fetch(request) {
    const connection = process.env.DATABASE_URL || process.env.POSTGRES_URL;
    if (!connection) {
      return Response.json({ error: 'Connect the site’s Postgres database before using the booth.' }, {
        status: 503, headers: { 'Cache-Control': 'no-store' },
      });
    }

    try {
      if (!storage) {
        neonConfig.fetchEndpoint = host => 'https://' + host + '/sql';
        storage = createPostgresStorage(neon(connection));
      }
      const url = new URL(request.url);
      const route = url.searchParams.get('_photobooth_route');
      const path = route ? '/api/' + route : url.pathname;
      return await handleApi(request, storage, path);
    } catch {
      return Response.json({ error: 'The database is temporarily unavailable.' }, {
        status: 503, headers: { 'Cache-Control': 'no-store' },
      });
    }
  },
};
