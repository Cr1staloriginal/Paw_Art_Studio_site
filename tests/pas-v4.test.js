const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Database = require('better-sqlite3');
const bcrypt = require('bcryptjs');

test('PAS 4 request workflow, finance exclusions and manager chat', async t => {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'paw-pas4-'));
  const dbPath=path.join(dir,'test.sqlite');
  const port=34000+(process.pid%10000),base='http://127.0.0.1:'+port;
  const env={...process.env,NODE_ENV:'test',PORT:String(port),HOST:'127.0.0.1',DATABASE_PATH:dbPath,
    UPLOAD_DIR:path.join(dir,'uploads'),DELIVERY_DIR:path.join(dir,'deliveries'),
    JWT_SECRET:'pas4-test-secret-not-for-production',ADMIN_EMAIL:'admin@pas4.local',ADMIN_PASSWORD:'AdminPass123'};
  const child=spawn(process.execPath,['server.js'],{env,stdio:'ignore'});
  const db=new Database(dbPath);
  const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  async function ready(){for(let i=0;i<80;i++){try{const r=await fetch(base+'/health');if(r.ok)return;}catch{}await sleep(250);}throw new Error('Server did not start');}
  async function request(url,options={}){const r=await fetch(base+url,{...options,headers:{'Content-Type':'application/json',...(options.token?{Authorization:'Bearer '+options.token}:{}),...(options.headers||{})},body:options.body?JSON.stringify(options.body):undefined});return {status:r.status,data:await r.json().catch(()=>({}))};}
  async function login(email,password){const r=await request('/api/auth/login',{method:'POST',body:{email,password}});assert.equal(r.status,200,JSON.stringify(r.data));return r.data.token;}
  t.after(async()=>{child.kill('SIGTERM');db.close();await sleep(150);fs.rmSync(dir,{recursive:true,force:true});});
  await ready();
  const adminToken=await login('admin@pas4.local','AdminPass123');
  const password='ClientPass123',hash=bcrypt.hashSync(password,8),now=Date.now();
  db.prepare("INSERT INTO users(name,email,password,role,email_verified,created_at) VALUES('PAS Client','client@pas4.local',?,'client',1,?)").run(hash,now);
  db.prepare("INSERT INTO users(name,email,password,role,email_verified,created_at) VALUES('PAS Manager','manager@pas4.local',?,'manager',1,?)").run(bcrypt.hashSync('ManagerPass123',8),now);
  const clientToken=await login('client@pas4.local',password);
  const managerToken=await login('manager@pas4.local','ManagerPass123');

  const inquiry=await request('/api/requests',{method:'POST',body:{name:'Guest Anna',service:'Artworks',contactMethod:'Сайт'}});
  assert.equal(inquiry.status,201,JSON.stringify(inquiry.data));
  let adminRequests=await request('/api/admin/requests',{token:adminToken});
  assert.equal(adminRequests.status,200);
  let row=adminRequests.data.contactRequests.find(x=>x.id===inquiry.data.id);
  assert.ok(row);assert.equal(row.accountLinked,false);assert.equal(row.status,'new');
  assert.equal((await request('/api/admin/requests/'+inquiry.data.id,{method:'PATCH',token:adminToken,body:{status:'in_progress'}})).status,200);
  row=(await request('/api/admin/requests',{token:adminToken})).data.contactRequests.find(x=>x.id===inquiry.data.id);
  assert.equal(row.status,'in_progress');
  assert.equal((await request('/api/admin/requests/'+inquiry.data.id,{method:'DELETE',token:adminToken})).status,200);
  adminRequests=await request('/api/admin/requests',{token:adminToken});
  assert.equal(adminRequests.data.contactRequests.some(x=>x.id===inquiry.data.id),false);

  db.prepare("INSERT INTO transactions(user_id,title,amount,type,created_at) VALUES((SELECT id FROM users WHERE email='client@pas4.local'),'Тестовое пополнение',12500,'in',?)").run(Date.now());
  let stats=await request('/api/admin/stats',{token:adminToken});
  assert.equal(stats.data.money.totalIn,12500);
  const txs=await request('/api/admin/transactions',{token:adminToken});
  assert.equal(txs.status,200);assert.equal(txs.data.transactions.length,1);
  const txId=txs.data.transactions[0].id;
  assert.equal((await request('/api/admin/transactions/'+txId+'/exclusion',{method:'PATCH',token:adminToken,body:{excluded:true,reason:'Тестовая ошибочная операция'}})).status,200);
  stats=await request('/api/admin/stats',{token:adminToken});
  assert.equal(stats.data.money.totalIn,0);
  const excluded=await request('/api/admin/transactions?excluded=excluded',{token:adminToken});
  assert.equal(excluded.data.transactions.length,1);assert.equal(excluded.data.transactions[0].excluded,true);
  assert.equal((await request('/api/admin/transactions/'+txId+'/exclusion',{method:'PATCH',token:adminToken,body:{excluded:false}})).status,200);
  stats=await request('/api/admin/stats',{token:adminToken});
  assert.equal(stats.data.money.totalIn,12500);

  // Если менеджеров нет, обращение должно попасть главному администратору.
  db.prepare("UPDATE users SET role='executor' WHERE email='manager@pas4.local'").run();
  const support=await request('/api/support/chat',{method:'POST',token:clientToken,body:{}});
  assert.equal(support.status,200,JSON.stringify(support.data));
  assert.ok(support.data.chatId);
  const sent=await request('/api/chats/'+support.data.chatId+'/messages',{method:'POST',token:clientToken,body:{text:'Здравствуйте, нужна помощь'}});
  assert.equal(sent.status,201,JSON.stringify(sent.data));
  const history=await request('/api/chats/'+support.data.chatId+'/messages',{token:adminToken});
  assert.equal(history.status,200);
  assert.equal(history.data.messages.length,1);
  assert.equal(history.data.messages[0].text,'Здравствуйте, нужна помощь');
  const reply=await request('/api/chats/'+support.data.chatId+'/messages',{method:'POST',token:adminToken,body:{text:'Здравствуйте! Чем можем помочь?'}});
  assert.equal(reply.status,201,JSON.stringify(reply.data));
  const clientHistory=await request('/api/chats/'+support.data.chatId+'/messages',{token:clientToken});
  assert.equal(clientHistory.status,200);
  assert.equal(clientHistory.data.messages.length,2);
  assert.equal(clientHistory.data.messages[1].text,'Здравствуйте! Чем можем помочь?');
});
