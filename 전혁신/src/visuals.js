const svgNS = 'http://www.w3.org/2000/svg';
function svg(tag, attrs, parent) {
  const el = document.createElementNS(svgNS, tag);
  for (const [key,value] of Object.entries(attrs)) el.setAttribute(key,value);
  parent.append(el);
  return el;
}
function inside(x,y,ring) {
  let hit=false;
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const [a,b]=ring[i], [c,d]=ring[j];
    if ((b>y)!==(d>y) && x<(c-a)*(y-b)/(d-b)+a) hit=!hit;
  }
  return hit;
}
function makeMap(map, select) {
  const boundary=rings.map(r=>'M'+r.map(p=>p.join(',')).join('L')+'Z').join('');
  const clip=svg('clipPath',{id:'city'},svg('defs',{},map));
  svg('path',{d:boundary,'clip-rule':'evenodd'},clip);
  const districts=svg('g',{'clip-path':'url(#city)'},map);
  const regions=places.map((site,index)=>{
    let polygon=[[0,0],[768,0],[768,580],[0,580]];
    const [, , ,x,y]=site;
    places.forEach(([, , ,ox,oy],other)=>{
      if(index===other)return;
      const distance=([px,py])=>(px-x)**2+(py-y)**2-(px-ox)**2-(py-oy)**2;
      polygon=polygon.flatMap((point,i,points)=>{
        const next=points[(i+1)%points.length], a=distance(point), b=distance(next);
        const retained=a<=0?[point]:[];
        if((a<=0)!==(b<=0)){
          const ratio=a/(a-b);
          retained.push(point.map((value,j)=>value+(next[j]-value)*ratio));
        }
        return retained;
      });
    });
    return svg('polygon',{points:polygon.map(point=>point.join(',')).join(' '),class:'base-region','vector-effect':'non-scaling-stroke'},districts);
  });
  svg('path',{d:boundary,fill:'#fff9ed','fill-opacity':.28},map);
  const layer=svg('g',{'clip-path':'url(#city)'},map);
  const cells=[];
  for(let y=24;y<534;y+=9) for(let x=36;x<654;x+=9){
    if(!rings.some(r=>[[0,0],[9,0],[0,9],[9,9],[4,4]].some(([dx,dy])=>inside(x+dx,y+dy,r)))) continue;
    const distances=places.map(p=>(x+4-p[3])**2+(y+4-p[4])**2);
    const nearest=distances.indexOf(Math.min(...distances));
    const node=svg('rect',{x,y,width:8.4,height:8.4,class:'cell'},layer);
    node.addEventListener('click',()=>select(places[nearest][0],node));
    const cell={node,nearest,distances,x,y}; cells.push(cell); node.cellData=cell;
  }
  svg('path',{d:boundary,fill:'none',stroke:'#434648','stroke-width':1.4,'vector-effect':'non-scaling-stroke','pointer-events':'none'},map);
  const markers=places.map(([id,label,,x,y],i)=>{
    const lift=[-25,23,-25,-25,24][i];
    const g=svg('g',{transform:'translate('+x+' '+y+')',class:'marker',role:'button',tabindex:0,'aria-label':label},map);
    const face=svg('g',{class:'marker-face'},g);
    svg('path',{d:'M0 0L12 '+lift,stroke:'#77838a'},face);
    svg('circle',{r:5},face);
    svg('rect',{x:11,y:lift-13,width:66,height:26,rx:3,class:'marker-plate'},face);
    svg('rect',{x:11,y:lift-13,width:2,height:26,rx:1,class:'marker-accent'},face);
    svg('text',{x:21,y:lift+5},face).textContent=label;
    g.addEventListener('click',()=>select(id));
    g.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();select(id);}});
    return g;
  });
  const overlay=svg('svg',{class:'location-overlay','aria-label':'지역 선택'},map.parentElement);
  markers.forEach(marker=>overlay.append(marker));
  map.updateMarkerScale=()=>{
    const matrix=map.getScreenCTM();
    if(!matrix)return;
    const bounds=map.parentElement.getBoundingClientRect();
    overlay.setAttribute('viewBox','0 0 '+bounds.width+' '+bounds.height);
    overlay.setAttribute('width',bounds.width);
    overlay.setAttribute('height',bounds.height);
    places.forEach((place,i)=>{
      const point=map.createSVGPoint();
      point.x=place[3];point.y=place[4];
      const screen=point.matrixTransform(matrix);
      const x=screen.x-bounds.left,y=screen.y-bounds.top;
      const left=i===0||i===4;
      const titleReserve=bounds.width>600?105:55;
      const labelX=Math.max(5,Math.min(bounds.width-titleReserve-79,x+(left?-100:14)));
      const labelY=Math.max(bounds.width>600?95:65,Math.min(bounds.height-24,y+(i===2?-32:i===4?35:-25)));
      const marker=markers[i];
      marker.setAttribute('transform','translate('+labelX+' '+labelY+')');
      const face=marker.querySelector('.marker-face');
      face.removeAttribute('transform');
      face.querySelector('path').setAttribute('d','M'+(x-labelX)+' '+(y-labelY)+' L'+(labelX<x?79:11)+' 0');
      face.querySelector('circle').setAttribute('cx',x-labelX);
      face.querySelector('circle').setAttribute('cy',y-labelY);
      face.querySelectorAll('rect').forEach(rect=>rect.setAttribute('y',-13));
      face.querySelector('text').setAttribute('y',5);
      marker.style.visibility=(x>=0&&x<=bounds.width&&y>=0&&y<=bounds.height)?'visible':'hidden';
    });
  };  map.cells=cells;
  return (state)=>{
    const palette = {
      taxi: [[244,177,157],[153,42,65]],
      bus: [[180,212,173],[39,103,65]],
      subway: [[177,211,234],[39,95,149]]
    }[state.mode];
    const [light, dark] = palette;
    const rgb = value => 'rgb('+value.join(' ')+')';
    const accent = modes.find(mode => mode.id === state.mode).color;
    document.querySelector('.poster').style.setProperty('--active-mode',accent);
    document.querySelector('.legend i').style.background =
      'linear-gradient(90deg,'+rgb(light)+','+rgb(dark)+')';
    const scores=places.map(([id])=>record(id,state.mode,state.time)?.demandValue ?? 0);
    for(const {node,nearest,distances} of cells){
      const weights=distances.map((d,i)=>scores[i]/340*Math.exp(-d/3300));
      const k=Math.min(1,Math.max(...weights)*(.83+.17*Math.sin(+node.getAttribute('x')*6+ +node.getAttribute('y'))));
      node.style.fill=rgb(light.map((value,index)=>Math.round(value+(dark[index]-value)*k)));
      node.style.fillOpacity=k<.018 ? .075 : (.32+.64*k)*(places[nearest][0]===state.area?1:.82);
      node.classList.toggle('selected-cell',state.cell===node);
    }
    regions.forEach((region,i)=>region.classList.toggle('active-region',places[i][0]===state.area));
    markers.forEach((el,i)=>el.setAttribute('aria-pressed',String(places[i][0]===state.area)));
  };
}
function softly(node, frames, duration){ if(!matchMedia("(prefers-reduced-motion: reduce)").matches)node.animate(frames,{duration,easing:"cubic-bezier(.22,.75,.3,1)"}); }
function animateValue(node, update, duration=420) {
  if(matchMedia('(prefers-reduced-motion: reduce)').matches){
    update(1);
    return;
  }
  const start=performance.now();
  function frame(now){
    if(!node.isConnected)return;
    const progress=Math.min(1,Math.max(0,(now-start)/duration));
    update(1-(1-progress)**3);
    if(progress<1)requestAnimationFrame(frame);
  }
  update(0);
  requestAnimationFrame(frame);
}

