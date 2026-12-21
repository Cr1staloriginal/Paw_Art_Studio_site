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

  // Выплаты: подтверждение закрывает заявку один раз и фиксирует расход.
  db.prepare("INSERT INTO users(name,email,password,role,email_verified,balance,created_at) VALUES('PAS Executor','executor@pas4.local',?,'executor',1,25000,?)").run(bcrypt.hashSync('ExecutorPass123',8),Date.now());
  const executorToken=await login('executor@pas4.local','ExecutorPass123');
  const missingBank=await request('/api/wallet/withdraw',{method:'POST',token:executorToken,body:{amount:100,cardNumber:'4111111111111111',detailsConfirmed:true}});
  assert.equal(missingBank.status,400);
  const missingConfirmation=await request('/api/wallet/withdraw',{method:'POST',token:executorToken,body:{amount:100,cardNumber:'4111111111111111',bankName:'Т-Банк'}});
  assert.equal(missingConfirmation.status,400);
  const createdWithdrawal=await request('/api/wallet/withdraw',{method:'POST',token:executorToken,body:{amount:100,cardNumber:'4111111111111111',bankName:'Т-Банк',detailsConfirmed:true}});
  assert.equal(createdWithdrawal.status,200,JSON.stringify(createdWithdrawal.data));
  const withdrawalId=createdWithdrawal.data.withdrawal.id;
  assert.equal(createdWithdrawal.data.withdrawal.bankName,'Т-Банк');
  assert.ok(createdWithdrawal.data.withdrawal.detailsConfirmedAt);
  assert.equal(createdWithdrawal.data.user.balance,15000);
  const approved=await request('/api/admin/withdrawals/'+withdrawalId+'/approve',{method:'POST',token:adminToken,body:{adminComment:'Перевод выполнен вручную'}});
  assert.equal(approved.status,200,JSON.stringify(approved.data));
  assert.equal(approved.data.withdrawal.status,'approved');
  assert.equal((await request('/api/admin/withdrawals/'+withdrawalId+'/approve',{method:'POST',token:adminToken,body:{}})).status,409);
  const withdrawalTx=await request('/api/wallet/transactions',{token:executorToken});
  assert.equal(withdrawalTx.data.transactions.filter(x=>x.title==='Вывод средств').length,1);

  const rejectedWithdrawal=await request('/api/wallet/withdraw',{method:'POST',token:executorToken,body:{amount:50,cardNumber:'4111111111111111',bankName:'Т-Банк',detailsConfirmed:true}});
  assert.equal(rejectedWithdrawal.status,200,JSON.stringify(rejectedWithdrawal.data));
  const rejected=await request('/api/admin/withdrawals/'+rejectedWithdrawal.data.withdrawal.id+'/reject',{method:'POST',token:adminToken,body:{adminComment:'Тестовое отклонение'}});
  assert.equal(rejected.status,200,JSON.stringify(rejected.data));
  assert.equal(rejected.data.withdrawal.status,'rejected');
  assert.equal(db.prepare("SELECT balance FROM users WHERE email='executor@pas4.local'").get().balance,15000);

  // Аналитика: события учитываются в пределах выбранного периода, сессии фильтруются тем же диапазоном.
  const analyticsNow=Date.now(),sid='pas_test_session_0001',vid='pas_test_visitor_0001';
  const tracked=await request('/api/analytics/collect',{method:'POST',body:{sessionId:sid,visitorId:vid,type:'pageview',path:'/test-analytics',deviceType:'desktop',browser:'Test',os:'Test'}});
  assert.equal(tracked.status,200,JSON.stringify(tracked.data));
  const overview=await request('/api/admin/analytics/overview?from='+(analyticsNow-60000)+'&to='+(analyticsNow+1000),{token:adminToken});
  assert.equal(overview.status,200,JSON.stringify(overview.data));
  assert.ok(overview.data.totals.sessions>=1);
  const analyticsSessions=await request('/api/admin/analytics/sessions?from='+(analyticsNow-60000)+'&to='+(analyticsNow+1000),{token:adminToken});
  assert.equal(analyticsSessions.status,200);
  assert.ok(analyticsSessions.data.sessions.some(x=>x.id===sid));

  // Одно обращение создаёт отдельные чаты менеджерам, но остаётся единым для клиента.
  db.prepare("INSERT INTO users(name,email,password,role,email_verified,created_at) VALUES('PAS Second Manager','manager2@pas4.local',?,'manager',1,?)").run(bcrypt.hashSync('ManagerTwoPass123',8),Date.now());
  const secondManagerToken=await login('manager2@pas4.local','ManagerTwoPass123');
  const support=await request('/api/support/chat',{method:'POST',token:clientToken,body:{}});
  assert.equal(support.status,200,JSON.stringify(support.data));
  assert.ok(support.data.ticketId);
  const ticketId=support.data.ticketId;
  const sent=await request('/api/support/messages',{method:'POST',token:clientToken,body:{text:'Здравствуйте, нужна помощь'}});
  assert.equal(sent.status,201,JSON.stringify(sent.data));
  const managerChats=db.prepare('SELECT manager_id,chat_id FROM support_ticket_chats WHERE ticket_id=? ORDER BY manager_id').all(ticketId);
  assert.equal(managerChats.length,3,'Должны появиться чаты обоим менеджерам и администратору');
  const clientChats=await request('/api/chats',{token:clientToken});
  assert.equal(clientChats.status,200);
  assert.equal(clientChats.data.chats.filter(x=>x.peer.role==='manager'||x.peer.role==='admin').length,0,'Клиент не должен видеть копии чатов менеджеров');
  const managerChatList=await request('/api/chats',{token:managerToken});
  assert.equal(managerChatList.status,200);
  assert.ok(managerChatList.data.chats.some(x=>x.id===managerChats.find(c=>c.manager_id===db.prepare("SELECT id FROM users WHERE email='manager@pas4.local'").get().id).chat_id));
  for(const entry of managerChats){
    const history=await request('/api/chats/'+entry.chat_id+'/messages',{token:entry.manager_id===db.prepare("SELECT id FROM users WHERE email='manager@pas4.local'").get().id?managerToken:entry.manager_id===db.prepare("SELECT id FROM users WHERE email='manager2@pas4.local'").get().id?secondManagerToken:adminToken});
    assert.equal(history.status,200,JSON.stringify(history.data));
    assert.equal(history.data.messages.length,1);
    assert.equal(history.data.messages[0].text,'Здравствуйте, нужна помощь');
  }
  const winningChat=managerChats.find(c=>c.manager_id===db.prepare("SELECT id FROM users WHERE email='manager@pas4.local'").get().id);
  const reply=await request('/api/chats/'+winningChat.chat_id+'/messages',{method:'POST',token:managerToken,body:{text:'Здравствуйте! Чем можем помочь?'}});
  assert.equal(reply.status,201,JSON.stringify(reply.data));
  const losingChat=managerChats.find(c=>c.manager_id===db.prepare("SELECT id FROM users WHERE email='manager2@pas4.local'").get().id);
  const losingReply=await request('/api/chats/'+losingChat.chat_id+'/messages',{method:'POST',token:secondManagerToken,body:{text:'Я тоже отвечаю'}});
  assert.equal(losingReply.status,403,JSON.stringify(losingReply.data));
  const clientHistory=await request('/api/support/messages',{token:clientToken});
  assert.equal(clientHistory.status,200);
  assert.equal(clientHistory.data.messages.length,2);
  assert.equal(clientHistory.data.messages[1].text,'Здравствуйте! Чем можем помочь?');
  assert.equal(clientHistory.data.claimed,true);
  const afterClaim=await request('/api/support/messages',{method:'POST',token:clientToken,body:{text:'Спасибо!'}});
  assert.equal(afterClaim.status,201,JSON.stringify(afterClaim.data));
  const winnerHistory=await request('/api/chats/'+winningChat.chat_id+'/messages',{token:managerToken});
  assert.equal(winnerHistory.data.messages.length,3);
  const loserHistory=await request('/api/chats/'+losingChat.chat_id+'/messages',{token:secondManagerToken});
  assert.equal(loserHistory.status,403,'После закрепления обращение закрывается для остальных менеджеров');

  // При отсутствии менеджеров клиент всё равно может оставить обращение.
  db.prepare("INSERT INTO users(name,email,password,role,email_verified,created_at) VALUES('PAS Quiet Client','quiet-client@pas4.local',?,'client',1,?)").run(bcrypt.hashSync('QuietClient123',8),Date.now());
  const quietClientToken=await login('quiet-client@pas4.local','QuietClient123');
  db.prepare("UPDATE users SET role='client',is_root=0 WHERE role IN ('manager','admin') OR is_root=1").run();
  const quietSupport=await request('/api/support/chat',{method:'POST',token:quietClientToken,body:{}});
  assert.equal(quietSupport.status,200,JSON.stringify(quietSupport.data));
  assert.equal(quietSupport.data.staffAvailable,0);
  const quietSent=await request('/api/support/messages',{method:'POST',token:quietClientToken,body:{text:'Сообщение до подключения менеджеров'}});
  assert.equal(quietSent.status,201,JSON.stringify(quietSent.data));
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM support_ticket_chats WHERE ticket_id=?').get(quietSupport.data.ticketId).n,0);

  db.prepare("UPDATE users SET role='manager' WHERE email IN ('manager@pas4.local','manager2@pas4.local')").run();
  db.prepare("UPDATE users SET role='admin',is_root=1 WHERE email='admin@pas4.local'").run();
  const quietHistory=await request('/api/support/messages',{token:quietClientToken});
  assert.equal(quietHistory.status,200,JSON.stringify(quietHistory.data));
  assert.equal(quietHistory.data.staffAvailable,3);
  assert.equal(quietHistory.data.messages.length,1);
  const quietManagerChats=db.prepare('SELECT manager_id,chat_id FROM support_ticket_chats WHERE ticket_id=?').all(quietSupport.data.ticketId);
  assert.equal(quietManagerChats.length,3);
  for(const entry of quietManagerChats){
    const history=await request('/api/chats/'+entry.chat_id+'/messages',{token:entry.manager_id===db.prepare("SELECT id FROM users WHERE email='manager@pas4.local'").get().id?managerToken:entry.manager_id===db.prepare("SELECT id FROM users WHERE email='manager2@pas4.local'").get().id?secondManagerToken:adminToken});
    assert.equal(history.status,200,JSON.stringify(history.data));
    assert.equal(history.data.messages.length,1);
    assert.equal(history.data.messages[0].text,'Сообщение до подключения менеджеров');
  }
});
