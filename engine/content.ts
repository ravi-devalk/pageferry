import { htmlFile, htmlValues, editHtml } from './markup.ts';
import { validAsset } from './asset-url.ts';
import { applyEdits, modify } from 'jsonc-parser';
import { fromMarkdown } from 'mdast-util-from-markdown';
import { isMap, isScalar, parseDocument } from 'yaml';

export const configPath = 'pageferry.json';
import { documentLimit, dictionary, parseJson, InputError } from './schema.ts';
export { documentLimit, dictionary, parseJson, InputError };
import { builderConfig, parsePage, readPages } from './builder.ts';
import { collection, prefix, type Builder } from './sections.ts';
export type FieldKind = 'text' | 'paragraph' | 'image' | 'link' | 'markdown';
export type Field = { locked?:boolean;required?:boolean;max?:number;id: string; label: string; path: string; kind: FieldKind };
export type Document = { builder?: Builder; slug?:string; id: string; label: string; file: string; page?: string; fields: Field[] };
export type Config = { builder?: Builder; version: 1; name: string; site?: string; mediaRoot?: 'public' | 'root'; documents: Document[] };
export type Values = Record<string, string>;
type Dict = Record<string, unknown>;

export function string(value: unknown, limit: number, label: string): string {
  if (typeof value !== 'string' || value.length > limit || value.trim().length === 0) {
    throw new InputError(`Enter a valid ${label}.`);
  }
  return value;
}

function id(value: unknown): string {
  const name = string(value, 60, 'ID');
  if (!/^[a-z][a-z0-9-]*$/.test(name)) throw new InputError(`Invalid ID: ${name}.`);
  return name;
}

export function repoFile(input: unknown): string {
  const value = string(input, 220, 'repository file path');
  const segments = value.split('/');
  const denied = /^(package(?:-lock)?|composer|tsconfig(?:\..*)?|deno|wrangler|vercel|firebase|manifest|biome|jsconfig|turbo|nx|netlify)\.json$/i;
  if (!segments.every(segment => /^[\w][\w.-]*$/.test(segment)) ||
      !/\.(?:json|md|markdown|html?)$/i.test(value) || denied.test(segments.at(-1)!) || value.toLowerCase() === configPath) {
    throw new InputError('Choose a JSON or Markdown content file using a repository-relative path.');
  }
  return value;
}

const kinds: FieldKind[] = ['text', 'paragraph', 'image', 'link', 'markdown'];
const markdownBody = '/$body';

function isMarkdown(file: string) {
  return /\.(?:md|markdown)$/i.test(file);
}
const blocked = new Set(['__proto__', 'prototype', 'constructor']);

function pointer(path: string) {
  if (!path.startsWith('/') || path.length > 240) throw new InputError('Use a JSON Pointer such as /hero/title.');
  const segments = path.slice(1).split('/').map(part => {
    if (/~(?![01])/.test(part)) throw new InputError('Invalid JSON Pointer escape.');
    return part.replace(/~1/g, '/').replace(/~0/g, '~');
  });
  if (segments.length > 12 || segments.some(part => blocked.has(part))) {
    throw new InputError('This field path is unsupported.');
  }
  return segments;
}

function unique<T>(items: T[], key: (item: T) => string) {
  if (new Set(items.map(key)).size !== items.length) throw new InputError('Use each field or document ID once.');
  return items;
}

export function safeSite(value: unknown) {
  const raw = string(value, 500, 'website origin');
  let url: URL;
  try { url = new URL(raw); }
  catch { throw new InputError('Enter the HTTPS address of the website.'); }
  if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' ||
      url.search || url.hash || url.port || !url.hostname.includes('.') ||
      /^\d+(?:\.\d+){3}$/.test(url.hostname) || /\.(?:local|localhost|test|internal)$/.test(url.hostname)) {
    throw new InputError('Enter a public HTTPS origin, without a path.');
  }
  return url.origin;
}

