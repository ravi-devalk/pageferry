export const previewFile='pageferry-preview.js';
export const integrity='sha384-sIoyQV0VNVOZenWnKCbQUYzKaD/HZyIZyMbdmye+JSKJd8gAA/ZDOCJGdBfFTOLL';
export function previewTag(editor:string,astro=false){
  return '<script '+(astro?'is:inline ':'')+'src="/'+previewFile+'" integrity="'+integrity+'" data-pageferry-editor="'+editor+'" defer></script>';
}
