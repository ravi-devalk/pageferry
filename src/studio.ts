import {sail} from './sail';
import {previewTag} from '../engine/preview-tag';
import {seoPanel,firstSteps} from './enhancements';
import {ui,localePrefix} from './i18n/studio';
import {designer,library,pageTree} from './studio-tools';
import {watchDeployment} from './deployment';
import { builder } from './builder';
import { kinds, prefix, validSlug } from '../engine/sections';
import { validAsset } from '../engine/asset-url';
import { optimize, attachments, type Media } from './media';
import { sample, sampleDoc } from './sample';
import { loginWithPasskey, managePasskeys } from './passkeys';
import { type Config, type Document, type Field, type Values } from '../engine/content';

type Project = { drafts?:{id:string;saved:number;revision:string}[]; hidden?:boolean|number; id: string; name: string; repo: string; branch: string; role: 'owner' | 'editor'; preview_origin?: string | null };
type Session = { projects?: Project[]; workspace?: Workspace | null; user: { name: string; github: boolean } | null; install: string | null; githubReady: boolean };
type OpenDoc = {
  doc: Document; values: Values; sha: string; configSha: string; preview: string | null;
  draft: { media?: Media; revision: string; base: string; configSha: string; values: Values | null; saved: number } | null;
};
type Item = { backup?:number; id: string; actor: string; url?: string; created_at: number };
type Workspace = { opened?: OpenDoc; config: Config | null; project: Project; configSha: string | null };

const root = document.querySelector<HTMLElement>('#studio')!;
const query = new URLSearchParams(location.search);
const quickHelp = document.querySelector<HTMLButtonElement>('[data-quick-help]');
const helpDialog = document.querySelector<HTMLDialogElement>('#studio-help');
quickHelp?.addEventListener('click', () => helpDialog?.showModal());
helpDialog?.addEventListener('close', () => quickHelp?.focus({preventScroll:true}));
const logout = document.querySelector<HTMLButtonElement>('[data-logout]')!;
let session: Session | undefined;
const demoProject: Project = { id: 'demo', name: 'Alder & Pear', repo: ui("Sample site"), branch: ui("Local demo"), role: 'editor' };
const demo = true;
const textEscape = (value: string) => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
const backIcon = '<svg class="arrow-icon" viewBox="0 0 16 16" width="15" height="15" fill="none" aria-hidden="true"><path d="M12.5 8h-9m4-4-4 4 4 4" stroke="currentColor" stroke-width="1.5"/></svg>';
const externalIcon = '<svg class="arrow-icon" viewBox="0 0 16 16" width="15" height="15" fill="none" aria-hidden="true"><path d="M3.5 12.5l9-9m-6 0h6v6" stroke="currentColor" stroke-width="1.5"/></svg>';
const fullDate = (time: number) => new Date(time * 1000).toLocaleString(localePrefix?'nl-NL':'en-US', { dateStyle: 'medium', timeStyle: 'short' });
let activeSite: {id:string;host:string}|undefined;
const route = (project: Project, doc?: string) => `${localePrefix}/admin/?` + (activeSite?.id===project.id ? 'site='+encodeURIComponent(activeSite.host) : 'project='+encodeURIComponent(project.id)) + (doc ? '&doc=' + encodeURIComponent(doc) : '');
const apiRoute = (project: Project) => '/api/projects/' + encodeURIComponent(project.id);
const docRoute = (project: Project, doc: string) => apiRoute(project) + '/documents/' + encodeURIComponent(doc);
const node = <T extends HTMLElement = HTMLElement>(selector: string) => root.querySelector<T>(selector)!;

function html(content: string) {
  root.innerHTML = content;
  if (quickHelp) quickHelp.hidden = !root.querySelector('.workbench');
  root.removeAttribute('aria-busy');
  root.removeAttribute('data-state');
}

function notice(message: string, failure = false) {
  const box = root.querySelector<HTMLElement>('[data-notice]');
  if (!box) return;
  box.hidden = !message;
  box.dataset.level = failure ? 'error' : 'info';
  box.textContent = message;
}

function errorMessage(error: unknown) {
  return error instanceof Error ? ui(error.message) : ui("Something went wrong.");
}

async function api<T>(url: string, data?: object): Promise<T> {
  const response = await fetch(url, data === undefined ? { cache: 'no-store' } : {
    method: 'POST', redirect:'error', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || result === null) throw new Error(ui(result?.message ?? "The editor service is unavailable. Try again shortly."));
  return result as T;
}

function buttonAction(button: HTMLButtonElement, action: () => Promise<void>, signal?: AbortSignal) {
  button.addEventListener('click', async () => {
    button.disabled = true;
    notice('');
    try { await action(); } catch (error) { if(!signal?.aborted)notice(errorMessage(error), true); }
    finally { button.disabled = false; }
  }, {signal});
}

function studioPage(title: string, back: string, body: string) {
  html(`<section class="studio-panel"><a class="quiet-link" href="${back}">${backIcon} ${ui("Back")}</a>
    <h1>${textEscape(title)}</h1>${body}
    <p data-notice class="state-message" role="status" hidden></p></section>`);
}

function login() {
  const template = document.querySelector<HTMLTemplateElement>('#login-template')!;
  root.replaceChildren(template.content.cloneNode(true));
  const form=node<HTMLFormElement>('[data-client-login]');
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    const button=form.querySelector('button')!;
    if(button.disabled)return;
    const password=node<HTMLInputElement>('#client-password');
    const error=node('[data-login-error]');
    error.hidden=true;
    button.disabled=true;
    try{
      const site=query.get('site');
      const reply=await api<{project:string}>('/api/auth/client',{
        username:node<HTMLInputElement>('#client-username').value,password:password.value,site,
      });
      password.value='';
      if(site)location.reload();
      else location.replace(`${localePrefix}/admin/?project=`+encodeURIComponent(reply.project));
    }catch(cause){
      error.textContent=errorMessage(cause);
      error.hidden=false;
      password.select();
      button.disabled=false;
    }
  });
  buttonAction(node<HTMLButtonElement>('[data-passkey-login]'), async () => {
    await loginWithPasskey(api);
    location.reload();
  });
  root.removeAttribute('aria-busy');
  const message = query.get('auth');
  if (message || !session?.githubReady) {
    const feedback = node('[data-auth-message]');
    feedback.hidden = false;
    feedback.textContent = message === 'retry' ? ui("GitHub sign-in did not finish. Please try again.") :
      ui("GitHub sign-in is currently unavailable. You can still try the demo.");
  }
}

async function accept(token: string) {
  const account=await api<Session>('/api/session');
  const signup=!account.user;
  studioPage(ui("Join a workspace."), `${localePrefix}/admin/`, `<p>${ui("Open the website you were invited to edit. This link can be used once.")}</p>
    <form data-join method="post">
    ${signup?`<label class="stack-label" for="join-login">${ui("Username")}</label>
      <input id="join-login" autocomplete="username" required minlength="3" maxlength="48" pattern="[A-Za-z0-9][A-Za-z0-9._\\-]{2,47}">
      <label class="stack-label" for="join-password">${ui("Choose a password")}</label>
      <input id="join-password" type="password" autocomplete="new-password" minlength="15" maxlength="128" required>
      <small>${ui("Choose a password with 15 to 128 characters.")}</small>
      <label class="stack-label" for="join-repeat">${ui("Repeat password")}</label>
      <input id="join-repeat" autocomplete="new-password" type="password" required>`:`<p>${textEscape(account.user!.name)}</p>`}
    <p><button class="button button-blue" type="submit" data-accept>${ui("Accept invitation")}</button></p></form>`);
  node<HTMLFormElement>('[data-join]').onsubmit=async event=>{
    event.preventDefault();
    const button=node<HTMLButtonElement>('[data-accept]');
    if(button.disabled)return;
    const password=signup?node<HTMLInputElement>('#join-password').value:'';
    if(signup&&password!==node<HTMLInputElement>('#join-repeat').value)return notice(ui("Passwords do not match."),true);
    button.disabled=true;
    try{
      const payload=signup?{token,username:node<HTMLInputElement>('#join-login').value,password}:{token};
      const result=await api<{project:string}>('/api/auth/invite',payload);
      sessionStorage.setItem('pf-tour',result.project);
      location.replace(`${localePrefix}/admin/?project=`+encodeURIComponent(result.project));
    }catch(error){notice(errorMessage(error),true);button.disabled=false}
  };
}

async function dashboard() {
  const projects = session?.projects ?? await api<Project[]>('/api/projects');
  if(!projects.length&&session?.user?.github&&!query.has('dashboard'))return connectProject();
  html(`<section class="studio-panel projects"><div class="page-heading"><div><h1>${ui("Your websites.")}</h1></div>
    ${session?.user?.github ? `<button class="button button-blue" type="button" data-connect>${ui("Connect a repository")} ${externalIcon}</button>` : ''}
    </div>${projects.length ? `
      ${projects.length>1?`<label class="stack-label" for="find-site">${ui("Find a website")}</label><input id="find-site" type="search" placeholder="${ui("Name, repository or branch")}">`:''}
      <details data-personal hidden><summary></summary>
        <p>${ui("Only you can open these drafts. Discarding one leaves the published page unchanged.")}</p>
        <ul class="line-list" data-drafts></ul>
      </details>
      <ul class="line-list" data-sites></ul>
      <p data-empty hidden>${ui("No matching websites.")}</p>
      <details data-archive hidden><summary></summary><p>${ui("Only hidden from your dashboard. The site, drafts and team access stay unchanged.")}</p>
        <ul class="line-list" data-hidden-sites></ul>
      </details>` :
      `<p>${ui("No websites here yet. Connect a repository or open an invitation from the website owner.")}</p>`}
    <a class="text-link" href="${localePrefix}/admin/?demo=1">${ui("Try the demo")}</a>
    <p data-notice class="state-message" role="status" hidden></p></section>`);
  if(projects.length){
    const search=root.querySelector<HTMLInputElement>('#find-site');
    const archive=node<HTMLDetailsElement>('[data-archive]');
    const inbox=node<HTMLDetailsElement>('[data-personal]');
    const drafts=node('[data-drafts]');
    function renderDrafts(filtered:Project[]){
      drafts.replaceChildren();
      const items=filtered.flatMap(project=>(project.drafts??[]).map(draft=>({project,draft}))).sort((a,b)=>b.draft.saved-a.draft.saved);
      inbox.hidden=!items.length;
      inbox.querySelector('summary')!.textContent=ui("Your drafts (")+items.length+')';
      for(const {project,draft} of items){
        const slug=draft.id.slice(prefix.length);
        const built=draft.id.startsWith(prefix)&&validSlug(slug);
        const href=built?route(project)+'&builder=1&page='+encodeURIComponent(slug):route(project,draft.id);
        const label=project.name+' / '+(built?slug:draft.id);
        const row=document.createElement('li');
        row.className='website-row';
        row.innerHTML=`<a href="${textEscape(href)}"><strong>${textEscape(label)}</strong><small>${ui("Saved")} ${textEscape(fullDate(draft.saved))}</small></a><button type="button" class="quiet-button">${ui("Discard")}</button>`;
        const discard=row.querySelector('button')!;
        discard.setAttribute('aria-label',`${ui("Discard draft for")} `+label);
        buttonAction(discard,async()=>{
          if(!confirm(`${ui("Discard your saved draft for")} `+label+` ${ui("and any photos saved with it? This cannot be undone. The published page stays unchanged.")}`))return;
          await api(docRoute(project,draft.id)+'/discard',{revision:draft.revision});
          project.drafts=project.drafts?.filter(d=>d!==draft);
          render();
          if(!inbox.hidden)inbox.querySelector('summary')?.focus();else node<HTMLAnchorElement>('[data-sites] a')?.focus();
          notice(ui("Draft discarded. The published page is unchanged."));
        });
        drafts.append(row);
      }
    }
    const rows=projects.map(project=>{
      const row=document.createElement('li');
      row.className='website-row';
      row.innerHTML=`<a href="${route(project)}"><strong>${textEscape(project.name)}</strong><small>${textEscape(project.repo)} · ${textEscape(project.branch)}</small></a><button type="button" class="quiet-button"></button>`;
      const toggle=row.querySelector('button')!;
      buttonAction(toggle,async()=>{
        const hidden=!project.hidden;
        await api(apiRoute(project)+'/visibility',{hidden});
        project.hidden=hidden;
        render();
        notice(hidden?ui("Hidden from your dashboard. Your website stays online."):ui("Website restored to your dashboard."));
        if(hidden)archive.querySelector('summary')?.focus();
        else row.querySelector('a')?.focus();
      });
      return {row,toggle,project};
    });
    function render(){
      const match=search?.value.trim().toLowerCase()||'';
      const visible=node('[data-sites]'),hidden=node('[data-hidden-sites]');
      visible.replaceChildren();hidden.replaceChildren();
      const filtered:Project[]=[];
      for(const {row,toggle,project} of rows){
        if(![project.name,project.repo,project.branch].some(value=>value?.toLowerCase().includes(match)))continue;
        if(!project.hidden)filtered.push(project);
        toggle.textContent=project.hidden?ui("Restore"):ui("Hide");
        toggle.setAttribute('aria-label',toggle.textContent+' '+project.name);
        (project.hidden?hidden:visible).append(row);
      }
      renderDrafts(filtered);
      visible.hidden=!visible.children.length;
      archive.hidden=!hidden.children.length;
      archive.querySelector('summary')!.textContent=ui("Hidden websites (")+hidden.children.length+')';
      node('[data-empty]').hidden=!!(visible.children.length||hidden.children.length);
      if(match && !visible.children.length)archive.open=true;
    }
    if(search)search.oninput=render;
    render();
  }
  const connect = root.querySelector<HTMLButtonElement>('[data-connect]');
  if (!session?.user?.github) {
    const link = document.createElement('a');
    link.className = 'text-link';
    link.href = `${localePrefix}/admin/?account=keys`;
    link.textContent = ui("Manage passkeys");
    node('.projects .page-heading').append(link);
  }
  if (connect) buttonAction(connect, connectProject);
}

