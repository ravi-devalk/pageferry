import strings from './studio.json' with {type:'json'};
export const localePrefix=typeof document!=='undefined'&&document.documentElement.lang==='nl'?'/nl':'';
export function ui(value:string):string{
 if(!localePrefix)return value;
 if(Object.hasOwn(strings,value))return strings[value as keyof typeof strings];
 if(value.startsWith('Only the owner can edit '))return 'Alleen de eigenaar mag dit veld bewerken: '+value.slice('Only the owner can edit '.length);
 if(value.startsWith('Choose a valid '))return 'Kies een geldige waarde voor dit veld.';
 if(value.endsWith(' is required.'))return value.slice(0,-13)+' is verplicht.';
 if(value.endsWith(' exceeds the character limit.'))return value.slice(0,-29)+' bevat te veel tekens.';
 return value;
}
