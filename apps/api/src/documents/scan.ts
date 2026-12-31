import { connect } from 'node:net';
import { config } from '../core/config';

/** ClamAV, protocole INSTREAM. null : pas d'antivirus configuré (développement seulement). */
export function scan(data: Buffer): Promise<{ clean: boolean; name?: string } | null> {
  const { CLAMAV_HOST: host, CLAMAV_PORT: port } = config();
  if (!host) return Promise.resolve(null);
  return new Promise((resolve, reject) => {
    const socket = connect({ host, port });
    let reply = '';
    socket.setTimeout(60_000, () => socket.destroy(new Error('ClamAV ne répond pas')));
    socket.on('error', reject);
    socket.on('data', (d) => (reply += d.toString()));
    socket.on('end', () => {
      const text = reply.replace(/\0/g, '').trim();
      if (text.endsWith('OK')) resolve({ clean: true });
      else if (text.endsWith('FOUND'))
        resolve({ clean: false, name: text.replace(/^stream: | FOUND$/g, '') });
      else reject(new Error(`Réponse ClamAV inattendue : ${text}`));
    });
    socket.on('connect', () => {
      socket.write('zINSTREAM\0');
      for (let i = 0; i < data.length; i += 65_536) {
        const chunk = data.subarray(i, i + 65_536);
        const size = Buffer.alloc(4);
        size.writeUInt32BE(chunk.length);
        socket.write(size);
        socket.write(chunk);
      }
      socket.write(Buffer.alloc(4));
    });
  });
}

/** Vérifie que le contenu correspond au type annoncé (signature du fichier, pas seulement l'extension). */
export function matchesType(data: Buffer, mime: string): boolean {
  const hex = data.subarray(0, 8).toString('hex');
  switch (mime) {
    case 'application/pdf':
      return data.subarray(0, 1024).includes('%PDF-');
    case 'image/png':
      return hex === '89504e470d0a1a0a';
    case 'image/jpeg':
      return hex.startsWith('ffd8ff');
    case 'text/csv':
      return !data.includes(0);
    default:
      return (
        hex.startsWith('504b0304') &&
        data.includes('[Content_Types].xml') &&
        !data.includes('vbaProject.bin')
      );
  }
}
