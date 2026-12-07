import fs from 'fs';
import path from 'path';
import { Pool, PoolClient, QueryResultRow } from 'pg';
import { PGlite } from '@electric-sql/pglite';
import { env } from '../config/env';

export interface QueryResult<T extends QueryResultRow = any> {
  rows: T[];
  rowCount: number | null;
}

export interface DbExecutor {
  query<T extends QueryResultRow = any>(sql: string, params?: any[]): Promise<QueryResult<T>>;
  exec(sql: string): Promise<void>;
}

class DatabaseManager implements DbExecutor {
  private pool: Pool | null = null;
  private pglite: PGlite | null = null;
  private initPromise: Promise<void> | null = null;

  public async init(): Promise<void> {
    if (this.initPromise) return this.initPromise;
    this.initPromise = this._initialize();
    return this.initPromise;
  }

  private async _initialize(): Promise<void> {
    if (env.DB_DRIVER === 'pg') {
      if (!env.DATABASE_URL) {
        throw new Error('DATABASE_URL must be provided when DB_DRIVER=pg');
      }
      this.pool = new Pool({ connectionString: env.DATABASE_URL });
      await this.pool.query('SELECT 1');
      console.log('[DB] Connected to external PostgreSQL via pg Pool');
    } else {
      fs.mkdirSync(path.dirname(env.PGLITE_DATA_DIR), { recursive: true });
      this.pglite = new PGlite(env.PGLITE_DATA_DIR);
      await this.pglite.waitReady;
      console.log(`[DB] Initialized embedded PostgreSQL (PGlite) at ${env.PGLITE_DATA_DIR}`);
    }
  }

  public async query<T extends QueryResultRow = any>(sql: string, params: any[] = []): Promise<QueryResult<T>> {
    await this.init();
    if (this.pool) {
      const res = await this.pool.query<T>(sql, params);
      return { rows: res.rows, rowCount: res.rowCount };
    }
    if (this.pglite) {
      const res = await this.pglite.query<T>(sql, params);
      return { rows: res.rows, rowCount: res.affectedRows ?? res.rows.length };
    }
    throw new Error('Database not initialized');
  }

  public async exec(sql: string): Promise<void> {
    await this.init();
    if (this.pool) {
      await this.pool.query(sql);
      return;
    }
    if (this.pglite) {
      await this.pglite.exec(sql);
      return;
    }
    throw new Error('Database not initialized');
  }

  public async withTransaction<T>(fn: (tx: DbExecutor) => Promise<T>): Promise<T> {
    await this.init();
    if (this.pool) {
      const client: PoolClient = await this.pool.connect();
      try {
        await client.query('BEGIN');
        const executor: DbExecutor = {
          query: async <R extends QueryResultRow = any>(sql: string, params: any[] = []) => {
            const res = await client.query<R>(sql, params);
            return { rows: res.rows, rowCount: res.rowCount };
          },
          exec: async (sql: string) => {
            await client.query(sql);
          },
        };
        const result = await fn(executor);
        await client.query('COMMIT');
        return result;
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    }

    if (this.pglite) {
      return await this.pglite.transaction(async (pgTx) => {
        const executor: DbExecutor = {
          query: async <R extends QueryResultRow = any>(sql: string, params: any[] = []) => {
            const res = await pgTx.query<R>(sql, params);
            return { rows: res.rows, rowCount: res.affectedRows ?? res.rows.length };
          },
          exec: async (sql: string) => {
            await pgTx.exec(sql);
          },
        };
        return await fn(executor);
      });
    }

    throw new Error('Database not initialized');
  }

  public async close(): Promise<void> {
    if (this.pool) {
      await this.pool.end();
      this.pool = null;
    }
    if (this.pglite) {
      await this.pglite.close();
      this.pglite = null;
    }
    this.initPromise = null;
  }
}

export const db = new DatabaseManager();
