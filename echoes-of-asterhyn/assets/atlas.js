'use strict';
/* Atlas web : données du catalogue, géographie et règles de navigation du jeu. */
(function(){
const A=()=>window.EOA_ATLAS, game=()=>window.EOA;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const nf=(v,d=1)=>Number(v).toLocaleString('fr-FR',{maximumFractionDigits:d});
const coords=v=>v.map(x=>nf(x)).join(' / ');
const types=()=>A().types;
const sysOpts=(sel=0)=>game().factions.map((f,i)=>'<optgroup label="'+esc(f)+'">'+game().systems.slice(i*60,i*60+60).map(s=>'<option value="'+s.id+'" '+(s.id===sel?'selected':'')+'>'+esc(s.name)+'</option>').join('')+'</optgroup>').join('');
const mapLink=s=>'univers.html?systeme='+s.id;
const capture=s=>s.pics.find(p=>p.label==='Carte');
const galleryButton=(src,label)=>'<a class="capture-link" href="'+esc(src)+'" target="_blank" rel="noopener"><img src="'+esc(src)+'" alt="'+esc(label)+'" loading="lazy"><span>'+esc(label)+' · Agrandir</span></a>';
const typeColor=o=>o.t===0||o.t===2||o.t===3?'#'+o.color:({1:'#94f1d1',4:'#ffc36c',5:'#c099e5',10:'#f78572',13:'#f78572'}[o.t]||'#cfe4ff');
const radius=o=>({0:7,2:6,3:3,11:1.6,9:3,10:3}[o.t]||4);
const routeAdj=()=>{const v=Array.from({length:360},()=>[]);for(const [a,b,m,d] of A().links){v[a].push([b,d]);v[b].push([a,d])}return v};
let adj;
function pathfind(from,to){
    adj??=routeAdj();const costs=Array(360).fill(Infinity),prev=Array(360).fill(-1),seen=new Set();costs[from]=0;
    for(let i=0;i<360;i++){let a=-1;for(let j=0;j<360;j++)if(!seen.has(j)&&(a<0||costs[j]<costs[a]))a=j;if(a===to)break;seen.add(a);
        for(const [b,d] of adj[a])if(Math.fround(costs[a]+d)<costs[b]){costs[b]=Math.fround(costs[a]+d);prev[b]=a}
    }
    const ids=[to];let power=0,dist=0;
    while(ids[0]!==from&&ids.length<361){const b=ids[0],a=prev[b];if(a<0)return {ids:[],power:0,dist:0,time:0};const d=adj[a].find(x=>x[0]===b)[1];power=Math.max(power,Math.ceil(d/10));dist+=d;ids.unshift(a)}
    return {ids,power,dist,time:dist?1.5+dist/46+(ids.length-1)*.12:0};
}
function atlasMap(root,{localOnly=false,initial=0,onSelect=()=>{}}={}){
    const systems=game().systems, factions=game().factions, colors=game().colors;
    let selected=initial,mode=localOnly?'local':'territory',from=0,territory='',showAll=true,showConditional=true,selectedObject=0,zoom=1,center=[0,0],route=pathfind(0,selected);
    root.innerHTML='<div class="atlas-shell">'+
       (localOnly?'':'<div class="atlas-tabs" role="group" aria-label="Vues de l’atlas"><button data-mode="galaxy">Galaxie</button><button data-mode="territory">Territoires</button><button data-mode="local">Système</button></div>')+
       '<div class="atlas-controls">'+
       (localOnly?'':'<label>Système<select data-system>'+sysOpts(selected)+'</select></label><label data-route-control>Origine de l’itinéraire<select data-from>'+sysOpts(from)+'</select></label>')+
       '<div class="atlas-zoom" role="group" aria-label="Zoom et cadrage"><button data-zoom="out" aria-label="Réduire le zoom">−</button><button data-zoom="in" aria-label="Agrandir le zoom">+</button><button data-reset>Vue complète</button><button data-center>Centrer</button></div>'+
       '</div><div class="atlas-layout"><div><div class="atlas-viewport"><canvas tabindex="0" aria-label="Carte interactive : utilisez les listes pour sélectionner une destination, les commandes de zoom pour explorer." role="img"></canvas><div class="atlas-overlay"><span data-maplabel></span><span data-scale></span></div></div><div class="atlas-bottom"><label data-network><input type="checkbox" checked data-allroutes> Toutes les liaisons</label><label data-conditional><input type="checkbox" checked data-allpoints> Repères conditionnels</label><span>Glisser pour déplacer · zoom avec la molette ou deux doigts.</span></div><div class="atlas-local-legend" data-locallegend></div></div><aside class="atlas-info" data-info></aside></div><div class="atlas-capture" data-capture></div></div>';
    const get=s=>root.querySelector(s),all=s=>[...root.querySelectorAll(s)],canvas=get('canvas'),ctx=canvas.getContext('2d');
    let points=[],w=0,h=0,scale=1,activePointers=new Map(),moveStart=null,dragged=false,frame=0,lastTap={id:-1,time:0};
    const screen=(x,y)=>[w/2+(x-center[0])*scale,h/2-(y-center[1])*scale], world=(x,y)=>[center[0]+(x-w/2)/scale,center[1]-(y-h/2)/scale];
    function line(a,b,color,width=1,dash=[]){ctx.beginPath();ctx.setLineDash(dash);ctx.moveTo(...a);ctx.lineTo(...b);ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke();ctx.setLineDash([])}
    function circle(x,y,r,color,fill=true,width=1){ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);if(fill){ctx.fillStyle=color;ctx.fill()}else{ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke()}}
    function polygon(points,color,stroke=false){if(!points.length)return;ctx.beginPath();ctx.moveTo(...points[0]);points.slice(1).forEach(p=>ctx.lineTo(...p));ctx.closePath();if(stroke){ctx.strokeStyle=color;ctx.lineWidth=1.5;ctx.stroke()}else{ctx.fillStyle=color;ctx.fill()}}
    let occupied=[];
    function textLabel(text,x,y,color,size=12,bg=true,important=false){
        ctx.font=(important?'600 ':'500 ')+size+'px Segoe UI, sans-serif';const tw=ctx.measureText(text).width+10,th=size+7;
        for(const [dx,dy] of [[8,-th-5],[8,5],[-tw-8,-th-5],[-tw-8,5],[8,-th-20],[-tw-8,20]]){
            const r=[x+dx,y+dy,tw,th];if(r[0]<2||r[1]<2||r[0]+tw>w-2||r[1]+th>h-2)continue;
            if(occupied.some(o=>r[0]<o[0]+o[2]&&r[0]+tw>o[0]&&r[1]<o[1]+o[3]&&r[1]+th>o[1]))continue;
            occupied.push(r);if(bg){ctx.fillStyle='rgba(6,15,28,.85)';ctx.fillRect(...r)}ctx.fillStyle=color;ctx.textBaseline='middle';ctx.fillText(text,r[0]+5,r[1]+th/2);return;
        }
    }
    function star(x,y,r,c,selected=false){
        let grad=ctx.createRadialGradient(x,y,0,x,y,r*3.1);grad.addColorStop(0,c);grad.addColorStop(1,'transparent');ctx.fillStyle=grad;ctx.globalAlpha=.55;ctx.beginPath();ctx.arc(x,y,r*3.1,0,Math.PI*2);ctx.fill();ctx.globalAlpha=1;circle(x,y,r,c);if(selected)circle(x,y,r+5,'#fff3cd',false,1.5);
    }
    function backdrop(){
        const grad=ctx.createLinearGradient(0,0,w,h);grad.addColorStop(0,'#1a304a');grad.addColorStop(.52,'#0c182b');grad.addColorStop(1,'#080f20');ctx.fillStyle=grad;ctx.fillRect(0,0,w,h);
        ctx.fillStyle='#b9d1e5';for(let j=1;j<=560;j++){let x=(j*.43854%1)*w,y=(j*.7121%1)*h;ctx.globalAlpha=.09+(j%4)*.045;ctx.fillRect(x,y,j%4===0?1.1:.7,j%4===0?1.1:.7)}ctx.globalAlpha=1;
    }
    function systemDraw(){
        if(mode==='galaxy'){
            for(let i=1;i<=5;i++){const c=screen(0,0);circle(...c,scale*56*i,'#3c506a',false,.7)}
            for(let i=0;i<6;i++)line(screen(0,0),screen(298*Math.cos(i*Math.PI/3),298*Math.sin(i*Math.PI/3)),'#344861',.7);
        }else{
            for(let i=0;i<360;i++){let c='#'+colors[i/60|0],a=A().cells[i];polygon(a.map(p=>screen(...p)),c+(territory&&systems[i].territory!==territory?'0e':'25'))}
            A().borders.forEach((edges,i)=>edges.forEach(e=>{let c='#'+colors[i/60|0];line(screen(e[0],e[1]),screen(e[2],e[3]),c+'35',4);line(screen(e[0],e[1]),screen(e[2],e[3]),c+'bd',1.25)}));
            for(const [a,b,main] of A().links)if(main||showAll){const p=systems[a].coords,q=systems[b].coords;line(screen(p[0],p[2]),screen(q[0],q[2]),main?'#cfe4ff55':'#cfe4ff19',main?1:.6)}
        }
        if(route.ids.length>1){for(let i=1;i<route.ids.length;i++){let a=systems[route.ids[i-1]].coords,b=systems[route.ids[i]].coords;line(screen(a[0],a[2]),screen(b[0],b[2]),'#ffc36c44',5);line(screen(a[0],a[2]),screen(b[0],b[2]),'#ffc36c',1.8)}}
        for(const s of systems){const [x,y]=screen(s.coords[0],s.coords[2]);points.push({id:s.id,x,y});if(x<0||x>w||y<0||y>h)continue;const on=!territory||s.territory===territory;ctx.globalAlpha=on?1:.27;const r=s.id===selected?4.7:Math.min(3.2,1.5+.45*zoom);circle(x,y,r,mode==='galaxy'?'#'+colors[s.id/60|0]:'#cfe4ff');if(s.id===selected){ctx.globalAlpha=1;star(x,y,4.2,'#fff3cd',true)}else if(s.id===from){ctx.globalAlpha=1;circle(x,y,6,'#81f8cb',false,2)}ctx.globalAlpha=1}
        let sel=points[selected];if(sel)textLabel(systems[selected].name,sel.x,sel.y,'#fff3cd',13,true,true);
        if(mode==='territory'&&zoom<2.8){
            for(let i=0;i<6;i++){let a=systems.slice(i*60,i*60+60),x=a.reduce((n,s)=>n+s.coords[0],0)/60,y=a.reduce((n,s)=>n+s.coords[2],0)/60;let c=screen(x,y);let name=factions[i];
                ctx.font='600 '+(w<470?10:13)+'px Segoe UI';let width=ctx.measureText(name).width+10;
                if(c[0]>width/2&&c[0]<w-width/2&&c[1]>15&&c[1]<h-15){let r=[c[0]-width/2,c[1]-9,width,18];if(!occupied.some(o=>r[0]<o[0]+o[2]&&r[0]+r[2]>o[0]&&r[1]<o[1]+o[3]&&r[1]+r[3]>o[1])){ctx.fillStyle='#071322d0';ctx.fillRect(...r);ctx.fillStyle='#e7edf7';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(name,c[0],c[1]);ctx.textAlign='start';occupied.push(r)}}
            }
        }
        if(zoom>=2.6){for(const p of points){if(p.id===selected)continue;let s=systems[p.id];if(territory&&s.territory!==territory)continue;if(p.x>8&&p.x<w-8&&p.y>8&&p.y<h-8)textLabel(s.name,p.x,p.y,'#d7e7fa',10,false)}}
    }
    function localDraw(){
        const doc=A().local[selected],objects=doc.objects.filter(o=>showConditional||!o.condition),bykey=new Map(doc.objects.map(o=>[o.key,o]));
        for(const o of objects){if(o.t===2||o.t===3){const parent=bykey.get(o.parent);if(!parent)continue;let a=o.p[0]-parent.p[0],b=o.p[1]-parent.p[1],incl=.51+.055*((o.key+doc.note)%8),last=screen(...o.p),count=o.t===2?80:36;
            for(let j=1;j<=count;j++){let phi=j*2*Math.PI/count,x=parent.p[0]+Math.cos(phi)*a-Math.sin(phi)*b*incl,y=parent.p[1]+Math.cos(phi)*b+Math.sin(phi)*a*incl,next=screen(x,y);line(last,next,'#cfe4ff43',.8);last=next}}
            if(o.t===1&&doc.traffic>0){const ports=doc.objects.filter(r=>r.t===1).length;for(let k of [6,72]){let valid=false;for(let j=o.index;j<doc.traffic;j+=ports)if((j%2===0?6:72)===k)valid=true;const source=bykey.get(k);if(valid&&source)line(screen(...source.p),screen(...o.p),'#79dabc65',1,[5,6])}}
        }
        for(const o of objects){let [x,y]=screen(...o.p);points.push({id:o.key,x,y});if(x<0||x>w||y<0||y>h)continue;let c=typeColor(o),r=radius(o)*Math.min(1.48,Math.pow(zoom,.26));if(o.condition)ctx.globalAlpha=.6;
            if(o.t===1||o.t===6||o.t===8){circle(x,y,r*1.6,c,false,1.6);if(o.t===1)circle(x,y,2.1,c)}
            else if(o.t===9||o.t===10){polygon([[x,y-r*1.8],[x-r,y+r],[x+r,y+r]],c)}
            else {star(x,y,r,c);if(o.t===2&&o.ring){ctx.beginPath();ctx.ellipse(x,y,r*1.9,r*.55,-.3,0,Math.PI*2);ctx.strokeStyle=c;ctx.stroke()}}
            ctx.globalAlpha=1;
        }
        const obj=bykey.get(selectedObject),p=points.find(p=>p.id===selectedObject);
        if(p&&obj){circle(p.x,p.y,radius(obj)+8,'#fff3cd',false,2);textLabel(obj.name,p.x,p.y,'#fff3cd',12,true,true)}
        for(const o of objects){if(o.key===selectedObject||o.t===11||o.t===10||o.t===9||o.t===13)continue;const p=points.find(p=>p.id===o.key);if(p&&p.x>3&&p.x<w-3&&p.y>3&&p.y<h-3)textLabel(o.name.split(' • ')[0],p.x,p.y,typeColor(o),w<470?10:11,true)}
    }
    function draw(){
        frame=0;let r=canvas.getBoundingClientRect();w=r.width;h=r.height;if(!w||!h)return;
        let dpr=Math.min(2,window.devicePixelRatio||1);canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);points=[];occupied=[];scale=Math.min(w,h)/(mode==='local'?600:655)*zoom;
        backdrop();if(mode==='local')localDraw();else systemDraw();
        get('[data-scale]').textContent='×'+nf(zoom,2);
    }
    const queue=()=>{if(!frame)frame=requestAnimationFrame(draw)};
    function update(){
        const s=systems[selected];const local=mode==='local';
        route=pathfind(from,selected);
        all('[data-mode]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.mode===mode)));
        if(get('[data-system]'))get('[data-system]').value=String(selected);
        if(get('[data-from]'))get('[data-from]').value=String(from);
        if(get('[data-route-control]'))get('[data-route-control]').hidden=local;
        get('[data-network]').hidden=mode!=='territory';get('[data-conditional]').hidden=!local;
        get('[data-maplabel]').textContent=local?'Système · '+s.name:mode==='territory'?'Territoires · 360 systèmes':'Galaxie · 360 systèmes';
        get('[data-locallegend]').innerHTML=local?['Étoile','Planète / lune','Station','Porte / signal','Minerai','Gaz','Danger'].map((t,i)=>'<span><i style="background:'+['#ffcc7b','#9ebcf0','#94f1d1','#cfe4ff','#ffc36c','#c099e5','#f78572'][i]+'"></i>'+t+'</span>').join(''):'';
        if(local){
            const doc=A().local[selected],list=doc.objects.filter(o=>showConditional||!o.condition),o=list.find(x=>x.key===selectedObject)||list[0];selectedObject=o.key;
            get('[data-info]').innerHTML='<p class="kicker" style="color:#'+colors[selected/60|0]+'">'+esc(s.territory)+'</p><h3>'+esc(s.name)+'</h3><p>'+esc(s.title)+' · '+esc(s.activity)+'</p><p class="atlas-count">'+list.length+' repères du registre · '+doc.objects.filter(o=>o.t===1).length+' stations</p><label>Repère<select data-object>'+list.map(x=>'<option value="'+x.key+'" '+(x.key===o.key?'selected':'')+'>'+esc(x.name)+'</option>').join('')+'</select></label><div class="atlas-object"><h4>'+esc(o.name)+'</h4><p>'+esc(types()[o.t])+'</p><dl><dt>XYZ</dt><dd>'+coords(o.pos)+'</dd><dt>Taille</dt><dd>'+nf(o.size)+'</dd>'+(o.ring?'<dt>Anneaux</dt><dd>Présents</dd>':'')+'</dl>'+(o.condition?'<p class="atlas-warning">'+esc(o.condition)+'</p>':'')+'</div><p class="mini">Carte du registre : la flotte, les missions, les objets révélés et la circulation évoluent pendant la partie.</p>'+(!localOnly?'<a class="button primary" href="'+mapLink(s)+'">Fiche complète du système</a>':'');
            get('[data-object]').onchange=e=>{selectedObject=Number(e.target.value);update()};
            const c=capture(s);get('[data-capture]').innerHTML='<h3>Carte en jeu : '+esc(s.name)+'</h3>'+galleryButton(c.src,'Capture réelle du système '+s.name);
        }else{
            get('[data-info]').innerHTML='<p class="kicker" style="color:#'+colors[selected/60|0]+'">'+esc(s.territory)+'</p><h3>'+esc(s.name)+'</h3><p>'+esc(s.title)+' · '+esc(s.activity)+'</p><dl><dt>Coordonnées XYZ</dt><dd>'+coords(s.coords)+'</dd><dt>Risque</dt><dd>'+s.risk+'/5</dd><dt>Richesse</dt><dd>'+s.wealth+'/5</dd><dt>Ressource</dt><dd>'+esc(s.resource)+'</dd><dt>Quais</dt><dd>'+A().local[selected].objects.filter(o=>o.t===1).length+'</dd></dl><div class="atlas-route"><h4>Itinéraire depuis '+esc(systems[from].name)+'</h4><p><strong>'+nf(route.dist)+' UA</strong> · '+(route.ids.length-1)+' sauts</p><p>Puissance : '+route.power+' / '+A().maxPower+' · '+nf(route.time)+' s</p><details><summary>Étapes de navigation</summary><ol>'+route.ids.map(id=>'<li>'+esc(systems[id].name)+'</li>').join('')+'</ol></details></div><div class="actions"><button type="button" class="button primary" data-openlocal>Vue du système</button><a class="button" href="'+mapLink(s)+'">Fiche complète</a></div>';
            get('[data-openlocal]').onclick=()=>switchMode('local');
            get('[data-capture]').innerHTML='<h3>Captures de la navigation en jeu</h3><div class="atlas-capture-grid">'+galleryButton('assets/cartographie/galaxie.webp','Carte galactique')+galleryButton('assets/cartographie/territoires.webp','Carte territoriale')+galleryButton('assets/cartographie/itineraire.webp','Itinéraire de transit')+'</div>';
        }
        // Persist no player state: all controls are a public reference map.
        queue();
    }
    function select(id,focus=false,emit=true){if(id<0||id>=360)return;selected=id;selectedObject=0;if(focus){let c=systems[id].coords;center=[c[0],c[2]];zoom=Math.max(zoom,2.8)}if(emit)onSelect(systems[id]);update()}
    function switchMode(m){mode=m;center=[0,0];zoom=1;selectedObject=0;update()}
    function zoomAt(f,x=w/2,y=h/2){let pt=world(x,y),next=Math.max(1,Math.min(mode==='local'?32:48,zoom*f));let n=scale*(next/zoom);zoom=next;center=[pt[0]-(x-w/2)/n,pt[1]+(y-h/2)/n];queue()}
    function centerSelected(){if(mode==='local'){const o=A().local[selected].objects.find(x=>x.key===selectedObject);center=o?o.p.slice():[0,0];zoom=Math.max(2.2,zoom)}else{let c=systems[selected].coords;center=[c[0],c[2]];zoom=Math.max(3.8,zoom)}queue()}
    function selectPoint(x,y){
        const best=points.reduce((best,p)=>Math.hypot(p.x-x,p.y-y)<Math.hypot((best?.x??1e6)-x,(best?.y??1e6)-y)?p:best,null);
        if(!best||Math.hypot(best.x-x,best.y-y)>20)return;
        const now=performance.now(),dbl=best.id===lastTap.id&&now-lastTap.time<380;lastTap={id:best.id,time:now};
        if(mode==='local'){selectedObject=best.id;update();if(dbl)centerSelected()}else{select(best.id,dbl)}
    }
    function location(e){let r=canvas.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top]}
    canvas.addEventListener('pointerdown',e=>{canvas.setPointerCapture(e.pointerId);activePointers.set(e.pointerId,location(e));if(activePointers.size===1){moveStart=location(e);dragged=false}else dragged=true});
    canvas.addEventListener('pointermove',e=>{if(!activePointers.has(e.pointerId))return;let a=activePointers.get(e.pointerId),b=location(e);if(activePointers.size===2){let other=[...activePointers].find(([id])=>id!==e.pointerId)[1],old=Math.hypot(a[0]-other[0],a[1]-other[1]),n=Math.hypot(b[0]-other[0],b[1]-other[1]);if(old>2)zoomAt(n/old,(a[0]+other[0])/2,(a[1]+other[1])/2);dragged=true}else{if(Math.hypot(b[0]-moveStart[0],b[1]-moveStart[1])>5)dragged=true;if(dragged){center[0]-=(b[0]-a[0])/scale;center[1]+=(b[1]-a[1])/scale;queue()}}activePointers.set(e.pointerId,b)});
    canvas.addEventListener('pointerup',e=>{activePointers.delete(e.pointerId);if(!dragged&&!activePointers.size)selectPoint(...location(e))});
    canvas.addEventListener('pointercancel',e=>{activePointers.delete(e.pointerId);dragged=true});
    canvas.addEventListener('wheel',e=>{e.preventDefault();zoomAt(Math.exp(-e.deltaY*.0018),...location(e))},{passive:false});
    canvas.addEventListener('keydown',e=>{if(['+','=','-','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();if(e.key==='+'||e.key==='=')zoomAt(1.4);else if(e.key==='-')zoomAt(1/1.4);else{center[0]+=(e.key==='ArrowRight'?45:e.key==='ArrowLeft'?-45:0)/scale;center[1]+=(e.key==='ArrowUp'?45:e.key==='ArrowDown'?-45:0)/scale;queue()}}});
    all('[data-mode]').forEach(b=>b.onclick=()=>switchMode(b.dataset.mode));all('[data-zoom]').forEach(b=>b.onclick=()=>zoomAt(b.dataset.zoom==='in'?1.5:1/1.5));
    get('[data-reset]').onclick=()=>{zoom=1;center=[0,0];queue()};get('[data-center]').onclick=centerSelected;
    if(get('[data-system]'))get('[data-system]').onchange=e=>select(Number(e.target.value),false);
    if(get('[data-from]'))get('[data-from]').onchange=e=>{from=Number(e.target.value);update()};
    get('[data-allroutes]').onchange=e=>{showAll=e.target.checked;queue()};get('[data-allpoints]').onchange=e=>{showConditional=e.target.checked;update()};
    new ResizeObserver(queue).observe(canvas);update();
    return {select,setTerritory(t){territory=t;if(t){const s=systems.find(s=>s.territory===t);if(s){selected=s.id;selectedObject=0;const a=systems.filter(s=>s.territory===t);center=[a.reduce((n,s)=>n+s.coords[0],0)/60,a.reduce((n,s)=>n+s.coords[2],0)/60];zoom=2.16}}else{center=[0,0];zoom=1}update()},switchMode};
}
window.renderSystemAtlas=(root,s)=>atlasMap(root,{localOnly:true,initial:s.id});
window.renderAtlas=function(){
    const D=game(),initialFilter=q.get('territoire')||'',initial=D.systems.find(s=>s.territory===initialFilter)?.id||0;
    main.innerHTML=head('Atlas galactique','Explorer l’univers','Retrouvez les cartes du jeu, ses six territoires, ses 360 systèmes, leurs liaisons de transit et les repères de chaque destination.')+
    section(heading('Cartographie galactique','Choisissez Galaxie, Territoires ou Système. La carte web reprend les positions, les frontières et le réseau de navigation du jeu.')+
       '<div class="legend atlas-factions"><button data-faction="">Tous les territoires</button>'+D.factions.map((f,i)=>'<button data-faction="'+esc(f)+'"><span class="dot" style="background:#'+D.colors[i]+'"></span>'+esc(f)+'</button>').join('')+'</div>'+
       '<div id="atlas"></div>')+
    section('<div id="catalogue">'+heading('Catalogue des destinations','Les 360 fiches et leurs captures authentiques.')+'<div class="toolbar"><label>Recherche<input id="syssearch" type="search" placeholder="Orvane, minerai, scientifique…"></label><label>Territoire<select id="territory">'+options(D.factions,'Tous les territoires')+'</select></label><label>Risque<select id="risk">'+options(['1','2','3','4','5'],'Tous les risques')+'</select></label><button id="reset">Réinitialiser</button></div><p class="count" id="count"></p><div id="results"></div><div class="pager" id="pager"></div></div>');
    const territory=$('#territory'),search=$('#syssearch'),risk=$('#risk');
    const renderer=atlasMap($('#atlas'),{initial});
    territory.value=initialFilter;if(initialFilter)renderer.setTerritory(initialFilter);
    function filter(){let t=norm(search.value),a=D.systems.filter(s=>(!territory.value||s.territory===territory.value)&&(!risk.value||String(s.risk)===risk.value)&&norm([s.name,s.territory,s.title,s.activity,s.resource,s.id].join(' ')).includes(t));pager(a,syscard);all('[data-faction]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.faction===territory.value)))}
    territory.onchange=()=>{renderer.setTerritory(territory.value);filter()};search.oninput=filter;risk.onchange=filter;$('#reset').onclick=()=>{territory.value=search.value=risk.value='';renderer.setTerritory('');filter()};all('[data-faction]').forEach(b=>b.onclick=()=>{territory.value=b.dataset.faction;territory.onchange()});filter();
};
})();