export function readConfig(input: unknown): Config {
  const config = dictionary(input);
  if (config.version !== 1 || !Array.isArray(config.documents) || !config.documents.length || config.documents.length > 50) {
    throw new InputError('Set version to 1 and configure 1 to 50 editable documents.');
  }
  const site = config.site ? safeSite(config.site) : undefined;
  const documents = unique(config.documents.map(entry => {
    const doc = dictionary(entry);
    const file = repoFile(doc.file);
    if (!Array.isArray(doc.fields) || doc.fields.length < 1 || doc.fields.length > 80) {
      throw new InputError(`Define 1 to 80 fields for ${file}.`);
    }
    const fields = unique(doc.fields.map(entry => {
      const field = dictionary(entry);
      const path = string(field.path, 240, 'field path');
      const parts = pointer(path);
      if (!kinds.includes(field.kind as FieldKind)) throw new InputError('Choose a supported field type.');
      if (isMarkdown(file)) {
        if (field.kind === 'markdown' ? path !== markdownBody : parts.length !== 2 || parts[0] !== 'frontmatter') {
          throw new InputError('Use /$body for Markdown or /frontmatter followed by a YAML field name.');
        }
      } else if (field.kind === 'markdown') {
        throw new InputError('Use the Markdown field type for the body of a Markdown file.');
      }
      return { ...(field.locked===true?{locked:true}:{}), id: id(field.id), label: string(field.label, 80, 'field label'), path, kind: field.kind as FieldKind };
    }), field => field.id);
    unique(fields, field => field.path);
    let page: string | undefined;
    if (doc.page !== undefined) {
      const raw = string(doc.page, 400, 'preview page');
      if (!site || !/^\/(?!\/)[^?#\\]*$/.test(raw) || /[\s\u0000-\u001f]/u.test(raw) || new URL(raw, site).origin !== site) {
        throw new InputError('A preview page needs the website origin and a path such as /about.');
      }
      page = new URL(raw, site).pathname;
      if (page.startsWith('//')) throw new InputError('Use a path within the approved website.');
    }
    return { id: id(doc.id), label: string(doc.label, 80, 'document label'), file, page, fields };
  }), doc => doc.id);
  const builder = config.builder === undefined ? undefined : builderConfig(config.builder);
  if (builder && documents.some(d=>d.id.startsWith(prefix)||d.file===collection||d.page?.startsWith('/pages/')))
    throw new InputError('Reserve /pages/, pf-page- IDs and the page collection for the builder.');
  const mediaRoot = config.mediaRoot;
  if (mediaRoot !== undefined && mediaRoot !== 'root' && mediaRoot !== 'public') throw new InputError('Select the public folder or repository root for images.');
  return { version: 1, ...(builder?{builder}:{}), ...(mediaRoot ? { mediaRoot } : {}), name: string(config.name, 80, 'project name'), site, documents };
}

function lookup(root: unknown, path: string) {
  const parts: (number | string)[] = [];
  let value = root;
  for (const segment of pointer(path)) {
    if (!value || typeof value !== 'object' || !Object.hasOwn(value, segment)) {
      throw new InputError(`The content file has no value at ${path}.`);
    }
    if (Array.isArray(value) && !/^(?:0|[1-9]\d*)$/.test(segment)) {
      throw new InputError(`Use an array index at ${path}.`);
    }
    parts.push(Array.isArray(value) ? Number(segment) : segment);
    value = (value as Dict)[segment];
  }
  if (typeof value !== 'string') throw new InputError(`The value at ${path} must be a string.`);
  return { parts, value };
}

export function readValues(source: string, doc: Document): Values {
  if(doc.builder){
    const page=readPages(source,doc.builder).find(p=>p.slug===doc.slug);
    return {page:page?JSON.stringify(page):''};
  }
  if(htmlFile(doc.file))return htmlValues(source,doc);
  if (isMarkdown(doc.file)) {
    const sections = markdownSections(source);
    return Object.fromEntries(doc.fields.map(field => [field.id, markdownField(sections, field).value]));
  }
  const parsed = parseJson(source);
  return Object.fromEntries(doc.fields.map(field => [field.id, lookup(parsed, field.path).value]));
}

export function validateValues(raw: unknown, doc: Document): Values {
  const values = dictionary(raw);
  if(doc.builder){
    if(Object.keys(values).length!==1)throw new InputError('Only page data is allowed.');
    return {page:JSON.stringify(parsePage(values.page,doc.builder,doc.slug!))};
  }
  if (Object.keys(values).length !== doc.fields.length) throw new InputError('The editable fields have changed. Reload the page.');
  return Object.fromEntries(doc.fields.map(field => {
    const value = Object.hasOwn(values, field.id) && values[field.id];
    const limit = field.kind === 'markdown' ? 100000 : field.kind === 'paragraph' ? 12000 : field.kind === 'text' ? 400 : 1500;
    if (typeof value !== 'string' || value.length > limit ||
        (field.kind === 'text' && /[\r\n]/.test(value)) || value.includes('\0')) {
      throw new InputError(`${field.label} must contain at most ${limit} characters.`);
    }
    if ((field.kind === 'link' || field.kind === 'image') && !validAsset(value, field.kind)) {
      throw new InputError(`Enter a valid URL for ${field.label}.`);
    }
    return [field.id, value];
  }));
}

export function updateSource(source: string, doc: Document, body: unknown): string {
  const values = validateValues(body, doc);
  if(doc.builder){
    const pages=readPages(source,doc.builder);
    const page=parsePage(values.page,doc.builder,doc.slug!,true);
    const index=pages.findIndex(p=>p.slug===doc.slug);
    if(index>=0 && JSON.stringify(pages[index])===values.page)return source;
    if(index<0)pages.push(page);else pages[index]=page;
    const updated=JSON.stringify({pages},null,2)+'\n';
    readPages(updated,doc.builder);
    return updated;
  }
  let result = source;
  if(htmlFile(doc.file))result=editHtml(source,doc,values);
  else if (isMarkdown(doc.file)) {
    const sections = markdownSections(source);
    const edits = doc.fields.flatMap(field => {
      const current = markdownField(sections, field);
      const value = values[field.id];
      if (value === current.value) return [];
      if (field.kind === 'markdown') validateMarkdown(value);
      const separatesBody = current.start > 0 && source[current.start - 1] !== '\n';
      const next = field.kind === 'markdown' ? (separatesBody ? sections.lineBreak : '') + value.replace(/\r?\n/g, sections.lineBreak) :
        JSON.stringify(value) + (current.block ? sections.lineBreak : '');
      return [{ ...current, next }];
    });
    for (const edit of edits.sort((a, b) => b.start - a.start)) {
      result = result.slice(0, edit.start) + edit.next + result.slice(edit.end);
    }
  } else {
    const root = parseJson(source);
    for (const field of doc.fields) {
      const { parts, value } = lookup(root, field.path);
      if (value !== values[field.id]) result = applyEdits(result, modify(result, parts, values[field.id], {}));
    }
  }
  if (new TextEncoder().encode(result).length > documentLimit) throw new InputError('These changes make the content file too large.');
  return result;
}

export function suggestFields(source: string, file = 'content.json'): Field[] {
  if (isMarkdown(file)) {
    const sections = markdownSections(source);
    return [
      { id: 'body', label: 'Article body', path: markdownBody, kind: 'markdown' },
      ...[...sections.fields].slice(0, 49).map(([key, field], index): Field => ({
        id: `field-${index + 1}`, path: key, ...fieldDetails(pointer(key).at(-1)!, field.value),
      })),
    ];
  }
  const fields: Field[] = [];
  function walk(value: unknown, path: string[], nesting: number) {
    if (nesting > 10 || fields.length >= 50) return;
    if (typeof value === 'string' && path.length) {
      const last = path.at(-1)!;
      const pointer = '/' + path.map(key => key.replaceAll('~', '~0').replaceAll('/', '~1')).join('/');
      if (pointer.length <= 240) {
        const slug = path.join('-').replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase()
          .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 55);
        const base = /^[a-z]/.test(slug) && !blocked.has(slug) ? slug : 'field-' + (fields.length + 1);
        let name = base;
        let suffix = 2;
        while (fields.some(field => field.id === name)) name = base + '-' + suffix++;
        fields.push({ id: name, path: pointer, ...fieldDetails(last, value) });
      }
    } else if (value && typeof value === 'object') {
      for (const [part, nested] of Object.entries(value)) {
        if (fields.length >= 50) break;
        if (!blocked.has(part)) walk(nested, [...path, part], nesting + 1);
      }
    }
  }
  walk(parseJson(source), [], 0);
  return fields;
}

