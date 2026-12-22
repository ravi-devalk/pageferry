export const previewFile='pageferry-preview.js';
export const integrity='sha384-CQgW6pbuJmOhPJzp1xJTlYVVZKzkSMlJZ8KyRCgP+4uy/wpyIcGbW8KnXdQQ07PK';
export function previewTag(editor:string,astro=false){
  return '<script '+(astro?'is:inline ':'')+'src="/'+previewFile+'" integrity="'+integrity+'" data-pageferry-editor="'+editor+'" defer></script>';
}