async function connectProject(preferred = "", firstGrant = false) {
  const requestedRepo=sessionStorage.getItem('pf-repo')||'';
  const installs = await api<{ id: number; account: string; organization?:boolean }[]>('/api/github/installations');
  studioPage(ui("Connect your website."), `${localePrefix}/admin/?dashboard=1`, `
    <p>${installs.length?ui("Choose a repository below. Missing yours? Add it to the selected GitHub account."):ui("On GitHub, choose “Only select repositories” and select your website. Pageferry needs access to read files and commit your edits.")}</p>
    ${session?.install && /^https:\/\/github\.com\/apps\/[a-z0-9-]+\/installations\/new$/i.test(session.install) ? `<a class="button button-blue" href="${textEscape(session.install)}" target="_blank" rel="noopener">${installs.length?ui("Add a repository on GitHub"):ui("Grant access on GitHub")} ${externalIcon}</a>` : ''}
    <button type="button" class="quiet-button" data-refresh>${ui("Refresh GitHub access")}</button>
    ${installs.length ? `<label class="stack-label" for="installations">${ui("GitHub account or organization")}</label>
      <select id="installations">${installs.map(item => `<option value="${item.id}">${textEscape(item.account)}</option>`).join('')}</select>
      <div data-repositories></div>` : `<p>${ui("Return to this tab after approval. If you grant access to one repository, we’ll open it and scan for editable pages.")}</p>`}`);
  buttonAction(node<HTMLButtonElement>('[data-refresh]'), connectProject);
  const access=root.querySelector<HTMLAnchorElement>('a[target="_blank"]');
  const input = node<HTMLSelectElement>('#installations');
  if(access)access.onclick=()=>window.addEventListener('focus',()=>{
    if(access.isConnected)void connectProject(input?.value, !installs.length).catch(e=>notice(errorMessage(e),true));
  },{once:true});
  if (!installs.length) return;
  const matching=installs.find(i=>i.account.toLowerCase()===requestedRepo.split('/')[0].toLowerCase());
  const requested=preferred||query.get('installation_id')||(matching&&String(matching.id));
  if(requested && installs.some(item=>String(item.id)===requested))input.value=requested;
  if(access) {
    const other=access.cloneNode(true) as HTMLAnchorElement;
    other.textContent=ui("Connect another GitHub account");
    other.className='text-link';
    other.onclick=access.onclick;
    node('[data-refresh]').after(other);
  }
  async function load(page: number) {
    const selected = input.value;
    const current=installs.find(item=>String(item.id)===selected);
    if(access && current)access.href='https://github.com/'+(current.organization?'organizations/'+encodeURIComponent(current.account)+'/':'')+'settings/installations/'+current.id;
    const target = node('[data-repositories]');
    target.textContent = ui("Finding repositories…");
    const result = await api<{ items: { full_name: string; private: boolean; default_branch: string }[]; more: boolean }>(
      '/api/github/repositories/' + selected + '?page=' + page);
    if (selected !== input.value) return;
    target.innerHTML = result.items.length ? `<ul class="line-list">${result.items.map(repo => `<li>
      <button type="button" data-repository="${textEscape(repo.full_name)}"><strong>${textEscape(repo.full_name)}</strong>
      <span>${textEscape(repo.default_branch)}${repo.private ? ` ${ui("· Private")}` : ''}</span><span class="item-end">${ui("Connect")} ${externalIcon}</span></button></li>`).join('')}</ul>` :
      `<p>${ui("No manageable repositories on this page.")}</p>`;
    for (const button of target.querySelectorAll<HTMLButtonElement>('[data-repository]')) {
      buttonAction(button, async () => {
        sessionStorage.removeItem('pf-repo');
        const created = await api<{ id: string }>('/api/projects', { installation: Number(selected), repo: button.dataset.repository });
        location.assign(`${localePrefix}/admin/?project=` + encodeURIComponent(created.id));
      });
    }
    const suggested=Array.from(target.querySelectorAll<HTMLButtonElement>('[data-repository]')).find(b=>b.dataset.repository?.toLowerCase()===requestedRepo.toLowerCase());
    if(suggested){
      suggested.closest('ul')?.prepend(suggested.closest('li')!);
      suggested.focus();
      notice(ui("Check the suggested repository and choose Connect."));
    }
    if(!requestedRepo && firstGrant && installs.length===1 && result.items.length===1 && !result.more && page===1) {
      firstGrant=false;
      target.querySelector<HTMLButtonElement>('[data-repository]')?.click();
    }
    if (page > 1 || result.more) {
      const row = document.createElement('div');
      row.className = 'action-row';
      for (const [label, next] of [[page > 1 ? ui("Previous page") : '', page - 1], [result.more ? ui("Next page") : '', page + 1]] as const) {
        if (!label) continue;
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'quiet-button';
        button.textContent = label;
        buttonAction(button, () => load(next));
        row.append(button);
      }
      target.append(row);
    }
  }
  input.addEventListener('change', () => void load(1).catch(error => notice(errorMessage(error), true)));
  await load(1).catch(error => notice(errorMessage(error), true));
}

