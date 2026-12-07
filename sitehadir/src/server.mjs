import {createServer} from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,mkdirSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath,pathToFileURL} from 'node:url';

const root=dirname(dirname(fileURLToPath(import.meta.url)));
const dateFmt=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit',day:'2-digit'});
export const dayOf=(date)=>dateFmt.format(date);
const employees=[
 ['OS-001','Andi Pratama','Site A'],['OS-002','Siti Rahmawati','Site A'],
 ['OS-003','Budi Santoso','Site A'],['OS-004','Dewi Lestari','Site B'],
 ['OS-005','Rizky Maulana','Site B'],['OS-006','Nisa Putri','Site B']
];
class HttpError extends Error { constructor(status,message){super(message);this.status=status;} }
const staticFiles={'/':['index.html','text/html; charset=utf-8'],'/app.js':['app.js','text/javascript; charset=utf-8'],'/style.css':['style.css','text/css; charset=utf-8']};
function validateDay(day){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(day))return false;
 const d=new Date(day+'T00:00:00Z');
 return !Number.isNaN(+d)&&d.toISOString().slice(0,10)===day;
}
async function body(req){
 if(!(req.headers['content-type']||'').toLowerCase().startsWith('application/json'))throw new HttpError(415,'Gunakan JSON.');
 let raw='';for await(const chunk of req){raw+=chunk;if(Buffer.byteLength(raw)>4096)throw new HttpError(413,'Permintaan terlalu besar.');}
 try{const data=JSON.parse(raw);if(!data||typeof data!=='object'||Array.isArray(data))throw Error();return data;}catch{throw new HttpError(400,'JSON tidak valid.');}
}
export function createHandler({dbPath=':memory:',now=()=>new Date()}={}){
 if(dbPath!==':memory:')mkdirSync(dirname(dbPath),{recursive:true});
 const db=new DatabaseSync(dbPath);
 db.exec(`PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;
 CREATE TABLE IF NOT EXISTS employees(id TEXT PRIMARY KEY, name TEXT NOT NULL, site TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS attendance(employee_id TEXT NOT NULL REFERENCES employees(id), day TEXT NOT NULL, site TEXT NOT NULL, check_in TEXT NOT NULL, check_out TEXT, PRIMARY KEY(employee_id,day), CHECK(check_out IS NULL OR check_out>=check_in));
 CREATE INDEX IF NOT EXISTS attendance_site_day ON attendance(site,day);`);
 const seed=db.prepare('INSERT OR IGNORE INTO employees VALUES (?,?,?)');
 for(const e of employees)seed.run(...e);
 const all=db.prepare('SELECT * FROM employees ORDER BY id');
 const emp=db.prepare('SELECT * FROM employees WHERE id=?');
 const row=db.prepare('SELECT * FROM attendance WHERE employee_id=? AND day=?');
 const checkIn=db.prepare('INSERT INTO attendance(employee_id,day,site,check_in) VALUES(?,?,?,?) ON CONFLICT(employee_id,day) DO NOTHING');
 const checkOut=db.prepare('UPDATE attendance SET check_out=? WHERE employee_id=? AND day=? AND check_out IS NULL AND check_in<=?');
 const report=db.prepare(`SELECT a.employee_id,e.name,a.site,a.day,a.check_in,a.check_out FROM attendance a JOIN employees e ON e.id=a.employee_id WHERE (?='' OR a.day=?) AND (?='' OR a.site=?) ORDER BY a.day DESC, a.check_in DESC, a.employee_id`);
 const handler=async(req,res)=>{
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('X-Frame-Options','DENY');
  res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('Content-Security-Policy',"default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
  res.setHeader('Cache-Control','no-store');
  const json=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(data));};
  try{
   const url=new URL(req.url,'http://localhost');const path=url.pathname;
   if(req.method==='GET'&&Object.hasOwn(staticFiles,path)){
    const [name,mime]=staticFiles[path];res.writeHead(200,{'Content-Type':mime});res.end(readFileSync(join(root,'public',name)));return;
   }
   if(req.method==='GET'&&path==='/api/employees'){
    const time=now(), day=dayOf(time);
    return json(200,{day,server_time:time.toISOString(),employees:all.all().map(e=>({...e,attendance:row.get(e.id,day)||null}))});
   }
   if(req.method==='GET'&&path==='/api/attendance'){
    const day=url.searchParams.get('date')||'',site=url.searchParams.get('site')||'';
    if(day&&!validateDay(day))throw new HttpError(400,'Tanggal tidak valid.');
    if(site&&!all.all().some(e=>e.site===site))throw new HttpError(400,'Site tidak valid.');
    return json(200,{records:report.all(day,day,site,site)});
   }
   if(req.method==='POST'&&path==='/api/attendance'){
    if(req.headers['sec-fetch-site']==='cross-site')throw new HttpError(403,'Permintaan lintas situs ditolak.');
    if(req.headers.origin){let origin;try{origin=new URL(req.headers.origin);}catch{throw new HttpError(403,'Origin tidak valid.');}if(origin.host!==req.headers.host||!['http:','https:'].includes(origin.protocol))throw new HttpError(403,'Origin tidak diizinkan.');}
    const {employee_id,action}=await body(req);
    if(typeof employee_id!=='string'||!['in','out'].includes(action))throw new HttpError(400,'Pilih karyawan dan jenis absensi yang valid.');
    const employee=emp.get(employee_id);if(!employee)throw new HttpError(404,'Karyawan tidak ditemukan.');
    const time=now(),day=dayOf(time),stamp=time.toISOString();
    if(action==='in'){
      if(!checkIn.run(employee_id,day,employee.site,stamp).changes)throw new HttpError(409,'Karyawan sudah absen masuk hari ini.');
    }else{
      const existing=row.get(employee_id,day);
      if(!existing)throw new HttpError(409,'Absen masuk terlebih dahulu.');
      if(existing.check_out)throw new HttpError(409,'Karyawan sudah absen pulang hari ini.');
      if(!checkOut.run(stamp,employee_id,day,stamp).changes)throw new HttpError(409,'Absen pulang tidak dapat dicatat. Periksa status atau jam server.');
    }
    return json(200,{message:action==='in'?'Absen masuk berhasil dicatat.':'Absen pulang berhasil dicatat.',record:row.get(employee_id,day)});
   }
   throw new HttpError(404,'Halaman tidak ditemukan.');
  }catch(error){if(!res.headersSent){if(!error.status)console.error('Server error:',error.message);json(error.status||500,{message:error.status?error.message:'Terjadi kesalahan server.'});}else res.end();}
 };
 handler.close=()=>db.close();
 return handler;
}
export function createApp(options={}){
 const handler=createHandler(options);
 const server=createServer(handler);
 server.on('close',handler.close);
 return server;
}
let vercelHandler;
export default function(req,res){
 if(!vercelHandler){
  const dbPath=process.env.VERCEL==='1'?join(tmpdir(),'sitehadir-attendance.sqlite'):':memory:';
  vercelHandler=createHandler({dbPath});
 }
 return vercelHandler(req,res);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const port=Number(process.env.PORT||3000);
 createApp({dbPath:process.env.DB_PATH||join(root,'data','attendance.sqlite')}).listen(port,process.env.HOST||'127.0.0.1',()=>console.log('SiteHadir: http://localhost:'+port));
}
