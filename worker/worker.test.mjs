import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import worker from './worker.mjs';

const data = {name:'Тест',contact:'example@example.invalid',need:['site'],budget:'Пока не знаю',message:'Тестовая задача',website:''};
const env = {TELEGRAM_BOT_TOKEN:'TEST_TOKEN', TELEGRAM_CHAT_ID:'TEST_CHAT', LEAD_RATE_LIMITER:{limit:async()=>({success:true})}};
const make = (body=data, overrides={}) => new Request('https://worker.example.invalid/api/lead',{
  method:'POST', headers:{Origin:'https://advadda.ru','CF-Connecting-IP':'192.0.2.1','Content-Type':'application/json'},
  body:JSON.stringify(body), ...overrides
});
test('successful transmission requires Telegram confirmation; only server uses credentials',async()=>{
  const send = mock.method(globalThis,'fetch',async (url,options)=>{
    assert.match(url,/\/botTEST_TOKEN\/sendMessage$/);
    const value=JSON.parse(options.body);
    assert.equal(value.chat_id,'TEST_CHAT');
    assert.match(value.text,/Тестовая задача/);
    assert.equal('parse_mode' in value,false);
    return Response.json({ok:true});
  });
  try {
    const response=await worker.fetch(make(),env);
    assert.equal(response.status,200);assert.deepEqual(await response.json(),{ok:true});
    assert.equal(send.mock.callCount(),1);
  } finally {send.mock.restore();}
});
test('rejects invalid input, spam, unapproved origin and over-limit request',async()=>{
  for (const body of [{...data,name:' '},{...data,message:'a'.repeat(1501)},{...data,website:'spam'},{...data,need:['unknown']},{...data,budget:'unknown'}]) {
    assert.equal((await worker.fetch(make(body),env)).status,400);
  }
  assert.equal((await worker.fetch(make(data,{headers:{Origin:'https://untrusted.invalid'}}),env)).status,403);
  assert.equal((await worker.fetch(make(),{...env,LEAD_RATE_LIMITER:{limit:async()=>({success:false})}})).status,429);
  assert.equal((await worker.fetch(make(),{})).status,503);
});
test('preflight permits exact approved origin only',async()=>{
  const response=await worker.fetch(new Request('https://worker.example.invalid/api/lead',{method:'OPTIONS',headers:{Origin:'https://advadda.ru'}}),env);
  assert.equal(response.status,204);assert.equal(response.headers.get('Access-Control-Allow-Origin'),'https://advadda.ru');
});
test('Telegram error is not shown as successful delivery',async()=>{
  const send=mock.method(globalThis,'fetch',async()=>Response.json({ok:false},{status:400}));
  try {const response=await worker.fetch(make(),env);assert.equal(response.status,502);assert.equal((await response.json()).ok,false);}
  finally{send.mock.restore();}
});
