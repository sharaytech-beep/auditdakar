import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Injectable } from '@nestjs/common';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { config } from './config';
import { decrypt, encrypt, signToken } from './crypto';

export interface UploadTarget {
  url: string;
  headers: Record<string, string>;
}
interface Driver {
  uploadUrl(key: string, mime: string, size: number): Promise<UploadTarget>;
  downloadUrl(key: string, name: string, mime: string, inline: boolean): Promise<string>;
  put(key: string, data: Buffer, mime: string): Promise<void>;
  get(key: string): Promise<Buffer>;
  remove(key: string): Promise<void>;
}
const ttl = () => config().S3_SIGNED_URL_TTL_SECONDS;
const disposition = (name: string, inline: boolean) =>
  `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16)}`)}`;

/** MinIO (S3) avec chiffrement côté serveur : production, démonstration et CI. */
class S3Driver implements Driver {
  private readonly bucket = config().S3_BUCKET;
  private readonly client = this.create(config().S3_ENDPOINT!);
  private readonly publicClient = this.create(config().S3_PUBLIC_ENDPOINT ?? config().S3_ENDPOINT!);
  private create(endpoint: string) {
    const c = config();
    return new S3Client({
      endpoint,
      region: c.S3_REGION,
      forcePathStyle: true,
      requestChecksumCalculation: 'WHEN_REQUIRED',
      credentials: { accessKeyId: c.S3_ACCESS_KEY_ID!, secretAccessKey: c.S3_SECRET_ACCESS_KEY! },
    });
  }
  async uploadUrl(key: string, mime: string, size: number) {
    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: key,
      ContentType: mime,
      ContentLength: size,
      ServerSideEncryption: 'AES256',
    });
    const url = await getSignedUrl(this.publicClient, command, {
      expiresIn: ttl(),
      unhoistableHeaders: new Set(['x-amz-server-side-encryption']),
      signableHeaders: new Set(['content-type', 'content-length', 'host']),
    });
    return { url, headers: { 'content-type': mime, 'x-amz-server-side-encryption': 'AES256' } };
  }
  downloadUrl(key: string, name: string, mime: string, inline: boolean) {
    return getSignedUrl(
      this.publicClient,
      new GetObjectCommand({
        Bucket: this.bucket,
        Key: key,
        ResponseContentDisposition: disposition(name, inline),
        ResponseContentType: mime,
      }),
      { expiresIn: ttl() },
    );
  }
  async put(key: string, data: Buffer, mime: string) {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: data,
        ContentType: mime,
        ServerSideEncryption: 'AES256',
      }),
    );
  }
  async get(key: string) {
    const r = await this.client.send(new GetObjectCommand({ Bucket: this.bucket, Key: key }));
    return Buffer.from(await r.Body!.transformToByteArray());
  }
  async remove(key: string) {
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }
}

export interface LocalToken {
  op: 'put' | 'get';
  key: string;
  mime: string;
  size?: number;
  disposition?: string;
}
/** PC de développement sans Docker : fichiers chiffrés AES-256-GCM sur disque, liens signés. Refusé en production. */
class LocalDriver implements Driver {
  private file(key: string) {
    if (!/^[\w-]+(\/[\w.-]+)*$/.test(key) || key.includes('..'))
      throw new Error('Clé de stockage invalide');
    return path.join(config().LOCAL_STORAGE_DIR, key);
  }
  async uploadUrl(key: string, mime: string, size: number) {
    return {
      url: `/api/v1/files/${signToken({ op: 'put', key, mime, size } satisfies LocalToken, ttl())}`,
      headers: { 'content-type': mime },
    };
  }
  async downloadUrl(key: string, name: string, mime: string, inline: boolean) {
    return `/api/v1/files/${signToken({ op: 'get', key, mime, disposition: disposition(name, inline) } satisfies LocalToken, ttl())}`;
  }
  async put(key: string, data: Buffer) {
    await mkdir(path.dirname(this.file(key)), { recursive: true });
    await writeFile(this.file(key), encrypt(data));
  }
  async get(key: string) {
    return decrypt(await readFile(this.file(key)));
  }
  async remove(key: string) {
    await rm(this.file(key), { force: true });
  }
}

@Injectable()
export class Storage implements Driver {
  readonly local = !config().S3_ENDPOINT;
  private readonly driver: Driver = this.local ? new LocalDriver() : new S3Driver();
  uploadUrl = (k: string, m: string, s: number) => this.driver.uploadUrl(k, m, s);
  downloadUrl = (k: string, n: string, m: string, i: boolean) =>
    this.driver.downloadUrl(k, n, m, i);
  put = (k: string, d: Buffer, m: string) => this.driver.put(k, d, m);
  get = (k: string) => this.driver.get(k);
  remove = (k: string) => this.driver.remove(k);
}
