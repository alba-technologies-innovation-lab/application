const copy=document.querySelector('.copy');
if(copy && navigator.clipboard){
 copy.hidden=false;
 copy.onclick=async()=>{try{await navigator.clipboard.writeText('alba.group.dev@gmail.com');copy.textContent='Adresse copiée ✓'}catch{copy.textContent='Copiez l’adresse ci-dessous'}};
}
const box=document.querySelector('dialog');
if(box && box.showModal){
 const imgs=[...document.querySelectorAll('.tile')],photo=document.querySelector('#photo');let current=0,start;
 function view(n){current=(n+imgs.length)%imgs.length;const item=imgs[current];photo.src=item.href;photo.alt=item.querySelector('img').alt;document.querySelector('#label').textContent=(current+1)+' / '+imgs.length+' · '+photo.alt;}
 imgs.forEach((a,i)=>a.onclick=e=>{if(e.metaKey||e.ctrlKey)return;e.preventDefault();view(i);box.showModal()});
 document.querySelector('#prev').onclick=()=>view(current-1);
 document.querySelector('#next').onclick=()=>view(current+1);
 document.querySelector('#close').onclick=()=>box.close();
 box.onkeydown=e=>{if(e.key==='ArrowRight')view(current+1);if(e.key==='ArrowLeft')view(current-1)};
 box.onclick=e=>{if(e.target===box)box.close()};
 photo.ontouchstart=e=>start=e.touches[0].clientX;
 photo.ontouchend=e=>{let dx=start-e.changedTouches[0].clientX;if(Math.abs(dx)>45)view(current-Math.sign(dx))};
}
