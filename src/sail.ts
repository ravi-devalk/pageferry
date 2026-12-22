export function sail(){
 if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 document.querySelector('.publish-sail')?.remove();
 const ship=document.createElement('img');
 ship.src='/pageferry-mark.svg';ship.alt='';ship.className='publish-sail';
 document.body.append(ship);
 const trip=ship.animate([
  {transform:'translateX(-110%)',opacity:0},
  {transform:'translateX(10vw) translateY(-12%) rotate(-4deg)',opacity:1,offset:.15},
  {transform:'translateX(36vw) translateY(3%) rotate(2deg)',offset:.39},
  {transform:'translateX(64vw) translateY(-12%) rotate(-3deg)',offset:.64},
  {transform:'translateX(88vw) rotate(1deg)',opacity:1,offset:.88},
  {transform:'translateX(101vw)',opacity:0}
 ],{duration:1950,easing:'ease-in-out'});
 trip.onfinish=trip.oncancel=()=>ship.remove();
}
