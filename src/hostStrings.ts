import * as vscode from 'vscode';
import type { UILanguage } from './protocol';

export interface HostStrings {
  newSpriteTitle: string;
  widthPrompt: string;
  heightPrompt: string;
  invalidDimension: string;
  saveTitle: string;
  openImageTitle: string;
  pngFilter: string;
  saveFailed: string;
  editorTimeout: string;
  editorClosedBeforeSave: string;
  documentClosed: string;
  invalidImage: string;
  emptyImage: string;
  backupReadFailed: string;
  backupCreateFailed: string;
  backupDeleteFailed: string;
  languageUpdateFailed: string;
  freeDimensionLimit: string;
  upgradeToPro: string;
  proNotAvailable: string;
  proRequiredForProject: string;
  saveAsTitle: string;
  saveAsPlaceholder: string;
  pngFormatLabel: string;
  projectFormatLabel: string;
  projectFilter: string;
  proOnly: string;
  licenseTitle: string;
  licensePrompt: string;
  licenseInvalid: string;
  licenseNetwork: string;
  licenseRefunded: string;
  licenseActivated: string;
  licenseDeactivated: string;
  licenseRemoveConfirm: string;
  removeLicense: string;
  enterLicense: string;
  buyPro: string;
}

const en: HostStrings = {
  newSpriteTitle: 'New sprite',
  widthPrompt: 'Width in pixels',
  heightPrompt: 'Height in pixels',
  invalidDimension: 'Enter a positive whole number.',
  freeDimensionLimit: 'The Free version supports images up to 512 × 512 pixels. Upgrade to Pro for $5 to use larger canvases.',
  upgradeToPro: 'Upgrade to Pro',
  proNotAvailable: 'The Pro version is not available yet.',
  proRequiredForProject: 'Editable .passe projects are a Pro feature. Upgrade to Pro for $5 to save layered files.',
  saveAsTitle: 'Save as',
  saveAsPlaceholder: 'Choose how to save this document',
  pngFormatLabel: 'PNG image (.png)',
  projectFormatLabel: 'Editable project (.passe)',
  projectFilter: 'Pixel Art project',
  proOnly: 'Pro only',
  licenseTitle: 'Enter Pro license',
  licensePrompt: 'Paste the license key from your Gumroad receipt.',
  licenseInvalid: 'That license key is not valid for this product.',
  licenseNetwork: 'Could not verify the license. Check your connection and try again.',
  licenseRefunded: 'This purchase was refunded or disputed.',
  licenseActivated: 'Pro license activated. Thank you!',
  licenseDeactivated: 'Pro license removed from this device.',
  licenseRemoveConfirm: 'Remove the Pro license from this device?',
  removeLicense: 'Remove license',
  enterLicense: 'Enter license',
  buyPro: 'Buy for $5',
  saveTitle: 'Save new sprite',
  openImageTitle: 'Open image',
  pngFilter: 'PNG image',
  saveFailed: 'Could not save the image',
  editorTimeout: 'The editor did not respond in time while saving.',
  editorClosedBeforeSave: 'The editor closed before saving finished.',
  documentClosed: 'The document was closed.',
  invalidImage: 'The editor returned an image in an invalid format.',
  emptyImage: 'The editor returned an empty image.',
  backupReadFailed: 'Could not read the editor backup, opening the original file.',
  backupCreateFailed: 'Could not create the editor backup.',
  backupDeleteFailed: 'Could not delete the backup.',
  languageUpdateFailed: 'Could not change the editor language.'
};

const es: HostStrings = {
  newSpriteTitle: 'Nuevo sprite',
  widthPrompt: 'Ancho en píxeles',
  heightPrompt: 'Alto en píxeles',
  invalidDimension: 'Introduce un número entero positivo.',
  freeDimensionLimit: 'La versión gratuita admite imágenes de hasta 512 × 512 píxeles. Actualiza a Pro por 5 USD para usar lienzos más grandes.',
  upgradeToPro: 'Actualizar a Pro',
  proNotAvailable: 'La versión Pro todavía no está disponible.',
  proRequiredForProject: 'Los proyectos editables .passe son una función de Pro. Actualiza a Pro por 5 USD para guardar archivos con capas.',
  saveAsTitle: 'Guardar como',
  saveAsPlaceholder: 'Elige cómo guardar este documento',
  pngFormatLabel: 'Imagen PNG (.png)',
  projectFormatLabel: 'Proyecto editable (.passe)',
  projectFilter: 'Proyecto de Pixel Art',
  proOnly: 'Solo Pro',
  licenseTitle: 'Ingresar licencia Pro',
  licensePrompt: 'Pega la clave de licencia de tu recibo de Gumroad.',
  licenseInvalid: 'Esa clave de licencia no es válida para este producto.',
  licenseNetwork: 'No se pudo verificar la licencia. Revisa la conexión e intenta de nuevo.',
  licenseRefunded: 'Esta compra fue reembolsada o disputada.',
  licenseActivated: 'Licencia Pro activada. ¡Gracias!',
  licenseDeactivated: 'Licencia Pro eliminada de este dispositivo.',
  licenseRemoveConfirm: '¿Eliminar la licencia Pro de este dispositivo?',
  removeLicense: 'Eliminar licencia',
  enterLicense: 'Ingresar licencia',
  buyPro: 'Comprar por 5 USD',
  saveTitle: 'Guardar nuevo sprite',
  openImageTitle: 'Abrir imagen',
  pngFilter: 'Imagen PNG',
  saveFailed: 'No se pudo guardar la imagen',
  editorTimeout: 'El editor no respondió a tiempo al guardar.',
  editorClosedBeforeSave: 'El editor se cerró antes de terminar de guardar.',
  documentClosed: 'El documento se cerró.',
  invalidImage: 'El editor devolvió una imagen con un formato no válido.',
  emptyImage: 'El editor devolvió una imagen vacía.',
  backupReadFailed: 'No se pudo leer la copia de seguridad del editor, se abre el archivo original.',
  backupCreateFailed: 'No se pudo crear la copia de seguridad del editor.',
  backupDeleteFailed: 'No se pudo eliminar la copia de seguridad.',
  languageUpdateFailed: 'No se pudo cambiar el idioma del editor.'
};

export function hostLanguage(): UILanguage {
  const raw = vscode.workspace.getConfiguration('pixelArt').get<string>('language', 'auto');
  if (raw === 'en' || raw === 'es') {
    return raw;
  }
  return vscode.env.language.toLowerCase().startsWith('es') ? 'es' : 'en';
}

export function hostStrings(): HostStrings {
  return hostLanguage() === 'es' ? es : en;
}
