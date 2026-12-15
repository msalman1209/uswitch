import crypto from 'crypto';

// Cloudinary storage for Change of Tenancy documents (photo ID, lease,
// meter photos). Documents are uploaded as `authenticated` assets, so they
// are NOT publicly accessible by URL — admin downloads go through the
// backend, which signs a private download URL per request.
//
// Backend env only (never frontend, never chat):
//   CLOUDINARY_CLOUD_NAME
//   CLOUDINARY_API_KEY
//   CLOUDINARY_API_SECRET
// When these are not set, uploads return null and the caller falls back to
// storing the file in the database, so nothing breaks before setup.

const API_BASE = process.env.CLOUDINARY_API_BASE || 'https://api.cloudinary.com/v1_1';

export interface CloudinaryDocument {
  publicId: string;
  resourceType: 'image' | 'raw';
  format: string | null;
  secureUrl: string | null;
}

function cloudinaryConfig(): { cloudName: string; apiKey: string; apiSecret: string } | null {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
  const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();
  if (!cloudName || !apiKey || !apiSecret) return null;
  return { cloudName, apiKey, apiSecret };
}

export function isCloudinaryConfigured(): boolean {
  return cloudinaryConfig() !== null;
}

// Cloudinary request signature: SHA-1 of the alphabetically sorted
// "key=value" pairs joined with "&", with the API secret appended.
function signParams(params: Record<string, string>, apiSecret: string): string {
  const toSign = Object.keys(params)
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join('&');
  return crypto.createHash('sha1').update(toSign + apiSecret).digest('hex');
}

export async function uploadCotDocument(doc: {
  kind: string;
  fileName: string;
  mimeType: string;
  dataBase64: string;
}): Promise<CloudinaryDocument | null> {
  const config = cloudinaryConfig();
  if (!config) return null;

  const resourceType: 'image' | 'raw' = doc.mimeType === 'application/pdf' ? 'raw' : 'image';
  const timestamp = String(Math.floor(Date.now() / 1000));
  const unique = crypto.randomBytes(6).toString('hex');
  const folder = 'nexgen/change-of-tenancy';
  const publicId = `${Date.now()}-${unique}-${doc.kind}`;
  const params: Record<string, string> = {
    folder,
    public_id: publicId,
    timestamp,
    type: 'authenticated',
  };
  const signature = signParams(params, config.apiSecret);

  const form = new FormData();
  form.append('file', `data:${doc.mimeType};base64,${doc.dataBase64}`);
  form.append('api_key', config.apiKey);
  form.append('timestamp', timestamp);
  form.append('folder', folder);
  form.append('public_id', publicId);
  form.append('type', 'authenticated');
  form.append('signature', signature);

  try {
    const response = await fetch(`${API_BASE}/${config.cloudName}/${resourceType}/upload`, {
      method: 'POST',
      body: form,
    });
    const data: any = await response.json().catch(() => null);
    if (!response.ok || !data?.public_id) {
      console.warn('Cloudinary COT upload failed:', response.status, data?.error?.message || 'unknown error');
      return null;
    }
    return {
      publicId: String(data.public_id),
      resourceType,
      format: data.format ? String(data.format) : null,
      secureUrl: data.secure_url ? String(data.secure_url) : null,
    };
  } catch (err: any) {
    console.warn('Cloudinary COT upload error:', err?.message || err);
    return null;
  }
}

// Signed private download URL for an authenticated asset. The backend
// fetches this and streams the file to the admin, so the signed URL itself
// never reaches the browser.
export function cotDocumentDownloadUrl(doc: {
  publicId: string;
  resourceType?: string;
  format?: string | null;
}): string | null {
  const config = cloudinaryConfig();
  if (!config) return null;
  const resourceType = doc.resourceType === 'raw' ? 'raw' : 'image';
  const timestamp = String(Math.floor(Date.now() / 1000));
  const params: Record<string, string> = {
    public_id: doc.publicId,
    timestamp,
    type: 'authenticated',
  };
  if (doc.format) params.format = doc.format;
  const signature = signParams(params, config.apiSecret);
  const query = new URLSearchParams({
    ...params,
    api_key: config.apiKey,
    signature,
  });
  return `${API_BASE}/${config.cloudName}/${resourceType}/download?${query.toString()}`;
}
