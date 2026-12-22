export type ImageFormat = 'png' | 'passe';

export type UILanguage = 'en' | 'es';
export type LanguagePreference = 'auto' | UILanguage;

export interface LanguageInfo {
  language: UILanguage;
  preference: LanguagePreference;
  systemLanguage: UILanguage;
}

export interface InitMessage extends LanguageInfo {
  type: 'init';
  dataUrl?: string;
  project?: string;
  fileName: string;
  format: ImageFormat;
  pro: boolean;
}

export interface LoadMessage extends LanguageInfo {
  type: 'load';
  dataUrl?: string;
  project?: string;
  fileName: string;
  format: ImageFormat;
  pro: boolean;
}

export interface LanguageMessage extends LanguageInfo {
  type: 'language';
}

export interface SerializeRequest {
  type: 'serialize';
  id: number;
  format: ImageFormat;
}

export interface SavedMessage {
  type: 'saved';
  historyIndex: number;
}

export interface SaveErrorMessage {
  type: 'saveError';
  message: string;
}

export type EditorAction =
  | 'undo'
  | 'redo'
  | 'copy'
  | 'cut'
  | 'paste'
  | 'selectAll'
  | 'deselect';

export interface ActionMessage {
  type: 'action';
  action: EditorAction;
}

export interface LicenseMessage {
  type: 'license';
  active: boolean;
  email?: string;
}

export interface LicenseResultMessage {
  type: 'licenseResult';
  success: boolean;
  message?: string;
}

export type HostMessage =
  | InitMessage
  | LoadMessage
  | LanguageMessage
  | SerializeRequest
  | SavedMessage
  | SaveErrorMessage
  | ActionMessage
  | LicenseMessage
  | LicenseResultMessage;

export interface ReadyMessage {
  type: 'ready';
}

export interface DirtyMessage {
  type: 'dirty';
  dirty: boolean;
}

export interface SerializedMessage {
  type: 'serialized';
  id: number;
  dataUrl: string;
  historyIndex: number;
}

export interface SaveRequestMessage {
  type: 'save';
}

export interface SaveAsRequestMessage {
  type: 'saveAs';
}

export interface OpenProMessage {
  type: 'openPro';
}

export interface ActivateLicenseMessage {
  type: 'activateLicense';
  key: string;
}

export interface FocusStateMessage {
  type: 'focusState';
  focused: boolean;
  editing: boolean;
}

export interface SetLanguageMessage {
  type: 'setLanguage';
  preference: LanguagePreference;
}

export type WebviewMessage =
  | ReadyMessage
  | DirtyMessage
  | SerializedMessage
  | SaveRequestMessage
  | SaveAsRequestMessage
  | OpenProMessage
  | ActivateLicenseMessage
  | SetLanguageMessage
  | FocusStateMessage;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function isUILanguage(value: unknown): value is UILanguage {
  return value === 'en' || value === 'es';
}

export function isLanguagePreference(value: unknown): value is LanguagePreference {
  return value === 'auto' || value === 'en' || value === 'es';
}

export function parseWebviewMessage(value: unknown): WebviewMessage | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  switch (value.type) {
    case 'ready':
      return { type: 'ready' };
    case 'save':
      return { type: 'save' };
    case 'saveAs':
      return { type: 'saveAs' };
    case 'openPro':
      return { type: 'openPro' };
    case 'activateLicense':
      return typeof value.key === 'string' ? { type: 'activateLicense', key: value.key } : undefined;
    case 'dirty':
      return typeof value.dirty === 'boolean'
        ? { type: 'dirty', dirty: value.dirty }
        : undefined;
    case 'serialized':
      return typeof value.id === 'number' &&
        typeof value.dataUrl === 'string' &&
        typeof value.historyIndex === 'number'
        ? { type: 'serialized', id: value.id, dataUrl: value.dataUrl, historyIndex: value.historyIndex }
        : undefined;
    case 'setLanguage':
      return isLanguagePreference(value.preference)
        ? { type: 'setLanguage', preference: value.preference }
        : undefined;
    case 'focusState':
      return typeof value.focused === 'boolean' && typeof value.editing === 'boolean'
        ? { type: 'focusState', focused: value.focused, editing: value.editing }
        : undefined;
    default:
      return undefined;
  }
}

function hasLanguageInfo(value: Record<string, unknown>): boolean {
  return (
    isUILanguage(value.language) &&
    isLanguagePreference(value.preference) &&
    isUILanguage(value.systemLanguage)
  );
}

export function isHostMessage(value: unknown): value is HostMessage {
  if (!isRecord(value)) {
    return false;
  }
  switch (value.type) {
    case 'init':
    case 'load': {
      if (typeof value.fileName !== 'string' || typeof value.pro !== 'boolean' || !hasLanguageInfo(value)) {
        return false;
      }
      if (value.format === 'png') {
        return typeof value.dataUrl === 'string';
      }
      if (value.format === 'passe') {
        return typeof value.project === 'string';
      }
      return false;
    }
    case 'language':
      return hasLanguageInfo(value);
    case 'serialize':
      return typeof value.id === 'number' && (value.format === 'png' || value.format === 'passe');
    case 'saved':
      return typeof value.historyIndex === 'number';
    case 'saveError':
      return typeof value.message === 'string';
    case 'action':
      return (
        value.action === 'undo' ||
        value.action === 'redo' ||
        value.action === 'copy' ||
        value.action === 'cut' ||
        value.action === 'paste' ||
        value.action === 'selectAll' ||
        value.action === 'deselect'
      );
    case 'license':
      return (
        typeof value.active === 'boolean' &&
        (value.email === undefined || typeof value.email === 'string')
      );
    case 'licenseResult':
      return (
        typeof value.success === 'boolean' &&
        (value.message === undefined || typeof value.message === 'string')
      );
    default:
      return false;
  }
}
