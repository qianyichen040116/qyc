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
function makeMap(map,select){
  map.setAttribute('viewBox','0 0 720 420');
  map.setAttribute('aria-label','서울 야간 이동 권역 비교 · 위치와 면적은 도식');
  const layouts=[
    [0,0,278,207,'HONGDAE'],[282,214,438,206,'GANGNAM'],
    [282,0,212,207,'JONGNO'],[498,0,222,207,'KONKUK'],
    [0,211,278,209,'YEOUIDO']
  ];
  const tiles=places.map(([id,label],i)=>{
    const [x,y,width,height,english]=layouts[i];
    const tile=svg('g',{class:'region-tile',transform:'translate('+x+' '+y+')',tabindex:0,role:'button','aria-label':label},map);
    const plate=svg('rect',{width,height,rx:4},tile);
    svg('text',{x:18,y:28,class:'tile-en'},tile).textContent=english;
    svg('text',{x:18,y:66,class:'tile-name'},tile).textContent=label;
    const value=svg('text',{x:18,y:height-47,class:'tile-value'},tile);
    svg('text',{x:18,y:height-22,class:'tile-unit'},tile).textContent='모의 수요 지수';
    tile.addEventListener('click',()=>select(id));
    tile.addEventListener('keydown',event=>{
      if(event.key==='Enter'||event.key===' '){event.preventDefault();select(id);}
    });
    return {id,tile,plate,value};
  });
  return state=>{
    const color=displayModes.find(mode=>mode.id===state.mode).color;
    const values=tiles.map(({id})=>demandFor(id,state.mode,state.time));
    const max=Math.max(1,...values.filter(value=>value!=null));
    document.querySelector('.poster').style.setProperty('--active-mode',color);
    document.querySelector('.legend i').style.background='linear-gradient(90deg,#f1ede6,'+color+')';
    tiles.forEach(({id,tile,plate,value},i)=>{
      const demand=values[i];
      const strength=demand==null?0:Math.round(20+68*demand/max);
      plate.style.fill='color-mix(in srgb, '+color+' '+strength+'%, #f1ede6)';
      tile.classList.toggle('tile-dark',strength>=63);
      tile.setAttribute('aria-pressed',String(id===state.area));
      if(value.targetValue!==demand){
        value.targetValue=demand;
        value.getAnimations().forEach(animation=>animation.cancel());
        value.textContent=demand??'—';
        softly(value,[{opacity:.45},{opacity:1}],260);
      }
    });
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
  const color=displayModes.find(m=>m.id===state.mode).color;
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



