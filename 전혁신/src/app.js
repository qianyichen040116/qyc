const state={area:'hongdae',time:2,cell:null};
const el=id=>document.getElementById(id);
const dateLabel=date=>date.replaceAll('-','.');
const slotLabel=time=>{
  const date=time<2?scenarioNight.startDate:scenarioNight.endDate;
  return dateLabel(date).slice(5)+' '+slots[time];
};
for(const [id,date,clock] of [['snapshot-start',scenarioNight.startDate,'22:00'],['snapshot-end',scenarioNight.endDate,'04:00']]){
  const node=el(id);
  node.dateTime=date+'T'+clock+'+09:00';
  node.textContent=dateLabel(date)+' '+clock;
}
const selectArea=(area,cell=null)=>{Object.assign(state,{area,cell});render();};
const updateMap=makeMap(el('map'),selectArea);
function button(parent,label,action){
  const b=document.createElement('button');
  b.type='button';b.textContent=label;b.addEventListener('click',action);parent.append(b);
  return b;
}
const cellGroups=places.map((_,i)=>el("map").cells.filter(c=>c.nearest===i));
const gridWeight=cell=>Math.exp(-cell.distances[cell.nearest]/1800);
const groupWeights=cellGroups.map(group=>group.reduce((sum,cell)=>sum+gridWeight(cell),0));
const districtWeights=new Map();
for(const cell of el('map').cells){
  if(!cell.district)continue;
  if(!districtWeights.has(cell.district))districtWeights.set(cell.district,places.map(()=>0));
  districtWeights.get(cell.district)[cell.nearest]+=gridWeight(cell)/groupWeights[cell.nearest];
}
const roundIndex=value=>Math.round(value*100)/100;
function districtValue(district,mode,t){
  const weights=districtWeights.get(district);
  const values=places.flatMap(([id],i)=>{
    const value=record(id,mode,t)?.demandValue;
    return value!=null && weights?.[i]>0?[value*weights[i]]:[];
  });
  return values.length?roundIndex(values.reduce((sum,value)=>sum+value,0)):null;
}
function selectedValue(mode,t){
  if(mode===allMode.id){
    const values=modes.map(item=>selectedValue(item.id,t)).filter(value=>value!=null);
    return values.length?roundIndex(values.reduce((sum,value)=>sum+value,0)):null;
  }
  const cell=state.cell?.cellData;
  if(!cell){
    const district=el('map').focusedDistrict;
    return district?districtValue(district,mode,t):record(state.area,mode,t)?.demandValue??null;
  }
  const total=record(state.area,mode,t)?.demandValue;
  return total==null?null:roundIndex(total*gridWeight(cell)/groupWeights[cell.nearest]);
}
function overviewValue(district,mode,t){
  if(district)return districtValue(district,mode,t);
  const values=places.map(([id])=>record(id,mode,t)?.demandValue).filter(value=>value!=null);
  return values.length?values.reduce((sum,value)=>sum+value,0):null;
}
function renderAreaInfo(){
  const map=el('map');
  const district=map.focusedDistrict??map.hoveredDistrict;
  const info=el('info');
  const active=allMode;
  const overview=!map.focusedDistrict;
  info.innerHTML='<p class="tag">'+(overview?'AREA OVERVIEW':'AREA DETAIL')+'</p><h2></h2><p class="stamp"></p><div class="area-index"></div>';
  info.querySelector('h2').textContent=district?.dataset.name??'서울 전체';
  const stamp=info.querySelector('.stamp');
  stamp.textContent=district?slotLabel(state.time)+(overview?' · 자치구 전체':state.cell?' · 선택 격자':' · 자치구 전체'):'지도에서 자치구에 마우스를 올리거나 선택하세요.';
  const indices=info.querySelector('.area-index');
  if(!overview){
    stamp.textContent+=' · '+active.label;
    const number=document.createElement('strong');
    indices.append(number);
    countUp(number,selectedValue(allMode.id,state.time));
    if(selectedValue(allMode.id,state.time)==null)number.title='이용 정보 없음';
    return;
  }
  for(const mode of modes){
    const item=document.createElement('span');
    const value=overviewValue(district,mode.id,state.time);
    item.style.setProperty('--mode',mode.color);
    item.textContent=mode.label+' ';
    const number=document.createElement('b');
    number.textContent=value??'—';
    item.append(number);
    indices.append(item);
  }
}
function renderAreaPanel(){
  const map=el('map');
  const district=map.hoveredDistrict;
  const valueFor=(mode,t)=>map.focusedDistrict?selectedValue(mode,t):overviewValue(district,mode,t);
  renderAreaInfo();
  drawShares(el('shares'),state.time,valueFor);
  const values=modes.map(mode=>valueFor(mode.id,state.time));
  const total=values.reduce((sum,value)=>sum+(value??0),0);
  el('share-label').textContent=total?modes.map((mode,i)=>mode.label+' '+(values[i]==null?'—':Math.round(values[i]/total*100)+'%')).join(' · '):'자치구를 탐색하면 교통수단 비율이 표시됩니다.';
}
el('map').addEventListener('districtpreview',renderAreaPanel);
const timeSlider=el('time-slider');
const lastTime=slots.length-1;
timeSlider.setAttribute('aria-valuemin','0');
timeSlider.setAttribute('aria-valuemax',lastTime);
function setTime(time){
  const next=Math.max(0,Math.min(lastTime,time));
  if(next===state.time)return;
  state.time=next;
  render();
}
const hours=slots.map((slot,t)=>button(el('hours'),slot,()=>setTime(t)));
function slideTime(event){
  const bounds=timeSlider.getBoundingClientRect();
  setTime(Math.floor((event.clientY-bounds.top)/bounds.height*slots.length));
}
timeSlider.addEventListener('pointerdown',event=>{
  if(event.button!==0)return;
  timeSlider.setPointerCapture(event.pointerId);
  slideTime(event);
});
timeSlider.addEventListener('pointermove',event=>{
  if(timeSlider.hasPointerCapture(event.pointerId))slideTime(event);
});
timeSlider.addEventListener('keydown',event=>{
  const time={ArrowUp:state.time-1,ArrowDown:state.time+1,ArrowLeft:state.time-1,ArrowRight:state.time+1,Home:0,End:lastTime}[event.key];
  if(time==null)return;
  event.preventDefault();
  setTime(time);
});
let wheelDistance=0;
let lastWheel=0;
el('timeline').addEventListener('wheel',event=>{
  if(event.ctrlKey || !event.deltaY || Math.abs(event.deltaX)>Math.abs(event.deltaY))return;
  event.preventDefault();
  if(event.timeStamp-lastWheel>180 || Math.sign(wheelDistance)!==Math.sign(event.deltaY))wheelDistance=0;
  lastWheel=event.timeStamp;
  wheelDistance+=event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?120:1);
  if(Math.abs(wheelDistance)<36)return;
  setTime(state.time+Math.sign(wheelDistance));
  wheelDistance=0;
},{passive:false});
for(const mode of modes){
  const item=document.createElement('span');
  item.textContent=mode.label;
  item.style.setProperty('--mode',mode.color);
  const icon=svg('svg',{viewBox:'0 0 24 24','aria-hidden':'true'},item);
  svg('path',{d:mode.icon,fill:'none',stroke:'currentColor','stroke-width':1.7,'stroke-linejoin':'round'},icon);
  item.prepend(icon);
  el('modes').append(item);
}


