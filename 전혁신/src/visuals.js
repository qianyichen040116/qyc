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
  const defs=svg('defs',{},map);
  const clip=svg('clipPath',{id:'city'},defs);
  const focusClip=svg('clipPath',{id:'focused-city'},defs);
  const focusShape=svg('path',{'clip-rule':'evenodd'},focusClip);
  svg('path',{d:boundary,'clip-rule':'evenodd'},clip);
  const outerClip=svg('clipPath',{id:'map-surroundings'},defs);
  svg('path',{d:'M0,0H768V580H0Z'+boundary,'clip-rule':'evenodd'},outerClip);
  const fade=svg('radialGradient',{id:'basemap-fade',cx:'.5',cy:'.49',r:'.69'},defs);
  for(const [offset,opacity] of [['0%','1'],['50%','1'],['100%','.12']]){
    svg('stop',{offset,'stop-color':'white','stop-opacity':opacity},fade);
  }
  const mask=svg('mask',{id:'basemap-mask',maskUnits:'userSpaceOnUse',x:0,y:0,width:768,height:580},defs);
  svg('rect',{width:768,height:580,fill:'url(#basemap-fade)'},mask);
  svg('image',{
    class:'surrounding-basemap',href:'../assets/seoul-map.webp',width:768,height:580,
    'clip-path':'url(#map-surroundings)',mask:'url(#basemap-mask)',
    'pointer-events':'none','aria-hidden':'true'
  },map);
  const districts=svg('g',{},map);
  const regions=seoulDistricts.map(([name,d])=>svg('path',{
    d,class:'base-region','data-name':name,'fill-rule':'evenodd','vector-effect':'non-scaling-stroke'
  },districts));
  const lifted=svg('path',{class:'district-lift','fill-rule':'evenodd','vector-effect':'non-scaling-stroke'},map);
  function districtAt(point){return regions.find(region=>region.isPointInFill(point));}
  map.districtAt=districtAt;
  districts.addEventListener('click',event=>{
    const district=event.target.closest('.base-region');
    if(district)map.focusDistrict(district);
  });
  let hovered;
  map.addEventListener('pointermove',event=>{
    if(map.focusedDistrict || map.classList.contains('panning'))return;
    const point=new DOMPoint(event.clientX,event.clientY).matrixTransform(map.getScreenCTM().inverse());
    const district=districtAt(point);
    if(district===hovered && district===map.hoveredDistrict)return;
    hovered=district;
    map.hoveredDistrict=district;
    map.dispatchEvent(new Event('districtpreview'));
    lifted.getAnimations().forEach(animation=>animation.cancel());
    lifted.setAttribute('d',district?.getAttribute('d')??'');
    document.getElementById('district-hover').textContent=district?.dataset.name??'';
    if(district)softly(lifted,[{transform:'scale(1)'},{transform:'translateY(-4px) scale(1.04)',offset:.66},{transform:'translateY(-2px) scale(1.025)'}],300);
  });
  map.addEventListener('pointerleave',()=>{
    hovered=null;
    map.hoveredDistrict=null;
    if(!map.focusedDistrict)map.dispatchEvent(new Event('districtpreview'));
    lifted.setAttribute('d','');
    document.getElementById('district-hover').textContent='';
  });
  const platform=svg('path',{class:'focus-platform-depth','fill-rule':'evenodd'},map);
  const surface=svg('g',{class:'focus-surface'},map);
  const face=svg('path',{class:'focus-platform-face','fill-rule':'evenodd','vector-effect':'non-scaling-stroke'},surface);
  const layer=svg('g',{'clip-path':'url(#city)'},surface);
  const columns=svg('g',{'pointer-events':'none'},surface);
  const cells=[];
  for(let y=24;y<534;y+=9) for(let x=36;x<654;x+=9){
    if(!rings.some(r=>[[0,0],[9,0],[0,9],[9,9],[4,4]].some(([dx,dy])=>inside(x+dx,y+dy,r)))) continue;
    const distances=places.map(p=>(x+4-p[3])**2+(y+4-p[4])**2);
    const nearest=distances.indexOf(Math.min(...distances));
    const node=svg('rect',{x,y,width:8.4,height:8.4,class:'cell'},layer);
    node.addEventListener('click',event=>{
      const district=node.cellData.district;
      if(!map.focusedDistrict){
        if(district)map.focusDistrict(district);
        return;
      }
      if(district===map.focusedDistrict){
        event.stopPropagation();
        select(places[nearest][0],node);
      }
    });
    const cell={node,nearest,distances,x,y,district:districtAt(new DOMPoint(x+4.2,y+4.2))}; cells.push(cell); node.cellData=cell;
  }
  svg('path',{d:boundary,fill:'none',stroke:'#434648','stroke-width':1.4,'vector-effect':'non-scaling-stroke','pointer-events':'none'},map);
  map.cells=cells;
  return (state)=>{
    const light=[232,209,226], dark=[118,57,113];
    const rgb=value=>'rgb('+value.join(' ')+')';
    const accent=allMode.color;
    document.querySelector('.poster').style.setProperty('--active-mode',accent);
    document.querySelector('.legend i').style.background =
      'linear-gradient(90deg,'+rgb(light)+','+rgb(dark)+')';
    const scores=places.map(([id])=>demandFor(id,allMode.id,state.time)??0);
    const focus=map.focusedDistrict;
    const outline=focus?.getAttribute('d')??'';
    for(const path of [focusShape,platform,face])path.setAttribute('d',outline);
    layer.setAttribute('clip-path',focus?'url(#focused-city)':'url(#city)');
    for(const {node,nearest,distances,district} of cells){
      node.classList.toggle('outside-focus',Boolean(focus && district!==focus));
      const weights=distances.map((d,i)=>scores[i]/720*Math.exp(-d/3300));
      const k=Math.min(1,Math.max(...weights)*(.83+.17*Math.sin(+node.getAttribute('x')*6+ +node.getAttribute('y'))));
      node.style.fill=rgb(light.map((value,index)=>Math.round(value+(dark[index]-value)*k)));
      node.style.fillOpacity=k<.018 ? .075 : (.32+.64*k)*(places[nearest][0]===state.area?1:.82);
      node.classList.toggle('selected-cell',state.cell===node);
    }
    const [, , ,placeX,placeY]=places.find(place=>place[0]===state.area);
    const cell=state.cell?.cellData;
    columns.replaceChildren();
    if(focus && cell?.district===focus){
      const {x,y}=cell;
      const size=8.4;
      const endX=x+size;
      const endY=y+size;
      const column=svg('g',{class:'cell-column',color:rgb(dark)},columns);
      const front=svg('path',{fill:'currentColor'},column);
      const side=svg('path',{fill:'currentColor',class:'column-side'},column);
      const roof=svg('rect',{x,y,width:size,height:size,fill:'currentColor',class:'column-top'},column);
      const value=selectedValue(allMode.id,state.time);
      const height=6+Math.min(20,(value??0)*5);
      animateValue(column,progress=>{
        const rise=height*progress;
        const offset=2.5*progress;
        front.setAttribute('d',['M',x,endY,'H',endX,'L',endX+offset,endY-rise,'H',x+offset,'Z'].join(' '));
        side.setAttribute('d',['M',endX,endY,'V',y,'L',endX+offset,y-rise,'V',endY-rise,'Z'].join(' '));
        roof.setAttribute('transform','translate('+offset+' '+(-rise)+')');
      },460);
    }
    const selectedDistrict=districtAt(new DOMPoint(cell?cell.x+4:placeX,cell?cell.y+4:placeY));
    regions.forEach(region=>region.classList.toggle('active-region',region===(map.focusedDistrict??selectedDistrict)));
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
  const ceiling=(state.cell || document.getElementById('map').focusedDistrict)?Math.max(.01,...modes.flatMap(m=>slots.map((_,i)=>selectedValue(m.id,i)??0)))*1.08:350;
  for (const mode of modes) {
    let d='', previous=null;
    for(let i=0;i<6;i++){
      const value=selectedValue(mode.id,i);
      if(value==null){previous=null;continue;}
      const x=12+value/ceiling*72,y=25+i*50;
      d+=previous===null?'M'+x+' '+y:'C'+previous+' '+(y-16)+' '+x+' '+(y-34)+' '+x+' '+y;
      previous=x;
    }
    const curve=svg('path',{d,stroke:mode.color,'stroke-width':2,fill:'none',opacity:.84},target);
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
      const dot=svg('circle',{cx:x,cy:y,r:3,fill:mode.color,'data-mode':mode.id},target);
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
function drawShares(target,activeTime,valueFor) {
  target.replaceChildren();
  slots.forEach((_,t)=>{
    const values=modes.map(m=>valueFor(m.id,t) ?? 0);
    const total=values.reduce((a,b)=>a+b,0);
    if(!total)return;
    let a=Math.PI;
    values.forEach((v,i)=>{
      if(!v)return;
      const r=70-9*t,b=a+Math.PI*v/total;
      const point=q=>[100+r*Math.cos(q),74+r*Math.sin(q)].join(',');
      svg('path',{d:'M'+point(a)+'A'+r+','+r+' 0 0 1 '+point(b),fill:'none',stroke:modes[i].color,'stroke-width':t===activeTime?6:4,opacity:t===activeTime?1:.48},target);
      a=b;
    });
  });
}


function drawDetail(target,state){
  target.replaceChildren();
  const rows=slots.map((_,time)=>modes.map(mode=>selectedValue(mode.id,time)));
  const totals=rows.map(values=>values.some(value=>value!=null)?values.reduce((sum,value)=>sum+(value??0),0):null);
  const max=Math.max(1,...totals);
  rows.forEach((values,i)=>{
    const x=44+i*98;
    const total=totals[i];
    const label=svg('text',{x:x+23,y:138,'text-anchor':'middle',class:'bar-value'},target);
    svg('line',{x1:x-12,x2:x+58,y1:145,y2:145,stroke:'#c7c2b8'},target);
    countUp(label,total==null?null:roundIndex(total));
    let offset=0;
    const segments=[];
    values.forEach((value,index)=>{
      if(!(value>0))return;
      const height=value/max*110;
      const bar=svg('rect',{x,y:145,width:46,height:0,fill:modes[index].color,opacity:i===state.time?1:.64},target);
      svg('title',{},bar).textContent=slots[i]+' '+modes[index].label+' '+value.toFixed(2);
      offset+=height;
      segments.push({bar,height,offset});
    });
    if(segments.length)animateValue(label,progress=>{
      for(const {bar,height,offset} of segments){
        bar.setAttribute('y',145-offset*progress);
        bar.setAttribute('height',height*progress);
      }
      label.setAttribute('y',138-offset*progress);
    });
    svg('text',{x:x+23,y:169,'text-anchor':'middle',class:'bar-time'},target).textContent=slots[i].slice(0,5);
  });
  return {rows,totals};
}

function describeDetail({rows,totals},time){
  const current=rows[time];
  const total=totals[time];
  if(!total)return '';
  const previous=rows[time-1];
  const previousTotal=totals[time-1];
  if(previousTotal){
    const changes=modes.flatMap((mode,i)=>current[i]==null || previous[i]==null?[]:[{
      label:mode.label,value:current[i],before:previous[i],
      change:Math.round((current[i]/total-previous[i]/previousTotal)*1000)/10
    }]).sort((a,b)=>Math.abs(b.change)-Math.abs(a.change));
    const change=changes[0];
    if(change && change.change){
      const trend=change.value===change.before?'같고':change.value>change.before?'높고':'낮고';
      const share=change.change>0?'높습니다':'낮습니다';
      return slots[time-1]+' 대비 '+change.label+' 수요 지수는 '+trend+', 비중은 '+Math.abs(change.change)+'%p '+share+'.';
    }
  }
  const highest=Math.max(...current);
  const leaders=modes.filter((_,i)=>current[i]===highest).map(mode=>mode.label);
  return leaders.join('·')+'의 비중이 '+Math.round(highest/total*100)+'%로 가장 높습니다.';
}

