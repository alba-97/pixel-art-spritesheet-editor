import * as vscode from 'vscode';
import { PRO_URL } from './edition';
import { hostStrings } from './hostStrings';

export async function openProPage(): Promise<void> {
  if (!PRO_URL) {
    void vscode.window.showInformationMessage(hostStrings().proNotAvailable);
    return;
  }
  await vscode.env.openExternal(vscode.Uri.parse(PRO_URL));
}

export async function promptUpgrade(message: string): Promise<void> {
  const choice = await vscode.window.showWarningMessage(message, hostStrings().upgradeToPro);
  if (choice) {
    await openProPage();
  }
}
