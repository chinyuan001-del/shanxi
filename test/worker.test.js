import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/worker.js';

class MemoryD1 {
  constructor(){this.rows=[];}
  prepare(sql){return new Statement(this,sql);}
}
class Statement {
  constructor(db,sql){this.db=db;this.sql=sql;this.args=[];}
  bind(...args){this.args=args;return this;}
  async all(){return {results:[...this.db.rows].sort((a,b)=>b.event_date.localeCompare(a.event_date)||b.created_at.localeCompare(a.created_at))};}
  async run(){
    const a=this.args;
    if(this.sql.startsWith('INSERT INTO')){const [id,title,event_date,caption,image_data,created_at,updated_at]=a;this.db.rows.push({id,title,event_date,caption,image_data,image_url:null,created_at,updated_at});return {meta:{changes:1}};}
    if(this.sql.startsWith('UPDATE')&&this.sql.includes('image_data=?,image_url=NULL')){const [title,event_date,caption,image_data,updated_at,id]=a;const row=this.db.rows.find(x=>x.id===id);if(!row)return {meta:{changes:0}};Object.assign(row,{title,event_date,caption,image_data,image_url:null,updated_at});return {meta:{changes:1}};}
    if(this.sql.startsWith('UPDATE')){const [title,event_date,caption,updated_at,id]=a;const row=this.db.rows.find(x=>x.id===id);if(!row)return {meta:{changes:0}};Object.assign(row,{title,event_date,caption,updated_at});return {meta:{changes:1}};}
    if(this.sql.startsWith('DELETE')){const before=this.db.rows.length;this.db.rows=this.db.rows.filter(x=>x.id!==a[0]);return {meta:{changes:before-this.db.rows.length}};}
    throw new Error(`Unhandled SQL in test: ${this.sql}`);
  }
}
const env={DB:new MemoryD1(),ADMIN_PASSWORD:'test-admin-password',SESSION_SECRET:'local-test-signing-secret-that-is-long-enough'};
const call=(path,options={})=>worker.fetch(new Request(`https://example.test${path}`,options),env,{});
const json=(data)=>JSON.stringify(data);

test('public gallery can be read without a session',async()=>{
  const r=await call('/api/gallery');assert.equal(r.status,200);assert.deepEqual((await r.json()).items,[]);
});
test('write operations require an administrator session',async()=>{
  const r=await call('/api/admin/gallery',{method:'POST',headers:{'content-type':'application/json'},body:json({title:'x',date:'2026-05-01',image:'data:image/jpeg;base64,AA=='})});
  assert.equal(r.status,401);
});
test('administrator can log in, create, edit and delete a photo',async()=>{
  const login=await call('/api/admin/login',{method:'POST',headers:{'content-type':'application/json'},body:json({password:env.ADMIN_PASSWORD})});
  assert.equal(login.status,200);const setCookie=login.headers.get('set-cookie');assert.match(setCookie,/HttpOnly/);assert.match(setCookie,/SameSite=Strict/);
  const cookie=setCookie.split(';')[0];const headers={'content-type':'application/json',cookie};
  const created=await call('/api/admin/gallery',{method:'POST',headers,body:json({title:'共修活動',date:'2026-05-23',caption:'相簿紀錄',image:'data:image/jpeg;base64,AA=='})});
  assert.equal(created.status,201);const {item}=await created.json();assert.equal(item.title,'共修活動');
  const listed=await call('/api/admin/gallery',{headers:{cookie}});assert.equal((await listed.json()).items.length,1);
  const updated=await call(`/api/admin/gallery/${item.id}`,{method:'PUT',headers,body:json({title:'更新活動',date:'2026-05-24',caption:'已編輯'})});assert.equal(updated.status,200);
  const publicList=await call('/api/gallery');assert.equal((await publicList.json()).items[0].title,'更新活動');
  const deleted=await call(`/api/admin/gallery/${item.id}`,{method:'DELETE',headers:{cookie}});assert.equal(deleted.status,200);
  assert.equal((await (await call('/api/gallery')).json()).items.length,0);
});
test('login rejects an incorrect password and cross-origin writes',async()=>{
  const bad=await call('/api/admin/login',{method:'POST',headers:{'content-type':'application/json'},body:json({password:'wrong'})});assert.equal(bad.status,401);
  const foreign=await call('/api/admin/login',{method:'POST',headers:{'content-type':'application/json',origin:'https://attacker.test'},body:json({password:env.ADMIN_PASSWORD})});assert.equal(foreign.status,403);
});
