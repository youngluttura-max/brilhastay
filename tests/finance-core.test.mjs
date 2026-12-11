import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../finance-core.js';

const raw=(over={})=>({id:'legacy1',date:'2026-12-02',unit:'204b',type:'Flat',owner:'Ana',price:50,split:false,...over});
const range={start:'2026-12-01',end:'2026-12-31'};
test('migração retrocompatível preserva preço histórico, identifica apartamento e marca pagamento antigo como não informado',()=>{
 const [x]=C.migrateLegacy([raw()],{flat:9900,suite:8800});
 assert.equal(x.unit,'204B');assert.equal(x.priceCents,5000);assert.equal(C.paymentStatus(x),'unreported');assert.equal(x.payment.paidCents,0)
});
test('migração de registro sem preço congela a tarifa atual em centavos',()=>{
 const [x]=C.migrateLegacy([{...raw(),price:undefined}],{flat:5175,suite:4025});
 assert.equal(x.priceCents,5175)
});
test('colaboração divide o ganho sem perder faturamento integral',()=>{
 const x=C.normalizeService(raw({split:true}),C.DEFAULT_RATES,false);
 assert.equal(C.serviceGross(x),5000);assert.equal(C.serviceShare(x),2500)
});
test('pagamento parcial e integral ficam limitados ao saldo e guardam histórico',()=>{
 let x=C.normalizeService(raw(),C.DEFAULT_RATES,false);x=C.addPayment(x,{amountCents:1250,date:'2026-12-03',method:'Pix'});
 assert.equal(x.payment.paidCents,1250);assert.equal(C.serviceBalance(x),3750);assert.equal(C.paymentStatus(x),'partial');
 x=C.addPayment(x,{amountCents:5000,date:'2026-12-04',method:'Pix'});assert.equal(x.payment.paidCents,5000);assert.equal(C.serviceBalance(x),0);assert.equal(C.paymentStatus(x),'paid');assert.equal(x.payment.history.length,2)
});
test('atraso exige saldo pendente e vencimento passado',()=>{
 const due=C.normalizeService(raw({payment:{status:'pending',paidCents:0,dueDate:'2026-12-01',history:[]}}));
 const noDue=C.normalizeService(raw({payment:{status:'pending',paidCents:0,dueDate:'',history:[]}}));
 assert.equal(C.paymentStatus(due,'2026-12-02'),'overdue');assert.equal(C.paymentStatus(noDue,'2026-12-02'),'pending')
});
test('resumo exclui metade da colaboradora e calcula lucro, caixa e margem',()=>{
 const a=C.normalizeService(raw({split:true,payment:{status:'pending',paidCents:1000,dueDate:'',history:[{amountCents:1000,date:'2026-12-02',method:'Pix'}]}}));
 const e={id:'e1',date:'2026-12-02',amountCents:250,paid:true};
 const s=C.summarize([a],[e],range,'2026-12-02');
 assert.equal(s.billed,5000);assert.equal(s.individual,2500);assert.equal(s.collaborators,2500);assert.equal(s.received,500);assert.equal(s.pending,2000);assert.equal(s.expenses,250);assert.equal(s.profit,2250);assert.equal(s.cashNet,250);assert.equal(s.margin,90)
});
test('margem fica indisponível quando ganhos individuais são zero',()=>{
 const s=C.summarize([],[],range);assert.equal(s.margin,null);assert.equal(s.profit,0)
});
test('períodos padrão e personalizado geram intervalos válidos',()=>{
 const now=new Date('2026-12-10T12:00:00');assert.deepEqual(C.periodRange('today','','',now),{start:'2026-12-10',end:'2026-12-10'});
 assert.deepEqual(C.periodRange('custom','2026-12-01','2026-12-09',now),{start:'2026-12-01',end:'2026-12-09'})
});
test('recorrência gera datas únicas até o horizonte e não duplica lançamentos',()=>{
 const db=C.emptyStore();db.recurrences=[{id:'r1',startDate:'2026-12-01',frequency:'monthly',description:'Transporte',amountCents:1000,categoryId:'x',active:true}];
 C.ensureRecurring(db,new Date('2026-12-02T12:00:00'));const n=db.expenses.length;C.ensureRecurring(db,new Date('2026-12-02T12:00:00'));assert.equal(db.expenses.length,n);assert.ok(n>0)
});
test('backup JSON passa por validação e formato inválido é rejeitado',()=>{
 const db=C.emptyStore(),parsed=C.parseBackup(C.makeBackup(db));assert.equal(parsed.version,3);assert.throws(()=>C.parseBackup('{"version":1}'))
});
test('identificadores e categorias padrão são estáveis e incluídos no modelo',()=>{
 const s=C.emptyStore();assert.equal(s.version,3);assert.ok(s.categories.some(x=>x.name==='Transporte'));assert.ok(s.categories.some(x=>x.name==='Outros'))
});

test('serviço antigo não confirmado não vira cobrança pendente automaticamente',()=>{
 const [x]=C.migrateLegacy([raw()],C.DEFAULT_RATES);const s=C.summarize([x],[],range);assert.equal(s.billed,5000);assert.equal(s.pending,0);assert.equal(C.paymentStatus(x),'unreported');
});

test('migração do esquema 2 para 3 mantém serviços e não decora apartamentos sem autorização',()=>{
 const legacy={...C.emptyStore(),version:2,entries:[C.normalizeService(raw({price:47}),C.DEFAULT_RATES,false)],expenses:[{id:'e1',date:'2026-12-02',description:'Ônibus',amountCents:900}],apartmentTypes:undefined};const migrated=C.migrateStore(legacy);assert.equal(migrated.version,3);assert.equal(migrated.entries[0].priceCents,4700);assert.equal(migrated.expenses[0].amountCents,900);assert.deepEqual(migrated.apartmentTypes,{});
});

test('tipos memorizados permanecem separados por proprietário e normalizados',()=>{
 const store=C.emptyStore();store.apartmentTypes={'Ana| 204 b ':'Suíte','Eduardo|204B':'Flat','apartamento-sem-consentimento':'Suite'};const m=C.migrateStore(store);assert.deepEqual(m.apartmentTypes,{'ana|204B':'Suíte','eduardo|204B':'Flat'});
});

