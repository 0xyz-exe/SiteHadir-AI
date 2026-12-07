'use strict';
const byId=id=>document.getElementById(id);
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
const fmtTime=new Intl.DateTimeFormat('id-ID',{timeZone:'Asia/Jakarta',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false});
const fmtDate=new Intl.DateTimeFormat('id-ID',{timeZone:'Asia/Jakarta',day:'numeric',month:'long',year:'numeric'});
let employees=[], serverOffset=0, loaded=false, busy=false, historyRequest=0, currentDay='';
const status=a=>a?.check_out?['Sudah pulang','out']:a?['Sudah masuk','in']:['Belum masuk',''];
const time=s=>s?fmtTime.format(new Date(s)).replaceAll('.',':'):'—';
function date(s){return fmtDate.format(new Date(s+'T00:00:00+07:00'));}
async function api(path,options){const r=await fetch(path,options);const data=await r.json();if(!r.ok)throw Error(data.message||'Gagal memuat data.');return data;}
function notify(text,error=false){const box=byId('message');box.textContent=text;box.className='notice'+(error?' error':'');box.hidden=false;}
function network(text){byId('network-error').textContent=text;byId('network-error').hidden=!text;}
function controls(){const e=employees.find(e=>e.id===byId('employee').value);byId('selected-site').textContent=e?.site||'—';byId('selected-status').textContent=e?status(e.attendance)[0]:'—';byId('check-in').disabled=busy||!loaded||!e||!!e.attendance;byId('check-out').disabled=busy||!loaded||!e?.attendance||!!e.attendance.check_out;}
function renderEmployees(){const selected=byId('employee').value;byId('employee').replaceChildren(new Option('Pilih karyawan…',''),...employees.map(e=>new Option(e.id+' · '+e.name,e.id)));byId('employee').value=selected;
 const currentSite=byId('site').value;const sites=[...new Set(employees.map(e=>e.site))];byId('site').replaceChildren(new Option('Semua site',''),...sites.map(s=>new Option(s,s)));byId('site').value=currentSite;
 byId('site-count').textContent=sites.length+' site';byId('total').textContent=employees.length;byId('present').textContent=employees.filter(e=>e.attendance).length;byId('gone').textContent=employees.filter(e=>e.attendance?.check_out).length;byId('absent').textContent=employees.filter(e=>!e.attendance).length;
 byId('roster').replaceChildren(...employees.map(e=>{const p=el('div',undefined,'person');const info=el('div');info.append(el('strong',e.name),el('small',e.id+' · '+e.site));const [label,cls]=status(e.attendance);p.append(el('span',e.name.split(' ').map(x=>x[0]).slice(0,2).join(''),'avatar'),info,el('span',label,'status '+cls));return p;}));controls();}
async function refreshEmployees(initial=false){const data=await api('/api/employees');employees=data.employees;currentDay=data.day;serverOffset=new Date(data.server_time).getTime()-Date.now();loaded=true;if(initial)byId('date').value=data.day;renderEmployees();network('');tick();}
async function refreshHistory(){const seq=++historyRequest;const query=new URLSearchParams({date:byId('date').value,site:byId('site').value});try{const data=await api('/api/attendance?'+query);if(seq!==historyRequest)return;byId('record-count').textContent=data.records.length+' catatan';const rows=data.records.map(r=>{const tr=el('tr');const name=el('td');name.append(el('strong',r.name),el('div',r.employee_id,'hint'));tr.append(name,...[r.site,date(r.day),time(r.check_in),time(r.check_out)].map(v=>el('td',v)));const cell=el('td');const [label,cls]=status(r);cell.append(el('span',label,'status '+cls));tr.append(cell);return tr;});if(!rows.length){const tr=el('tr');const td=el('td','Belum ada catatan absensi untuk filter ini.','empty');td.colSpan=6;tr.append(td);rows.push(tr);}byId('records').replaceChildren(...rows);}catch(e){if(seq===historyRequest)network(e.message);}}
function tick(){if(!loaded)return;const current=new Date(Date.now()+serverOffset);byId('clock').textContent=time(current.toISOString());byId('today').textContent=fmtDate.format(current);}
async function submit(action){if(busy)return;busy=true;controls();try{const data=await api('/api/attendance',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({employee_id:byId('employee').value,action})});notify(data.message);}catch(e){notify(e.message,true);}finally{try{await refreshEmployees();await refreshHistory();}catch(e){loaded=false;network('Gagal menyegarkan data: '+e.message);}busy=false;controls();}}
byId('employee').addEventListener('change',()=>{byId('message').hidden=true;controls();});
byId('check-in').addEventListener('click',()=>submit('in'));byId('check-out').addEventListener('click',()=>submit('out'));
byId('filters').addEventListener('submit',e=>{e.preventDefault();refreshHistory();});byId('reset').addEventListener('click',()=>{byId('date').value='';byId('site').value='';refreshHistory();});
(async()=>{try{await refreshEmployees(true);await refreshHistory();}catch(e){network('Tidak dapat memuat aplikasi. Muat ulang halaman. '+e.message);}})();
setInterval(tick,1000);
setInterval(async()=>{if(busy||!loaded)return;try{const old=currentDay;await refreshEmployees();if(old!==currentDay)await refreshHistory();}catch(e){network('Koneksi ke server terganggu. '+e.message);}},30000);
