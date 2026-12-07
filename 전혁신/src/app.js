const state={area:'hongdae',mode:'all',time:2,cell:null};
const el=id=>document.getElementById(id);
const selectArea=(area,cell=null)=>{Object.assign(state,{area,cell});render();};
const updateMap=makeMap(el('map'),selectArea);
function button(parent,label,action){
  const b=document.createElement('button');
  b.type='button';b.textContent=label;b.addEventListener('click',action);parent.append(b);
  return b;
}
function selectedValue(mode,t){return demandFor(state.area,mode,t);}
const hours=slots.map((slot,t)=>button(el('hours'),slot,()=>{state.time=t;render();}));
const controls=displayModes.map((mode)=>{
  const b=button(el('modes'),mode.label,()=>{state.mode=mode.id;render();});
  b.style.setProperty('--mode',mode.color);
  const icon=svg('svg',{viewBox:'0 0 24 24','aria-hidden':'true'},b);
  svg('path',{d:mode.icon,fill:'none',stroke:'currentColor','stroke-width':1.7,'stroke-linejoin':'round'},icon);
  b.prepend(icon);
  return b;
});


function render(){

  hours.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===state.time)));
  controls.forEach((b,i)=>b.setAttribute('aria-pressed',String(displayModes[i].id===state.mode)));
  updateMap(state);
  drawTrend(document.querySelector('#timeline svg'),state);
  drawShares(el('shares'),state);
  const [,ko,en]=places.find(p=>p[0]===state.area);
  const mode=displayModes.find(m=>m.id===state.mode);
  const data=record(state.area,state.mode,state.time);
  const available=selectedValue(state.mode,state.time)!=null;
  el('info').innerHTML='<p class="tag">04 / SELECTED AREA</p><h2></h2><p class="stamp"></p><strong></strong><small></small>';
  el('info').querySelector('h2').textContent=ko+' / '+en.toUpperCase();
  el('info').querySelector('.stamp').textContent=slots[state.time]+' · '+mode.label;
  const displayValue=available?selectedValue(state.mode,state.time):null;
  countUp(el('info').querySelector('strong'),displayValue);
  el('info').querySelector('small').textContent=available?(state.mode==='all'?'모의 수요 지수 합계 · 이용 불가 수단 제외':'모의 수요 지수 · '+data.demandLevel):data?'운행 없음으로 설정된 시나리오 · 실제 시간표는 역별 확인':'데이터 없음';
  const shares=modes.map(m=>selectedValue(m.id,state.time)??0);
  const scope='권역';
  el('detail-title').textContent=ko+' / '+scope+' / 시간대별 추이';
  el('detail-note').textContent='시뮬레이션 수요 지수 · '+'선택 권역 기준 · 전체는 이용 가능한 수단의 합계.'+' 실제 이용 인원은 아닙니다.';
  el('detail-data').innerHTML='<table><caption>교통수단별 6개 시간대 비교</caption><thead><tr><th scope="col">시간대</th>'+modes.map(m=>'<th scope="col">'+m.label+'</th>').join('')+'</tr></thead><tbody>'+slots.map((s,i)=>'<tr class="'+(state.time===i?'active-row':'')+'"><th scope="row">'+s+'</th>'+modes.map(m=>'<td class="'+(m.id===state.mode?'active-mode':'')+'">'+(selectedValue(m.id,i)??'—')+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
  drawDetail(el('detail-chart'),state);
  const total=shares.reduce((a,b)=>a+b,0);
  el('share-label').textContent=total?modes.map((m,i)=>m.label+' '+Math.round(shares[i]/total*100)+'%').join(' · '):'비율 데이터 없음';
}
render();