type ScanFile={path:string;file:string;page:string;fields:(Field&{sample:string})[]};
type Scan={output?:{root:boolean;count:number;attention:number;examples:string[]};homepage?:string;preset?:{build_command:string;destination_dir:string};framework:string;head:string;files:ScanFile[];builder:boolean;checked:number;total:number};
async function installSite(project:Project){
  const base=apiRoute(project)+'/install';
  const repo=textEscape(project.repo),branch=textEscape(project.branch);
  const manual=`<button type="button" class="quiet-button" data-manual>${ui("Choose a file manually")}</button>`;
  const again=`<button type="button" class="quiet-button" data-again>${ui("Scan again")}</button>`;
  const tools=()=>{
    node<HTMLButtonElement>('[data-manual]').onclick=()=>void setup(project);
    node<HTMLButtonElement>('[data-again]').onclick=()=>void installSite(project);
  };
  studioPage(ui("Finding editable pages…"),`${localePrefix}/admin/`,`<p role="status">${ui("Reading")} ${repo} ${ui("on")} ${branch}${ui(". Your files stay unchanged.")}</p>`);
  let result:Scan;
  try{result=await api<Scan>(base);}catch(e){
    studioPage(ui("Couldn’t scan this site."),`${localePrefix}/admin/`,`<p role="alert">${textEscape(errorMessage(e))}</p><div class="action-row">${again}${manual}<a href="${route(project)}">${ui("Reopen site")}</a></div>`);tools();return;
  }
  const {files,framework,head}=result;
  const output=result.output;
  const outputReview=output?`<section class="hosting-review">
      <strong>${output.attention?ui("Review files before hosting"):output.root?ui("Check the repository root"):ui("Check the public directory")}</strong>
      <p>${output.attention?ui("Automatic hosting paused. These paths may contain private files or need custom build settings. Choose a separate public folder with your host, or remove private files and scan again."):output.root?ui("Cloudflare can serve every file at the repository root, even if GitHub marks the repository private. This includes the Pageferry configuration after installation."):ui("Static Astro builds usually copy the public folder into dist. Review the build output too.")}</p>
      ${output.examples.length?`<details ${output.attention?'open':''}><summary>${output.attention?ui("Paths to review"):ui("Files in scope")} (${output.attention||output.count})</summary>
      <ul>${output.examples.map(path=>'<li><bdi>'+textEscape(path)+'</bdi></li>').join('')}</ul>
      ${(output.attention||output.count)>output.examples.length?`<p>${ui("Showing the first 40 paths. Check the rest on GitHub.")}</p>`:''}</details>`:''}
      <p class="field-help">${ui("This check looks at file names only. Check the contents and future commits before publishing.")}</p>
    </section>`:'';
  const intro=`<p class="scan-source">${repo} · ${branch} · ${textEscape(framework)}</p>`;
  if(!files.length&&result.checked>=result.total){
    studioPage(ui("Choose a content file."),`${localePrefix}/admin/`,intro+`<p>${ui("We found no supported fields in")} ${result.checked} ${ui("candidate files. Dynamic templates and components need a JSON or Markdown file. Your repository is unchanged.")}</p><div class="action-row">${manual}${again}<a href="${localePrefix}/guide/#content">${ui("See an example")}</a></div>`);tools();return;
  }
  const fileRow=(f:ScanFile,i:number)=>`<section class="scan-file">
        <label><input type="checkbox" data-whole="${i}" ${i?'':'checked'}><strong>${textEscape(f.page==='/'?ui("Homepage"):f.page||f.path)}</strong></label>
        <details ${!i&&f.fields.length<7?'open':''}><summary>${f.page?textEscape(f.path)+' · ':''}${f.fields.length} ${ui(f.fields.length===1?'field':'fields')}</summary>
          ${f.fields.map(field=>`<label class="scan-field"><input type="checkbox" data-field="${i}" value="${textEscape(field.id)}" ${i?'':'checked'}><span>${textEscape(field.label)}</span><small>${textEscape(field.sample||ui("Empty"))}</small></label>`).join('')}
        </details></section>`;
  studioPage(ui("What do you want to edit?"),`${localePrefix}/admin/`,intro+`
    <form class="installer" autocomplete="off">
      <p><span data-found>${files.length} ${ui(files.length===1?'editable file':'editable files')}.</span> ${ui("Start with one or select more. Nothing has changed on GitHub.")}</p>
      ${result.checked<result.total?`<p><button type="button" class="quiet-button" data-more>${ui("Scan more files")}</button> <span data-count>${result.checked} ${ui("of")} ${result.total} ${ui("checked")}</span></p>`:''}
      <div class="scan-files">${files.map(fileRow).join('')}</div>
      <label class="stack-label" for="install-site">${ui("Website address (optional)")}</label>
      <input id="install-site" type="url" autocomplete="url" placeholder="https://example.com" aria-describedby="scan-help">
      <p class="field-help" id="scan-help">${ui("Use your own HTTPS domain. It will receive draft previews. Leave this blank to start with the content editor.")}</p>
      ${result.homepage?`<button type="button" class="quiet-button" data-hint>${ui("Use")} `+textEscape(result.homepage)+` ${ui("from GitHub")}</button>`:''}
      <details class="hosting">
        <summary>${ui("Need hosting?")}</summary>
        ${outputReview}
        ${output?.attention?`<p>${ui("You can still edit content without hosting. Leave the address blank or enter your existing site above.")}</p>`:`<p>${ui("Connect")} <strong>${repo}</strong> to <strong>${branch}</strong> in <a target="_blank" rel="noopener noreferrer" href="https://dash.cloudflare.com/?to=/:account/pages/new/provider/github">Cloudflare Pages ↗</a>${ui(". If the repository is missing, open the GitHub app link below the list and grant access to this repository. If you finish there, paste the live address above.")}</p>`}
        ${result.preset?`<p>${ui("Build command")} <code>${result.preset.build_command||ui("None")}</code> ${ui("· Output")} <code>${result.preset.destination_dir}</code></p>
        <details data-cloud><summary>${ui("Create a project via the Cloudflare API")}</summary>
          <p>${ui("Already granted Cloudflare GitHub access? Pageferry can create the project and enable automatic deployments. Use a short-lived token with Pages Edit for this account only. Copy your account ID from the Cloudflare user menu. Under Settings → API credentials → API tokens, choose an account policy for your account and select Cloudflare Pages Edit. Revoke the token after setup. Pageferry does not store it.")}</p>
          <label class="stack-label" for="cf-name">${ui("New project name")}</label>
          <input id="cf-name" maxlength="58" value="${textEscape(project.repo.split('/').pop()!.toLowerCase().replace(/[^a-z0-9]+/g,'-').slice(0,58).replace(/^-|-$/g,''))}">
          <label class="stack-label" for="cf-account">${ui("Cloudflare account ID")}</label>
          <input id="cf-account" autocomplete="off" spellcheck="false">
          <label class="stack-label" for="cf-key">${ui("Cloudflare API token")}</label>
          <input type="password" id="cf-key" autocomplete="off" data-1p-ignore data-lpignore="true" spellcheck="false">
          <label><input type="checkbox" id="cf-public">${ui("I’m ready to make")} ${result.preset.build_command?ui("the build output"):ui("the repository root, including any private files,")} ${ui("public now and on future pushes to")} ${branch}.</label>
          <button type="button" class="button button-blue" data-provision>${ui("Create public site")}</button>
          <p role="status" data-cloud-status></p>
        </details>`:''}
      </details>
      ${result.builder?`<label class="scan-option"><input type="checkbox" data-builder> ${ui("Add the Astro page builder")}</label><p class="field-help">${ui("Adds a starter layout at /pages/ and needs a site address. Match it to your theme before inviting clients.")}</p>`:''}
      <div class="action-row"><button type="submit" class="button button-blue" data-next>${ui("Review changes")}</button>${manual}${again}</div>
    </form>
    <section data-review-install hidden></section>`);
  tools();
  const form=node<HTMLFormElement>('.installer'),site=node<HTMLInputElement>('#install-site');
  const hint=node('[data-hint]');
  if(hint)hint.onclick=()=>{site.value=result.homepage!;site.focus();};
  const create=node<HTMLButtonElement>('[data-provision]');
  if(create)create.onclick=async()=>{
    const read=(id:string)=>node<HTMLInputElement>('#cf-'+id);
    const status=node('[data-cloud-status]');
    if(!read('public').checked){status.textContent=ui("Confirm that the site can go public first.");return;}
    if(!/^[a-f0-9]{32}$/i.test(read('account').value.trim())){status.textContent=ui("Copy the account ID from the Cloudflare user menu.");read('account').focus();return;}
    if(!/^[a-zA-Z0-9._-]{20,256}$/.test(read('key').value.trim())){status.textContent=ui("Paste the API token. If your password manager interrupted, check that the field is filled.");read('key').focus();return;}
    create.disabled=true;
    const next=node<HTMLButtonElement>('[data-next]');
    next.disabled=true;
    status.textContent=ui("Creating your Cloudflare Pages project…");
    const token=read('key').value.trim();
    read('key').value='';
    try{
      const answer=await api<{site:string}>(apiRoute(project)+'/hosting',{head,name:read('name').value.trim(),account:read('account').value.trim(),token,publicSite:true});
      site.value=answer.site;
      site.dataset.created=answer.site;
      node('[data-cloud]').remove();
      node<HTMLDetailsElement>('.hosting').open=false;
      site.focus();
      notice(ui("Cloudflare project created. Revoke your token now. Choose Review changes and finish installing to trigger deployment. The address may show a 522 error until the first build finishes."));
    }catch(error){status.textContent=errorMessage(error);create.disabled=false;}
    finally{update();}
  };
  const review=node('[data-review-install]');
  const fields=(i:number)=>[...form.querySelectorAll<HTMLInputElement>('[data-field="'+i+'"]')];
  const groups=[...form.querySelectorAll<HTMLInputElement>('[data-whole]')];
  const update=()=>{
    groups.forEach((g,i)=>{
      const all=fields(i),n=all.filter(x=>x.checked).length;
      g.indeterminate=n>0&&n<all.length;g.checked=n===all.length;
    });
    const count=form.querySelectorAll('[data-field]:checked').length;
    const next=node<HTMLButtonElement>('[data-next]');
    next.disabled=!count||!!(create?.isConnected&&create.disabled);next.textContent=ui("Review changes (")+count+')';
  };
  groups.forEach((g,i)=>g.onchange=()=>fields(i).forEach(f=>f.checked=g.checked));
  form.onchange=update;update();
  const more=root.querySelector<HTMLButtonElement>('[data-more]');
  if(more)buttonAction(more,async()=>{
    const next=await api<Scan>(base+'?offset='+result.checked);
    if(next.head!==head)throw Error(ui("The branch changed. Scan again to see the latest files."));
    for(const entry of next.files){
      const index=files.length;
      node('.scan-files').insertAdjacentHTML('beforeend',fileRow(entry,index));
      files.push(entry);
      const group=node<HTMLInputElement>('[data-whole="'+index+'"]');
      group.onchange=()=>fields(index).forEach(f=>f.checked=group.checked);
      groups.push(group);
    }
    result.checked=next.checked;
    node('[data-found]').textContent=files.length+' '+ui(files.length===1?'editable file':'editable files')+'.';
    node('[data-count]').textContent=next.checked+` ${ui("of")} ` +next.total+' '+ui('checked');
    more.hidden=next.checked>=next.total;
    update();
    notice(next.files.length+` ${ui("more editable files found.")}`);
  });
  site.onblur=()=>{if(site.value&&!site.value.includes('://'))site.value='https://'+site.value;};
  form.onsubmit=e=>{
    e.preventDefault();notice('');
    if(create?.isConnected && create.disabled)return;
    if(create?.isConnected)node<HTMLInputElement>('#cf-key').value='';
    const builder=!!form.querySelector<HTMLInputElement>('[data-builder]')?.checked;
    if(builder&&!site.value){notice(ui("Enter your website address to add the page builder."),true);site.focus();return;}
    if(site.value){
      const url=new URL(site.value);
      if(url.protocol!=='https:'||url.origin===location.origin||url.pathname!=='/'||url.search||url.hash||url.username||url.password||url.port){notice(ui("Use your website’s HTTPS address without a page path."),true);site.focus();return;}
    }
    const choices=files.map((f,i)=>({path:f.path,ids:fields(i).filter(x=>x.checked).map(x=>x.value)})).filter(c=>c.ids.length);
    if(choices.length>30){notice(ui("Select up to 30 files during installation."),true);return;}
    const chosen=files.filter(f=>choices.some(c=>c.path===f.path));
    const input={head,choices,site:site.value,builder};
    form.hidden=true;review.hidden=false;
    node('h1').textContent=ui("Review the installation.");
    review.innerHTML=`<p>${ui("One commit adds")} <code>pageferry.json</code> ${ui("and connects these files.")}</p>
      <ul class="scan-summary">${chosen.map(f=>`<li><strong>${textEscape(f.path)}</strong><br>${!f.page?ui("Keep the content file unchanged."):f.file===f.path?ui("Mark editable elements in the HTML."):`${ui("Move selected values into")} `+textEscape(f.file)+` ${ui("and import them.")}`}</li>`).join('')}</ul>
      ${input.site&&site.dataset.created===input.site?`<p>${ui("Cloudflare will build your site after you install on the default branch or merge the review branch. Studio will connect when the build finishes.")}</p>`:''}
      ${input.site&&chosen.some(f=>f.page)?`<p>${ui("Add the Pageferry preview script to selected pages on")} <strong>${textEscape(input.site)}</strong>${ui(". Only approve a site you trust.")}</p>`:''}
      ${builder?`<p>${ui("Add five page builder files for the Astro route, content, styles and renderer.")}</p>`:''}
      <p>${ui("Review on GitHub creates a separate branch. Open and merge the pull request there. Direct install writes to")} <strong>${branch}</strong> ${ui("and may trigger your host’s deployment.")}</p>
      <div class="action-row"><button class="button button-blue" data-mode="review">${ui("Review on GitHub")}</button><button class="quiet-button" data-mode="direct">${ui("Install on")} ${branch}</button><button class="quiet-button" data-edit>${ui("Back")}</button></div>`;
    const focus=()=>{node('h1').tabIndex=-1;node('h1').focus();};
    focus();
    node('[data-edit]').onclick=()=>{form.hidden=false;review.hidden=true;notice('');node('h1').textContent=ui("What do you want to edit?");focus();};
    for(const action of review.querySelectorAll<HTMLButtonElement>('[data-mode]'))action.onclick=async()=>{
      const buttons=review.querySelectorAll('button');
      buttons.forEach(b=>b.disabled=true);
      notice(ui("Checking the latest commit and preparing your files…"));
      try{
        const done=await api<{commit:string;review:string|null}>(base,{...input,mode:action.dataset.mode});
        if(!done.review){location.replace(route(project)+'&installed=1');return;}
        studioPage(ui("Your branch is ready."),`${localePrefix}/admin/`,`<p>${ui("Your live branch is unchanged. Review the files on GitHub, create the pull request and merge it. Then come back here.")}</p>
          <div class="action-row"><a class="button button-blue" href="${textEscape(done.review)}" target="_blank" rel="noopener">${ui("Open GitHub review ↗")}</a><button type="button" class="quiet-button" data-merged>${ui("Check for merge")}</button></div>`);
        const merged=node<HTMLButtonElement>('[data-merged]');
        window.addEventListener('focus',()=>{if(merged.isConnected)merged.click();});
        buttonAction(merged,async()=>{
          const ws=await api<Workspace>(apiRoute(project));
          if(!ws.config)throw Error(`${ui("Still waiting for pageferry.json on")} `+project.branch+ui(". Merge the pull request first."));
          if(input.site&&ws.config.site===new URL(input.site).origin)await api(apiRoute(project)+'/preview',{origin:ws.config.site});
          location.replace(route(project)+'&installed=1');
        });
      }catch(err){buttons.forEach(b=>b.disabled=false);notice(errorMessage(err)+` ${ui("Go back to scan again if the branch changed.")}`,true);}
    };
  };
}