function countUp(node,value){
  if(value==null){node.textContent='—';return;}
  const decimals=(String(value).split('.')[1]??'').length;
  animateValue(node,progress=>{node.textContent=(value*progress).toFixed(decimals);});
}

function drawTrend(target,state) {
  const dots=new Map([...target.querySelectorAll('[data-mode]')].map(dot=>[dot.dataset.mode,dot]));
  target.replaceChildren();
  for (const x of [12,48,84]) svg('line',{x1:x,x2:x,y1:0,y2:300,stroke:'#dedad3'},target);
  for (let i=0;i<6;i++) svg('line',{x1:0,x2:100,y1:25+i*50,y2:25+i*50,stroke:'#dedad3'},target);
  const ceiling=state.cell?Math.max(.01,...modes.flatMap(m=>slots.map((_,i)=>selectedValue(m.id,i)??0)))*1.08:350;
  for (const mode of [...modes].sort((a,b)=>Number(a.id===state.mode)-Number(b.id===state.mode))) {
    let d='', previous=null;
    for(let i=0;i<6;i++){
      const value=selectedValue(mode.id,i);
      if(value==null){previous=null;continue;}
      const x=12+value/ceiling*72,y=25+i*50;
      d+=previous===null?'M'+x+' '+y:'C'+previous+' '+(y-16)+' '+x+' '+(y-34)+' '+x+' '+y;
      previous=x;
    }
    const active=mode.id===state.mode;
    const curve=svg('path',{d,stroke:mode.color,'stroke-width':active?2.8:1.5,fill:'none',opacity:active?1:.45},target);
    target.curves ??= new Map();
    const previousPath=target.curves.get(mode.id);
    target.curves.set(mode.id,d);
    if(previousPath && previousPath!==d && previousPath.replace(/[\d.]+/g,'')===d.replace(/[\d.]+/g,'')){
      softly(curve,[{d:'path('+JSON.stringify(previousPath)+')'},{d:'path('+JSON.stringify(d)+')'}],340);
    }
    const selected=selectedValue(mode.id,state.time);
    if(selected!=null){
      const x=12+selected/ceiling*72,y=25+state.time*50;
      const previous=dots.get(mode.id);
      const dot=svg('circle',{cx:x,cy:y,r:active?4:2.4,fill:mode.color,'data-mode':mode.id},target);
      if(previous){
        const fromX=+previous.getAttribute('cx'),fromY=+previous.getAttribute('cy');
        if(fromX!==x || fromY!==y)animateValue(dot,progress=>{
          dot.setAttribute('cx',fromX+(x-fromX)*progress);
          dot.setAttribute('cy',fromY+(y-fromY)*progress);
        });
      }else{
        softly(dot,[{opacity:0},{opacity:1}],260);
      }
    }
  }
}
function drawShares(target,state) {
  target.replaceChildren();
  slots.forEach((_,t)=>{
    const values=modes.map(m=>selectedValue(m.id,t) ?? 0);
    const total=values.reduce((a,b)=>a+b,0);
    if(!total)return;
    let a=Math.PI;
    values.forEach((v,i)=>{
      if(!v)return;
      const r=70-9*t,b=a+Math.PI*v/total;
      const point=q=>[100+r*Math.cos(q),74+r*Math.sin(q)].join(',');
      svg('path',{d:'M'+point(a)+'A'+r+','+r+' 0 0 1 '+point(b),fill:'none',stroke:modes[i].color,'stroke-width':t===state.time?6:4,opacity:t===state.time?1:.48},target);
      a=b;
    });
  });
}


function drawDetail(target,state){
  target.replaceChildren();
  const values=slots.map((_,i)=>selectedValue(state.mode,i));
  const max=Math.max(1,...values.filter(v=>v!=null));
  const color=modes.find(m=>m.id===state.mode).color;
  values.forEach((value,i)=>{
    const x=44+i*98, y=value==null?0:value/max*110;
    svg('line',{x1:x-12,x2:x+58,y1:145,y2:145,stroke:'#c7c2b8'},target);
    const bar=value==null?null:svg('rect',{x,y:145,width:46,height:0,fill:color,opacity:i===state.time?1:.53},target);
    const label=svg('text',{x:x+23,y:138,'text-anchor':'middle',class:'bar-value'},target);
    countUp(label,value);
    if(bar)animateValue(bar,progress=>{
      bar.setAttribute('y',145-y*progress);
      bar.setAttribute('height',y*progress);
      label.setAttribute('y',Math.max(19,138-y*progress));
    });
    svg('text',{x:x+23,y:169,'text-anchor':'middle',class:'bar-time'},target).textContent=slots[i].slice(0,5);
  });
}

