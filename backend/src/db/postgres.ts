import { Pool } from 'pg';
import { createClient, type RedisClientType } from 'redis';
import { config } from '../config';

/**
 * Optional PostgreSQL (PostGIS) + Redis (GeoHash) production connector.
 * Automatically activates when DATABASE_URL / REDIS_URL are configured and reachable.
 * Falls back cleanly to the built-in persistent GeoHash JSON store for zero-setup demos.
 */
export interface SpatialInfraStatus {
  postgresConnected: boolean;
  redisConnected: boolean;
  mode: 'POSTGIS_REDIS' | 'LOCAL_GEOHASH_STORE';
}

export class SpatialInfraAdapter {
  private pgPool: Pool | null = null;
  private redis: RedisClientType | null = null;
  public status: SpatialInfraStatus = {
    postgresConnected: false,
    redisConnected: false,
    mode: 'LOCAL_GEOHASH_STORE',
  };

  async init(): Promise<SpatialInfraStatus> {
    if (config.databaseUrl) {
      try {
        this.pgPool = new Pool({ connectionString: config.databaseUrl, connectionTimeoutMillis: 2500 });
        await this.pgPool.query('SELECT 1');
        this.status.postgresConnected = true;
      } catch (err) {
        console.warn('[infra] PostgreSQL unreachable — falling back to local GeoHash store:', (err as Error).message);
        this.pgPool = null;
      }
    }

    if (config.redisUrl) {
      try {
        this.redis = createClient({ url: config.redisUrl, socket: { connectTimeout: 2500 } });
        this.redis.on('error', () => {
          // Silently handle disconnects in optional mode
        });
        await this.redis.connect();
        this.status.redisConnected = true;
      } catch (err) {
        console.warn('[infra] Redis unreachable — falling back to local GeoHash index:', (err as Error).message);
        this.redis = null;
      }
    }

    this.status.mode =
      this.status.postgresConnected && this.status.redisConnected
        ? 'POSTGIS_REDIS'
        : 'LOCAL_GEOHASH_STORE';
    return this.status;
  }

  /**
   * Indexes an active swap request into Redis GeoHash (GEOADD) when Redis is connected.
   */
  async indexActiveRequest(requestId: string, mode: string, latitude: number, longitude: number): Promise<void> {
    if (!this.redis || !this.status.redisConnected) return;
    try {
      await this.redis.geoAdd(`cashswap:geo:${mode}`, {
        longitude,
        latitude,
        member: requestId,
      });
    } catch {
      // Non-fatal mirror write
    }
  }

  async removeActiveRequest(requestId: string, mode: string): Promise<void> {
    if (!this.redis || !this.status.redisConnected) return;
    try {
      await this.redis.zRem(`cashswap:geo:${mode}`, requestId);
    } catch {
      // Non-fatal cleanup
    }
  }

  async close(): Promise<void> {
    await this.pgPool?.end().catch(() => {});
    if (this.redis?.isOpen) {
      await this.redis.quit().catch(() => {});
    }
  }
}

export const spatialInfra = new SpatialInfraAdapter();