const ridershipInputs=new Map();
let calibrationScope;
function renderRidership(){
  const district=el('map').focusedDistrict;
  const rows=el('ridership-rows');
  const scope=district?district.dataset.name+'|'+state.time:'';
  if(scope!==calibrationScope){
    calibrationScope=scope;
    rows.replaceChildren();
    if(district){
      for(const mode of modes){
        const row=document.createElement('label');
        row.textContent=mode.label;
        row.dataset.mode=mode.id;
        const input=document.createElement('input');
        input.type='number';
        input.min='0';
        input.step='1';
        input.placeholder='실측';
        const key=scope+'|'+mode.id;
        input.value=ridershipInputs.get(key)??'';
        const result=document.createElement('output');
        result.setAttribute('aria-live','polite');
        input.addEventListener('input',()=>{
          ridershipInputs.set(key,input.value);
          updateRidershipRow(row,district);
        });
        row.append(input,result);
        rows.append(row);
      }
    }
  }
  if(district)for(const row of rows.children)updateRidershipRow(row,district);
}
function updateRidershipRow(row,district){
  const input=row.querySelector('input');
  const output=row.querySelector('output');
  const mode=row.dataset.mode;
  const total=districtValue(district,mode,state.time);
  const local=selectedValue(mode,state.time);
  const observed=input.valueAsNumber;
  output.value=total>0 && local!=null && Number.isSafeInteger(observed) && observed>=0
    ? '약 '+Math.round(observed*Math.min(1,local/total)).toLocaleString('ko-KR')+'회'
    : '—';
}
function render(){

  timeSlider.setAttribute('aria-valuenow',state.time);
  timeSlider.setAttribute('aria-valuetext',slots[state.time]);
  timeSlider.style.setProperty('--time-position',((state.time+.5)/slots.length*100)+'%');
  hours.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===state.time)));
  updateMap(state);
  drawTrend(document.querySelector('#timeline svg'),state);

  const [,ko,en]=places.find(p=>p[0]===state.area);
  const districtName=el('map').focusedDistrict?.dataset.name;
  const mode=allMode;
  const displayValue=selectedValue(allMode.id,state.time);
  const available=displayValue!=null;
  renderAreaPanel();
  const scope=state.cell?'격자 '+Math.floor(state.cell.cellData.x/9+1)+' · '+Math.floor(state.cell.cellData.y/9+1):'권역 전체';
  el('map-summary').innerHTML='<small>'+scope+' · 시뮬레이션</small><b>'+(districtName??ko)+'</b><span>'+slotLabel(state.time)+' · '+mode.label+'</span><strong>'+ (available?selectedValue(allMode.id,state.time):'—')+'</strong><small>'+ (available?'수요 지수':'이용 정보 없음')+'</small>';
  el('detail-content').hidden=!districtName;
  renderRidership();
  el('detail-title').textContent=districtName?districtName+' / '+scope:'교통수단별 수요';
  const breakdown=el('detail-breakdown');
  breakdown.replaceChildren();
  if(districtName){
    for(const mode of modes){
      const item=document.createElement('span');
      item.style.setProperty('--mode',mode.color);
      item.textContent=mode.label;
      const number=document.createElement('b');
      const value=selectedValue(mode.id,state.time);
      number.textContent=value==null?'—':value.toFixed(2);
      item.append(number);
      breakdown.append(item);
    }
  }
  el('detail-note').textContent=districtName?slotLabel(state.time)+' · 시뮬레이션 수요 지수':'지도에서 자치구를 선택하면 수단별 수요가 표시됩니다.';
  el('detail-data').innerHTML='<table><caption>교통수단별 6개 시간대 비교</caption><thead><tr><th scope="col">시간대</th>'+modes.map(m=>'<th scope="col">'+m.label+'</th>').join('')+'</tr></thead><tbody>'+slots.map((s,i)=>'<tr class="'+(state.time===i?'active-row':'')+'"><th scope="row">'+s+'</th>'+modes.map(m=>'<td>'+(selectedValue(m.id,i)??'—')+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
  placePopup();
  if(state.cell)countUp(el('map-summary').querySelector('strong'),displayValue);
  const observation=el('detail-observation');
  observation.textContent=districtName?describeDetail(drawDetail(el('detail-chart'),state),state.time):'';
  observation.hidden=!observation.textContent;
}
render();


function placePopup(){
  const popup=el('map-summary');
  popup.hidden=!state.cell;
  if(!state.cell){popup.anchor=null;return;}
  const map=el('map'), panel=map.parentElement;
  const cell=state.cell.getBoundingClientRect();
  const bounds=panel.getBoundingClientRect();
  const right=cell.right-bounds.left+8;
  popup.style.left=(right+popup.offsetWidth<=bounds.width?right:Math.max(4,cell.left-bounds.left-popup.offsetWidth-8))+'px';
  if(popup.anchor!==state.cell){
    popup.anchor=state.cell;
    popup.getAnimations().forEach(animation=>animation.cancel());
    softly(popup,[{opacity:0,transform:'translateX(-5px) scale(.95)'},{opacity:1,transform:'none'}],280);
  }
  popup.style.top=Math.max(4,Math.min(cell.top-bounds.top-8,bounds.height-popup.offsetHeight-4))+'px';
}
window.addEventListener('resize',placePopup);
document.addEventListener('keydown',event=>{
  if(event.key==='Escape' && state.cell)selectArea(state.area);
});
el('map').addEventListener('click',event=>{
  if(!event.target.closest('.cell,.marker') && state.cell)selectArea(state.area);
});
function enableMapPanning(map) {
  map.setAttribute('preserveAspectRatio','xMidYMid slice');
  const view = {x:90,y:82,width:520,height:431};
  const viewportRatio=()=>map.clientWidth/map.clientHeight;
  const maxWidth=()=>Math.min(768,580*viewportRatio());
  let gesture = null;
  let suppressClick = false;
  function paint() {
    const centerX=view.x+view.width/2, centerY=view.y+view.height/2;
    view.width=Math.min(view.width,maxWidth());
    view.height=view.width/viewportRatio();
    view.x=Math.max(0,Math.min(768-view.width,centerX-view.width/2));
    view.y=Math.max(0,Math.min(580-view.height,centerY-view.height/2));
    map.setAttribute('viewBox',[view.x,view.y,view.width,view.height].join(' '));
    placePopup();
  }
  map.setAttribute('tabindex','0');
  map.setAttribute('aria-label','서울 지도. 휠로 확대 또는 축소, 드래그하거나 방향키로 이동');
  const panel=map.parentElement;
  const reset=el('map-reset');
  let overview;
  let cameraFrame;
  function easeCamera(from,to){
    cancelAnimationFrame(cameraFrame);
    if(matchMedia('(prefers-reduced-motion: reduce)').matches){
      Object.assign(view,to);
      paint();
      return;
    }
    const start=performance.now();
    function step(now){
      const t=Math.min(1,(now-start)/790);
      const progress=t*t*(3-2*t);
      for(const key of Object.keys(to))view[key]=from[key]+(to[key]-from[key])*progress;
      paint();
      if(t<1)cameraFrame=requestAnimationFrame(step);
    }
    Object.assign(view,from);
    cameraFrame=requestAnimationFrame(step);
  }
  map.focusDistrict=district=>{
    if(map.focusedDistrict)return;
    overview={...view};
    map.focusedDistrict=district;
    map.hoveredDistrict=null;
    const bounds=district.getBBox();
    view.width=Math.max(bounds.width+36,(bounds.height+36)*viewportRatio());
    view.height=view.width/viewportRatio();
    view.x=bounds.x+(bounds.width-view.width)/2;
    view.y=bounds.y+(bounds.height-view.height)/2;
    panel.classList.add('district-focused');
    reset.hidden=false;
    el('district-hover').textContent=district.dataset.name;
    easeCamera(overview,{...view});
    selectArea(state.area);
    reset.focus({preventScroll:true});
  };
  function exitDistrict(){
    if(!map.focusedDistrict)return;
    map.focusedDistrict=null;
    const closeUp={...view};
    panel.classList.remove('district-focused');
    reset.hidden=true;
    el('district-hover').textContent='';
    easeCamera(closeUp,overview);
    selectArea(state.area);
    map.focus({preventScroll:true});
  }
  reset.addEventListener('click',exitDistrict);
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape' && !state.cell)exitDistrict();
  });
  panel.addEventListener('pointerdown',event=>{
    if(map.focusedDistrict || !event.target.closest('#map,.marker'))return;
    if(event.button!==0)return;
    gesture={id:event.pointerId,x:event.clientX,y:event.clientY,startX:view.x,startY:view.y,moved:false};
  });
  window.addEventListener('pointermove',event=>{
    if(!gesture || event.pointerId!==gesture.id)return;
    const dx=event.clientX-gesture.x,dy=event.clientY-gesture.y;
    if(Math.hypot(dx,dy)>5)gesture.moved=true;
    if(!gesture.moved)return;
    const matrix=map.getScreenCTM();
    const scale=Math.hypot(matrix.a,matrix.b);
    view.x=Math.max(0,Math.min(768-view.width,gesture.startX-dx/scale));
    view.y=Math.max(0,Math.min(580-view.height,gesture.startY-dy/scale));
    map.classList.add('panning');
    paint();
  });
  window.addEventListener('pointerup',event=>{
    if(!gesture || event.pointerId!==gesture.id)return;
    suppressClick=gesture.moved;
    gesture=null;
    map.classList.remove('panning');
    setTimeout(()=>suppressClick=false,0);
  });
  window.addEventListener('pointercancel',()=>{gesture=null;map.classList.remove('panning');});
  panel.addEventListener('click',event=>{
    if(suppressClick){event.stopImmediatePropagation();event.preventDefault();}
  },true);
  map.addEventListener('wheel',event=>{
    if(map.focusedDistrict)return;
    event.preventDefault();
    const point=map.createSVGPoint();
    point.x=event.clientX;
    point.y=event.clientY;
    const anchor=point.matrixTransform(map.getScreenCTM().inverse());
    const ratioX=(anchor.x-view.x)/view.width;
    const ratioY=(anchor.y-view.y)/view.height;
    const delta=event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?map.clientHeight:1);
    const width=Math.max(200,Math.min(maxWidth(),view.width*Math.exp(Math.max(-180,Math.min(180,delta))*.002)));
    view.height=width/viewportRatio();
    view.width=width;
    view.x=Math.max(0,Math.min(768-view.width,anchor.x-ratioX*view.width));
    view.y=Math.max(0,Math.min(580-view.height,anchor.y-ratioY*view.height));
    paint();
  },{passive:false});
  map.addEventListener('keydown',event=>{
    const steps={ArrowLeft:[-20,0],ArrowRight:[20,0],ArrowUp:[0,-20],ArrowDown:[0,20]};
    if(map.focusedDistrict || event.target!==map || !steps[event.key])return;
    event.preventDefault();
    view.x=Math.max(0,Math.min(768-view.width,view.x+steps[event.key][0]));
    view.y=Math.max(0,Math.min(580-view.height,view.y+steps[event.key][1]));
    paint();
  });
  paint();
}
enableMapPanning(el('map'));