async function setup(project: Project, existing?: { config: Config; sha: string }) {
  studioPage(existing ? ui("Add an editable page.") : `${ui("Set up")} ` + project.name + '.', existing ? route(project) : `${localePrefix}/admin/`,  `
    <p>${ui("Pick a JSON or Markdown file your site uses for content. Then select what people can edit.")}</p>
    <label class="stack-label" for="project-name">${ui("Website name")}</label>
    <input id="project-name" maxlength="80" value="${textEscape(existing?.config.name ?? project.name)}" />
    <label class="stack-label" for="file-choice">${ui("Content file")}</label>
    <div class="action-row"><input id="file-choice" list="content-files" placeholder="content/home.json" />
    <datalist id="content-files"></datalist>
    <button type="button" class="quiet-button" data-inspect>${ui("Find editable fields")}</button></div>
    <p class="field-help">${ui("Hardcoded page?")} <a href="${localePrefix}/guide/#content" class="text-link">${ui("Create a content file")}</a> ${ui("first.")}</p>
    <form data-setup hidden>
      <label class="stack-label" for="document-name">${ui("Page name")}</label>
      <input id="document-name" maxlength="80" required value="${existing ? '' : ui("Homepage")}" />
      <fieldset><legend>${ui("Editable fields")}</legend><div data-choices></div></fieldset>
      ${existing ? '' : `<label class="stack-label" for="media-root">${ui("Where does the site serve images from?")}</label><select id="media-root"><option value="public">${ui("Public folder (Astro, Next.js)")}</option><option value="root">${ui("Repository root (plain HTML)")}</option></select>`}
      <label class="stack-label" for="site-origin">${ui("Website address")} <span>${ui("(optional)")}</span></label>
      <input id="site-origin" type="url" placeholder="https://example.com" value="${textEscape(existing?.config.site ?? '')}" />
      <label class="stack-label" for="page-path">${ui("Page path")}</label>
      <input id="page-path" value="${existing ? '' : '/'}" placeholder="/about" />
      <p class="field-help">${ui("Only enter an address you trust to receive draft values. For click-to-edit, add the")} <a href="${localePrefix}/guide/#visual" class="text-link">${ui("preview bridge")}</a> ${ui("to your website. You can edit fields without it.")}</p>
      <button class="button button-blue" type="submit">${ui("Commit configuration")}</button>
    </form>`);
  let detectedFile = '';
  let fields: Field[] = [];
  const form = node<HTMLFormElement>('[data-setup]');
  const file = node<HTMLInputElement>('#file-choice');
  const available = node<HTMLDataListElement>('#content-files');
  const getFiles = api<{ files: string[] }>(apiRoute(project) + '/files').then(data => {
    available.replaceChildren(...data.files.map(path => {
      const option = document.createElement('option');
      option.value = path;
      return option;
    }));
  }).catch(() => {});
  file.addEventListener('input', () => { form.hidden = true; detectedFile = ''; });
  buttonAction(node<HTMLButtonElement>('[data-inspect]'), async () => {
    const inspect = file.value.trim();
    const result = await api<{ fields: Field[] }>(apiRoute(project) + '/inspect?file=' + encodeURIComponent(inspect));
    if (file.value.trim() !== inspect) return;
    detectedFile = inspect;
    fields = result.fields;
    const choices = node('[data-choices]');
    if (!fields.length) throw new Error(ui("This file has no editable text values. Choose another file."));
    choices.innerHTML = fields.map(field => `<div class="field-choice">
      <label><input type="checkbox" name="field" value="${textEscape(field.id)}" /> ${textEscape(field.label)} <code>${textEscape(field.path)}</code></label>
      <select aria-label="${textEscape(field.path)} ${ui("field type")}" data-kind="${textEscape(field.id)}">
        ${(field.kind === 'markdown' ? ['markdown'] : ['text', 'paragraph', 'image', 'link']).map(kind => `<option${kind === field.kind ? ' selected' : ''} value="${kind}">${ui(kind)}</option>`).join('')}
      </select></div>`).join('');
    form.hidden = false;
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    const save = form.querySelector<HTMLButtonElement>('button[type=submit]')!;
    if (save.disabled) return;
    const selected = new FormData(form).getAll('field');
    if (!selected.length) { notice(ui("Select at least one editable field."), true); return; }
    const site = node<HTMLInputElement>('#site-origin').value.trim();
    const label = node<HTMLInputElement>('#document-name').value.trim();
    const prefix = label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
    const documents = existing?.config.documents ?? [];
    let id = /^[a-z]/.test(prefix) ? prefix : 'page';
    if (documents.some(doc => doc.id === id)) id += '-' + crypto.randomUUID().slice(0, 8);
    const config: Config = {
      mediaRoot: existing ? existing.config.mediaRoot : node<HTMLSelectElement>('#media-root').value === 'root' ? 'root' : 'public',
      version: 1, ...(existing?.config.builder ? {builder:existing.config.builder} : {}), name: node<HTMLInputElement>('#project-name').value.trim(), ...(site ? { site } : {}),
      documents: [...documents, {
        id, label, file: detectedFile, ...(site ? { page: node<HTMLInputElement>('#page-path').value || '/' } : {}),
        fields: fields.filter(field => selected.includes(field.id)).map(field => ({
          ...field, kind: node<HTMLSelectElement>('[data-kind="' + field.id + '"]').value as Field['kind'],
        })),
      }],
    };
    save.disabled = true;
    void api(apiRoute(project) + '/setup', { config, expected: existing?.sha }).then(() => location.assign(route(project, id))).catch(error => {
      save.disabled = false;
      notice(errorMessage(error), true);
    });
  });
  await getFiles;
}

type IssuedLogin={username:string; password:string};

async function manageTeam(project: Project) {
  const result = await api<{ members: { id: string; display_name: string; role: string; username?:string }[];
    invites: { hash: string; display_name: string; expires: number }[] }>(apiRoute(project) + '/team');
  studioPage(ui("People with access."), route(project), `
    <p>${ui("Editors can change and publish content on")} <strong>${textEscape(project.name)}</strong>.</p>
    <form data-create-client method="post">
      <fieldset><legend>${ui("Client account")}</legend>
        <label class="stack-label" for="client-name">${ui("Name")}</label>
        <input id="client-name" maxlength="80" autocomplete="off" required />
        <label class="stack-label" for="new-username">${ui("Username")}</label>
        <input id="new-username" maxlength="48" minlength="3" autocomplete="off" autocapitalize="none" spellcheck="false" required />
        <p class="field-help">${ui("Choose a unique username. We’ll show the generated password once.")}</p>
        <button class="button button-blue" type="submit">${ui("Create client account")}</button>
      </fieldset>
    </form>
    <dialog data-credentials aria-labelledby="issued-title">
      <h2 id="issued-title">${ui("Client sign-in")}</h2>
      <p>${ui("Share these details privately. You won’t see this password again.")}</p>
      <a class="text-link" href="${localePrefix}/admin/" target="_blank" rel="noopener">https://pageferry.app${localePrefix}/admin/</a>
      <label class="stack-label" for="issued-user">${ui("Username")}</label>
      <input id="issued-user" readonly autocomplete="off" />
      <label class="stack-label" for="issued-password">${ui("Password")}</label>
      <input id="issued-password" readonly autocomplete="off" />
      <p class="action-row"><button type="button" class="quiet-button" data-copy-password>${ui("Copy password")}</button>
      <button class="button button-blue" type="button" data-credentials-done>${ui("Done")}</button></p>
      <p data-copy-status role="status"></p>
    </dialog>
    <h2>${ui("Invitation link")}</h2>
    <p>${ui("Alternatively, send a private link. It works once and expires in 72 hours.")}</p>
    <form data-invite class="invite-form"><label for="invite-name">${ui("Name")}</label>
      <input id="invite-name" maxlength="80" required />
      <label class="stack-label" for="invite-mail">${ui("Email address (optional)")}</label>
      <div class="action-row"><input type="email" id="invite-mail" maxlength="254" autocomplete="off" />
      <button class="button button-blue" type="submit">${ui("Create invitation")}</button></div></form>
    <div data-invite-result hidden><p><a class="text-link" data-mail>${ui("Open invitation in your mail app")}</a></p><label class="stack-label" for="invite-link">${ui("Private invitation link")}</label>
      <div class="action-row"><input id="invite-link" readonly /><button type="button" class="quiet-button" data-copy>${ui("Copy link")}</button></div>
      <p class="field-help">${ui("Send this link directly to the intended person.")}</p></div>
    <ul class="line-list">
      ${result.members.map(user => `<li><div><strong>${textEscape(user.display_name)}</strong><span>${textEscape(ui(user.role))}</span>${user.username?`<small>${textEscape(user.username)}</small><button type="button" class="quiet-button" data-reset-client="${textEscape(user.id)}">${ui("Reset password")}</button>`:''}${user.role === 'editor' ?
        `<button class="quiet-button item-end" type="button" data-revoke-member="${textEscape(user.id)}">${ui("Remove access")}</button>` : ''}</div></li>`).join('')}
      ${result.invites.map(invite => `<li><div><strong>${textEscape(invite.display_name)}</strong><span>${ui("Expires")} ${fullDate(invite.expires)}</span>
        <button class="quiet-button item-end" type="button" data-revoke-invite="${textEscape(invite.hash)}">${ui("Cancel invitation")}</button></div></li>`).join('')}
    </ul>`);
  const dialog=node<HTMLDialogElement>('[data-credentials]');
  const secret=node<HTMLInputElement>('#issued-password');
  function showCredentials(reply:IssuedLogin){
    node<HTMLInputElement>('#issued-user').value=reply.username;
    secret.value=reply.password;
    dialog.showModal();
  }
  node('[data-copy-password]').onclick=async()=>{
    try{
      await navigator.clipboard.writeText(secret.value);
      node('[data-copy-status]').textContent=ui("Password copied.");
    }catch{
      secret.select();
      node('[data-copy-status]').textContent=ui("Copy the selected password.");
    }
  };
  node('[data-credentials-done]').onclick=()=>dialog.close();
  dialog.onclose=()=>{
    secret.value='';
    void manageTeam(project).catch(error=>notice(errorMessage(error),true));
  };
  const create=node<HTMLFormElement>('[data-create-client]');
  create.onsubmit=async event=>{
    event.preventDefault();
    const button=create.querySelector('button')!;
    if(button.disabled)return;
    button.disabled=true;
    notice('');
    try{
      showCredentials(await api<IssuedLogin>(apiRoute(project)+'/team/client',{
        name:node<HTMLInputElement>('#client-name').value,username:node<HTMLInputElement>('#new-username').value,
      }));
      create.reset();
    }catch(error){notice(errorMessage(error),true);}
    finally{button.disabled=false;}
  };
  for(const button of root.querySelectorAll<HTMLButtonElement>('[data-reset-client]')){
    buttonAction(button,async()=>{
      if(!confirm(ui("Replace this password, remove passkeys and sign this client out on all devices? Their drafts will stay available.")))return;
      showCredentials(await api<IssuedLogin>(apiRoute(project)+'/team/reset',{member:button.dataset.resetClient}));
    });
  }
  node<HTMLFormElement>('[data-invite]').addEventListener('submit', event => {
    event.preventDefault();
    const submit = node<HTMLButtonElement>('[data-invite] button');
    if (submit.disabled) return;
    submit.disabled = true;
    void api<{ url: string }>(apiRoute(project) + '/team/invite', { name: node<HTMLInputElement>('#invite-name').value })
      .then(reply => {
        node('[data-invite-result]').hidden = false;
        const input = node<HTMLInputElement>('#invite-link');
        input.value = localePrefix?reply.url.replace('/admin/#','/nl/admin/#'):reply.url;
        const email=node<HTMLInputElement>('#invite-mail').value.trim();
        const message=ui("Use this one-time link within 72 hours to set up your Pageferry account.")+'\n\n'+input.value;
        node<HTMLAnchorElement>('[data-mail]').href='mailto:'+encodeURIComponent(email)+'?subject='+encodeURIComponent(ui("Edit your website with Pageferry"))+'&body='+encodeURIComponent(message);
        input.focus();
        input.select();
        notice(ui("Invitation created."));
      }).catch(error => notice(errorMessage(error), true)).finally(() => { submit.disabled = false; });
  });
  buttonAction(node<HTMLButtonElement>('[data-copy]'), async () => {
    await navigator.clipboard.writeText(node<HTMLInputElement>('#invite-link').value);
    notice(ui("Link copied."));
  });
  for (const button of root.querySelectorAll<HTMLButtonElement>('[data-revoke-member],[data-revoke-invite]')) {
    buttonAction(button, async () => {
      if (button.dataset.revokeMember && !confirm(ui("Remove access and delete this person’s private drafts for this site? Published changes stay on GitHub."))) return;
      await api(apiRoute(project) + '/team/revoke', { member: button.dataset.revokeMember, invite: button.dataset.revokeInvite });
      await manageTeam(project);
    });
  }
}

