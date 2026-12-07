import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createApp,dayOf} from '../src/server.mjs';
async function fixture(t,options={}){
 const server=createApp(options);await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 t.after(()=>new Promise(resolve=>server.close(resolve)));
 const base='http://127.0.0.1:'+server.address().port;
 const request=async(path,options)=>{const r=await fetch(base+path,options);return {status:r.status,data:await r.json()};};
 return {request,post:(id,action,extra={})=>request('/api/attendance',{method:'POST',headers:{'Content-Type':'application/json',...extra},body:JSON.stringify({employee_id:id,action})})};
}
test('enam karyawan fiktif, dua site',async t=>{
 const {request}=await fixture(t);const {data}=await request('/api/employees');
 assert.equal(data.employees.length,6);assert.equal(new Set(data.employees.map(e=>e.site)).size,2);assert(data.employees.every(e=>e.attendance===null));
});
test('pulang sebelum masuk ditolak; masuk/pulang otomatis dan duplikat ditolak',async t=>{
 let current=new Date('2026-12-07T01:00:00Z');
 const {post,request}=await fixture(t,{now:()=>current});
 assert.equal((await post('OS-001','out')).status,409);
 assert.equal((await post('OS-001','in')).status,200);
 assert.equal((await post('OS-001','in')).status,409);
 current=new Date('2026-12-07T10:00:00Z');
 assert.equal((await post('OS-001','out')).status,200);
 assert.equal((await post('OS-001','out')).status,409);
 const {data}=await request('/api/attendance');const r=data.records[0];
 assert.equal(r.day,'2026-12-07');assert.equal(r.site,'Site A');assert.equal(r.check_in,'2026-12-07T01:00:00.000Z');assert.equal(r.check_out,current.toISOString());
});
test('tanggal WIB berganti pukul 17 UTC dan absensi hari baru diizinkan',async t=>{
 let current=new Date('2026-12-07T16:59:59Z');const {post,request}=await fixture(t,{now:()=>current});
 assert.equal(dayOf(current),'2026-12-07');assert.equal((await post('OS-001','in')).status,200);
 current=new Date('2026-12-07T17:00:00Z');assert.equal(dayOf(current),'2026-12-08');
 assert.equal((await post('OS-001','out')).status,409);assert.equal((await post('OS-001','in')).status,200);
 assert.equal((await request('/api/attendance')).data.records.length,2);
});
test('filter tanggal dan site, termasuk validasi filter',async t=>{
 const {post,request}=await fixture(t,{now:()=>new Date('2026-12-07T03:00:00Z')});
 await post('OS-001','in');await post('OS-004','in');
 assert.equal((await request('/api/attendance?date=2026-12-07&site=Site+A')).data.records.length,1);
 assert.equal((await request('/api/attendance?site=Site+B')).data.records[0].employee_id,'OS-004');
 assert.equal((await request('/api/attendance?date=2026-12-08')).data.records.length,0);
 assert.equal((await request('/api/attendance?date=2026-02-30')).status,400);
 assert.equal((await request('/api/attendance?site=invalid')).status,400);
});
test('input invalid, upaya cross-site dan permintaan paralel',async t=>{
 const {post}=await fixture(t);
 assert.equal((await post('OS-999','in')).status,404);
 assert.equal((await post('OS-001','delete')).status,400);
 assert.equal((await post('OS-001','in',{'Origin':'https://example.org'})).status,403);
 const result=await Promise.all([post('OS-001','in'),post('OS-001','in')]);assert.deepEqual(result.map(x=>x.status).sort(),[200,409]);
 const out=await Promise.all([post('OS-001','out'),post('OS-001','out')]);assert.deepEqual(out.map(x=>x.status).sort(),[200,409]);
});
test('SQLite tetap menyimpan data setelah server dimulai ulang',async ()=>{
 const dir=mkdtempSync(join(tmpdir(),'sitehadir-'));const dbPath=join(dir,'test.sqlite');
 let server;const start=async()=>{server=createApp({dbPath});await new Promise(r=>server.listen(0,'127.0.0.1',r));return 'http://127.0.0.1:'+server.address().port;};
 try{
 let base=await start();const r=await fetch(base+'/api/attendance',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({employee_id:'OS-001',action:'in'})});assert.equal(r.status,200);
 await new Promise(r=>server.close(r));base=await start();const result=await(await fetch(base+'/api/attendance')).json();assert.equal(result.records.length,1);
 }finally{if(server?.listening)await new Promise(r=>server.close(r));rmSync(dir,{recursive:true,force:true});}
});
