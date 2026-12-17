import {ui,localePrefix} from './i18n/studio';
import { startAuthentication, startRegistration, browserSupportsWebAuthn,
  type PublicKeyCredentialCreationOptionsJSON, type PublicKeyCredentialRequestOptionsJSON } from '@simplewebauthn/browser';

type API = <T>(url: string, data?: object) => Promise<T>;
type Key = { id: string; created: number; last_used: number | null };
const base = '/api/auth/passkeys/';

function checkBrowser() {
  if (!browserSupportsWebAuthn()) throw new Error(ui("Open Pageferry in a browser that supports passkeys."));
}

export async function loginWithPasskey(api: API) {
  checkBrowser();
  const optionsJSON = await api<PublicKeyCredentialRequestOptionsJSON>(base + 'login/start', {});
  const response = await startAuthentication({ optionsJSON }).catch(() => {
    throw new Error(ui("Sign-in stopped. Try again on a device with your passkey or ask the owner for a new invitation."));
  });
  await api(base + 'login/finish', { response });
}

export async function managePasskeys(panel: HTMLElement, api: API, project: string | null) {
  panel.innerHTML = `<p>${ui("Save a passkey on your device to return to Studio with your screen lock. Only use a device you control.")}</p>
    <ul class="line-list"></ul>
    <div class="action-row"><button type="button" class="button button-blue" data-add-key>${ui("Create a passkey")}</button>
    <a class="text-link">${ui("Continue to Studio")}</a></div>
    <p role="status" class="state-message"></p>
    <p class="field-help">${ui("Lost your passkey? Ask the website owner to remove your old access and send a new invitation.")}</p>`;
  const link = panel.querySelector('a')!;
  link.href = project ? `${localePrefix}/admin/?project=` + encodeURIComponent(project) : `${localePrefix}/admin/`;
  const list = panel.querySelector('ul')!;
  const add = panel.querySelector<HTMLButtonElement>('[data-add-key]')!;
  const feedback = panel.querySelector<HTMLElement>('[role="status"]')!;
  const date = (timestamp: number) => new Date(timestamp * 1000).toLocaleString(localePrefix?'nl-NL':'en-US');
  async function run(action: () => Promise<string>) {
    const buttons = panel.querySelectorAll('button');
    buttons.forEach(button => button.disabled = true);
    feedback.textContent = ui("Working…");
    try {
      const result = await action();
      await render();
      feedback.textContent = result;
    } catch (error) {
      feedback.textContent = error instanceof Error ? error.message : ui("Try again.");
    } finally { buttons.forEach(button => button.disabled = false); }
  }
  async function render() {
    const keys = await api<Key[]>(base + 'list', {});
    list.replaceChildren();
    add.hidden = keys.length >= 5;
    add.textContent = keys.length ? ui("Add another passkey") : ui("Create a passkey");
    link.textContent = !keys.length && project ? ui("Continue without a passkey") : ui("Continue to Studio");
    for (const key of keys) {
      const row = document.createElement('li');
      const content = document.createElement('div');
      row.append(content);
      const label = document.createElement('strong');
      label.textContent = `${ui("Created")} ` + date(key.created);
      const last = document.createElement('span');
      last.textContent = key.last_used ? `${ui("Last used")} ` + date(key.last_used) : ui("Not used yet");
      content.append(label, last);
      if (keys.length > 1) {
        const remove = document.createElement('button');
        remove.textContent = ui("Remove");
        remove.className = 'quiet-button item-end';
        remove.setAttribute('aria-label', `${ui("Remove passkey created")} ` + date(key.created));
        remove.onclick = () => {
          if (confirm(ui("Remove this passkey and sign out other devices?"))) void run(async () => {
            await api(base + 'remove', { id: key.id });
            return ui("Passkey removed. You can delete its copy in your password manager.");
          });
        };
        content.append(remove);
      }
      list.append(row);
    }
  }
  add.onclick = () => void run(async () => {
    checkBrowser();
    const optionsJSON = await api<PublicKeyCredentialCreationOptionsJSON>(base + 'register/start', {});
    const response = await startRegistration({ optionsJSON }).catch(() => {
      throw new Error(ui("Passkey setup stopped. Try again or use a different device."));
    });
    await api(base + 'register/finish', { response });
    return ui("Passkey saved. You can use it the next time you sign in.");
  });
  await render();
}