function localRead<T>(key: string, fallback: T): T {
  try { return JSON.parse(localStorage.getItem('pageferry-' + key) ?? 'null') as T ?? fallback; }
  catch { return fallback; }
}

function localWrite(key: string, value: unknown) {
  try { localStorage.setItem('pageferry-' + key, JSON.stringify(value)); }
  catch { throw new Error(ui("This browser blocked local storage. Allow it to save the example.")); }
}

let pageScope: AbortController | undefined;
async function editor(project: Project, config: Config, id: string, configSha?: string, initial?: OpenDoc) {
  const localPublished = () => localRead<Values>('example-published', sample);
  const localDraft = () => localRead<OpenDoc['draft']>('example-draft', null);
  const load = () => demo ? Promise.resolve<OpenDoc>({
    doc: sampleDoc, values: localPublished(), sha: 'example', configSha: 'example', preview: `${localePrefix}/studio-frame/`, draft: localDraft(),
  }) : api<OpenDoc>(docRoute(project, id));
  const opened = initial ?? await load();
  const bench = root.querySelector<HTMLElement>('.workbench');
  const narrow = !!bench?.querySelector('.phone-preview');
  const expanded = !!bench?.querySelector('.work-area.expanded');
  const resumeMarks = bench?.querySelector(expanded ? '[data-expand]' : '[data-marks]')
    ?.getAttribute(expanded ? 'data-resume' : 'aria-pressed') !== 'false';
  pageScope?.abort();
  pageScope = new AbortController();
  const {signal} = pageScope;
  const doc = opened.doc;
  for(const field of doc.fields)if(field.id.startsWith('pf-seo-'))field.label=ui(field.label);
  let latest = opened.values;
  let draft = opened.draft;
  let base = draft?.base ?? opened.sha;
  let saved = draft?.values ?? opened.values;
  let values = { ...saved };
  for(const field of doc.fields)if(field.locked&&project.role!=='owner')values[field.id]=latest[field.id];
  const photos: Media = { ...(demo ? localRead<Media>('example-media', {}) : {}), ...draft?.media };
  let busy = false;
  const can=(f:Field)=>project.role==='owner'||!f.locked;
  let designing=false,failed=false,autoTimer=0;
  let saving:Promise<void>|undefined;
  signal.addEventListener('abort',()=>clearTimeout(autoTimer));
  let bridgeReady = false;
  let showMarks = true;
  let dirty = false;
  const previewURL = opened.preview ? new URL(opened.preview, location.origin) : null;
  const draftRoute = docRoute(project, id);
  const chromeLink = demo ? localePrefix+'/' : `${localePrefix}/admin/`;
  document.title = doc.label + ' · ' + project.name + ' | Pageferry';
  const icon = (path: string) => `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;
  const markup = `<section class="workbench" aria-label="${ui("Website editor")}">
    <header class="editor-strip">
    <div class="toolbar">
      <div class="toolbar-title"><a href="${chromeLink}" class="quiet-link">${backIcon} ${demo ? ui("Home") : ui("Websites")}</a><span class="toolbar-separator"></span>
        <h1>${textEscape(project.name)}</h1>${demo ? `<span class="mode-label">${ui("Example")}</span>` : ''}</div>
      <div class="toolbar-actions">
        ${project.role === 'owner' ? `<button class="quiet-button" type="button" data-team>${ui("People")}</button>` : ''}
        <button class="quiet-button mobile-preview-link" type="button" data-goto-preview>${ui("Preview")}</button>
        <button class="quiet-button" type="button" data-history>${icon('M3 11a9 9 0 1 1 2 7M3 5v6h6m3-4v5l3 2')}${ui("History")}</button>
        <button class="quiet-button" type="button" data-save aria-keyshortcuts="Control+S Meta+S" title="${ui("Save draft (Ctrl or ⌘ + S)")}">${ui("Save draft")}</button>
        <button class="button button-accent" type="button" data-publish>${demo ? ui("Try publishing") : ui("Publish")}</button>
      </div>
    </div>
    <div class="workspace-feedback" data-feedback>
      ${demo ? `<p class="demo-banner">${ui("Demo edits stay in this browser.")}</p>` : ''}
      <p data-notice class="state-message" role="status" hidden></p>
      <span data-state role="status"></span>
      <section data-deploy hidden aria-label="${ui("Publication status")}"><output></output> <a class="text-link" target="_blank" rel="noopener noreferrer">${ui("Open live page")}</a> <button type="button" class="quiet-button" hidden>${ui("Check again")}</button></section>
      <a data-commit target="_blank" rel="noopener" class="text-link" hidden>${ui("View on GitHub")} ${externalIcon}</a>
    </div>
    </header>
    <div class="work-area">
      <div class="preview-panel">
        <div class="preview-bar" tabindex="-1"><strong>${previewURL ? ui("Website preview") : ui("Content preview")}</strong><div class="preview-actions">
          ${!demo && project.role === 'owner' ? `<button class="quiet-button" type="button" data-preview-setup>${ui("Preview setup")}</button>` : ''}
          ${previewURL ? `<button class="quiet-button" type="button" data-marks aria-pressed="true">${ui("Click to edit")}</button><button class="quiet-button" type="button" data-mobile aria-pressed="false">${ui("Mobile")}</button><button type="button" class="quiet-button" data-expand aria-pressed="false">${ui("Full preview")}</button>` : ''}
        </div></div>
        ${previewURL ? `<div class="frame-stage"><iframe title="${ui("Website preview")}" referrerpolicy="no-referrer"
          ${demo ? '' : 'sandbox="allow-scripts allow-same-origin"'} src="${textEscape(previewURL.href)}"></iframe></div>
          <p class="preview-help"><span role="status" data-preview-help>${demo ? ui("Select something on the page to edit it.") : ui("Connecting to the website preview…")}</span> <button type="button" class="quiet-button" data-retry-preview hidden>${ui("Retry preview")}</button></p>` :
          `<article class="preview-empty"><h2>${textEscape(doc.label)}</h2>
            <p>${ui("This shows your content without the website layout. Select a field to edit it.")}</p>
            ${project.role === 'owner' ? `<a class="text-link" href="${localePrefix}/guide/#visual" target="_blank" rel="noopener">${ui("Set up visual editing")} ${externalIcon}</a>` : ''}
            ${project.role === 'owner' && config.site && config.site !== project.preview_origin ?
              `<button class="quiet-button" type="button" data-approve>${ui("Allow preview at")} ${textEscape(config.site)}</button>` : ''}
            <section class="content-sheet" aria-label="${ui("Content preview")}">${doc.fields.map(field =>
              `<button type="button" data-read="${textEscape(field.id)}"><strong>${textEscape(field.label)}</strong><span></span></button>`).join('')}</section>
          </article>`}
      </div>
      <aside class="edit-panel" aria-label="${ui("Editable content")}">
        <header class="panel-top"><h2>${ui("Page content")}</h2>
          <button type="button" class="quiet-button" data-undo aria-label="${ui("Undo")}" title="${ui("Undo")}">${icon('M9 5l-6 6 6 6M3 11h11a6 6 0 0 1 6 6v2')}</button>
          <button type="button" class="quiet-button" data-redo aria-label="${ui("Redo")}" title="${ui("Redo")}">${icon('M15 5l6 6-6 6m6-6H10a6 6 0 0 0-6 6v2')}</button>
        </header>
        <nav class="studio-actions" aria-label="${ui("Studio tools")}">
          <button type="button" class="quiet-button" data-pages>${ui("Pages")}</button>
          ${!demo?`<button type="button" class="quiet-button" data-media>${ui("Media")}</button>`:''}
          ${!demo&&project.role==='owner'?`<button type="button" class="quiet-button" data-design aria-pressed="false">${ui("Designer")}</button>`:''}
        </nav>
        <label class="stack-label" for="edit-page">${ui("Page")}</label>
        <select id="edit-page">${config.documents.map(item => `<option value="${item.id}"${item.id === id ? ' selected' : ''}>${textEscape(item.label)}</option>`).join('')}</select>
        ${configSha && project.role === 'owner' ? `<button class="quiet-button add-page" type="button" data-add-page>${ui("Connect existing file")}</button>` : ''}
        ${config.builder ? `<a class="quiet-button add-page" style="text-align:center" href="${demo?`${localePrefix}/admin/?demo=1`:route(project)}&amp;builder=1">${ui("Page builder →")}</a>` : project.role==='owner'?`<a class="add-page text-link" href="${localePrefix}/guide/#builder" target="_blank" rel="noopener">${ui("Set up page builder")}</a>`:''}
        <p data-conflict class="state-message" hidden></p><button class="quiet-button" type="button" data-rebase hidden>${ui("Review against latest publication")}</button>
        <nav class="field-tools" aria-label="${ui("Find content")}">
          <input type="search" aria-label="${ui("Search fields")}" placeholder="${ui("Search fields")}" data-search>
          <button class="quiet-button" type="button" data-changed aria-pressed="false">${ui("Changed")}</button>
        </nav>
        <p data-no-fields hidden>${ui("No matching fields.")} <button type="button" class="quiet-button" data-clear>${ui("Show all")}</button></p>
        <div class="edit-fields">${doc.fields.map(field =>
          `<section class="field-row" data-row="${textEscape(field.id)}">
          <header><label class="stack-label" for="edit-${textEscape(field.id)}">${textEscape(field.label)}</label>
          ${!demo&&project.role==='owner'?'<button type="button" hidden data-rule="'+field.id+`">${ui("Settings")}</button>`:''}
          <button type="button" hidden data-reset="${textEscape(field.id)}" aria-label="${ui("Revert")} ${textEscape(field.label)} ${ui("to published value")}">${ui("Revert")}</button></header>
          ${field.kind === 'markdown' ? `<textarea rows="12" id="edit-${textEscape(field.id)}" maxlength="100000" aria-describedby="markdown-hint-${textEscape(field.id)}"></textarea><small class="field-help" id="markdown-hint-${textEscape(field.id)}">${ui("Edit the article in Markdown. The website preview shows the published article until deployment.")}</small>` : field.kind === 'paragraph' ? `<textarea rows="4" id="edit-${textEscape(field.id)}" maxlength="12000"></textarea>` :
            `<input id="edit-${textEscape(field.id)}" type="text" maxlength="${field.kind === 'text' ? 400 : 1500}" ${field.kind === 'text' ? '' : 'inputmode="url"'} />`}
          ${field.kind === 'image' ? `<input type="file" id="photo-${textEscape(field.id)}" accept="image/jpeg,image/png,image/webp" hidden />
            <button type="button" class="quiet-button" data-choose="${textEscape(field.id)}" aria-label="${ui("Upload photo for")} ${textEscape(field.label)}">${ui("Upload photo")}</button>
            ${!demo?'<button type="button" class="quiet-button" data-library="'+field.id+`">${ui("Choose from library")}</button>`:''}
            <small class="field-help">${ui("JPEG, PNG or WebP up to 12 MB. Transparent areas become white.")}</small>
            <img id="thumb-${textEscape(field.id)}" hidden alt="${ui("Selected photo")}" width="240" />` : ''}
          <small class="field-error" id="error-${textEscape(field.id)}" hidden></small>
          <small class="published-value" data-original="${textEscape(field.id)}" hidden></small></section>`).join('')}</div>
      </aside>
    </div>
    <dialog data-preview-dialog aria-labelledby="preview-setup-title">
      <h2 id="preview-setup-title">${ui("Connect the visual preview.")}</h2>
      <form data-preview-settings>
        <label class="stack-label" for="preview-site">${ui("Website address")}</label>
        <input id="preview-site" name="site" type="url" required placeholder="https://example.com" value="${textEscape(config.site ?? '')}">
        <label class="stack-label" for="preview-path">${ui("Page path")}</label>
        <input id="preview-path" name="path" required placeholder="/" value="${textEscape(doc.page ?? '/')}">
        <p>${ui("Saving updates the preview settings in GitHub and lets this website receive draft field values.")}</p>
        <button type="submit" class="button button-blue" data-save-preview>${ui("Save preview settings")}</button>
        <p class="state-message" role="status" data-preview-settings-status hidden></p>
      </form>
      <details class="preview-instructions">
      <summary>${ui("Install the preview script")}</summary>
      <p>${ui("Save the file in your site root (public in Astro). Add the snippet to your layout and mark editable elements. The starter includes both.")}</p>
      <a class="text-link" href="/pageferry-preview.js" download>↓ pageferry-preview.js</a><label class="stack-label" for="bridge-code">${ui("Preview script")}</label>
      <textarea id="bridge-code" rows="3" readonly></textarea>
      <button type="button" class="quiet-button" data-copy-bridge>${ui("Copy script")}</button>
      <p role="status" data-preview-status></p>
      <dl class="preview-attributes">${doc.fields.filter(field => field.kind !== 'markdown').map(field => `<div><dt>${textEscape(field.label)}</dt><dd><code>data-pageferry-field="${textEscape(field.id)}"</code></dd></div>`).join('')}</dl>
      <p><a class="text-link" href="${localePrefix}/guide/#visual" target="_blank" rel="noopener">${ui("Open the preview setup guide")}</a></p>
      </details>
      <form method="dialog"><button class="quiet-button">${ui("Close")}</button></form>
    </dialog>
    <dialog data-publish-dialog aria-labelledby="publication-title">
      <h2 id="publication-title">${demo ? ui("Try a publication?") : ui("Publish to GitHub?")}</h2>
      <p>${demo ? ui("This saves the example publication in your browser.") :
        `${ui("You’re publishing")} <strong>${textEscape(doc.label)}</strong>${ui(". Visitors see your changes after the site finishes deploying.")}<br><small>GitHub · ${textEscape(project.repo)} / ${textEscape(project.branch)}</small>`}</p>
      <ol class="review-list" data-review></ol>
      <div class="action-row"><button type="button" class="quiet-button" data-close-publish>${ui("Go back")}</button>
        <button type="button" class="button button-blue" data-confirm>${ui("Publish")}</button></div>
    </dialog>
    <dialog data-history-dialog aria-labelledby="history-title"><h2 id="history-title">${ui("Publication history")}</h2>
      <div data-history-body></div><form method="dialog"><button class="quiet-button">${ui("Close")}</button></form>
    </dialog>
  </section>`;
  if (!bench) html(markup);
  else {
    // Keep the Studio shell and toolbar mounted while replacing page-specific controls.
    const template=document.createElement('template');
    template.innerHTML=markup;
    const updated=template.content.querySelector('.workbench')!;
    bench.querySelector('.workspace-feedback')!.replaceWith(updated.querySelector('.workspace-feedback')!);
    const area=bench.querySelector<HTMLElement>('.work-area')!;
    area.replaceChildren(...Array.from(updated.querySelector('.work-area')!.children));
    area.classList.remove('expanded');
    area.inert=false;
    for(const dialog of bench.querySelectorAll('dialog'))dialog.remove();
    bench.append(...Array.from(updated.querySelectorAll('dialog')));
    for(const button of bench.querySelectorAll<HTMLButtonElement>('.toolbar button'))button.disabled=false;
  }
  const frame = root.querySelector<HTMLIFrameElement>('iframe');
  const help = root.querySelector<HTMLElement>('[data-preview-help]');
  node('[data-goto-preview]').addEventListener('click', () => {
    const previewBar = node('.preview-bar');
    previewBar.scrollIntoView({ block: 'start' });
    previewBar.focus({ preventScroll: true });
  },{signal});
  const fields = new Map(doc.fields.map(field => [field.id, node<HTMLInputElement | HTMLTextAreaElement>('#edit-' + field.id)]));
  const state = node('[data-state]');
  const save = node<HTMLButtonElement>('[data-save]');
  const startPublish = node<HTMLButtonElement>('[data-publish]');
  const publishDialog = node<HTMLDialogElement>('[data-publish-dialog]');
  const historyDialog = node<HTMLDialogElement>('[data-history-dialog]');
  const previewDialog = node<HTMLDialogElement>('[data-preview-dialog]');
  const setupPreview = root.querySelector<HTMLButtonElement>('[data-preview-setup]');
  const codeInput = node<HTMLTextAreaElement>('#bridge-code');
  if (setupPreview && configSha) {
    const settings = node<HTMLFormElement>('[data-preview-settings]');
    const settingsButton = node<HTMLButtonElement>('[data-save-preview]');
    const settingsStatus = node('[data-preview-settings-status]');
    settings.addEventListener('submit', event => {
      event.preventDefault();
      if (settingsButton.disabled || (dirty && !confirm(ui("Leave your unsaved changes?")))) return;
      const form = new FormData(settings);
      const site = form.get('site')?.toString().trim() ?? '';
      const page = form.get('path')?.toString().trim() ?? '';
      settingsStatus.hidden = false;
      settingsStatus.textContent = ui("Saving preview settings…");
      settingsButton.disabled = true;
      const sameConfig = site.replace(/\/$/, '') === config.site && page === doc.page;
      const request = sameConfig
        ? (project.preview_origin === config.site ? Promise.resolve() : api(apiRoute(project) + '/preview', { origin: site }))
        : api(apiRoute(project) + '/setup', {
          config: { ...config, site, documents: config.documents.map(item => item.id === id ? { ...item, page } : item) },
          expected: configSha,
        });
      void request.then(() => {
        if (sameConfig && project.preview_origin === config.site) {
          settingsStatus.textContent = ui("These preview settings are already saved.");
          return;
        }
        dirty = false;
        location.reload();
      }).catch(error => {
        settingsStatus.textContent = errorMessage(error);
      }).finally(() => { settingsButton.disabled = false; });
    });
    codeInput.value = previewTag(location.origin);
    setupPreview.addEventListener('click', () => previewDialog.showModal());
    node('[data-copy-bridge]').addEventListener('click', async () => {
      const feedback = node('[data-preview-status]');
      try { await navigator.clipboard.writeText(codeInput.value); feedback.textContent = ui("Script copied."); }
      catch { codeInput.select(); feedback.textContent = ui("Copy the selected script."); }
    });
  }
  const conflict = node('[data-conflict]');
  const rebase = node<HTMLButtonElement>('[data-rebase]');
  let stale = !!draft && (draft.base !== opened.sha || draft.configSha !== opened.configSha || !draft.values);

  if (stale) {
    conflict.hidden = false;
    conflict.textContent = draft?.values ? ui("GitHub contains a newer version. Review the current values before saving your draft.") :
      ui("The editable fields changed. Saving will replace the old draft with the current field layout.");
    rebase.hidden = false;
  }

  function post(type: string, data = {}) {
    if (frame && previewURL) frame.contentWindow?.postMessage({ pageferry: 1, type, ...data }, previewURL.origin);
  }

  function paint(field: Field) {
    const value = values[field.id];
    if (!previewURL) node('[data-read="' + field.id + '"] span').textContent = value || ui("(empty)");
    if (field.kind === 'image' || field.kind === 'link') {
      const fieldInput = fields.get(field.id)!;
      const error = node('#error-' + field.id);
      error.hidden = validAsset(value, field.kind);
      if (error.hidden) {
        fieldInput.removeAttribute('aria-invalid');
        fieldInput.removeAttribute('aria-describedby');
      } else {
        fieldInput.setAttribute('aria-invalid', 'true');
        fieldInput.setAttribute('aria-describedby', error.id);
        error.textContent = field.kind === 'image' ? ui("Upload a photo or use a path like /images/pear.jpg or an https:// address.") :
          ui("Use https://, a path like /about, a #section, mailto: or tel:. Remove any spaces.");
      }
    }
    if(field.required||field.max||fields.get(field.id)?.dataset.rule){
      const input=fields.get(field.id)!;
      const error=node('#error-'+field.id);
      if(field.kind!=='image'&&field.kind!=='link'){input.removeAttribute('aria-invalid');error.hidden=true;}
      input.dataset.rule='checked';
      if(value!==latest[field.id]&&((field.required&&!value.trim())||(field.max&&value.length>field.max))){
        error.hidden=false;
        error.textContent=!value.trim()?ui("Enter a value."):`${ui("Use at most")} `+field.max+` ${ui("characters.")}`;
        input.setAttribute('aria-invalid','true');
      }
    }
    const image = field.kind === 'image' && Object.hasOwn(photos, value) ? photos[value] : undefined;
    if (field.kind === 'image') {
      const thumb = node<HTMLImageElement>('#thumb-' + field.id);
      if (image) thumb.src = ('data:image/'+(image.startsWith('UklGR')?'webp':'jpeg')+';base64,') + image;
      else thumb.removeAttribute('src');
      thumb.hidden = !image;
    }
    if (bridgeReady && field.kind !== 'markdown' && !fields.get(field.id)!.hasAttribute('aria-invalid')) post('value', { id: field.id, value, kind: field.kind, image });
  }

  function refreshFields() {
    for (const field of doc.fields) {
      fields.get(field.id)!.value = values[field.id] ?? '';
      paint(field);
    }
  }

  const search = node<HTMLInputElement>('[data-search]');
  const filter = node<HTMLButtonElement>('[data-changed]');
  const undo = node<HTMLButtonElement>('[data-undo]');
  const redo = node<HTMLButtonElement>('[data-redo]');
  const past: Values[] = [];
  const future: Values[] = [];
  const changed = (field: Field) => values[field.id] !== latest[field.id];
  let lastEdit = '';
  let lastTime = 0;
  let changedOnly = false;
  function remember(key = '') {
    failed=false;
    const now = performance.now();
    if (!key || key !== lastEdit || now - lastTime > 650 || !past.length || future.length) {
      past.push({ ...values });
      if (past.length > 50) past.shift();
    }
    future.length = 0;
    lastTime = now;
    lastEdit = key;
    notice('');
    node('[data-commit]').hidden = true;
  }
  function step(from: Values[], to: Values[]) {
    if (busy || !from.length) return;
    to.push(values);
    values = from.pop()!;
    lastEdit = '';
    notice('');
    refreshFields();
    sync();
  }
  undo.onclick = () => step(past, future);
  redo.onclick = () => step(future, past);

  function filterRows() {
    const term = search.value.trim().toLowerCase();
    let matches = 0;
    for (const field of doc.fields) {
      const row = node('[data-row="' + field.id + '"]');
      const match = field.label.toLowerCase().includes(term) || (values[field.id] ?? '').toLowerCase().includes(term);
      row.hidden = !can(field) || (!match || (changedOnly && !changed(field))) && !row.contains(document.activeElement);
      if (!row.hidden) matches++;
    }
    node('[data-no-fields]').hidden = matches > 0;
    filter.setAttribute('aria-pressed', String(changedOnly));
  }
  function clearFilters() {
    changedOnly = false;
    search.value = '';
    filterRows();
  }
  search.oninput = filterRows;
  for (const input of fields.values()) {
    input.addEventListener('blur', () => { lastEdit = ''; });
  }
  filter.onclick = () => { changedOnly = !changedOnly; filterRows(); };
  node('[data-clear]').onclick = () => { clearFilters(); search.focus(); };
  for (const field of doc.fields) {
    node('[data-reset="' + field.id + '"]').onclick = () => {
      if (busy) return;
      remember();
      values[field.id] = latest[field.id];
      fields.get(field.id)!.value = values[field.id];
      paint(field);
      if (changedOnly) filter.focus();
      else fields.get(field.id)!.focus();
      sync();
    };
  }
  const expand = root.querySelector<HTMLButtonElement>('[data-expand]');
  const marks = root.querySelector<HTMLButtonElement>('[data-marks]');
  function fullPreview(on: boolean) {
    if (!expand || !marks) return;
    if (on) {
      expand.dataset.resume = String(showMarks);
      if (showMarks) marks.click();
    } else if (expand.dataset.resume === 'true' && !showMarks) marks.click();
    node('.work-area').classList.toggle('expanded', on);
    node('.edit-panel').hidden = on;
    marks.hidden = on;
    expand.setAttribute('aria-pressed', String(on));
    expand.textContent = on ? ui("Back to editing") : ui("Full preview");
    updateHelp();
  }
  if (expand) expand.onclick = () => fullPreview(!node('.edit-panel').hidden);
  function reveal(key: string) {
    clearFilters();
    if (node('.edit-panel').hidden) fullPreview(false);
    const input = fields.get(key)!;
    input.focus({ preventScroll: true });
    input.scrollIntoView({ block: 'center', inline: 'nearest' });
  }
  window.addEventListener('keydown', event => {
    if (!root.contains(save) || document.querySelector('dialog[open]') || event.isComposing) return;
    if (event.key === 'Escape' && node('.edit-panel').hidden) { fullPreview(false); expand?.focus(); }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
      event.preventDefault();
      if (!save.disabled) save.click();
    }
  },{signal});

  function checkFields() {
    const invalid = doc.fields.find(field => fields.get(field.id)!.hasAttribute('aria-invalid'));
    if (!invalid) return true;
    reveal(invalid.id);
    notice(`${ui("Check the address in")} ` + invalid.label + '.', true);
    return false;
  }

  const refreshSeo=seoPanel(root,doc.fields,()=>values,opened.preview||config.site||'');
  function sync() {
    refreshSeo();
    dirty = doc.fields.some(field => values[field.id] !== saved[field.id]);
    state.dataset.dirty = String(dirty);
    const changes = doc.fields.filter(changed).length;
    undo.disabled = busy || !past.length;
    redo.disabled = busy || !future.length;
    filter.textContent = ui("Changed (") + changes + ')';
    for (const field of doc.fields) {
      const reset = node<HTMLButtonElement>('[data-reset="' + field.id + '"]');
      reset.hidden = !changed(field);
      reset.disabled = busy;
    }
    filterRows();
    save.disabled = busy || stale || (!dirty && !draft);
    startPublish.disabled = busy || stale || !changes;
    clearTimeout(autoTimer);
    if(!busy&&!failed&&!saving&&dirty&&!stale&&!signal.aborted&&!root.querySelector('.edit-fields [aria-invalid=true]')){
      autoTimer=window.setTimeout(()=>void saveNow().catch(e=>notice(errorMessage(e),true)),1500);
    }
    state.textContent = saving?ui("Saving draft…"):stale ? ui("Needs review") : dirty ? ui("Unsaved changes") : draft ? ui("Draft saved.") : ui("Published version");
  }

  function working(active: boolean, message = ui("Saving draft…")) {
    busy = active;
    pageSelect.disabled = active;
    logout.disabled = active;
    for (const field of fields.values()) field.disabled = active;
    for (const button of root.querySelectorAll<HTMLButtonElement>('[data-choose],[data-team],[data-add-page],[data-preview-setup],[data-approve],[data-history]')) button.disabled = active;
    sync();
    if (active) state.textContent = message;
  }

  let mappedCount = 0;
  function updateHelp() {
    if (!help || !bridgeReady) return;
    help.textContent = node('.edit-panel').hidden ? ui("Preview only. Return to editing to make changes.") :
      !showMarks ? ui("Turn on edit markers to select content in the preview.") :
      mappedCount ? (demo ? ui("Select something on the page to edit it.") : ui("Select something to edit it in the panel. Double-click text to edit it here.")) : ui("Use the fields to edit this page. No content is marked in the preview.");
  }

  function hello() {
    post('hello', { direct:true,locked:doc.fields.filter(f=>!can(f)).map(f=>f.id), fields: doc.fields.filter(field => field.kind !== 'markdown').map(field => [field.id, field.kind]) });
  }

  node('[data-pages]').onclick=()=>pageTree(config.documents,id,next=>{if(next!==id)void openPage(next)});
  const design=root.querySelector<HTMLButtonElement>('[data-design]');
  if(design)design.onclick=()=>{
    designing=!designing;
    design.setAttribute('aria-pressed',String(designing));
    for(const button of root.querySelectorAll<HTMLElement>('[data-rule]'))button.hidden=!designing;
    post('designer',{enabled:designing});
    if(designing&&!showMarks)root.querySelector<HTMLButtonElement>('[data-marks]')?.click();
    if(designing)notice(ui("Select a field to set its name and who can edit it."));
    else notice('');
  };
  function settingsFor(field:Field){
    if(!designing||!design||busy)return;
    designer(field,async settings=>{
      const updated=await api<Field>(apiRoute(project)+'/designer/'+id,{...settings,configSha:opened.configSha});
      if(signal.aborted)return;
      Object.assign(field,updated);
      node('label[for="edit-'+field.id+'"]').textContent=field.label;
      paint(field);sync();hello();
    });
  }
  let receivePhoto:ReturnType<typeof library>|undefined;
  for(const button of root.querySelectorAll<HTMLButtonElement>('[data-media],[data-library]')){
    button.onclick=()=>{
      if(busy)return;
      receivePhoto=library(api,apiRoute(project)+'/library',post,doc.fields.filter(f=>can(f)&&f.kind==='image'),button.dataset.library||'',(key,url,encoded,alt)=>{
        if(signal.aborted||busy||!key)return;
        if(encoded)photos[url]=encoded;
        attachments(photos,doc.fields,{...values,[key]:url});
        remember();values[key]=url;
        const desc=doc.fields.find(f=>can(f)&&f.kind==='text'&&f.id===key+'-alt');
        if(desc&&alt)values[desc.id]=alt;
        refreshFields();sync();reveal(key);
      });
    };
  }
  if (frame && previewURL) {
    const retry=node<HTMLButtonElement>('[data-retry-preview]');
    const afterInstall=!demo&&query.has('installed');
    const delays=afterInstall?[5000,8000,12000,20000,30000,45000]:[8000];
    let attempt=0;
    let timer:number|undefined;
    signal.addEventListener('abort',()=>window.clearTimeout(timer),{once:true});
    function reloadPreview(){
      if(!frame?.isConnected||!previewURL||bridgeReady)return;
      const next=new URL(previewURL.href);
      next.searchParams.set('pf_preview',String(Date.now()));
      frame.src=next.href;
      hello();
    }
    function schedule(){
      window.clearTimeout(timer);
      timer=window.setTimeout(()=>{
        if(bridgeReady||!frame?.isConnected||!help)return;
        retry.hidden=false;
        if(attempt>=delays.length){
          help.textContent=ui("Preview unavailable. Check your deployment and preview settings. You can still save a draft.");
          return;
        }
        help.textContent=ui("Waiting for your site to deploy. We’ll retry automatically. You can keep editing.");
        timer=window.setTimeout(()=>{
          attempt++;
          reloadPreview();
          schedule();
        },delays[attempt]);
      },3500);
    }
    retry.onclick=()=>{
      if(help)help.textContent=ui("Reconnecting to your website…");
      retry.hidden=true;
      attempt=0;
      reloadPreview();
      schedule();
    };
    frame.addEventListener('load', hello);
    window.addEventListener('message', event => {
      if (event.source !== frame.contentWindow || event.origin !== previewURL.origin || event.data?.pageferry !== 1) return;
      if (event.data.type === 'login-required') {
        window.clearTimeout(timer);
        bridgeReady=false;
        retry.hidden=true;
        if(help)help.textContent=ui("Enter the website password in the preview to continue.");
        return;
      }
      if (event.data.type === 'ready') hello();
      if (event.data.type === 'mapped') {
        window.clearTimeout(timer);
        retry.hidden=true;
        if(afterInstall&&new URL(location.href).searchParams.has('installed')){
          const current=new URL(location.href);
          current.searchParams.delete('installed');
          history.replaceState(null,'',current);
        }
        bridgeReady = true;
        post('marks', { visible: showMarks });
        for (const field of doc.fields) paint(field);
        mappedCount = event.data.count;
        updateHelp();
      }
      if (event.data.type === 'navigate' && bridgeReady && typeof event.data.path === 'string') {
        const normalize=(path:string)=>path.replace(/\/$/,'');
        const matches=config.documents.filter(item=>item.page && normalize(item.page)===normalize(event.data.path));
        if(matches.length===1)openPage(matches[0].id);
        else if(help)help.textContent=ui("This page isn’t connected. Choose a page from the Page menu.");
      }
      const data=event.data;
      if(data.type==='thumbnail')receivePhoto?.(data);
      if(data.type==='mapped')post('designer',{enabled:designing});
      const field=doc.fields.find(f=>f.id===data.id);
      if(!field||busy||!can(field)||!showMarks||!bridgeReady)return;
      if(data.type==='select')designing?settingsFor(field):reveal(field.id);
      if(designing)return;
      const input=fields.get(field.id)!;
      if(data.type==='inline'&&['text','paragraph'].includes(field.kind)&&typeof data.value==='string'&&data.value.length<=input.maxLength){
        input.value=data.value;input.dispatchEvent(new Event('input'));
      }
      if(data.type==='inline-end')paint(field);
      if(data.type==='drop'&&field.kind==='image'&&data.file instanceof File){
        const dt=new DataTransfer();dt.items.add(data.file);
        const picker=node<HTMLInputElement>('#photo-'+field.id);
        picker.files=dt.files;picker.dispatchEvent(new Event('change'));
      }
    },{signal});
    hello();
    if(!demo)schedule();
    node<HTMLButtonElement>('[data-marks]').addEventListener('click', event => {
      showMarks = !showMarks;
      (event.currentTarget as HTMLButtonElement).setAttribute('aria-pressed', String(showMarks));
      post('marks', { visible: showMarks });
      updateHelp();
    });
    node<HTMLButtonElement>('[data-mobile]').addEventListener('click', event => {
      const narrow = frame.classList.toggle('phone-preview');
      (event.currentTarget as HTMLButtonElement).setAttribute('aria-pressed', String(narrow));
    });
  }

  for (const field of doc.fields) {
    const input = fields.get(field.id)!;
    const rule=root.querySelector<HTMLButtonElement>('[data-rule="'+field.id+'"]');
    if(rule)rule.onclick=()=>settingsFor(field);
    if(!can(field)){input.readOnly=true;continue;}
    if (!previewURL) node('[data-read="'+field.id+'"]').onclick = () => designing?settingsFor(field):reveal(field.id);
    if (field.kind === 'image') {
      const picker = node<HTMLInputElement>('#photo-' + field.id);
      node('[data-choose="' + field.id + '"]').addEventListener('click', () => picker.click());
      picker.addEventListener('change', async () => {
        const file = picker.files?.[0];
        picker.value = '';
        if (!file || busy) return;
        working(true, ui("Preparing photo…"));
        try {
          const { url, encoded } = await optimize(file);
          const next = attachments({ ...photos, [url]: encoded }, doc.fields, { ...values, [field.id]: url });
          if (Object.keys(next).length > 10 || Object.values(next).reduce((sum, item) => sum + item.length, 0) > 1200000) {
            throw new Error(ui("Use up to 10 photos and 900 KB per publication. Publish before adding more."));
          }
          remember();
          photos[url] = encoded;
          input.value = values[field.id] = url;
          paint(field);
          notice(ui("Photo ready. Save a draft or publish to keep it."));
        } catch (error) { notice(errorMessage(error), true); }
        finally { working(false); }
      });
    }
    input.addEventListener('input', () => { remember(field.id); values[field.id] = input.value; paint(field); sync(); });
    input.addEventListener('focus', () => { if (bridgeReady && showMarks) post('focus', { id: field.id }); });
  }

  rebase.addEventListener('click', () => {
    for (const key of Object.keys(latest)) {
      const original = node('[data-original="' + key + '"]');
      original.hidden = false;
      original.textContent = `${ui("On GitHub:")} ` + latest[key];
    }
    base = opened.sha;
    stale = false;
    conflict.textContent = ui("Compare your draft with the current GitHub values shown below. Saving keeps the values in the input fields.");
    rebase.hidden = true;
    sync();
  });

  async function saveNow(){
    clearTimeout(autoTimer);
    while(saving)await saving;
    if(draft&&draft.base===base&&draft.configSha===opened.configSha&&doc.fields.every(f=>values[f.id]===saved[f.id]))return;
    saving=writeDraft({...values});
    try{await saving;failed=false;}
    catch(e){failed=true;throw e;}
    finally{saving=undefined;if(!busy&&!signal.aborted)sync();}
  }
  async function writeDraft(values:Values) {
    const media = attachments(photos, doc.fields, values);
    if (demo) {
      draft = { media, revision: crypto.randomUUID(), base, configSha: opened.configSha, values: { ...values }, saved: Date.now() / 1000 };
      localWrite('example-draft', draft);
    } else {
      const result = await api<{ revision: string }>(draftRoute + '/draft', {
        values, media, base, configSha: opened.configSha, previous: draft?.revision,
      });
      draft = { revision: result.revision, base, configSha: opened.configSha, values: { ...values }, saved: Date.now() / 1000 };
    }
    saved = { ...values };
    lastEdit = '';
  }

  save.addEventListener('click', async () => {
    if (busy || !checkFields()) return;
    working(true);
    notice('');
    try { await saveNow(); }
    catch (error) { notice(errorMessage(error), true); }
    finally { working(false); }
  },{signal});

  startPublish.addEventListener('click', () => {
    if (!checkFields()) return;
    const review = node('[data-review]');
    review.replaceChildren();
    for (const field of doc.fields.filter(changed)) {
      const row = document.createElement('li');
      const edit = document.createElement('button');
      edit.type = 'button';
      edit.textContent = `${ui("Edit")} ` + field.label;
      edit.addEventListener('click', () => { publishDialog.close(); reveal(field.id); });
      row.append(edit);
      for (const [label, value] of [[ui("Published"), latest[field.id]], [ui("New"), values[field.id]]]) {
        const part = document.createElement('p');
        const title = document.createElement('strong');
        title.textContent = label;
        part.append(title, value || ui("(empty)"));
        const photo = field.kind === 'image' && Object.hasOwn(photos, value) && photos[value];
        if (photo) {
          const image = new Image();
          image.alt = field.label;
          image.src = ('data:image/'+(photo.startsWith('UklGR')?'webp':'jpeg')+';base64,') + photo;
          part.append(image);
        }
        row.append(part);
      }
      review.append(row);
    }
    publishDialog.showModal();
    publishDialog.scrollTop = 0;
  },{signal});
  node('[data-close-publish]').addEventListener('click', () => publishDialog.close());
  let stopDeployment:(()=>void)|undefined;
  signal.addEventListener('abort',()=>stopDeployment?.(),{once:true});
  node('[data-confirm]').addEventListener('click', async () => {
    if (busy) return;
    publishDialog.close();
    working(true, ui("Publishing…"));
    notice('');
    try {
      if (saving || dirty || !draft) await saveNow();
      if (demo) {
        const previous = localRead<(Item & { values: Values })[]>('example-history', []);
        localWrite('example-history', [{ id: draft!.revision, actor: ui("You"), created_at: Date.now() / 1000, values }, ...previous].slice(0, 20));
        localWrite('example-media', attachments(photos, doc.fields, values));
        localWrite('example-published', values);
        localWrite('example-draft', null);
      } else {
        const response = await api<{ url: string }>(draftRoute + '/publish', { revision: draft!.revision });
        const link = node<HTMLAnchorElement>('[data-commit]');
        link.href = response.url;
        link.hidden = false;
        stopDeployment?.();
        if(previewURL){
          // A check is optional and must never turn a completed GitHub write into a failed publication.
          try{stopDeployment=watchDeployment(node('[data-deploy]'),previewURL,doc.fields.filter(changed),{...values});}
          catch{node('[data-deploy]').hidden=true;}
        }
      }
      latest = { ...values };
      past.length = future.length = 0;
      clearFilters();
      saved = { ...values };
      draft = null;
      sync();
      sail();
      notice(demo ? ui("Example published in this browser.") : ui("Commit published to GitHub."));
      try {
        const refreshed = await load();
        if (refreshed.configSha === opened.configSha &&
            doc.fields.every(field => refreshed.values[field.id] === latest[field.id])) {
          base = refreshed.sha;
          for (const original of root.querySelectorAll<HTMLElement>('[data-original]')) original.hidden = true;
          conflict.hidden = true;
        } else {
          stale = true;
          conflict.hidden = false;
          conflict.textContent = ui("A newer version is available. Reload the page before editing again.");
          rebase.hidden = true;
        }
      }
      catch {
        stale = true;
        conflict.hidden = false;
        conflict.textContent = ui("Published, but the latest version could not be loaded. Reload before editing again.");
        rebase.hidden = true;
      }
    } catch (error) { notice(errorMessage(error), true); }
    finally { working(false); }
  });

  buttonAction(node<HTMLButtonElement>('[data-history]'), async () => {
    const items = demo ? localRead<Item[]>('example-history', []) : await api<Item[]>(draftRoute + '/history');
    if(signal.aborted)return;
    node('[data-history-body]').innerHTML = items.length ? `<ul class="line-list">${items.map(item => `<li><div>
      <strong>${textEscape(item.actor)}</strong><span>${fullDate(item.created_at)}</span>
      ${item.url ? `<a class="text-link" href="${textEscape(item.url)}" target="_blank" rel="noopener">${ui("View commit")} ${externalIcon}</a>` : ''}
      ${item.backup?`<button class="quiet-button" type="button" data-before data-restore="${textEscape(item.id)}">${ui("Restore previous version")}</button>`:''}
      <button class="quiet-button" type="button" data-restore="${textEscape(item.id)}">${ui("Use as draft")}</button></div></li>`).join('')}</ul>` :
      `<p>${ui("No publications for this page yet.")}</p>`;
    for (const button of root.querySelectorAll<HTMLButtonElement>('[data-restore]')) {
      buttonAction(button, async () => {
        if (dirty && !confirm(ui("Replace the unsaved changes in this editor with these published values?"))) return;
        const version = demo ? {
          configSha: 'example', values: localRead<(Item & { values: Values })[]>('example-history', []).find(item => item.id === button.dataset.restore)?.values,
        } : await api<{ configSha: string; values: Values }>(draftRoute + '/history/' + button.dataset.restore + (button.hasAttribute('data-before')?'?before=1':''));
        historyDialog.close();
        if (version.configSha !== opened.configSha || !version.values) throw new Error(ui("This version uses an earlier field layout. Open the GitHub commit to review it."));
        remember();
        values = { ...latest, ...version.values };
        for(const field of doc.fields)if(!can(field))values[field.id]=latest[field.id];
        if (node('.edit-panel').hidden) fullPreview(false);
        clearFilters();
        refreshFields();
        sync();
        if(button.hasAttribute('data-before')){
          await saveNow();
          notice(ui("Backup restored as a draft. Review it before publishing."));
        }else notice(ui("Publication loaded as an unsaved draft."));
      });
    }
    historyDialog.showModal();
  },signal);

  const addPage = root.querySelector<HTMLButtonElement>('[data-add-page]');
  if (addPage && configSha) buttonAction(addPage, async () => {
    if (!dirty || confirm(ui("Leave your unsaved changes?"))) { await setup(project, { config, sha: configSha }); pageScope?.abort(); }
  });
  const team = root.querySelector<HTMLButtonElement>('[data-team]');
  if (team) buttonAction(team, async () => {
    if (!dirty || confirm(ui("Leave your unsaved changes?"))) { await manageTeam(project); pageScope?.abort(); }
  },signal);
  const approve = root.querySelector<HTMLButtonElement>('[data-approve]');
  if (approve) buttonAction(approve, async () => {
    await api(apiRoute(project) + '/preview', { origin: config.site });
    location.reload();
  });
  const pageSelect = node<HTMLSelectElement>('#edit-page');
  const position=Number(history.state?.studioIndex ?? 0);
  if(!demo)history.replaceState({studioIndex:position,doc:id},'',location.href);
  async function openPage(next:string, target?:number) {
    const restore=()=>{
      pageSelect.value=id;
      if(target!==undefined && target!==position)history.go(position-target);
    };
    if(next===id)return;
    if(busy || (dirty && (stale||!checkFields()))){restore();return;}
    const area=node<HTMLElement>('.work-area');
    const wasPicker=document.activeElement===pageSelect;
    working(true,`${ui("Opening")} `+(config.documents.find(item=>item.id===next)?.label??'page')+'…');
    area.inert=true;
    notice('');
    try {
      if(saving||dirty)await saveNow();
      const result=await api<OpenDoc>(docRoute(project,next));
      if(signal.aborted)return;
      if(result.doc.id!==next || result.configSha!==opened.configSha){
        throw new Error(ui("The website setup changed. Refresh Studio to load the new pages."));
      }
      const href=route(project,next);
      if(target===undefined)history.pushState({studioIndex:position+1,doc:next},'',href);
      else history.replaceState({studioIndex:target,doc:next},'',href);
      dirty=false;
      logout.disabled=false;
      await editor(project,config,next,configSha,result);
      if(wasPicker && !node('.edit-panel').hidden)node('#edit-page').focus({preventScroll:true});
    } catch(error) {
      if(signal.aborted)return;
      area.inert=false;
      working(false);
      restore();
      notice(errorMessage(error),true);
    }
  }
  pageSelect.addEventListener('change', () => void openPage(pageSelect.value));
  if(!demo)window.addEventListener('popstate',event=>{
    if(event.state?.doc && event.state.studioIndex!==position)void openPage(event.state.doc,event.state.studioIndex);
  },{signal});
  window.addEventListener('beforeunload', event => { if ((dirty||saving) && root.contains(save)) event.preventDefault(); },{signal});
  if(narrow)root.querySelector<HTMLButtonElement>('[data-mobile]')?.click();
  if(!resumeMarks)marks?.click();
  if(expanded)fullPreview(true);
  refreshFields();
  sync();
  if(!demo && project.role==='editor' && sessionStorage.getItem('pf-tour')===project.id){
    sessionStorage.removeItem('pf-tour');
    firstSteps(root);
  }
}

async function start() {
  if (demo && query.has('builder')) return builder({demo:true,project:'demo',name:demoProject.name,config:{sections:kinds},api,back:`${localePrefix}/admin/?demo=1`});
  if (demo) return editor(demoProject, { name: demoProject.name, version: 1, documents: [sampleDoc], builder:{sections:kinds} }, 'home');

}

void start().catch(error => {
  studioPage(ui("Couldn’t open the editor."), `${localePrefix}/admin/`, `<p>${textEscape(errorMessage(error))}</p><a class="text-link" href="${localePrefix}/admin/?demo=1">${ui("Try the demo")}</a>`);
});