function fieldDetails(key: string, value: string): Pick<Field, 'label' | 'kind'> {
  const label = key.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]/g, ' ');
  const kind = /(?:image|photo|picture|poster|thumb|asset|src)/i.test(key) ? 'image' :
    /(?:url|href|link)/i.test(key) ? 'link' : value.length > 130 || /[\r\n]/.test(value) ? 'paragraph' : 'text';
  return { label: label.slice(0, 80) || 'Text', kind };
}

type MarkdownRange = { value: string; start: number; end: number; block?: boolean };

function markdownSections(source: string) {
  if (new TextEncoder().encode(source).length > documentLimit) throw new InputError('Use a Markdown file smaller than 200 KB.');
  const fields = new Map<string, MarkdownRange>();
  const opening = source.match(/^---[ \t]*(\r?\n)/);
  let start = 0;
  if (opening) {
    const offset = opening[0].length;
    const rest = source.slice(offset);
    const closing = /^---[ \t]*(?:\r?\n|$)/m.exec(rest);
    if (!closing) throw new InputError('Close the Markdown frontmatter with a line containing only ---.');
    const metadata = parseDocument(rest.slice(0, closing.index));
    if (metadata.errors.length || metadata.warnings.length || (metadata.contents && !isMap(metadata.contents))) {
      throw new InputError('Use a valid YAML mapping in the Markdown frontmatter.');
    }
    if (isMap(metadata.contents)) {
      for (const pair of metadata.contents.items) {
        const { key, value } = pair;
        if (!isScalar(key) || typeof key.value !== 'string' || blocked.has(key.value) ||
            !isScalar(value) || typeof value.value !== 'string' || !value.range || value.anchor) continue;
        const path = '/frontmatter/' + key.value.replaceAll('~', '~0').replaceAll('/', '~1');
        if (path.length > 240) continue;
        const block = value.type === 'BLOCK_FOLDED' || value.type === 'BLOCK_LITERAL';
        // Changing a block with its own comment would also change unrelated metadata.
        if (block && value.comment) continue;
        fields.set(path, { value: value.value, start: offset + value.range[0], end: offset + value.range[1], block });
      }
    }
    start = offset + closing.index + closing[0].length;
  }
  const lineBreak = source.includes('\r\n') ? '\r\n' : '\n';
  const body: MarkdownRange = { value: source.slice(start).replace(/\r\n/g, '\n'), start, end: source.length };
  return { fields, body, lineBreak };
}

function markdownField(sections: ReturnType<typeof markdownSections>, field: Field): MarkdownRange {
  const value = field.kind === 'markdown' ? sections.body : sections.fields.get(field.path);
  if (!value) throw new InputError(`The Markdown file has no editable text at ${field.path}.`);
  return value;
}

function validateMarkdown(value: string) {
  if (/^---[ \t]*(?:\r?\n|$)/.test(value)) {
    throw new InputError('Start the Markdown body with text or a heading before using a horizontal rule.');
  }
  const nodes: unknown[] = [fromMarkdown(value)];
  while (nodes.length) {
    const node = nodes.pop() as { type: string; url?: string; children?: unknown[] };
    if (node.type === 'html') throw new InputError('Use Markdown formatting in the article body.');
    if (node.url) {
      const url = node.url.replace(/[\p{C}\s]/gu, '');
      const protocol = /^([a-z][a-z\d+.-]*:)/i.exec(url)?.[1]?.toLowerCase();
      if (url.startsWith('//') || url.includes('\\') || (protocol && !['https:', 'http:', 'mailto:', 'tel:'].includes(protocol))) {
        throw new InputError('Use a website address or a relative path for Markdown links and images.');
      }
    }
    if (node.children) nodes.push(...node.children);
  }
}
