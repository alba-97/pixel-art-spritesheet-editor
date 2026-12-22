import * as vscode from 'vscode';
import { createHash } from 'node:crypto';
import { GUMROAD_PRODUCT_ID } from './edition';
import { hostStrings } from './hostStrings';

const SECRET_KEY = 'pixelArt.licenseKey';
const CACHE_KEY = 'pixelArt.licenseCache';
const RECHECK_MS = 24 * 60 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 15000;
const VERIFY_URL = 'https://api.gumroad.com/v2/licenses/verify';

interface CachedLicense {
  productId: string;
  keyHash: string;
  lastVerified: number;
  email?: string;
}

export interface LicenseStatus {
  active: boolean;
  email?: string;
  lastVerified?: number;
}

export interface LicenseActivationResult {
  success: boolean;
  message?: string;
}

interface VerifyResult {
  valid: boolean;
  email?: string;
  message?: string;
  networkError?: boolean;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function hashKey(key: string): string {
  return createHash('sha256').update(key).digest('hex');
}

async function verifyKey(key: string): Promise<VerifyResult> {
  const strings = hostStrings();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(VERIFY_URL, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        product_id: GUMROAD_PRODUCT_ID,
        license_key: key,
        increment_uses_count: false
      }),
      signal: controller.signal
    });
    if (!response.ok) {
      if (response.status === 400 || response.status === 404) {
        return { valid: false, message: strings.licenseInvalid };
      }
      throw new Error(`HTTP ${response.status}`);
    }
    const data: unknown = await response.json();
    if (!isRecord(data)) {
      return { valid: false, message: strings.licenseInvalid };
    }
    const purchase = isRecord(data.purchase) ? data.purchase : null;
    if (data.success !== true || !purchase) {
      const message = typeof data.message === 'string' && data.message.trim() ? data.message : strings.licenseInvalid;
      return { valid: false, message };
    }
    if (purchase.refunded === true || purchase.disputed === true || purchase.chargebacked === true) {
      return { valid: false, message: strings.licenseRefunded };
    }
    if (typeof purchase.product_id === 'string' && purchase.product_id !== GUMROAD_PRODUCT_ID) {
      return { valid: false, message: strings.licenseInvalid };
    }
    return {
      valid: true,
      email: typeof purchase.email === 'string' ? purchase.email : undefined
    };
  } catch (error) {
    console.warn('No se pudo verificar la licencia de Gumroad.', error);
    return { valid: false, message: strings.licenseNetwork, networkError: true };
  } finally {
    clearTimeout(timer);
  }
}

export class LicenseService implements vscode.Disposable {
  private readonly emitter = new vscode.EventEmitter<LicenseStatus>();
  readonly onDidChange = this.emitter.event;
  private status: LicenseStatus = { active: false };

  constructor(private readonly context: vscode.ExtensionContext) {}

  get current(): LicenseStatus {
    return this.status;
  }

  async initialize(): Promise<void> {
    const key = await this.context.secrets.get(SECRET_KEY);
    const cached = this.context.globalState.get<CachedLicense>(CACHE_KEY);
    if (!key) {
      this.setStatus({ active: false });
      return;
    }
    const keyHash = hashKey(key);
    const cacheMatches =
      cached !== undefined &&
      cached.productId === GUMROAD_PRODUCT_ID &&
      cached.keyHash === keyHash;
    if (cacheMatches) {
      this.setStatus({
        active: true,
        email: cached.email,
        lastVerified: cached.lastVerified
      });
      if (Date.now() - cached.lastVerified > RECHECK_MS) {
        void this.revalidate(key, keyHash);
      }
      return;
    }
    void this.revalidate(key, keyHash);
  }

  async activate(input: string): Promise<LicenseActivationResult> {
    const key = input.trim();
    if (!key) {
      return { success: false, message: hostStrings().licenseInvalid };
    }
    const result = await verifyKey(key);
    if (!result.valid) {
      return { success: false, message: result.message };
    }
    const keyHash = hashKey(key);
    await this.context.secrets.store(SECRET_KEY, key);
    await this.storeValid(keyHash, result.email);
    return { success: true };
  }

  async deactivate(): Promise<void> {
    await this.context.secrets.delete(SECRET_KEY);
    await this.context.globalState.update(CACHE_KEY, undefined);
    this.setStatus({ active: false });
  }

  private async revalidate(key: string, keyHash: string): Promise<void> {
    const result = await verifyKey(key);
    if (result.valid) {
      await this.storeValid(keyHash, result.email);
      return;
    }
    if (result.networkError) {
      return;
    }
    await this.context.secrets.delete(SECRET_KEY);
    await this.context.globalState.update(CACHE_KEY, undefined);
    this.setStatus({ active: false });
  }

  private async storeValid(keyHash: string, email: string | undefined): Promise<void> {
    const lastVerified = Date.now();
    const cache: CachedLicense = {
      productId: GUMROAD_PRODUCT_ID,
      keyHash,
      lastVerified,
      email
    };
    await this.context.globalState.update(CACHE_KEY, cache);
    this.setStatus({ active: true, email, lastVerified });
  }

  private setStatus(status: LicenseStatus): void {
    this.status = status;
    this.emitter.fire(status);
  }

  dispose(): void {
    this.emitter.dispose();
  }
}
